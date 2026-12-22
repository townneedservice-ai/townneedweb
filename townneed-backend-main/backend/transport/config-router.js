const { Router } = require("express");
const { isServiceBoundary, isInsideServiceBoundary } = require("./service-area");
const { validateConfig, DEFAULT_CONFIG } = require("./fee-tax");

class ConfigurationError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}

function integer(value, name, minimum = 0, maximum = 2147483647) {
  if (!Number.isInteger(value) || value < minimum || value > maximum) {
    throw new ConfigurationError(`${name} must be an integer between ${minimum} and ${maximum}.`);
  }
  return value;
}

function id(value) {
  return integer(Number(value), "ID", 1);
}

function flag(value, name) {
  if (typeof value !== "boolean") throw new ConfigurationError(`${name} must be true or false.`);
  return value;
}

function optionalText(value, name, max = 200) {
  if (value == null || value === "") return null;
  if (typeof value !== "string" || !value.trim() || value.length > max) {
    throw new ConfigurationError(`${name} must contain at most ${max} characters.`);
  }
  return value.trim();
}

function requiredText(value, name, max) {
  const text = optionalText(value, name, max);
  if (!text) throw new ConfigurationError(`${name} is required.`);
  return text;
}

function phone(value, name) {
  const text = requiredText(value, name, 20);
  if (!/^\+?[0-9]{8,15}$/.test(text)) throw new ConfigurationError(`${name} is invalid.`);
  return text;
}

function capacity(value, name) {
  return value == null ? null : integer(value, name, 1);
}

function documents(value) {
  if (value == null) return undefined;
  if (typeof value !== "object" || Array.isArray(value) || JSON.stringify(value).length > 4096) {
    throw new ConfigurationError("Document metadata must be an object of at most 4096 characters.");
  }
  return value;
}

function verification(value) {
  if (!["pending", "verified", "rejected"].includes(value)) {
    throw new ConfigurationError("Select a valid verification status.");
  }
  return value;
}

function registration(value) {
  const number = requiredText(value, "Registration number", 24).toUpperCase().replace(/[\s-]+/g, "");
  if (!/^[A-Z]{2}\d{1,2}[A-Z]{0,3}\d{4}$/.test(number)) throw new ConfigurationError("Enter a valid vehicle number, for example MP09AB1234.");
  return number;
}

function coordinate(value, name, minimum, maximum) {
  const number = Number(value);
  if (!Number.isFinite(number) || number < minimum || number > maximum) {
    throw new ConfigurationError(`${name} must be between ${minimum} and ${maximum}.`);
  }
  return number;
}

function assignmentStrategy(value) {
  if (!["nearest", "round_robin", "least_assigned", "first_available", "manual"].includes(value)) {
    throw new ConfigurationError("Select a valid assignment strategy.");
  }
  return value;
}

