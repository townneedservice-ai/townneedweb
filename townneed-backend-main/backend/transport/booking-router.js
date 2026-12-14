const { Router } = require("express");
const { createHmac, randomUUID } = require("node:crypto");
const { getAuthSession, signJwt, verifyJwt } = require("../auth");
const { activeServiceArea, validateTrip } = require("./location-router");
const { TransportRequestError } = require("./transport-error");
const { resolveFeeTaxConfig, applyFeeTax } = require("./fee-tax");
const { bookingAssessment, requirement, walletAvailable, reserveWallet, settleWallet } = require("./wallet");
const { sendTransportBookingTelegramNotification } = require("../telegram");
const { settingsFor, offerNextDriver } = require("./auto-assignment");

const live = ["assigned", "confirmed"];
const states = ["requested", "assigned", "confirmed", "picked_up", "completed", "cancelled"];
const moneyLimit = 2147483647;

function displayVehicleName(value) {
  return String(value || "").trim().toLowerCase() === "loading auto" ? "Loading" : value;
}

function reject(message, status = 400) {
  throw new TransportRequestError(message, status);
}

function text(value, limit, label, required = true) {
  if (typeof value !== "string" || value.trim().length > limit || (required && !value.trim())) {
    reject(`Enter a valid ${label}.`);
  }
  return value.trim();
}

function positive(value, label) {
  if (!Number.isSafeInteger(value) || value < 1 || value > moneyLimit) reject(`Enter a valid ${label}.`);
  return value;
}

function secret() {
  const value = process.env.TRANSPORT_SESSION_SECRET;
  if (!value || value.length < 32) reject("Transport fare quotes are temporarily unavailable.", 503);
  return value;
}

function fareQuoteKey() {
  return createHmac("sha256", secret()).update("transport-fare-quote").digest("hex");
}

function customerToken(req) {
  const account = getAuthSession(req);
  if (!Number.isInteger(account?.userId)) {
    reject("Sign in to TownNeed to continue.", 401);
  }
  return account;
}

function routeHandler(action, guard) {
  return async (req, res, next) => {
    try {
      const actor = guard ? await guard(req, res) : null;
      if (guard && !actor) return;
      const data = await action(req.app.locals.prisma, req, actor);
      res.set("Cache-Control", "no-store").json({ data });
    } catch (error) {
      if (error instanceof TransportRequestError) return res.status(error.status).json({ error: error.message });
      if (error.code === "P2025") return res.status(404).json({ error: "Record not found." });
      if (["P2002", "P2034"].includes(error.code)) {
        return res.status(409).json({ error: "This booking, vendor, or vehicle was just updated. Refresh and try again." });
      }
      next(error);
    }
  };
}

function calculateRideFare(rule, metres, helper) {
  const starting = BigInt(rule.startingMinor);
  const distance = (BigInt(rule.perKmMinor) * BigInt(metres) + 500n) / 1000n;
  const minimumAdjustment = BigInt(rule.minimumMinor) > starting + distance
    ? BigInt(rule.minimumMinor) - starting - distance : 0n;
  const helperMinor = helper ? rule.helperMinor : 0;
  const extras = rule.otherCharges;
  const amount = starting + distance + minimumAdjustment + BigInt(helperMinor) +
    extras.reduce((sum, charge) => sum + BigInt(charge.amountMinor), 0n);
  if (amount > BigInt(moneyLimit)) reject("Fare exceeds the supported amount.", 422);
  return {
    startingMinor: Number(starting), perKmMinor: rule.perKmMinor, minimumMinor: rule.minimumMinor,
    distanceMinor: Number(distance), minimumAdjustmentMinor: Number(minimumAdjustment),
    helperMinor, extras, totalMinor: Number(amount), currency: rule.currency,
  };
}

