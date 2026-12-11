const assert = require("node:assert/strict");
const { once } = require("node:events");
const { test } = require("node:test");
const express = require("express");
const { createGoogleMapsProvider } = require("../backend/transport/googlemaps");
const { createLocationRouter } = require("../backend/transport/location-router");

test("Google adapter groups Places requests and uses the basic Routes response", async () => {
  const calls = [];
  const provider = createGoogleMapsProvider({ apiKey: "test-only", fetchProvider: async (url, options) => {
    calls.push({ url: new URL(url), options });
    if (String(url).includes("places:autocomplete")) return Response.json({ suggestions: [
      { placePrediction: { placeId: "abc", text: { text: "Sample place" } } },
    ] });
    if (String(url).includes("/places/")) return Response.json({ location: { longitude: 76, latitude: 23 }, formattedAddress: "Sample" });
    return Response.json({ routes: [{ distanceMeters: 1000, duration: "120s", polyline: { encodedPolyline: "_p~iF~ps|U_ulLnnqC" } }] });
  } });
  const bounds = { west: 75, south: 22, east: 77, north: 24, centerLon: 76, centerLat: 23 };
  assert.equal((await provider.autocomplete("Sample", bounds, "token"))[0].placeId, "abc");
  assert.equal(JSON.parse(calls[0].options.body).sessionToken, "token");
  const autocompleteBody = JSON.parse(calls[0].options.body);
  assert.deepEqual(autocompleteBody.locationBias.circle.center, { latitude: 23, longitude: 76 });
  assert.equal(autocompleteBody.locationRestriction, undefined);
  assert.ok(autocompleteBody.locationBias.circle.radius > 0);
  await provider.details("abc", "token");
  assert.equal(calls[1].url.searchParams.get("sessionToken"), "token");
  assert.equal(calls[1].options.headers["X-Goog-FieldMask"], "displayName,formattedAddress,location,googleMapsUri");
  const route = await provider.route([76, 23], [76.1, 23.1]);
  assert.equal(route.distanceMetres, 1000);
  assert.equal(route.durationSeconds, 120);
  assert.equal(route.geometry.coordinates.length, 2);
  const routeRequest = JSON.parse(calls[2].options.body);
  assert.equal(routeRequest.routingPreference, "TRAFFIC_UNAWARE");
  assert.deepEqual(routeRequest.origin.location.latLng, { latitude: 23, longitude: 76 });
  assert.deepEqual(routeRequest.destination.location.latLng, { latitude: 23.1, longitude: 76.1 });
  assert.equal(calls[2].options.headers["X-Goog-FieldMask"], "routes.distanceMeters,routes.duration,routes.polyline.encodedPolyline");
});

test("Google router enforces per-operation limits, checks the polygon and reuses a signed route", async () => {
  process.env.GOOGLE_MAPS_DETAILS_DAILY_LIMIT = "1";
  process.env.TRANSPORT_SESSION_SECRET = "test-only-adjustable-transport-secret";
  const boundary = { type: "Polygon", coordinates: [[[76, 23], [77, 23], [77, 24], [76, 24], [76, 23]]] };
  const app = express();
  app.use(express.json());
  app.locals.prisma = { transportServiceArea: { findUnique: async () => ({ active: true, cityKey: "test", boundary }) } };
  let routes = 0;
  let details = 0;
  const router = createLocationRouter({ provider: {
    name: "google",
    details: async () => { details++; return { coordinates: [75, 23], address: "Outside" }; },
    route: async () => { routes++; return { distanceMetres: 1000, durationSeconds: 120 }; },
  } });
  app.use(router);
  app.post("/fare-estimate", (req, res) => {
    try { res.json(router.getRoadRoute(req, req.body.pickup, req.body.drop)); }
    catch (error) { res.status(error.status).json({ error: error.message }); }
  });
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  const base = "http://127.0.0.1:" + server.address().port;
  const post = (path, body) => fetch(base + path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  try {
    const trip = { cityKey: "test", pickup: [76.2, 23.2], drop: [76.4, 23.4] };
    const response = await post("/route", trip);
    assert.equal(response.status, 200);
    const { data } = await response.json();
    assert.equal((await post("/fare-estimate", { ...trip, routeToken: data.routeToken })).status, 200);
    assert.equal((await post("/fare-estimate", { ...trip, drop: [76.5, 23.5], routeToken: data.routeToken })).status, 422);
    assert.equal(routes, 1);
    assert.equal((await fetch(base + "/locations/details?cityKey=test&placeId=abc&sessionToken=one")).status, 422);
    const capped = await fetch(base + "/locations/details?cityKey=test&placeId=abc&sessionToken=two");
    assert.equal(capped.status, 429);
    assert.ok(Number(capped.headers.get("retry-after")) > 0);
    assert.equal(details, 1);
    assert.equal((await fetch(base + "/locations/search?cityKey=test&q=sample")).status, 404);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