function assignmentSettings(body, current = {}) {
  const primaryRadiusKm = Number(body.primaryRadiusKm ?? current.primaryRadiusKm ?? 3);
  const extendedRadiusKm = Number(body.extendedRadiusKm ?? current.extendedRadiusKm ?? 5);
  if (!Number.isFinite(primaryRadiusKm) || primaryRadiusKm <= 0 || primaryRadiusKm > 100) {
    throw new ConfigurationError("Primary search radius must be between 0 and 100 km.");
  }
  if (!Number.isFinite(extendedRadiusKm) || extendedRadiusKm < primaryRadiusKm || extendedRadiusKm > 200) {
    throw new ConfigurationError("Extended search radius must be at least the primary radius and at most 200 km.");
  }
  const values = {
    enabled: flag(body.enabled ?? current.enabled ?? false, "Auto assignment"),
    strategy: assignmentStrategy(body.strategy ?? current.strategy ?? "nearest"),
    primaryRadiusKm, extendedRadiusKm,
    maxAttempts: integer(body.maxAttempts ?? current.maxAttempts ?? 5, "Maximum attempts", 1, 20),
    reminderMinutes: integer(body.reminderMinutes ?? current.reminderMinutes ?? 5, "Reminder time", 1, 1440),
    responseTimeoutMinutes: integer(body.responseTimeoutMinutes ?? current.responseTimeoutMinutes ?? 10, "Response timeout", 1, 1440),
    maxBookingWaitMinutes: integer(body.maxBookingWaitMinutes ?? current.maxBookingWaitMinutes ?? 30, "Maximum booking wait", 1, 2880),
    expandRadius: flag(body.expandRadius ?? current.expandRadius ?? true, "Radius expansion"),
    walletValidation: flag(body.walletValidation ?? current.walletValidation ?? true, "Wallet validation"),
    telegramNotification: flag(body.telegramNotification ?? current.telegramNotification ?? true, "Telegram notification"),
    telegramAdminNotification: flag(body.telegramAdminNotification ?? current.telegramAdminNotification ?? true, "Admin Telegram notification"),
    manualOverride: flag(body.manualOverride ?? current.manualOverride ?? true, "Manual override"),
    automaticReassignment: flag(body.automaticReassignment ?? current.automaticReassignment ?? true, "Automatic reassignment"),
    automaticCancellation: flag(body.automaticCancellation ?? current.automaticCancellation ?? false, "Automatic cancellation"),
  };
  if (values.reminderMinutes >= values.responseTimeoutMinutes) {
    throw new ConfigurationError("Reminder time must be before the response timeout.");
  }
  if (values.responseTimeoutMinutes > values.maxBookingWaitMinutes) {
    throw new ConfigurationError("Response timeout cannot exceed the maximum booking wait.");
  }
  return values;
}

function fareValues(body) {
  const charges = body.otherCharges ?? [];
  if (!Array.isArray(charges) || charges.length > 10) {
    throw new ConfigurationError("Enter up to 10 other charges.");
  }
  const currency = body.currency ?? "INR";
  if (typeof currency !== "string" || !/^[A-Z]{3}$/.test(currency)) {
    throw new ConfigurationError("Use a three-letter currency code.");
  }
  return {
    startingMinor: integer(body.startingMinor, "Starting fare"),
    perKmMinor: integer(body.perKmMinor, "Per-kilometre fare"),
    minimumMinor: integer(body.minimumMinor, "Minimum fare"),
    helperMinor: integer(body.helperMinor ?? 0, "Helper charge"),
    otherCharges: charges.map((charge) => ({
      label: requiredText(charge?.label, "Charge label", 80),
      amountMinor: integer(charge?.amountMinor, "Extra charge"),
    })),
    currency,
    active: flag(body.active, "Fare enabled"),
  };
}

