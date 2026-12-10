const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");
const { setTimeout: delay } = require("node:timers/promises");
const { chromium } = require("playwright-core");

const origin = "http://127.0.0.1:3141";
const boundary = { type: "Polygon", coordinates: [[[76, 23], [77, 23], [77, 24], [76, 23]]] };
const city = { key: "agar", name: "Agar" };
const pickup = [76.3, 23.2];
const drop = [76.5, 23.1];
const limits = { west: 76, south: 23, east: 77, north: 24, centerLon: 76.5 };
const fare = { startingMinor: 4000, distanceMinor: 2000, minimumAdjustmentMinor: 0, extras: [], totalMinor: 6000, currency: "INR" };

function googleFixture() {
  const state = window.__transportMapFixture = { maps: [], markers: [], polygons: [], polylines: [] };
  const latLng = (point) => ({ lng: () => point.lng, lat: () => point.lat });
  class Observable {
    listeners = new Map();
    addListener(type, listener) {
      this.listeners.set(type, listener);
      return { remove: () => this.listeners.delete(type) };
    }
    emit(type, event) { this.listeners.get(type)?.(event); }
    setMap(map) { this.map = map; }
  }
  class TestMap extends Observable {
    constructor(container) { super(); container.dataset.mapReady = "true"; state.maps.push(this); }
    panTo(point) { this.center = point; }
    getZoom() { return this.zoom || 12; }
    setZoom(zoom) { this.zoom = zoom; }
    fitBounds(bounds) {
      if (!(bounds instanceof LatLngBounds) && Object.keys(bounds).some((key) => !["north", "south", "east", "west"].includes(key))) {
        throw new Error("Invalid map bounds");
      }
      this.bounds = bounds;
    }
  }
  class Marker extends Observable {
    constructor(options) { super(); Object.assign(this, options); state.markers.push(this); }
  }
  class Polygon extends Observable {
    constructor(options) {
      super();
      this.setPath(options.paths || []);
      state.polygons.push(this);
    }
    setEditable(value) { this.editable = value; }
    getEditable() { return this.editable; }
    setPath(points) { this.points = points.map(latLng); }
    getPath() {
      return {
        getLength: () => this.points.length,
        getArray: () => this.points,
        push: (point) => this.points.push(point),
        pop: () => this.points.pop(),
        removeAt: (index) => this.points.splice(index, 1),
      };
    }
  }
  class Polyline extends Observable {
    constructor(options) { super(); this.path = options.path; state.polylines.push(this); }
  }
  class LatLngBounds { extend() {} }
  window.google = { maps: { Map: TestMap, Marker, Polygon, Polyline, LatLngBounds, event: { clearInstanceListeners() {} } } };
  window.townNeedGoogleMapsReady();
}