async function calculateFare(db, rule, metres, helper, cityKey, vehicleTypeId) {
  const ride = calculateRideFare(rule, metres, helper);
  const charges = applyFeeTax(ride.totalMinor, await resolveFeeTaxConfig(db, cityKey, vehicleTypeId));
  return { ...ride, ...charges };
}

function cityOptions(db, cityKey) {
  return db.transportCityVehicle.findMany({
    where: {
      cityKey, active: true, fareRule: { active: true },
      vehicleType: { active: true, subcategory: {
        OR: [{ bookingType: "transport" }, { parent: { bookingType: "transport" } }],
      } },
    },
    include: { vehicleType: { include: { subcategory: true } }, fareRule: true },
    orderBy: [{ vehicleType: { displayOrder: "asc" } }, { vehicleTypeId: "asc" }],
  });
}

async function optionFor(db, cityKey, vehicleTypeId) {
  const option = (await cityOptions(db, cityKey)).find((item) => item.vehicleTypeId === vehicleTypeId);
  if (!option) reject("This vehicle or its fare is currently unavailable.", 409);
  return option;
}

function tripInput(body, type) {
  const passengers = type.requiresGoods ? null : positive(body.passengers, "passenger count");
  if (passengers && passengers > (type.passengerCapacity ?? 0)) reject("Passenger count exceeds vehicle capacity.");
  let loading = null;
  if (type.requiresGoods) {
    const goods = body.loading ?? {};
    if (typeof goods.helper !== "boolean") reject("Select whether a helper is required.");
    const weightKg = positive(goods.weightKg, "loading weight");
    if (weightKg > (type.loadingCapacityKg ?? 0)) reject("Goods exceed vehicle capacity.");
    loading = { type: text(goods.type, 100, "goods type"), weightKg, helper: goods.helper,
      description: text(goods.description ?? "", 300, "goods description", false) };
  }
  return {
    pickup: body.pickup, drop: body.drop, passengers, loading,
    pickupLabel: text(body.pickupLabel ?? "", 300, "pickup location", false),
    dropLabel: text(body.dropLabel ?? "", 300, "drop location", false),
    pickupAddress: text(body.pickupAddress ?? "", 300, "pickup address", false),
    dropAddress: text(body.dropAddress ?? "", 300, "drop address", false),
    pickupLandmark: text(body.pickupLandmark ?? "", 200, "pickup landmark", false),
    dropLandmark: text(body.dropLandmark ?? "", 200, "drop landmark", false),
    instructions: text(body.instructions ?? "", 400, "instructions", false),
    vehicleName: displayVehicleName(type.subcategory.label),
  };
}

const details = {
  assignments: { orderBy: { createdAt: "desc" } },
  history: { orderBy: { id: "asc" } },
};

function customerView(booking, vehicleType = null) {
  const { assignments, history, ...record } = booking;
  const trip = { ...record.trip, vehicleName: displayVehicleName(record.trip?.vehicleName) };
  const currentAssignment = assignments.find((item) => !item.releasedAt);
  const confirmed = ["confirmed", "picked_up", "completed"].includes(record.status)
    ? assignments.find((item) => item.confirmedAt && (!item.releasedAt || record.status === "completed"))
    : null;
  const visibleDriver = confirmed || (record.status === "assigned" ? currentAssignment : null);
  return { id: record.id, cityKey: record.cityKey, vehicleTypeId: record.vehicleTypeId,
    vehicleImage: vehicleType?.image || vehicleType?.subcategory?.image || null,
    trip, fare: record.fare, status: record.status,
    cashCollectedAt: record.cashCollectedAt, createdAt: record.createdAt,
    history: history.map(({ toStatus, event, createdAt, reason }) => ({
      toStatus, event, createdAt, reason: event === "cancel" ? reason : null,
    })),
    driver: visibleDriver ? { name: visibleDriver.vendorName, mobile: visibleDriver.mobile, registrationNumber: visibleDriver.registrationNumber } : null };
}

function bookingFor(db, id, userId) {
  return db.transportBooking.findFirst({ where: { id, ...(userId ? { userId } : {}) }, include: details });
}