function createTransportConfigRouter(requireAdminSession) {
  const router = Router();

  function handle(action) {
    return async (req, res, next) => {
      try {
        if (!await requireAdminSession(req, res)) return;
        if (req.method !== "GET" && (!req.body || typeof req.body !== "object" || Array.isArray(req.body))) {
          throw new ConfigurationError("Send a JSON configuration object.");
        }
        const data = await action(req.app.locals.prisma, req);
        res.json({ data });
      } catch (error) {
        if (error instanceof ConfigurationError) return res.status(error.status).json({ error: error.message });
        if (error.code === "P2025") return res.status(404).json({ error: "Configuration record not found." });
        if (error.code === "P2002" || error.code === "P2003") {
          return res.status(409).json({ error: "Configuration conflicts with an existing record or reference." });
        }
        next(error);
      }
    };
  }

  router.get("/configuration", handle(async (db) => {
    const [cities, categories, vehicleTypes, serviceAreas, feeTaxConfigs] = await Promise.all([
      db.city.findMany({ orderBy: { name: "asc" } }),
      db.category.findMany({
        select: { id: true, label: true, image: true, parentId: true, bookingType: true },
        orderBy: { label: "asc" },
      }),
      db.transportVehicleType.findMany({ orderBy: [{ displayOrder: "asc" }, { id: "asc" }] }),
      db.transportServiceArea.findMany({ include: { options: { include: { fareRule: true } } } }),
      db.transportFeeTaxConfig.findMany({ orderBy: { scope: "asc" } }),
    ]);
    return { cities, categories, vehicleTypes, serviceAreas, feeTaxConfigs };
  }));

  router.get("/city-availability", handle(async (db) => {
    const [cities, areas, vehicleTypes, drivers] = await Promise.all([
      db.city.findMany({ orderBy: { name: "asc" } }),
      db.transportServiceArea.findMany({ include: { options: true } }),
      db.transportVehicleType.findMany({ where: { active: true }, select: { id: true } }),
      db.vendor.findMany({
        where: { transportVerification: "verified", availabilityStatus: "available" },
        select: { city: true, transportVehicles: { where: { active: true, verification: "verified" }, select: { vehicleTypeId: true } } },
      }),
    ]);
    const rows = cities.map((city) => {
      const area = areas.find((item) => item.cityKey === city.key);
      const cityDrivers = drivers.filter((driver) => driver.city?.toLowerCase() === city.name.toLowerCase());
      const configuredVehicles = area?.options.filter((option) => option.active && vehicleTypes.some((type) => type.id === option.vehicleTypeId)).length || 0;
      const availableDrivers = cityDrivers.filter((driver) => driver.transportVehicles.length > 0).length;
      const activeVehicles = cityDrivers.reduce((total, driver) => total + driver.transportVehicles.length, 0);
      return { key: city.key, name: city.name, enabled: Boolean(area?.active), configuredVehicles, availableDrivers,
        activeVehicles, serviceArea: Boolean(area?.boundary), lastUpdated: null };
    });
    return { rows, totals: { cities: rows.length, enabled: rows.filter((row) => row.enabled).length,
      disabled: rows.filter((row) => !row.enabled).length, activeVehicles: rows.reduce((sum, row) => sum + row.activeVehicles, 0),
      activeDrivers: rows.reduce((sum, row) => sum + row.availableDrivers, 0) } };
  }));

  router.get("/auto-assignment/:cityKey", handle(async (db, { params }) => {
    const cityKey = decodeURIComponent(params.cityKey || "").trim().toLowerCase();
    const city = await db.city.findUnique({ where: { key: cityKey }, select: { key: true, name: true } });
    if (!city) throw new ConfigurationError("City not found.", 404);
    const settings = await db.transportAutoAssignmentSetting.findMany({
      where: { cityKey }, orderBy: { vehicleTypeId: "asc" },
      include: { vehicleType: { include: { subcategory: { select: { label: true } } } } },
    });
    return { city, settings };
  }));

  router.put("/auto-assignment/:cityKey", handle(async (db, { params, body }) => {
    const cityKey = decodeURIComponent(params.cityKey || "").trim().toLowerCase();
    const city = await db.city.findUnique({ where: { key: cityKey }, select: { key: true } });
    if (!city) throw new ConfigurationError("City not found.", 404);
    const vehicleTypeId = body.vehicleTypeId == null || body.vehicleTypeId === ""
      ? null : id(body.vehicleTypeId);
    if (vehicleTypeId) {
      const vehicleType = await db.transportVehicleType.findUnique({ where: { id: vehicleTypeId }, select: { id: true } });
      if (!vehicleType) throw new ConfigurationError("Vehicle type not found.", 404);
    }
    const existing = await db.transportAutoAssignmentSetting.findFirst({ where: { cityKey, vehicleTypeId } });
    const values = { ...assignmentSettings(body, existing || {}), updatedBy: "admin" };
    return existing
      ? db.transportAutoAssignmentSetting.update({ where: { id: existing.id }, data: values })
      : db.transportAutoAssignmentSetting.create({ data: { cityKey, vehicleTypeId, ...values } });
  }));

  router.patch("/city-availability/:cityKey", handle(async (db, { params, body }) => {
    const cityKey = decodeURIComponent(params.cityKey || "").trim().toLowerCase();
    if (!cityKey || typeof body?.enabled !== "boolean") throw new ConfigurationError("Choose a valid transport status.");
    const city = await db.city.findUnique({ where: { key: cityKey } });
    if (!city) throw new ConfigurationError("City not found.", 404);
    const area = await db.transportServiceArea.findUnique({ where: { cityKey } });
    if (!area && body.enabled) throw new ConfigurationError("Configure the transport service area before enabling this city.", 409);
    if (!area) return { key: cityKey, enabled: false };
    const updated = await db.transportServiceArea.update({ where: { cityKey }, data: { active: body.enabled } });
    return { key: cityKey, enabled: updated.active };
  }));

  router.put("/fee-tax/:scope", handle(async (db, { params, body }) => {
    const scope = decodeURIComponent(params.scope);
    if (!/^(global|city:[^:]+|vehicle:[0-9]+|city:[^:]+:vehicle:[0-9]+)$/.test(scope)) throw new ConfigurationError("Invalid fee and tax scope.");
    const config = validateConfig(body);
    const cityMatch = scope.match(/^city:([^:]+)/);
    const vehicleMatch = scope.match(/vehicle:([0-9]+)$/);
    return db.transportFeeTaxConfig.upsert({
      where: { scope },
      create: { scope, cityKey: cityMatch?.[1] || null, vehicleTypeId: vehicleMatch ? Number(vehicleMatch[1]) : null, config },
      update: { config, cityKey: cityMatch?.[1] || null, vehicleTypeId: vehicleMatch ? Number(vehicleMatch[1]) : null },
    });
  }));

  router.put("/categories/:id/booking-type", handle(async (db, { params, body }) => {
    if (!["service", "transport"].includes(body.bookingType)) {
      throw new ConfigurationError("Select a valid booking type.");
    }
    return db.category.update({
      where: { id: id(params.id) },
      data: { bookingType: body.bookingType },
    });
  }));

  router.put("/vehicle-types/:subcategoryId", handle(async (db, { params, body }) => {
    const subcategoryId = id(params.subcategoryId);
    const category = await db.category.findUnique({
      where: { id: subcategoryId },
      include: { parent: { select: { bookingType: true } } },
    });
    if (!category?.parent ||
        (category.bookingType !== "transport" && category.parent.bookingType !== "transport")) {
      throw new ConfigurationError("Select a subcategory in the transport catalog.");
    }
    const requiresGoods = flag(body.requiresGoods, "Loading details required");
    const displayOrder = integer(body.displayOrder ?? 0, "Display order", 0);
    const loadingCapacityKg = capacity(body.loadingCapacityKg, "Loading capacity");
    const passengerCapacity = capacity(body.passengerCapacity, "Passenger capacity");
    if (requiresGoods ? !loadingCapacityKg : !passengerCapacity) {
      throw new ConfigurationError(requiresGoods ? "Enter a loading capacity." : "Enter a passenger capacity.");
    }
    const values = {
      description: optionalText(body.description, "Description", 400),
      displayOrder,
      image: optionalText(body.image, "Image", 1000),
      passengerCapacity,
      loadingCapacityKg,
      requiresGoods,
      active: flag(body.active, "Vehicle type enabled"),
    };
    return db.transportVehicleType.upsert({
      where: { subcategoryId },
      create: { subcategoryId, ...values },
      update: values,
    });
  }));

  router.put("/service-areas/:cityKey", handle((db, { params, body }) => {
    if (!isServiceBoundary(body.boundary)) {
      throw new ConfigurationError("Enter one closed, non-intersecting GeoJSON polygon in longitude/latitude order.");
    }
    const { cityKey } = params;
    const values = { boundary: body.boundary, active: flag(body.active, "Service area enabled") };
    return db.transportServiceArea.upsert({
      where: { cityKey },
      create: { cityKey, ...values },
      update: values,
    });
  }));

  router.put("/service-areas/:cityKey/vehicles/:vehicleTypeId", handle((db, { params, body }) => {
    const key = { cityKey: params.cityKey, vehicleTypeId: id(params.vehicleTypeId) };
    const values = { active: flag(body.active, "City vehicle enabled") };
    return db.transportCityVehicle.upsert({
      where: { cityKey_vehicleTypeId: key },
      create: { ...key, ...values },
      update: values,
    });
  }));

  router.put("/service-areas/:cityKey/vehicles/:vehicleTypeId/fare", handle((db, { params, body }) => {
    const key = { cityKey: params.cityKey, vehicleTypeId: id(params.vehicleTypeId) };
    return db.transportVehicleType.findUnique({ where: { id: key.vehicleTypeId }, select: { requiresGoods: true } }).then((vehicleType) => {
      if (!vehicleType) throw new ConfigurationError("Vehicle type not found.", 404);
      const values = fareValues(body);
      if (!vehicleType.requiresGoods && values.helperMinor !== 0) {
        throw new ConfigurationError("Helper charge is only available for Loading Auto.");
      }
      return db.transportFareRule.upsert({
      where: { cityKey_vehicleTypeId: key },
      create: { ...key, ...values },
      update: values,
      });
    });
  }));

  router.get("/vendors", handle(async (db) => db.vendor.findMany({
    where: { transportVehicles: { some: {} } },
    select: { id: true, name: true, city: true, mobileNumber: true, availabilityStatus: true, transportVerification: true,
      baseLocationAddress: true, baseLatitude: true, baseLongitude: true, basePlaceId: true, baseLocationConfirmed: true,
      baseLocationUpdatedAt: true, automaticRideNotifications: true, transportNotificationMethod: true, telegramConnection: { select: { status: true, connectedAt: true, disconnectedAt: true } },
      transportLicence: true, transportWallet: { select: { balanceMinor: true, reservedMinor: true, active: true } },
      transportVehicles: { include: { vehicleType: { include: { subcategory: true } } } } },
    orderBy: { name: "asc" },
  })));

  router.put("/vendors/:id/base-location", handle(async (db, { params, body }) => {
    const vendorId = id(params.id);
    const vendor = await db.vendor.findUnique({ where: { id: vendorId }, select: { id: true, city: true } });
    if (!vendor) throw new ConfigurationError("Transport driver not found.", 404);
    const confirmed = flag(body.confirmed, "Location confirmed");
    if (!confirmed) {
      return db.vendor.update({ where: { id: vendorId }, data: {
        baseLocationAddress: null, baseLatitude: null, baseLongitude: null, basePlaceId: null,
        baseLocationConfirmed: false, baseLocationUpdatedAt: new Date(),
      } });
    }
    const address = requiredText(body.address, "Base location address", 500);
    const latitude = coordinate(body.latitude, "Latitude", -90, 90);
    const longitude = coordinate(body.longitude, "Longitude", -180, 180);
    const city = await db.city.findFirst({ where: { name: { equals: vendor.city || "", mode: "insensitive" } }, select: { key: true } });
    const area = city && await db.transportServiceArea.findUnique({ where: { cityKey: city.key }, select: { active: true, boundary: true } });
    if (!area?.active || !isServiceBoundary(area.boundary) || !isInsideServiceBoundary([longitude, latitude], area.boundary)) {
      throw new ConfigurationError("Base location must be inside the driver's active transport service area.", 422);
    }
    return db.vendor.update({ where: { id: vendorId }, data: {
      baseLocationAddress: address, baseLatitude: latitude, baseLongitude: longitude,
      basePlaceId: optionalText(body.placeId, "Google Place ID", 300), baseLocationConfirmed: true,
      baseLocationUpdatedAt: new Date(),
    } });
  }));

  router.patch("/vendors/:id/automatic-notifications", handle(async (db, { params, body }) => {
    const vendorId = id(params.id);
    const method = body.method ?? (body.enabled ? "telegram" : "whatsapp");
    if (!["telegram", "whatsapp", "both"].includes(method)) throw new ConfigurationError("Select a valid notification method.");
    return db.vendor.update({ where: { id: vendorId }, data: { transportNotificationMethod: method, automaticRideNotifications: method !== "whatsapp" }, select: { id: true, automaticRideNotifications: true, transportNotificationMethod: true } });
  }));

  router.put("/vendors/:id/verification", handle((db, { params, body }) => db.vendor.update({
    where: { id: id(params.id) },
    data: { transportVerification: verification(body.verification), transportLicence: documents(body.licence) },
    select: { id: true, transportVerification: true },
  })));

  router.post("/vendors/:id/vehicles", handle(async (db, { params, body }) => {
    const vendorId = id(params.id);
    const vehicle = await db.transportVehicle.create({
      data: {
        vendorId,
        vehicleTypeId: integer(body.vehicleTypeId, "Vehicle type", 1),
        registrationNumber: registration(body.registrationNumber),
        image: optionalText(body.image, "Vehicle image", 1000),
        passengerCapacity: capacity(body.passengerCapacity, "Passenger capacity"),
        loadingCapacityKg: capacity(body.loadingCapacityKg, "Loading capacity"),
        documents: documents(body.documents),
      },
      select: { id: true, registrationNumber: true, vendorId: true },
    });
    await db.transportWallet.upsert({ where: { vendorId }, create: { vendorId }, update: {} });
    return vehicle;
  }));

  router.patch("/vehicles/:id", handle(async (db, { params, body }) => {
    const values = {};
    if (body.vehicleTypeId !== undefined) values.vehicleTypeId = integer(body.vehicleTypeId, "Vehicle type", 1);
    if (body.registrationNumber !== undefined) values.registrationNumber = registration(body.registrationNumber);
    if (body.passengerCapacity !== undefined) values.passengerCapacity = capacity(body.passengerCapacity, "Passenger capacity");
    if (body.loadingCapacityKg !== undefined) values.loadingCapacityKg = capacity(body.loadingCapacityKg, "Loading capacity");
    if (body.verification !== undefined) values.verification = verification(body.verification);
    if (body.active !== undefined) values.active = flag(body.active, "Vehicle active");
    if (values.active === true && (values.verification || (await db.transportVehicle.findUnique({ where: { id: id(params.id) }, select: { verification: true } }))?.verification) !== "verified") {
      throw new ConfigurationError("Only verified vehicles can be activated.");
    }
    return db.transportVehicle.update({ where: { id: id(params.id) }, data: values });
  }));

  router.delete("/vendors/:vendorId/vehicles/:vehicleId", handle(async (db, { params }) => {
    const vendorId = id(params.vendorId);
    const vehicleId = id(params.vehicleId);
    const vehicle = await db.transportVehicle.findFirst({ where: { id: vehicleId, vendorId }, select: { id: true } });
    if (!vehicle) throw new ConfigurationError("Transport vehicle not found.", 404);
    const assignments = await db.transportAssignment.count({ where: { vehicleId } });
    if (assignments > 0) throw new ConfigurationError("This vehicle cannot be deleted because it has booking assignments.", 409);
    await db.transportVehicle.delete({ where: { id: vehicleId } });
    const remaining = await db.transportVehicle.count({ where: { vendorId } });
    if (remaining === 0) {
      const bookings = await db.booking.count({ where: { vendorId: String(vendorId) } });
      if (bookings === 0) await db.vendor.delete({ where: { id: vendorId } });
    }
    return { deleted: true };
  }));

  router.patch("/vehicles/:id/verification", handle((db, { params, body }) => {
    const status = verification(body.verification);
    const active = flag(body.active, "Vehicle active");
    if (active && status !== "verified") throw new ConfigurationError("Only verified vehicles can be activated.");
    return db.transportVehicle.update({
      where: { id: id(params.id) },
      data: { verification: status, active },
      select: { id: true, verification: true, active: true },
    });
  }));

  return router;
}

module.exports = { createTransportConfigRouter };
