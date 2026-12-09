const { Router } = require("express");
const { createHmac, randomInt, randomUUID, timingSafeEqual } = require("node:crypto");
const { getAuthSession, signJwt, verifyJwt } = require("../auth");
const { activeServiceArea, validateTrip } = require("./location-router");
const { TransportRequestError } = require("./openrouteservice");

const live = ["assigned", "confirmed"];
const states = ["requested", "assigned", "confirmed", "picked_up", "completed", "cancelled"];
const moneyLimit = 2147483647;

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
  if (!value || value.length < 32) reject("Transport phone verification is temporarily unavailable.", 503);
  return value;
}

function codeHash(userId, code, key) {
  return createHmac("sha256", key).update(`transport-code:${userId}:${code}`).digest("hex");
}

function fareQuoteKey() {
  return createHmac("sha256", secret()).update("transport-fare-quote").digest("hex");
}

function customerToken(req) {
  const session = verifyJwt(req.get("x-townneed-transport-session"), secret());
  const account = getAuthSession(req);
  if (session?.type !== "transport-customer" || !Number.isInteger(session.userId) || session.userId !== account?.userId) {
    reject("Verify your phone number to continue.", 401);
  }
  return session;
}

async function existingAccount(db, req) {
  const userId = getAuthSession(req)?.userId;
  if (!Number.isInteger(userId)) reject("Sign in with your TownNeed phone number first.", 401);
  const account = await db.userAccount.findUnique({ where: { id: userId } });
  if (!account) reject("Account not found.", 404);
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

function calculateFare(rule, metres, helper) {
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

function cityOptions(db, cityKey) {
  return db.transportCityVehicle.findMany({
    where: {
      cityKey, active: true, fareRule: { active: true },
      vehicleType: { active: true, subcategory: {
        OR: [{ bookingType: "transport" }, { parent: { bookingType: "transport" } }],
      } },
    },
    include: { vehicleType: { include: { subcategory: true } }, fareRule: true },
    orderBy: { vehicleTypeId: "asc" },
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
    pickupAddress: text(body.pickupAddress ?? "", 300, "pickup address", false),
    dropAddress: text(body.dropAddress ?? "", 300, "drop address", false),
    pickupLandmark: text(body.pickupLandmark ?? "", 200, "pickup landmark", false),
    dropLandmark: text(body.dropLandmark ?? "", 200, "drop landmark", false),
    instructions: text(body.instructions ?? "", 400, "instructions", false),
    vehicleName: type.subcategory.label,
  };
}

const details = { assignments: { orderBy: { createdAt: "desc" } }, history: { orderBy: { id: "asc" } } };

function customerView(booking) {
  const { assignments, history, ...record } = booking;
  const confirmed = ["confirmed", "picked_up", "completed"].includes(record.status)
    ? assignments.find((item) => item.confirmedAt && (!item.releasedAt || record.status === "completed"))
    : null;
  return { id: record.id, cityKey: record.cityKey, trip: record.trip, fare: record.fare, status: record.status,
    cashCollectedAt: record.cashCollectedAt, createdAt: record.createdAt,
    history: history.map(({ toStatus, event, createdAt, reason }) => ({
      toStatus, event, createdAt, reason: event === "cancel" ? reason : null,
    })),
    driver: confirmed ? { name: confirmed.vendorName, mobile: confirmed.mobile, registrationNumber: confirmed.registrationNumber } : null };
}

function bookingFor(db, id, userId) {
  return db.transportBooking.findFirst({ where: { id, ...(userId ? { userId } : {}) }, include: details });
}

async function dispatchView(db, booking) {
  const open = booking.assignments.find((assignment) => !assignment.releasedAt);
  const vendor = open ? await db.vendor.findUnique({ where: { id: open.vendorId }, select: { whatsappNumber: true } }) : null;
  return { ...booking, shareWhatsApp: vendor?.whatsappNumber ?? null };
}

async function claimVersion(tx, booking, version, changes) {
  if (version !== booking.version) reject("Booking changed. Refresh and try again.", 409);
  const result = await tx.transportBooking.updateMany({
    where: { id: booking.id, version }, data: { ...changes, version: { increment: 1 } },
  });
  if (!result.count) reject("Booking changed. Refresh and try again.", 409);
}

async function reserveCandidate(tx, booking, vehicleId) {
  const vehicle = await tx.transportVehicle.findUnique({ where: { id: positive(vehicleId, "vehicle") }, include: { vendor: true } });
  if (!vehicle || !eligible(vehicle, booking)) reject("This vendor or vehicle is ineligible.", 409);
  return vehicle;
}

function eligible(vehicle, booking) {
  const vendor = vehicle.vendor;
  const city = vendor.city?.trim().toLowerCase();
  return Boolean(vehicle.active && vehicle.verification === "verified" &&
    vendor.transportVerification === "verified" && vendor.availabilityStatus === "available" &&
    Boolean(vendor.mobileNumber) &&
    city === booking.cityKey && vehicle.vehicleTypeId === booking.vehicleTypeId &&
    (!booking.trip.loading || vehicle.loadingCapacityKg >= booking.trip.loading.weightKg) &&
    (!booking.trip.passengers || vehicle.passengerCapacity >= booking.trip.passengers));
}

async function release(tx, current, reason) {
  if (!current) return;
  await tx.transportAssignment.update({ where: { id: current.id }, data: { releasedAt: new Date(), releaseReason: reason } });
  await tx.transportReservation.deleteMany({ where: { assignmentId: current.id } });
}

function customerRouter(getRoadRoute) {
  const router = Router();
  router.post("/verification", routeHandler(async (db, req) => {
    const account = await existingAccount(db, req);
    const key = secret();
    const code = req.body?.code;
    if (typeof code !== "string" || !/^\d{6}$/.test(code)) reject("Enter the six-digit verification code.");
    const verified = await db.$transaction(async (tx) => {
      const challenge = await tx.transportVerificationCode.findUnique({ where: { userId: account.id } });
      if (!challenge || challenge.expiresAt <= new Date() || challenge.attempts >= 5) return false;
      const where = { userId: account.id, hash: challenge.hash, expiresAt: { gt: new Date() } };
      const attempt = await tx.transportVerificationCode.updateMany({
        where: { ...where, attempts: { lt: 5 } }, data: { attempts: { increment: 1 } },
      });
      if (!attempt.count || !timingSafeEqual(Buffer.from(challenge.hash), Buffer.from(codeHash(account.id, code, key)))) {
        return false;
      }
      return (await tx.transportVerificationCode.deleteMany({ where })).count === 1;
    });
    if (!verified) reject("Code is incorrect, expired, or no longer usable.", 401);
    return { token: signJwt({ type: "transport-customer", userId: account.id }, key, 8 * 3600) };
  }));

  router.post("/vehicle-estimates", routeHandler(async (db, req) => {
    const { cityKey, pickup, drop } = req.body ?? {};
    const area = await activeServiceArea(db, cityKey);
    validateTrip(pickup, drop, area);
    const options = await cityOptions(db, cityKey);
    if (!options.length) return [];
    const route = await getRoadRoute(req, pickup, drop);
    return options.map(({ vehicleType, fareRule }) => ({
      preview: calculateFare(fareRule, route.distanceMetres, false),
      id: vehicleType.id, name: vehicleType.subcategory.label, subcategoryId: vehicleType.subcategoryId, description: vehicleType.description,
      image: vehicleType.image || vehicleType.subcategory.image, passengerCapacity: vehicleType.passengerCapacity,
      loadingCapacityKg: vehicleType.loadingCapacityKg, requiresGoods: vehicleType.requiresGoods,
    }));
  }));

  router.post("/fare-estimate", routeHandler(async (db, req) => {
    const body = req.body ?? {};
    const area = await activeServiceArea(db, body.cityKey);
    validateTrip(body.pickup, body.drop, area);
    const vehicleTypeId = positive(body.vehicleTypeId, "vehicle type");
    const { vehicleType, fareRule } = await optionFor(db, body.cityKey, vehicleTypeId);
    const input = tripInput(body, vehicleType);
    const route = await getRoadRoute(req, input.pickup, input.drop);
    const fare = calculateFare(fareRule, route.distanceMetres, input.loading?.helper);
    const expiry = Number(process.env.TRANSPORT_QUOTE_TTL_SECONDS || 300);
    const ttl = Number.isInteger(expiry) && expiry >= 30 && expiry <= 3600 ? expiry : 300;
    const expiresAt = new Date((Math.floor(Date.now() / 1000) + ttl) * 1000);
    const quote = {
      id: randomUUID(), cityKey: body.cityKey, vehicleTypeId,
      trip: { ...input, distanceMetres: route.distanceMetres, durationSeconds: route.durationSeconds },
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
        const account = await tx.userAccount.findUniqueOrThrow({ where: { id: userId } });
        if (signed) {
          await tx.transportFareQuote.create({ data: {
            id: quoteId, userId, cityKey: quote.cityKey, vehicleTypeId: quote.vehicleTypeId,
            trip: quote.trip, fare: quote.fare, expiresAt: new Date(quote.expiresAt),
          } });
        }
        return tx.transportBooking.create({ data: {
          userId, quoteId, cityKey: quote.cityKey, vehicleTypeId: quote.vehicleTypeId, trip: quote.trip, fare: quote.fare,
          customerName: account.fullName, customerMobile: account.contactNumber,
          history: { create: { toStatus: "requested", actor: `customer:${userId}`, event: "request" } },
        }, include: details });
      });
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
    return bookings.map(customerView);
  }, customerToken));

  router.get("/bookings/:id", routeHandler(async (db, req, session) => {
    const booking = await bookingFor(db, req.params.id, session.userId);
    if (!booking) reject("Booking not found.", 404);
    return customerView(booking);
  }, customerToken));

  router.post("/bookings/:id/cancel", routeHandler((db, req, session) => db.$transaction(async (tx) => {
    const booking = await bookingFor(tx, req.params.id, session.userId);
    if (!booking) reject("Booking not found.", 404);
    if (!["requested", ...live].includes(booking.status)) reject("This ride can no longer be cancelled online.", 409);
    const reason = text(req.body?.reason, 300, "cancellation reason");
    await claimVersion(tx, booking, booking.version, { status: "cancelled" });
    await release(tx, booking.assignments.find((item) => !item.releasedAt), reason);
    await tx.transportHistory.create({ data: {
      bookingId: booking.id, fromStatus: booking.status, toStatus: "cancelled",
      actor: `customer:${session.userId}`, event: "cancel", reason,
    } });
    return customerView(await bookingFor(tx, booking.id, session.userId));
  }), customerToken));
  return router;
}

function adminRouter(requireAdminSession) {
  const router = Router();
  const handle = (action) => routeHandler(action, requireAdminSession);

  router.post("/verification-codes", handle(async (db, req) => {
    const key = secret();
    const contactNumber = text(req.body?.contactNumber, 15, "customer phone number");
    if (!/^\d{8,15}$/.test(contactNumber)) reject("Enter a valid customer phone number.");
    const account = await db.userAccount.findUnique({ where: { contactNumber } });
    if (!account) reject("Ask the customer to sign in to TownNeed first.", 404);
    const code = String(randomInt(0, 1000000)).padStart(6, "0");
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000);
    const data = { hash: codeHash(account.id, code, key), attempts: 0, expiresAt };
    await db.transportVerificationCode.upsert({ where: { userId: account.id }, create: { userId: account.id, ...data }, update: data });
    return { code, expiresAt };
  }));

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
    const [bookings, total] = await Promise.all([
      db.transportBooking.findMany({ where, orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        skip: (page - 1) * 25, take: 25, include: { assignments: { orderBy: { createdAt: "desc" }, take: 1 } } }),
      db.transportBooking.count({ where }),
    ]);
    return { bookings, total, page };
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
        include: { vendor: true }, orderBy: { id: "asc" },
      }),
      db.transportReservation.findMany({ where: { bookingId: { not: booking.id } } }),
    ]);
    const heldVendors = new Set(reservations.map(({ vendorId }) => vendorId));
    const heldVehicles = new Set(reservations.map(({ vehicleId }) => vehicleId));
    return vehicles.filter((vehicle) => eligible(vehicle, booking) && !heldVendors.has(vehicle.vendorId) && !heldVehicles.has(vehicle.id))
      .map(({ id, registrationNumber, vendor }) => ({ id, registrationNumber, vendorName: vendor.name }));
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
        if (current) await release(tx, current, "Reassigned");
        const vendor = vehicle.vendor;
        await tx.transportAssignment.create({ data: {
          bookingId: booking.id, vendorId: vendor.id, vehicleId: vehicle.id, vendorName: vendor.name,
          mobile: vendor.mobileNumber, whatsapp: vendor.whatsappNumber, registrationNumber: vehicle.registrationNumber,
          createdBy: actor, reservation: { create: { bookingId: booking.id, vendorId: vendor.id, vehicleId: vehicle.id } },
        } });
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
        await release(tx, current, note);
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
        await release(tx, current, "Trip completed");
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
        await release(tx, current, note);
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

module.exports = { customerRouter, adminRouter, calculateFare };