async function run() {
  const child = spawn(process.execPath, ["node_modules/next/dist/bin/next", "dev", "-H", "127.0.0.1", "-p", "3141"], {
    env: {
      ...process.env, NEXT_DIST_DIR: ".next/transport-google-test", NEXT_PUBLIC_SITE_URL: origin,
      NEXT_PUBLIC_API_BASE: origin, NEXT_PUBLIC_SUPPORT_API_BASE: origin,
      NEXT_PUBLIC_GOOGLE_MAPS_API_KEY: "test-fixture-only",
    },
    stdio: "inherit", windowsHide: true,
  });
  let browser;
  try {
    let ready = false;
    for (let i = 0; i < 40 && !ready; i++) {
      ready = await fetch(origin + "/transport", { signal: AbortSignal.timeout(40000) }).then((res) => res.ok).catch(() => false);
      if (!ready) await delay(750);
    }
    assert.ok(ready, "Fixture frontend did not start");
    browser = await chromium.launch({ channel: "chrome", headless: true });
    const context = await browser.newContext({ permissions: ["geolocation"], geolocation: { latitude: 23.3, longitude: 76.4 } });
    await context.addCookies([{ name: "townneed-service-city", value: "Agar", url: origin }]);
    await context.addInitScript(() => sessionStorage.setItem("admin-auth", JSON.stringify({ token: "admin-test-token", user: { name: "Fixture admin" } })));
    const calls = { suggestions: 0, details: 0, routes: 0, estimates: 0, maps: 0, saves: 0 };
    const tokens = new Map();
    let savedArea;
    await context.route(/^https:\/\/maps\.googleapis\.com\/maps\/api\/js\?/ , (route) =>
      route.fulfill({ contentType: "application/javascript", body: "(" + googleFixture.toString() + ")();" }));
    await context.route(/^http:\/\/127\.0\.0\.1:3141\/api\//, async (route) => {
      const req = route.request();
      const url = new URL(req.url());
      const endpoint = url.pathname;
      const ok = (data) => route.fulfill({ json: { data } });
      if (endpoint.endsWith("/cities")) {
        return ok(endpoint.includes("/transport/") ? [city] : ["Agar"]);
      }
      if (endpoint.endsWith("/service-area")) return ok({ bounds: limits, boundary });
      if (endpoint.endsWith("/map-load")) { calls.maps++; return ok({ allowed: true }); }
      if (endpoint.endsWith("/autocomplete")) {
        calls.suggestions++;
        const q = url.searchParams.get("q");
        const token = url.searchParams.get("sessionToken");
        assert.match(token, /^[0-9a-f-]{36}$/i);
        tokens.set(q, token);
        return ok([{ placeId: q, name: q, address: q }]);
      }
      if (endpoint.endsWith("/details")) {
        calls.details++;
        const place = url.searchParams.get("placeId");
        assert.equal(url.searchParams.get("sessionToken"), tokens.get(place));
        return ok({ coordinates: place === "Bus Stand" ? pickup : drop, address: place });
      }
      if (endpoint.endsWith("/reverse")) return ok("Updated pin");
      if (endpoint.endsWith("/route")) {
        if (++calls.routes === 1) return route.fulfill({ status: 503, json: { error: "Routing temporarily unavailable" } });
        const legs = req.postDataJSON();
        return ok({ geometry: { coordinates: [legs.pickup, legs.drop] }, distanceMetres: 2000,
          durationSeconds: 240, routeToken: "route-" + calls.routes });
      }
      if (endpoint.endsWith("/vehicle-estimates")) {
        calls.estimates++;
        assert.equal(req.postDataJSON().routeToken, "route-" + calls.routes);
        return ok(["Auto Rickshaw", "E-Rickshaw", "Taxi & Cab", "Loading Auto"].map((name, index) => ({
          id: index + 1, name, passengerCapacity: 3, loadingCapacityKg: 500, requiresGoods: index === 3, preview: fare,
        })));
      }
      if (endpoint.endsWith("/configuration")) return ok({ cities: [city], categories: [], vehicleTypes: [], serviceAreas: [{ cityKey: city.key, boundary, active: true, options: [] }] });
      if (endpoint.endsWith("/service-areas/agar")) {
        calls.saves++;
        savedArea = req.postDataJSON();
        return ok(savedArea);
      }
      if (endpoint.endsWith("/vendors")) return ok([]);
      return ok({});
    });

    const page = await context.newPage();
    const errors = [];
    const legacy = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("request", (request) => {
      if (/openstreetmap|openrouteservice|pelias/i.test(request.url())) legacy.push(request.url());
    });
    await page.goto(origin + "/transport");
    await page.locator("[data-map-ready=true]").waitFor({ timeout: 18000 }).catch(async (error) => {
      console.error("Map fixture did not become ready.", (await page.getByRole("alert").allTextContents()).join(" "), errors);
      throw error;
    });
    for (const [label, value] of [["Pickup", "Bus Stand"], ["Drop", "Town Market"]]) {
      const input = page.getByLabel(label + " address search");
      await input.fill("ab");
      await input.fill("abc");
      await input.fill(value);
      await page.getByRole("button", { name: value, exact: true }).click();
      // Selection performs an asynchronous backend Place Details request. Wait
      // for that real selection to commit before editing the other field; this
      // prevents Playwright from racing React's controlled-input update.
      await input.waitFor({ state: "attached" });
      await page.waitForFunction(({ label, value }) => Array.from(document.querySelectorAll("input[aria-label]")).some((element) => element.getAttribute("aria-label") === `${label} address search` && element.value === value), { label, value });
      await page.getByRole("button", { name: `Confirm ${label} Location`, exact: true }).click();
      await page.getByText(`${label} location confirmed.`, { exact: true }).waitFor();
    }
    await page.getByText("Routing temporarily unavailable").waitFor();
    assert.equal(calls.estimates, 0);
    await page.getByRole("button", { name: "Retry road route" }).click();
    for (const vehicle of ["Auto Rickshaw", "E-Rickshaw", "Taxi & Cab", "Loading"]) {
      await page.getByText(vehicle, { exact: true }).waitFor();
    }
    assert.equal(calls.suggestions, 2);
    assert.equal(calls.details, 2);
    assert.notEqual(tokens.get("Bus Stand"), tokens.get("Town Market"));
    assert.equal(calls.routes, 2);
    assert.equal(calls.estimates, 1);
    assert.equal(await page.evaluate(() => window.__transportMapFixture.polygons.length), 0);
    // The visible route is intentionally rendered as a white casing plus a
    // purple foreground line for contrast on Google Maps.
    assert.equal(await page.evaluate(() => window.__transportMapFixture.polylines.length), 2);
    await page.evaluate(() => {
      const marker = window.__transportMapFixture.markers.filter((item) => item.title === "Pickup" && item.map).at(-1);
      marker.emit("dragend", { latLng: { lat: () => 23.2, lng: () => 76.31 } });
    });
    await page.getByRole("button", { name: "Confirm Pickup Location" }).click();
    await page.waitForFunction(() => window.__transportMapFixture.polylines.length === 4);
    const gpsButton = page.getByRole("button", { name: /Use current location/ });
    const gpsKind = (await gpsButton.textContent()).includes("Pickup") ? "Pickup" : "Drop";
    await gpsButton.click();
    await page.getByRole("button", { name: "Confirm " + gpsKind + " Location" }).click();
    await page.waitForFunction(() => window.__transportMapFixture.polylines.length === 6);
    for (const width of [1440, 768, 390]) {
      await page.setViewportSize({ width, height: 900 });
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    }
    assert.deepEqual(legacy, []);
    await page.goto(origin + "/admin/transport");
    const citySelect = page.locator("select").filter({ has: page.locator("option[value=agar]") }).first();
    await citySelect.selectOption("agar");
    await page.getByRole("button", { name: "Edit on map" }).click();
    await page.evaluate(() => {
      const fixture = window.__transportMapFixture;
      fixture.maps.at(-1).emit("click", { latLng: { lat: () => 23.1, lng: () => 76.1 } });
    });
    await page.getByRole("button", { name: "Apply to draft" }).click();
    await page.getByText("Map boundary applied to draft.", { exact: false }).waitFor();
    assert.equal(calls.saves, 0);
    const area = page.locator("form").filter({ has: page.getByLabel("Google service area boundary map") });
    await Promise.all([
      page.waitForResponse((response) => response.url().includes("/service-areas/agar") && response.request().method() === "PUT"),
      area.getByRole("button", { name: "Save Service Area", exact: true }).click(),
    ]);
    assert.equal(calls.saves, 1);
    assert.equal(savedArea.boundary.coordinates[0].length, 5);
    assert.deepEqual(savedArea.boundary.coordinates[0].at(-1), savedArea.boundary.coordinates[0][0]);
    assert.equal(calls.maps, 2);
    assert.deepEqual(errors, []);
    console.log("Google-mode Playwright fixture passed: debounce, sessions, route retry, four fares, map layers, pin dragging, GPS, polygon draft/save, and three viewport widths.");
  } finally {
    if (browser) await browser.close();
    child.kill();
  }
}
run().catch((error) => { console.error(error); process.exitCode = 1; });
