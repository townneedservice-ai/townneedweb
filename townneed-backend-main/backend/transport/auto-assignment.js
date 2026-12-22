const EARTH_RADIUS_KM = 6371.0088;
const { requirement, walletAvailable, reserveWallet, settleWallet } = require("./wallet");
const { sendDriverRideRequest, sendTransportBookingTelegramNotification } = require("../telegram");

function coordinate(value, name) {
  const number = Number(value);
  if (!Number.isFinite(number)) throw new Error(`${name} must be a valid number.`);
  return number;
}

function haversineKm(fromLatitude, fromLongitude, toLatitude, toLongitude) {
  const lat1 = coordinate(fromLatitude, "Latitude") * Math.PI / 180;
  const lat2 = coordinate(toLatitude, "Latitude") * Math.PI / 180;
  const deltaLat = (coordinate(toLatitude, "Latitude") - coordinate(fromLatitude, "Latitude")) * Math.PI / 180;
  const deltaLon = (coordinate(toLongitude, "Longitude") - coordinate(fromLongitude, "Longitude")) * Math.PI / 180;
  const a = Math.sin(deltaLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(deltaLon / 2) ** 2;
  return EARTH_RADIUS_KM * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function rankNearestDrivers(drivers, pickup) {
  return drivers
    .filter((driver) => Number.isFinite(driver.baseLatitude) && Number.isFinite(driver.baseLongitude))
    .map((driver) => ({ ...driver, estimatedDistanceKm: haversineKm(
      pickup.latitude, pickup.longitude, driver.baseLatitude, driver.baseLongitude,
    ) }))
    .sort((a, b) => a.estimatedDistanceKm - b.estimatedDistanceKm ||
      (a.assignedRideCount || 0) - (b.assignedRideCount || 0) ||
      String(a.lastAssignmentAt || "").localeCompare(String(b.lastAssignmentAt || "")) || a.id - b.id);
}

async function settingsFor(db, cityKey, vehicleTypeId) {
  const rows = await db.transportAutoAssignmentSetting.findMany({
    where: { cityKey, OR: [{ vehicleTypeId }, { vehicleTypeId: null }] },
    orderBy: { vehicleTypeId: "desc" },
  });
  return rows.find((row) => row.vehicleTypeId === vehicleTypeId) || rows.find((row) => row.vehicleTypeId == null) || null;
}

function pickupPoint(booking) {
  const point = booking?.trip?.pickup;
  if (!Array.isArray(point) || point.length < 2) return null;
  const longitude = Number(point[0]);
  const latitude = Number(point[1]);
  return Number.isFinite(latitude) && Number.isFinite(longitude) ? { latitude, longitude } : null;
}

function vehicleEligible(vehicle, booking, settings, attemptedVendorIds) {
  const vendor = vehicle.vendor;
  const wallet = vendor.transportWallet;
  const needed = requirement(booking).minimum;
  const passengerCapacity = vehicle.passengerCapacity ?? vehicle.vehicleType?.passengerCapacity;
  const loadingCapacityKg = vehicle.loadingCapacityKg ?? vehicle.vehicleType?.loadingCapacityKg;
  if (attemptedVendorIds.has(vendor.id) || !vehicle.active || vehicle.verification !== "verified" ||
      vendor.transportVerification !== "verified" || vendor.availabilityStatus !== "available" ||
      !vendor.mobileNumber || !vendor.baseLocationConfirmed ||
      !Number.isFinite(vendor.baseLatitude) || !Number.isFinite(vendor.baseLongitude) ||
      !vendor.telegramConnection || vendor.telegramConnection.status !== "connected" ||
      !vendor.automaticRideNotifications ||
      (settings.walletValidation && needed > 0 && (!wallet?.active || walletAvailable(wallet) < needed)) ||
      (booking.trip.loading && loadingCapacityKg < booking.trip.loading.weightKg) ||
      (booking.trip.passengers && passengerCapacity < booking.trip.passengers)) return false;
  return true;
}

async function findCandidates(tx, booking, settings, attemptedVendorIds) {
  const pickup = pickupPoint(booking);
  if (!pickup) return [];
  const vehicles = await tx.transportVehicle.findMany({
    where: {
      vehicleTypeId: booking.vehicleTypeId, active: true, verification: "verified",
      assignments: { none: { releasedAt: null } },
      vendor: { city: { equals: booking.cityKey, mode: "insensitive" }, availabilityStatus: "available", transportVerification: "verified" },
    },
    include: {
      vendor: { include: { transportWallet: true, telegramConnection: true } },
      vehicleType: true,
    },
  });
  const ranked = rankNearestDrivers(vehicles.filter((item) => vehicleEligible(item, booking, settings, attemptedVendorIds)).map((item) => ({
    ...item.vendor, id: item.vendor.id, vehicleId: item.id, vehicle: item,
  })), pickup);
  const radius = settings.expandRadius ? settings.extendedRadiusKm : settings.primaryRadiusKm;
  return ranked.filter((item) => item.estimatedDistanceKm <= radius).slice(0, settings.maxAttempts);
}

async function offerNextDriver(prisma, bookingId) {
  const result = await prisma.$transaction(async (tx) => {
    const booking = await tx.transportBooking.findUnique({ where: { id: bookingId }, include: { assignments: true, assignmentAttempts: true } });
    if (!booking || booking.status !== "requested") return null;
    const settings = await settingsFor(tx, booking.cityKey, booking.vehicleTypeId);
    if (!settings?.enabled || settings.strategy === "manual" || !settings.telegramNotification) return null;
    if (booking.assignmentAttempts.length > 0 && !settings.automaticReassignment) return null;
    if (booking.assignmentAttempts.length >= settings.maxAttempts) return null;
    const attempted = new Set(booking.assignmentAttempts.map((attempt) => attempt.vendorId));
    const [candidate] = await findCandidates(tx, booking, settings, attempted);
    if (!candidate) return null;
    const attemptNumber = booking.assignmentAttempts.length + 1;
    const responseDeadline = new Date(Date.now() + settings.responseTimeoutMinutes * 60_000);
    const assignment = await tx.transportAssignment.create({ data: {
      bookingId, vendorId: candidate.id, vehicleId: candidate.vehicleId, vendorName: candidate.name,
      mobile: candidate.mobileNumber, whatsapp: candidate.whatsappNumber, registrationNumber: candidate.vehicle.registrationNumber,
      createdBy: "automatic-assignment", reservation: { create: { bookingId, vendorId: candidate.id, vehicleId: candidate.vehicleId } },
    } });
    await tx.transportBooking.update({ where: { id: bookingId, version: booking.version }, data: { status: "assigned", version: { increment: 1 } } });
    await reserveWallet(tx, booking, candidate.id, assignment.id, "automatic-assignment");
    const attempt = await tx.transportAssignmentAttempt.create({ data: {
      bookingId, assignmentId: assignment.id, vendorId: candidate.id, vehicleId: candidate.vehicleId,
      attemptNumber, assignmentType: "automatic", strategy: settings.strategy,
      estimatedDistanceKm: candidate.estimatedDistanceKm, responseDeadline,
    } });
    return { booking, assignment, attempt, candidate, settings };
  });
  if (!result) return null;
  try {
    const notification = await sendDriverRideRequest(result.booking, result.candidate, result.attempt);
    await prisma.transportAssignmentAttempt.update({ where: { id: result.attempt.id }, data: {
      notificationStatus: notification.status,
      notificationSentAt: notification.status === "SENT" ? new Date() : null,
    } });
    if (result.settings.telegramAdminNotification) {
      try {
        await sendTransportBookingTelegramNotification(result.booking, {
          status: `Driver offer sent to ${result.candidate.name || "driver"}`,
        });
      } catch (error) { console.error(`[auto-assignment] admin notification failed for ${bookingId}:`, error.message); }
    }
  } catch (error) {
    await prisma.transportAssignmentAttempt.update({ where: { id: result.attempt.id }, data: { notificationStatus: "failed", responseReason: error.message } });
    console.error(`[auto-assignment] Telegram notification failed for ${bookingId}:`, error.message);
  }
  return result;
}

async function processAutomaticAssignments(prisma) {
  const now = new Date();
  const reminders = await prisma.transportAssignmentAttempt.findMany({
    where: { status: "offered", reminderSentAt: null, responseDeadline: { gt: now } },
    include: { booking: true, vendor: { include: { telegramConnection: true } } }, take: 50,
  });
  for (const item of reminders) {
    try {
      const settings = await settingsFor(prisma, item.booking.cityKey, item.booking.vehicleTypeId);
      if (!settings?.enabled) continue;
      const reminderAt = new Date(new Date(item.responseDeadline).getTime() - settings.responseTimeoutMinutes * 60_000 + settings.reminderMinutes * 60_000);
      if (now < reminderAt || !item.vendor.telegramConnection) continue;
      await sendDriverRideRequest(item.booking, item.vendor, item);
      await prisma.transportAssignmentAttempt.update({ where: { id: item.id }, data: { reminderSentAt: new Date(), notificationStatus: "reminded" } });
    } catch (error) { console.error(`[auto-assignment] reminder failed for ${item.bookingId}:`, error.message); }
  }

  const expired = await prisma.transportAssignmentAttempt.findMany({
    where: { status: "offered", responseDeadline: { lte: new Date() } },
    select: { id: true, bookingId: true }, take: 50,
  });
  for (const item of expired) {
    try {
      const released = await prisma.$transaction(async (tx) => {
        const attempt = await tx.transportAssignmentAttempt.findUnique({ where: { id: item.id }, include: { booking: true, assignment: true } });
        if (!attempt || attempt.status !== "offered" || attempt.booking.status !== "assigned" || !attempt.assignment || attempt.assignment.releasedAt) return false;
        await tx.transportAssignmentAttempt.update({ where: { id: attempt.id }, data: { status: "expired", respondedAt: new Date(), responseReason: "Driver response timeout" } });
        await settleWallet(tx, attempt.booking, attempt.assignment, "automatic-assignment", false, "Driver response timeout");
        await tx.transportAssignment.update({ where: { id: attempt.assignment.id }, data: { releasedAt: new Date(), releaseReason: "Driver response timeout" } });
        await tx.transportReservation.deleteMany({ where: { assignmentId: attempt.assignment.id } });
        await tx.transportBooking.update({ where: { id: attempt.bookingId, version: attempt.booking.version }, data: { status: "requested", version: { increment: 1 } } });
        return true;
      });
      if (released) await offerNextDriver(prisma, item.bookingId);
    } catch (error) { console.error(`[auto-assignment] expiry failed for ${item.bookingId}:`, error.message); }
  }
  const bookings = await prisma.transportBooking.findMany({ where: { status: "requested" }, take: 50, orderBy: { createdAt: "asc" } });
  for (const booking of bookings) {
    try {
      const settings = await settingsFor(prisma, booking.cityKey, booking.vehicleTypeId);
      if (settings?.enabled && settings.automaticCancellation && Date.now() - new Date(booking.createdAt).getTime() >= settings.maxBookingWaitMinutes * 60_000) {
        const cancelled = await prisma.$transaction(async (tx) => {
          const current = await tx.transportBooking.findUnique({ where: { id: booking.id } });
          if (!current || current.status !== "requested") return false;
          await tx.transportBooking.update({ where: { id: booking.id, version: current.version }, data: { status: "cancelled", version: { increment: 1 }, history: { create: { fromStatus: "requested", toStatus: "cancelled", actor: "automatic-assignment", event: "auto-cancel", reason: "No driver accepted within the configured wait time" } } } });
          return true;
        });
        if (cancelled) await sendTransportBookingTelegramNotification(booking, { status: "Booking Cancelled", reason: "No driver accepted within the configured wait time" });
        continue;
      }
      await offerNextDriver(prisma, booking.id);
    } catch (error) { console.error(`[auto-assignment] failed for ${booking.id}:`, error.message); }
  }
}

module.exports = { haversineKm, rankNearestDrivers, settingsFor, offerNextDriver, processAutomaticAssignments };
