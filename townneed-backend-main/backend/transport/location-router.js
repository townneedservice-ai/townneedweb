const { Router } = require("express");
const { isCoordinate, isInsideServiceBoundary } = require("./service-area");
const { createOpenRouteService, TransportRequestError } = require("./openrouteservice");
const { createGoogleMapsProvider } = require("./googlemaps");

function boundedCache(maxEntries, ttlMs) {
  const entries = new Map();
  return {
    get(key) {
      const entry = entries.get(key);
      if (entry && entry.expiresAt > Date.now()) return entry.value;
      entries.delete(key);
      return undefined;
    },
    set(key, value) {
      entries.delete(key);
      if (entries.size >= maxEntries) entries.delete(entries.keys().next().value);
      entries.set(key, { value, expiresAt: Date.now() + ttlMs });
    },
  };
}

function serviceBounds(boundary) {
  const [ring] = boundary.coordinates;
  return {
    west: Math.min(...ring.map(([lon]) => lon)), east: Math.max(...ring.map(([lon]) => lon)),
    south: Math.min(...ring.map(([, lat]) => lat)), north: Math.max(...ring.map(([, lat]) => lat)),
    centerLon: ring.reduce((sum, [lon]) => sum + lon, 0) / ring.length,
    centerLat: ring.reduce((sum, [, lat]) => sum + lat, 0) / ring.length,
  };
}

async function activeServiceArea(db, cityKey) {
  if (typeof cityKey !== "string" || !cityKey || cityKey.length > 80) {
    throw new TransportRequestError("Select a service city.");
  }
  const area = await db.transportServiceArea.findUnique({ where: { cityKey } });
  if (!area?.active) throw new TransportRequestError("Transport booking is unavailable in the selected city.", 404);
  return area;
}

function validateTrip(pickup, drop, area) {
  if (!isCoordinate(pickup) || !isCoordinate(drop)) {
    throw new TransportRequestError("Select valid pickup and drop locations.");
  }
  if (!isInsideServiceBoundary(pickup, area.boundary)) {
    throw new TransportRequestError("Pickup location is outside our service area. Please select another location.");
  }
  if (!isInsideServiceBoundary(drop, area.boundary)) {
    throw new TransportRequestError("Drop location is outside our service area. Please select another location.");
  }
  if (pickup[0] === drop[0] && pickup[1] === drop[1]) {
    throw new TransportRequestError("Pickup and drop must be different locations.");
  }
}

function defaultProvider() {
  if (String(process.env.TRANSPORT_MAP_PROVIDER || "ors").toLowerCase() === "google") {
    return createGoogleMapsProvider({ apiKey: process.env.GOOGLE_MAPS_BACKEND_API_KEY });
  }
  return createOpenRouteService({
    apiKey: process.env.OPENROUTESERVICE_API_KEY,
    baseUrl: process.env.OPENROUTESERVICE_BASE_URL || "https://api.heigit.org",
    geocodingBaseUrl: process.env.OPENROUTESERVICE_GEOCODING_BASE_URL,
    directionsBaseUrl: process.env.OPENROUTESERVICE_DIRECTIONS_BASE_URL,
    routingProfile: process.env.OPENROUTESERVICE_ROUTING_PROFILE || "driving-car",
  });
}

