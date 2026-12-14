const { Router } = require("express");
const { signJwt, verifyJwt } = require("../auth");
const { isCoordinate, isInsideServiceBoundary } = require("./service-area");
const { TransportRequestError } = require("./transport-error");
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

function createLocationRouter({ provider = createGoogleMapsProvider({ apiKey: process.env.GOOGLE_MAPS_API_KEY || process.env.GOOGLE_MAPS_BACKEND_API_KEY }) } = {}) {
  const router = Router();
  const minute = 60_000;
  const day = 24 * 60 * minute;
  const requests = boundedCache(5000, minute);
  const attempts = boundedCache(5000, minute);
  const inflight = new Map();
  const upstream = [];
  const googleCalls = new Map();
  const quotas = { autocomplete: ["AUTOCOMPLETE", 200], details: ["DETAILS", 50], reverse: ["GEOCODING", 50],
    route: ["ROUTES", 50], map: ["MAP_LOAD", 100] };
  const routeKey = process.env.TRANSPORT_SESSION_SECRET;

  function googleBudget(operation, res, now) {

    const [name, fallback] = quotas[operation];
    const configured = Number(process.env[`GOOGLE_MAPS_${name}_DAILY_LIMIT`] || fallback);
    const max = Number.isInteger(configured) && configured > 0 ? configured : fallback;
    const calls = googleCalls.get(operation) || [];
    while (calls.length && calls[0] <= now - day) calls.shift();
    if (calls.length >= max) throw limit(res, calls[0] + day - now);
    calls.push(now);
    googleCalls.set(operation, calls);
  }
  const dailyBudget = Number(process.env.TRANSPORT_MAP_DAILY_BUDGET || 800);
  const clientPerMinute = Number(process.env.TRANSPORT_MAP_REQUESTS_PER_MINUTE || 30);
  const upstreamPerMinute = Number(process.env.TRANSPORT_MAP_UPSTREAM_REQUESTS_PER_MINUTE || 12);
  const dailyLimit = Number.isInteger(dailyBudget) && dailyBudget >= 1 && dailyBudget <= 800 ? dailyBudget : 800;
  const requestLimit = Number.isInteger(clientPerMinute) && clientPerMinute >= 1 && clientPerMinute <= 200 ? clientPerMinute : 30;
  const upstreamLimit = Number.isInteger(upstreamPerMinute) && upstreamPerMinute >= 1 && upstreamPerMinute <= 100 ? upstreamPerMinute : 12;

  function limit(res, retryMs) {
    res.set("Retry-After", String(Math.max(1, Math.ceil(retryMs / 1000))));
    return new TransportRequestError("Map request limit reached. Please try again later.", 429);
  }

  function sourceWindow(cache, source, now) {
    const previous = cache.get(source);
    return previous && now < previous.ends ? previous : { ends: now + minute, count: 0 };
  }

  // Fare and vehicle previews share the same budget as location search and routing.
  router.use(["/locations", "/map-load", "/route", "/vehicle-estimates", "/fare-estimate"], (req, res, next) => {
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


    if (inflight.has(key)) return inflight.get(key);

    const now = Date.now();
    const source = req.ip;
    const window = sourceWindow(attempts, source, now);
    while (upstream.length && upstream[0] <= now - day) upstream.shift();
    if (window.count >= upstreamLimit) throw limit(req.res, window.ends - now);
    if (upstream.length >= dailyLimit) throw limit(req.res, upstream[0] + day - now);
    const minuteBoundary = upstream[upstream.length - 35];
    if (minuteBoundary != null && minuteBoundary > now - minute) throw limit(req.res, minuteBoundary + minute - now);
    googleBudget(keyParts[0], req.res, now);
    window.count += 1;
    upstream.push(now);
    attempts.set(source, window);
    const result = Promise.resolve().then(fetchValue).then((value) => {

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
    return { bounds: serviceBounds(area.boundary), boundary: area.boundary };
  }));

  router.get("/locations/autocomplete", handle(async (db, req) => {
    const text = typeof req.query.q === "string" ? req.query.q.trim() : "";
    if (text.length < 3 || text.length > 120) throw new TransportRequestError("Enter 3 to 120 characters to search.");
    const area = await activeServiceArea(db, req.query.cityKey);
    const bounds = serviceBounds(area.boundary);
    const sessionToken = typeof req.query.sessionToken === "string" ? req.query.sessionToken.slice(0, 120) : "";
    if (!/^[A-Za-z0-9_-]{1,36}$/.test(sessionToken)) {
      throw new TransportRequestError("Start a fresh location search.");
    }
    const locations = await lookup(req, ["autocomplete", area.cityKey, bounds, text.toLowerCase(), sessionToken],
      () => provider.autocomplete(text, bounds, sessionToken));
    return locations.slice(0, 5);
  }));

  router.get("/locations/details", handle(async (db, req) => {

    const placeId = typeof req.query.placeId === "string" ? req.query.placeId.trim().slice(0, 200) : "";
    const sessionToken = typeof req.query.sessionToken === "string" ? req.query.sessionToken.slice(0, 120) : "";
    if (!placeId) throw new TransportRequestError("Select a valid location suggestion.");
    const area = await activeServiceArea(db, req.query.cityKey);
    if (!/^[A-Za-z0-9_-]{1,36}$/.test(sessionToken)) {
      throw new TransportRequestError("Select a fresh location suggestion.");
    }
    const location = await lookup(req, ["details", placeId, sessionToken], () => provider.details(placeId, sessionToken));
    if (!location || !isInsideServiceBoundary(location.coordinates, area.boundary)) {
      throw new TransportRequestError("Transport service is currently unavailable at this location.", 422);
    }
    return location;
  }));

  router.get("/locations/reverse", handle(async (db, req) => {
    const point = ["lon", "lat"].map((key) =>
      typeof req.query[key] === "string" && req.query[key].trim() ? Number(req.query[key]) : NaN);
    if (!isCoordinate(point)) throw new TransportRequestError("Select a valid map pin.");
    const area = await activeServiceArea(db, req.query.cityKey);
    if (!isInsideServiceBoundary(point, area.boundary)) {
      throw new TransportRequestError("This pin is outside our service area.", 422);
    }
    return lookup(req, ["reverse", ...point], () => provider.reverse(point)).catch((failure) => {
      // Boundary validation above is authoritative. If Google's optional
      // reverse-geocoding service is temporarily unavailable, let the client
      // confirm the already-selected map location using its existing address.
      if (failure?.status === 503) return null;
      throw failure;
    });
  }));

  router.post("/map-load", handle((_db, req) => {

    googleBudget("map", req.res, Date.now());
    return { allowed: true };
  }));

  const fetchRoute = (req, cityKey, pickup, drop) =>
    lookup(req, ["route", cityKey, pickup, drop], () => provider.route(pickup, drop));

  function localRouteFallback(pickup, drop) {
    const toRadians = (value) => value * Math.PI / 180;
    const [pickupLon, pickupLat] = pickup;
    const [dropLon, dropLat] = drop;
    const latDistance = toRadians(dropLat - pickupLat);
    const lonDistance = toRadians(dropLon - pickupLon);
    const a = Math.sin(latDistance / 2) ** 2 +
      Math.cos(toRadians(pickupLat)) * Math.cos(toRadians(dropLat)) * Math.sin(lonDistance / 2) ** 2;
    const straightLineMetres = 6371000 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    const distanceMetres = Math.max(100, Math.round(straightLineMetres * 1.25));
    return {
      distanceMetres,
      durationSeconds: Math.max(60, Math.round(distanceMetres / 7)),
      geometry: { type: "LineString", coordinates: [pickup, drop] },
    };
  }

  router.getRoadRoute = (req, pickup, drop) => {

    const summary = routeKey?.length >= 32 && verifyJwt(req.body?.routeToken, routeKey);
    if (summary?.type !== "google-route" || summary.cityKey !== req.body?.cityKey ||
        JSON.stringify([pickup, drop]) !== JSON.stringify([summary.pickup, summary.drop])) {
      throw new TransportRequestError("Recalculate the route before requesting a fare.", 422);
    }
    return { distanceMetres: summary.distanceMetres, durationSeconds: summary.durationSeconds, geometry: summary.geometry };
  };

  router.post("/route", handle(async (db, req) => {
    const { cityKey, pickup, drop } = req.body ?? {};
    validateTrip(pickup, drop, await activeServiceArea(db, cityKey));
    if (!(routeKey?.length >= 32)) throw new TransportRequestError("Transport routing is temporarily unavailable.", 503);
    let route;
    try {
      route = await fetchRoute(req, cityKey, pickup, drop);
    } catch (failure) {
      if (process.env.NODE_ENV !== "production" && failure?.status === 503) route = localRouteFallback(pickup, drop);
      else throw failure;
    }

    const { distanceMetres, durationSeconds } = route;
    const points = route.geometry?.coordinates || [];
    // Bound the geometry embedded in the signed fare quote while keeping the route endpoints.
    const step = Math.max(1, Math.ceil((points.length - 1) / 64));
    const geometry = points.length > 1 ? { type: "LineString",
      coordinates: points.filter((_, index) => index % step === 0 || index === points.length - 1) } : undefined;
    return { ...route, routeToken: signJwt({ type: "google-route", cityKey, pickup, drop, distanceMetres, durationSeconds, geometry }, routeKey, 900) };
  }));

  return router;
}

module.exports = { createLocationRouter, activeServiceArea, validateTrip };