async function dispatchView(db, booking) {
  const open = booking.assignments.find((assignment) => !assignment.releasedAt);
  const [vendor, vehicle, hold, settlement] = await Promise.all([
    open ? db.vendor.findUnique({ where: { id: open.vendorId }, select: { whatsappNumber: true } }) : null,
    db.transportVehicleType.findUnique({ where: { id: booking.vehicleTypeId }, select: {
      image: true, passengerCapacity: true, loadingCapacityKg: true, subcategory: { select: { image: true } },
    } }),
    db.transportWalletHold.findUnique({ where: { bookingId: booking.id }, select: { feeMinor: true, taxMinor: true } }),
    booking.status === "completed" ? db.transportWalletEntry.findMany({
      where: { bookingId: booking.id, kind: { in: ["fee", "tax", "reversal"] } },
      select: { id: true, kind: true, amountMinor: true, feeRevenueMinor: true, taxMinor: true, createdAt: true },
      orderBy: { createdAt: "asc" },
    }) : [],
  ]);
  const settlementFeeMinor = settlement.reduce((total, entry) => total + entry.feeRevenueMinor, 0);
  const settlementTaxMinor = settlement.reduce((total, entry) => total + entry.taxMinor, 0);
  return { ...booking, trip: { ...booking.trip, vehicleName: displayVehicleName(booking.trip?.vehicleName) },
    vehicle, walletDispatch: { hold, reservedMinor: (hold?.feeMinor ?? 0) + (hold?.taxMinor ?? 0), settlement,
      settlementFeeMinor, settlementTaxMinor, settlementTotalMinor: settlementFeeMinor + settlementTaxMinor,
      rule: requirement(booking) }, shareWhatsApp: vendor?.whatsappNumber ?? null };
}

async function claimVersion(tx, booking, version, changes) {
  if (version !== booking.version) reject("Booking changed. Refresh and try again.", 409);
  const result = await tx.transportBooking.updateMany({
    where: { id: booking.id, version }, data: { ...changes, version: { increment: 1 } },
  });
  if (!result.count) reject("Booking changed. Refresh and try again.", 409);
}

async function reserveCandidate(tx, booking, vehicleId) {
  const vehicle = await tx.transportVehicle.findUnique({ where: { id: positive(vehicleId, "vehicle") }, include: { vendor: true, vehicleType: true } });
  if (!vehicle || !eligible(vehicle, booking)) reject("This vendor or vehicle is ineligible.", 409);
  return vehicle;
}

function eligible(vehicle, booking) {
  const vendor = vehicle.vendor;
  const city = vendor.city?.trim().toLowerCase();
  const passengerCapacity = vehicle.passengerCapacity ?? vehicle.vehicleType?.passengerCapacity;
  const loadingCapacityKg = vehicle.loadingCapacityKg ?? vehicle.vehicleType?.loadingCapacityKg;
  return Boolean(vehicle.active && vehicle.verification === "verified" &&
    vendor.transportVerification === "verified" && vendor.availabilityStatus === "available" &&
    Boolean(vendor.mobileNumber) &&
    city === booking.cityKey && vehicle.vehicleTypeId === booking.vehicleTypeId &&
    (!booking.trip.loading || loadingCapacityKg >= booking.trip.loading.weightKg) &&
    (!booking.trip.passengers || passengerCapacity >= booking.trip.passengers));
}

async function release(tx, booking, current, reason, actor, complete = false) {
  if (!current) return;
  await settleWallet(tx, booking, current, actor, complete, reason);
  await tx.transportAssignment.update({ where: { id: current.id }, data: { releasedAt: new Date(), releaseReason: reason } });
  await tx.transportReservation.deleteMany({ where: { assignmentId: current.id } });
}