function createLocationRouter({ provider = defaultProvider() } = {}) {
  const router = Router();
  const minute = 60_000;
  const day = 24 * 60 * minute;
  const requests = boundedCache(5000, minute);
  const attempts = boundedCache(5000, minute);
  const inflight = new Map();
  const upstream = [];
  const dailyBudget = Number(process.env.TRANSPORT_MAP_DAILY_BUDGET || 800);
  const clientPerMinute = Number(process.env.TRANSPORT_MAP_REQUESTS_PER_MINUTE || 30);
  const upstreamPerMinute = Number(process.env.TRANSPORT_MAP_UPSTREAM_REQUESTS_PER_MINUTE || 12);
  const cacheEntries = Number(process.env.TRANSPORT_MAP_CACHE_ENTRIES || 200);
  const cacheTtlMs = Number(process.env.TRANSPORT_MAP_CACHE_TTL_SECONDS || 300) * 1000;
  const dailyLimit = Number.isInteger(dailyBudget) && dailyBudget >= 1 && dailyBudget <= 800 ? dailyBudget : 800;
  const requestLimit = Number.isInteger(clientPerMinute) && clientPerMinute >= 1 && clientPerMinute <= 200 ? clientPerMinute : 30;
  const upstreamLimit = Number.isInteger(upstreamPerMinute) && upstreamPerMinute >= 1 && upstreamPerMinute <= 100 ? upstreamPerMinute : 12;
  const cacheLimit = Number.isInteger(cacheEntries) && cacheEntries >= 10 && cacheEntries <= 5000 ? cacheEntries : 200;
  const cacheTtl = Number.isInteger(cacheTtlMs) && cacheTtlMs >= 1000 && cacheTtlMs <= day ? cacheTtlMs : 5 * 60 * 1000;
  const cache = boundedCache(cacheLimit, cacheTtl);

  function limit(res, retryMs) {
    res.set("Retry-After", String(Math.max(1, Math.ceil(retryMs / 1000))));
    return new TransportRequestError("Map request limit reached. Please try again later.", 429);
  }

  function sourceWindow(cache, source, now) {
    const previous = cache.get(source);
    return previous && now < previous.ends ? previous : { ends: now + minute, count: 0 };
  }

  // Fare and vehicle previews share the same budget as location search and routing.
  router.use(["/locations", "/route", "/vehicle-estimates", "/fare-estimate"], (req, res, next) => {
    const now = Date.now();
    const window = sourceWindow(requests, req.ip, now);
    if (window.count >= requestLimit) {
      const error = limit(res, window.ends - now);
      return res.status(error.status).json({ error: error.message });
    }
    window.count += 1;
    requests.set(req.ip, window);
    next();
  });

  async function lookup(req, keyParts, fetchValue) {
    const key = JSON.stringify(keyParts);
    const cached = cache.get(key);
    if (cached !== undefined) return cached;
    if (inflight.has(key)) return inflight.get(key);

    const now = Date.now();
    const source = req.ip;
    const window = sourceWindow(attempts, source, now);
    while (upstream.length && upstream[0] <= now - day) upstream.shift();
    if (window.count >= upstreamLimit) throw limit(req.res, window.ends - now);
    if (upstream.length >= dailyLimit) throw limit(req.res, upstream[0] + day - now);
    const minuteBoundary = upstream[upstream.length - 35];
    if (minuteBoundary != null && minuteBoundary > now - minute) throw limit(req.res, minuteBoundary + minute - now);
    window.count += 1;
    upstream.push(now);
    attempts.set(source, window);
    const result = Promise.resolve().then(fetchValue).then((value) => {
      cache.set(key, value);
      return value;
    }).finally(() => inflight.delete(key));
    inflight.set(key, result);
    return result;
  }

  function handle(action) {
    return async (req, res, next) => {
      try {
        const data = await action(req.app.locals.prisma, req);
        res.set("Cache-Control", "no-store").json({ data });
      } catch (error) {
        if (error instanceof TransportRequestError || Number.isInteger(error?.status)) return res.status(error.status).json({ error: error.message });
        next(error);
      }
    };
  }

  router.get("/cities", handle((db) => db.transportServiceArea.findMany({
    where: { active: true },
    select: { city: { select: { key: true, name: true } } },
    orderBy: { cityKey: "asc" },
  }).then((areas) => areas.map(({ city }) => city))));

  router.get("/service-area", handle(async (db, req) => {
    const area = await activeServiceArea(db, req.query.cityKey);
    return { bounds: serviceBounds(area.boundary) };
  }));

  router.get("/locations/autocomplete", handle(async (db, req) => {
    const text = typeof req.query.q === "string" ? req.query.q.trim() : "";
    if (text.length < 3 || text.length > 120) throw new TransportRequestError("Enter 3 to 120 characters to search.");
    const area = await activeServiceArea(db, req.query.cityKey);
    const bounds = serviceBounds(area.boundary);
    const sessionToken = typeof req.query.sessionToken === "string" ? req.query.sessionToken.slice(0, 120) : "";
    const locations = await lookup(req, ["autocomplete", area.cityKey, bounds, text.toLowerCase(), sessionToken],
      () => provider.autocomplete(text, bounds, sessionToken));
    return locations.filter(({ coordinates, placeId }) => placeId || isInsideServiceBoundary(coordinates, area.boundary)).slice(0, 5);
  }));

  router.get("/locations/details", handle(async (db, req) => {
    if (typeof provider.details !== "function") throw new TransportRequestError("Place details are unavailable for the active map provider.", 503);
    const placeId = typeof req.query.placeId === "string" ? req.query.placeId.trim().slice(0, 200) : "";
    const sessionToken = typeof req.query.sessionToken === "string" ? req.query.sessionToken.slice(0, 120) : "";
    if (!placeId) throw new TransportRequestError("Select a valid location suggestion.");
    const area = await activeServiceArea(db, req.query.cityKey);
    const location = await provider.details(placeId, sessionToken);
    if (!location || !isInsideServiceBoundary(location.coordinates, area.boundary)) {
      throw new TransportRequestError("This location is outside our service area.", 422);
    }
    return location;
  }));

  router.get("/locations/search", handle(async (db, req) => {
    const text = typeof req.query.q === "string" ? req.query.q.trim() : "";
    if (text.length < 3 || text.length > 120) throw new TransportRequestError("Enter 3 to 120 characters to search.");
    const area = await activeServiceArea(db, req.query.cityKey);
    const bounds = serviceBounds(area.boundary);
    const locations = await lookup(req, ["search", area.cityKey, bounds, text.toLowerCase()],
      () => provider.search(text, bounds));
    return locations.filter(({ coordinates }) => isInsideServiceBoundary(coordinates, area.boundary)).slice(0, 5);
  }));

  router.get("/locations/reverse", handle(async (db, req) => {
    const point = ["lon", "lat"].map((key) =>
      typeof req.query[key] === "string" && req.query[key].trim() ? Number(req.query[key]) : NaN);
    if (!isCoordinate(point)) throw new TransportRequestError("Select a valid map pin.");
    const area = await activeServiceArea(db, req.query.cityKey);
    if (!isInsideServiceBoundary(point, area.boundary)) {
      throw new TransportRequestError("This pin is outside our service area.", 422);
    }
    return lookup(req, ["reverse", ...point], () => provider.reverse(point));
  }));

  router.post("/validate-area", handle(async (db, req) => {
    const { cityKey, pickup, drop } = req.body ?? {};
    validateTrip(pickup, drop, await activeServiceArea(db, cityKey));
    return { valid: true };
  }));

  router.getRoadRoute = (req, pickup, drop) =>
    lookup(req, ["route", pickup, drop], () => provider.route(pickup, drop));

  router.post("/route", handle(async (db, req) => {
    const { cityKey, pickup, drop } = req.body ?? {};
    validateTrip(pickup, drop, await activeServiceArea(db, cityKey));
    return router.getRoadRoute(req, pickup, drop);
  }));

  return router;
}

module.exports = { createLocationRouter, activeServiceArea, validateTrip };