function customerRouter(getRoadRoute) {
  const router = Router();
  router.post("/vehicle-estimates", routeHandler(async (db, req) => {
    const { cityKey, pickup, drop } = req.body ?? {};
    const area = await activeServiceArea(db, cityKey);
    validateTrip(pickup, drop, area);
    const options = await cityOptions(db, cityKey);
    if (!options.length) return [];
    const route = await getRoadRoute(req, pickup, drop);
    return Promise.all(options.map(async ({ vehicleType, fareRule }) => ({
      preview: await calculateFare(db, fareRule, route.distanceMetres, false, cityKey, vehicleType.id),
      id: vehicleType.id, name: displayVehicleName(vehicleType.subcategory.label), subcategoryId: vehicleType.subcategoryId, description: vehicleType.description,
      image: vehicleType.image || vehicleType.subcategory.image, passengerCapacity: vehicleType.passengerCapacity,
      loadingCapacityKg: vehicleType.loadingCapacityKg, requiresGoods: vehicleType.requiresGoods,
    })));
  }));

  router.post("/fare-estimate", routeHandler(async (db, req) => {
    const body = req.body ?? {};
    const area = await activeServiceArea(db, body.cityKey);
    validateTrip(body.pickup, body.drop, area);
    const vehicleTypeId = positive(body.vehicleTypeId, "vehicle type");
    const { vehicleType, fareRule } = await optionFor(db, body.cityKey, vehicleTypeId);
    const input = tripInput(body, vehicleType);
    const route = await getRoadRoute(req, input.pickup, input.drop);
    const fare = await calculateFare(db, fareRule, route.distanceMetres, input.loading?.helper, body.cityKey, vehicleTypeId);
    const expiry = Number(process.env.TRANSPORT_QUOTE_TTL_SECONDS || 300);
    const ttl = Number.isInteger(expiry) && expiry >= 30 && expiry <= 3600 ? expiry : 300;
    const expiresAt = new Date((Math.floor(Date.now() / 1000) + ttl) * 1000);
    const quote = {
      id: randomUUID(), cityKey: body.cityKey, vehicleTypeId,
      trip: { ...input, distanceMetres: route.distanceMetres, durationSeconds: route.durationSeconds, routeGeometry: route.geometry },
      fare, expiresAt,
    };
    const quoteToken = signJwt({ ...quote, type: "transport-fare-quote" }, fareQuoteKey(), ttl);
    return { ...quote, quoteToken };
  }));

  router.post("/bookings", routeHandler(async (db, req, session) => {
    const quoteId = text(req.body?.quoteId, 64, "fare quote");
    const userId = session.userId;
    const existing = await db.transportBooking.findFirst({ where: { quoteId, userId }, include: details });
    if (existing) return customerView(existing);
    try {
      const booking = await db.$transaction(async (tx) => {
        const encoded = req.body?.quoteToken;
        const signed = typeof encoded === "string" && encoded.length <= 16384 ? verifyJwt(encoded, fareQuoteKey()) : null;
        if (encoded != null && (signed?.type !== "transport-fare-quote" || signed.id !== quoteId)) {
          reject("Fare quote expired or is invalid. Calculate and review a new fare.", 409);
        }
        const quote = signed ?? await tx.transportFareQuote.findFirst({ where: { id: quoteId, userId } });
        if (!quote || new Date(quote.expiresAt) <= new Date()) reject("Fare quote expired. Calculate and review a new fare.", 409);
        const area = await activeServiceArea(tx, quote.cityKey);
        validateTrip(quote.trip.pickup, quote.trip.drop, area);
        const option = await optionFor(tx, quote.cityKey, quote.vehicleTypeId);
        if (quote.trip.loading && quote.trip.loading.weightKg > option.vehicleType.loadingCapacityKg ||
            quote.trip.passengers && quote.trip.passengers > option.vehicleType.passengerCapacity) {
          reject("Vehicle capacity changed. Review another fare quote.", 409);
        }
        const eligibleVehicles = await tx.transportVehicle.findMany({
          where: {
            vehicleTypeId: quote.vehicleTypeId,
            active: true,
            verification: "verified",
            // A vehicle is unavailable only while it has a current assignment.
            // Do not inspect the reservation relation here: released assignments
            // are historical records and must not make a driver unavailable forever.
            assignments: { none: { releasedAt: null } },
            vendor: {
              availabilityStatus: "available",
              transportVerification: "verified",
              mobileNumber: { not: null },
              city: { equals: quote.cityKey, mode: "insensitive" },
            },
          },
          include: { vendor: true, vehicleType: true },
        });
        const eligibleVehicle = eligibleVehicles.find((vehicle) => eligible(vehicle, { cityKey: quote.cityKey, vehicleTypeId: quote.vehicleTypeId, trip: quote.trip }));
        const automaticSettings = await settingsFor(tx, quote.cityKey, quote.vehicleTypeId);
        if (!eligibleVehicle && !automaticSettings?.enabled) reject("No eligible driver or vehicle is available for this city and vehicle type.", 409);
        const account = await tx.userAccount.findUniqueOrThrow({ where: { id: userId } });
        if (!/^\d{10}$/.test(String(account.contactNumber || ""))) reject("A valid 10-digit phone number is required.", 422);
        const customerName = text(req.body?.customerName ?? account.fullName ?? "Customer", 120, "customer name");
        if (customerName !== account.fullName) {
          await tx.userAccount.update({ where: { id: userId }, data: { fullName: customerName } });
        }
        if (signed) {
          await tx.transportFareQuote.create({ data: {
            id: quoteId, userId, cityKey: quote.cityKey, vehicleTypeId: quote.vehicleTypeId,
            trip: quote.trip, fare: quote.fare, expiresAt: new Date(quote.expiresAt),
          } });
        }
        return tx.transportBooking.create({ data: {
          userId, quoteId, cityKey: quote.cityKey, vehicleTypeId: quote.vehicleTypeId, trip: quote.trip, fare: quote.fare,
          customerName, customerMobile: account.contactNumber,
          walletAssessment: await bookingAssessment(tx, quote),
          history: { create: { toStatus: "requested", actor: `customer:${userId}`, event: "request" } },
        }, include: details });
      });
      await sendTransportBookingTelegramNotification(booking);
      offerNextDriver(db, booking.id).catch((error) => console.error(`[auto-assignment] failed for ${booking.id}:`, error.message));
      return customerView(booking);
    } catch (error) {
      if (error.code !== "P2002") throw error;
      const retry = await db.transportBooking.findFirst({ where: { quoteId, userId }, include: details });
      if (!retry) throw error;
      return customerView(retry);
    }
  }, customerToken));

  router.get("/bookings", routeHandler(async (db, req, session) => {
    const page = positive(Number(req.query.page ?? 1), "page");
    const bookings = await db.transportBooking.findMany({ where: { userId: session.userId },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: 25, skip: (page - 1) * 25, include: details });
    const vehicleTypes = await db.transportVehicleType.findMany({
      where: { id: { in: [...new Set(bookings.map((booking) => booking.vehicleTypeId))] } },
      select: { id: true, image: true, subcategory: { select: { image: true } } },
    });
    const byId = new Map(vehicleTypes.map((vehicleType) => [vehicleType.id, vehicleType]));
    return bookings.map((booking) => customerView(booking, byId.get(booking.vehicleTypeId)));
  }, customerToken));

  router.get("/bookings/:id", routeHandler(async (db, req, session) => {
    const booking = await bookingFor(db, req.params.id, session.userId);
    if (!booking) reject("Booking not found.", 404);
    const vehicleType = await db.transportVehicleType.findUnique({ where: { id: booking.vehicleTypeId }, select: { id: true, image: true, subcategory: { select: { image: true } } } });
    return customerView(booking, vehicleType);
  }, customerToken));

  router.post("/bookings/:id/cancel", routeHandler(async (db, req, session) => {
    const result = await db.$transaction(async (tx) => {
    const booking = await bookingFor(tx, req.params.id, session.userId);
    if (!booking) reject("Booking not found.", 404);
    if (!["requested", ...live].includes(booking.status)) reject("This ride can no longer be cancelled online.", 409);
    const reason = text(req.body?.reason, 300, "cancellation reason");
    await claimVersion(tx, booking, booking.version, { status: "cancelled" });
    await release(tx, booking, booking.assignments.find((item) => !item.releasedAt), reason, `customer:${session.userId}`);
    await tx.transportHistory.create({ data: {
      bookingId: booking.id, fromStatus: booking.status, toStatus: "cancelled",
      actor: `customer:${session.userId}`, event: "cancel", reason,
    } });
    return { booking: await bookingFor(tx, booking.id, session.userId), reason };
    });
    await sendTransportBookingTelegramNotification(result.booking, { status: "Booking Cancelled", reason: result.reason });
    return customerView(result.booking);
  }, customerToken));
  return router;
}

function adminRouter(requireAdminSession) {
  const router = Router();
  const handle = (action) => routeHandler(action, requireAdminSession);

  router.get("/dashboard", handle(async (db) => {
    const indiaOffset = 330 * 60 * 1000;
    const today = new Date(Date.now() + indiaOffset).setUTCHours(0, 0, 0, 0) - indiaOffset;
    const [groups, todayCount, cashPending, collected, available, completedValue] = await Promise.all([
      db.transportBooking.groupBy({ by: ["status"], _count: { _all: true } }),
      db.transportBooking.count({ where: { createdAt: { gte: new Date(today) } } }),
      db.transportBooking.count({ where: { status: "completed", cashCollectedAt: null } }),
      db.transportBooking.count({ where: { cashCollectedAt: { not: null } } }),
      db.vendor.findMany({ where: { availabilityStatus: "available", transportVerification: "verified",
        city: { not: null }, mobileNumber: { not: null },
        transportVehicles: { some: { active: true, verification: "verified" } } }, select: { id: true } }),
      db.$queryRaw`SELECT fare->>'currency' AS currency, SUM((fare->>'totalMinor')::numeric)::text AS "amountMinor"
        FROM "TransportBooking" WHERE status = 'completed' GROUP BY fare->>'currency'`,
    ]);
    const held = await db.transportReservation.count({ where: { vendorId: { in: available.map(({ id }) => id) } } });
    return { byStatus: Object.fromEntries(groups.map((group) => [group.status, group._count._all])),
      today: todayCount, cashPending, cashCollected: collected, completedValue, availableVendors: available.length - held };
  }));

  router.get("/bookings", handle(async (db, req) => {
    const { status, cityKey, payment, q, from, to, vehicleTypeId, vendorId } = req.query;
    const where = {};
    if (states.includes(status)) where.status = status;
    if (typeof cityKey === "string" && cityKey) where.cityKey = cityKey;
    if (vehicleTypeId) where.vehicleTypeId = positive(Number(vehicleTypeId), "vehicle type");
    if (vendorId) where.assignments = { some: { vendorId: positive(Number(vendorId), "vendor") } };
    if (payment === "pending") where.cashCollectedAt = null;
    if (payment === "collected") where.cashCollectedAt = { not: null };
    if (from || to) {
      function dateBoundary(value, end) {
        if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) reject("Enter a valid filter date.");
        const date = new Date(`${value}T${end ? "23:59:59.999" : "00:00:00.000"}+05:30`);
        if (Number.isNaN(date.getTime())) reject("Enter a valid filter date.");
        return date;
      }
      where.createdAt = { ...(from ? { gte: dateBoundary(from, false) } : {}), ...(to ? { lte: dateBoundary(to, true) } : {}) };
    }
    if (typeof q === "string" && q.trim()) {
      where.OR = ["id", "customerName", "customerMobile"].map((key) => ({
        [key]: { contains: q.trim().slice(0, 100), mode: "insensitive" },
      }));
    }
    const page = positive(Number(req.query.page ?? 1), "page");
    const pageSize = positive(Number(req.query.pageSize ?? 25), "page size");
    if (pageSize > 100) reject("Page size cannot exceed 100.");
    const [bookings, total] = await Promise.all([
      db.transportBooking.findMany({ where, orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        skip: (page - 1) * pageSize, take: pageSize, include: { assignments: { orderBy: { createdAt: "desc" }, take: 1 } } }),
      db.transportBooking.count({ where }),
    ]);
    return { bookings: bookings.map((booking) => ({ ...booking, trip: { ...booking.trip, vehicleName: displayVehicleName(booking.trip?.vehicleName) } })), total, page, pageSize };
  }));

  router.get("/bookings/:id", handle(async (db, req) => {
    const booking = await bookingFor(db, req.params.id);
    if (!booking) reject("Booking not found.", 404);
    return dispatchView(db, booking);
  }));

  router.get("/bookings/:id/candidates", handle(async (db, req) => {
    const booking = await bookingFor(db, req.params.id);
    if (!booking) reject("Booking not found.", 404);
    const [vehicles, reservations] = await Promise.all([
      db.transportVehicle.findMany({
        where: { vehicleTypeId: booking.vehicleTypeId, active: true, verification: "verified",
          vendor: { availabilityStatus: "available", transportVerification: "verified",
            city: { equals: booking.cityKey, mode: "insensitive" } } },
          include: { vendor: { include: { transportWallet: true } }, vehicleType: { include: { subcategory: { select: { label: true } } } } }, orderBy: { id: "asc" },
      }),
      db.transportReservation.findMany({ where: { bookingId: { not: booking.id } } }),
    ]);
    const hold = await db.transportWalletHold.findUnique({ where: { bookingId: booking.id } });
    const walletRule = requirement(booking);
    const heldVendors = new Set(reservations.map(({ vendorId }) => vendorId));
    const heldVehicles = new Set(reservations.map(({ vehicleId }) => vehicleId));
    return vehicles.filter((vehicle) => !heldVendors.has(vehicle.vendorId) && !heldVehicles.has(vehicle.id))
      .filter((vehicle) => eligible(vehicle, booking))
      .map(({ id, registrationNumber, vendor, vehicleType }) => {
        const wallet = vendor.transportWallet;
        const ownReserve = hold?.vendorId === vendor.id ? hold.feeMinor + hold.taxMinor : 0;
        const availableMinor = walletAvailable(wallet) + ownReserve;
        return { id, registrationNumber, vendorName: vendor.name, vendorId: vendor.id,
          vehicleTypeName: displayVehicleName(vehicleType.subcategory.label), availableMinor,
          mobile: vendor.mobileNumber, city: vendor.city, verification: vendor.transportVerification, availability: vendor.availabilityStatus,
          balanceMinor: wallet?.balanceMinor ?? 0, walletStatus: wallet ? (wallet.active ? "active" : "paused") : "unfunded",
          afterReservationMinor: availableMinor - walletRule.total,
          requiredMinor: walletRule.total, walletMinimumMinor: walletRule.minimum, walletEnforced: walletRule.enabled,
          walletEligible: !walletRule.minimum || Boolean(wallet?.active && availableMinor >= walletRule.minimum) };
      });
  }));

  router.post("/bookings/:id/actions", handle((db, req, admin) => db.$transaction(async (tx) => {
    const booking = await bookingFor(tx, req.params.id);
    if (!booking) reject("Booking not found.", 404);
    const { action, version, vehicleId, assignmentId, channel, reason } = req.body ?? {};
    const current = booking.assignments.find((item) => !item.releasedAt);
    const actor = admin.email || admin.sub;
    const changes = {};
    let note;
    const requireCurrent = () => {
      if (!current || current.id !== assignmentId) reject("This assignment is no longer current.", 409);
    };

    switch (action) {
      case "assign":
      case "reassign": {
        if (action === "assign" ? booking.status !== "requested" : !live.includes(booking.status)) {
          reject("A driver cannot be assigned in this status.", 409);
        }
        if (action === "reassign") requireCurrent();
        const vehicle = await reserveCandidate(tx, booking, vehicleId);
        if (vehicle.id === current?.vehicleId) reject("Select a different vehicle to reassign.");
        changes.status = "assigned";
        await claimVersion(tx, booking, version, changes);
        if (current) await release(tx, booking, current, "Reassigned", actor);
        const vendor = vehicle.vendor;
        const assigned = await tx.transportAssignment.create({ data: {
          bookingId: booking.id, vendorId: vendor.id, vehicleId: vehicle.id, vendorName: vendor.name,
          mobile: vendor.mobileNumber, whatsapp: vendor.whatsappNumber, registrationNumber: vehicle.registrationNumber,
          createdBy: actor, reservation: { create: { bookingId: booking.id, vendorId: vendor.id, vehicleId: vehicle.id } },
        } });
        await reserveWallet(tx, booking, vendor.id, assigned.id, actor);
        break;
      }
      case "confirm":
        requireCurrent();
        if (booking.status !== "assigned") reject("Only an assigned driver can be confirmed.", 409);
        if (!["whatsapp", "phone"].includes(channel)) reject("Select WhatsApp or phone confirmation.");
        changes.status = "confirmed";
        await claimVersion(tx, booking, version, changes);
        const currentContact = await tx.vendor.findUniqueOrThrow({ where: { id: current.vendorId },
          select: { name: true, mobileNumber: true, whatsappNumber: true } });
        if (!currentContact.mobileNumber) reject("Add a mobile number in Vendors before confirming this driver.", 409);
        await tx.transportAssignment.update({ where: { id: current.id }, data: {
          confirmedAt: new Date(), channel, vendorName: currentContact.name,
          mobile: currentContact.mobileNumber, whatsapp: currentContact.whatsappNumber,
        } });
        break;
      case "decline":
        requireCurrent();
        if (!live.includes(booking.status)) reject("This assignment can no longer be declined.", 409);
        note = text(reason, 300, "decline reason");
        changes.status = "requested";
        await claimVersion(tx, booking, version, changes);
        await release(tx, booking, current, note, actor);
        break;
      case "pickup":
        requireCurrent();
        if (booking.status !== "confirmed") reject("Confirm the driver before marking pickup.", 409);
        changes.status = "picked_up";
        await claimVersion(tx, booking, version, changes);
        break;
      case "complete":
        requireCurrent();
        if (booking.status !== "picked_up") reject("Mark pickup before completing the ride.", 409);
        changes.status = "completed";
        await claimVersion(tx, booking, version, changes);
        await release(tx, booking, current, "Trip completed", actor, true);
        break;
      case "cash":
        if (booking.status !== "completed" || booking.cashCollectedAt) reject("Cash can be confirmed once for a completed ride.", 409);
        await claimVersion(tx, booking, version, { cashCollectedAt: new Date(), cashCollectedBy: actor });
        break;
      case "cancel":
        if (["completed", "cancelled"].includes(booking.status)) reject("This ride cannot be cancelled.", 409);
        note = text(reason, 300, "cancellation reason");
        changes.status = "cancelled";
        await claimVersion(tx, booking, version, changes);
        await release(tx, booking, current, note, actor);
        break;
      default:
        reject("Select a valid booking action.");
    }
    await tx.transportHistory.create({ data: {
      bookingId: booking.id, fromStatus: booking.status, toStatus: changes.status ?? booking.status,
      actor, event: action, reason: note,
    } });
    return dispatchView(tx, await bookingFor(tx, booking.id));
  }, { isolationLevel: "Serializable" })));
  return router;
}

module.exports = { customerRouter, adminRouter, calculateFare, calculateRideFare };
