const assert = require("node:assert/strict");
const { createServer } = require("node:http");
const { once } = require("node:events");
const path = require("node:path");
const fs = require("node:fs");
const { spawn } = require("node:child_process");
const { randomBytes, randomInt } = require("node:crypto");
const { chromium } = require(process.env.TOWNNEED_PLAYWRIGHT_MODULE || "playwright-core");

const frontend = path.resolve(__dirname, "..");
const backend = path.resolve(frontend, "../townneed-backend-main");
const dbUrl = new URL(process.env.TOWNNEED_TRANSPORT_TEST_DATABASE_URL || "postgresql://127.0.0.1/townneed_transport_test");
assert.ok(["127.0.0.1", "localhost"].includes(dbUrl.hostname) && /^\/townneed_transport_(test|v1)$/.test(dbUrl.pathname),
  "Use a disposable loopback database named townneed_transport_test or townneed_transport_v1.");
assert.ok(process.env.TOWNNEED_TRANSPORT_TEST_DATABASE_URL, "Set TOWNNEED_TRANSPORT_TEST_DATABASE_URL explicitly.");
const origin = "http://127.0.0.1:3138";
Object.assign(process.env, {
  DATABASE_URL: dbUrl.href,
  CORS_ORIGIN: origin,
  JWT_SECRET: randomBytes(32).toString("hex"),
  TRANSPORT_SESSION_SECRET: randomBytes(32).toString("hex"),
  GOOGLE_MAPS_API_KEY: "",
  TRANSPORT_MAP_DAILY_BUDGET: "12",
  TELEGRAM_BOT_TOKEN: "",
  TELEGRAM_CHAT_ID: "",
  ADMIN_EMAIL: "transport-test@example.invalid",
  ADMIN_PASSWORD: randomBytes(24).toString("hex"),
});
const { TransportRequestError } = require(path.join(backend, "backend/transport/transport-error"));
let upstreamRequests = 0;
const fixtureProvider = {
  async reverse([longitude]) {
    upstreamRequests++;
    return longitude < 76.3 ? "Fixture Pickup" : "Fixture Drop";
  },
  async autocomplete(query) {
    upstreamRequests++;
    const label = query.includes("Pickup") ? "Fixture Pickup" : "Fixture Drop";
    return [{ placeId: label, address: label }];
  },
  async details(placeId) {
    upstreamRequests++;
    return { coordinates: placeId === "Fixture Pickup" ? [76.2, 23.2] : [76.4, 23.4], address: placeId };
  },
  async route(pickup, drop) {
    upstreamRequests++;
    if (drop[0] === 76.6) throw new TransportRequestError("Could not find a road route.", 422);
    return { geometry: { type: "LineString", coordinates: [pickup, drop] }, distanceMetres: 8000, durationSeconds: 600 };
  },
};

async function listen(server) {
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  return "http://127.0.0.1:" + server.address().port;
}

async function run() {
  const { prisma } = require(path.join(backend, "backend/prisma"));
  // Keep the established deterministic route fixture inside the test process.
  const google = require(path.join(backend, "backend/transport/googlemaps"));
  const createGoogleMapsProvider = google.createGoogleMapsProvider;
  google.createGoogleMapsProvider = () => fixtureProvider;
  let app;
  try {
    app = require(path.join(backend, "backend/app"));
  } finally {
    google.createGoogleMapsProvider = createGoogleMapsProvider;
  }
  app.locals.prisma = prisma;
  const server = createServer(app);
  const api = await listen(server);
  const next = spawn(process.execPath, ["node_modules/next/dist/bin/next", "dev", "-H", "127.0.0.1", "-p", "3138"], {
    cwd: frontend, windowsHide: true, stdio: "inherit",
    env: { ...process.env, NEXT_PUBLIC_API_BASE: api, NEXT_PUBLIC_SUPPORT_API_BASE: api, NEXT_PUBLIC_GOOGLE_MAPS_API_KEY: "", NEXT_DIST_DIR: ".next/transport-v1-qa" },
  });

  const prefix = "/api/v1";
  let admin;
  let browser;
  async function call(route, { data, token, status = 200, method = data ? "POST" : "GET" } = {}) {
    const response = await fetch(api + prefix + route, {
      method, headers: { "Content-Type": "application/json", ...(token ? { Authorization: "Bearer " + token } : {}) },
      body: data ? JSON.stringify(data) : undefined,
    });
    const payload = await response.json();
    assert.equal(response.status, status, route + " " + JSON.stringify(payload));
    return payload;
  }
  const dispatch = "/admin/transport/bookings/";
  const transport = "/transport";
  function signIn(contactNumber) {
    return call("/auth/login", { data: { contactNumber } });
  }
  try {
    const runId = randomBytes(3).toString("hex");
    const city = "QA Agar " + runId;
    const cityKey = city.toLowerCase();
    const contactNumber = String(randomInt(9100000000, 9999999999));
    const otherPhone = String(randomInt(8100000000, 8900000000));
    const legacy = await prisma.category.findFirst({ where: { label: "Existing Service" } });
    if (legacy) assert.equal(legacy.bookingType, "service");
    await prisma.city.create({ data: { key: cityKey, name: city } });
    await prisma.transportServiceArea.create({ data: { cityKey, active: true, boundary: {
      type: "Polygon", coordinates: [[[76, 23], [77, 23], [77, 24], [76, 24], [76, 23]]],
    } } });
    const category = await prisma.category.create({ data: { label: "Transport " + runId, bookingType: "transport", meta: "", icon: "car" } });
    const child = await prisma.category.create({ data: { label: "Loading Auto", parentId: category.id, meta: "", icon: "car" } });
    const type = await prisma.transportVehicleType.create({ data: {
      subcategoryId: child.id, active: true, requiresGoods: true, loadingCapacityKg: 500,
    } });
    await prisma.transportCityVehicle.create({ data: { cityKey, vehicleTypeId: type.id, active: true,
      fareRule: { create: { active: true, startingMinor: 4000, perKmMinor: 1200, minimumMinor: 5000, helperMinor: 2000 } },
    } });
    const vendors = await Promise.all(["Driver One", "Driver Two"].map((name, index) => prisma.vendor.create({ data: {
      name: name + " " + runId, category: category.label, city, zone: city, rating: 0, jobs: 0,
      status: "online", distanceKm: 0, price: 0, badge: "", mobileNumber: "999999999" + index,
      whatsappNumber: "888888888" + index, transportVerification: "verified",
      transportVehicles: { create: { vehicleTypeId: type.id, registrationNumber: "MP" + runId + index,
        loadingCapacityKg: 500, verification: "verified", active: true } },
    }, include: { transportVehicles: true } })));
    const normal = await prisma.service.create({ data: { name: "Legacy QA Service", categoryLabel: "Plumbing",
      vendorId: vendors[0].id, status: "active" } });
    const existingBooking = await call("/bookings", { status: 201, data: {
      service: "Plumbing", serviceId: normal.id, city, customerName: "QA Customer",
      address: "QA address", locality: city, contactNumber, date: "2030-01-01", slot: "9-11 AM",
    } });
    const customer = await signIn(contactNumber);
    const other = await signIn(otherPhone);
    assert.ok((await call("/bookings", { token: customer.token })).data.some((item) => item.bookingId === existingBooking.data.bookingId));
    admin = await call("/admin/login", { data: { email: process.env.ADMIN_EMAIL, password: process.env.ADMIN_PASSWORD } });
    const legacyPath = "/bookings/" + existingBooking.data.bookingId;
    const legacyAssignment = await call(legacyPath + "/assign", {
      token: admin.token, method: "PATCH", data: { vendorId: vendors[0].id },
    });
    assert.equal(legacyAssignment.data.status, "assigned");
    for (const status of ["in_progress", "completed"]) {
      const changed = await call(legacyPath + "/status", { token: admin.token, method: "PATCH", data: { status } });
      assert.equal(changed.data.status, status);
    }
    assert.equal((await call(legacyPath, { token: customer.token })).data.status, "completed");
    await call(transport + "/bookings", { status: 401 });

    const trial = { cityKey, pickup: [76.2, 23.2], drop: [76.4, 23.4], vehicleTypeId: type.id,
      loading: { type: "Boxes", weightKg: 20, description: "Keep upright", helper: true } };
    await call(transport + "/route", { status: 400, data: { ...trial, drop: [74, 23] } });
    await call(transport + "/route", { status: 422, data: { ...trial, drop: [76.6, 23.4] } });

    for (let attempt = 0; attempt < 80; attempt += 1) {
      try { if ((await fetch(origin + "/transport")).ok) break; } catch {}
      if (attempt === 79) throw new Error("Next.js did not start.");
      await new Promise((resolve) => setTimeout(resolve, 500));
    }
    browser = await chromium.launch({ channel: process.env.TOWNNEED_TEST_BROWSER || "chrome", headless: true });
    const adminPage = await browser.newPage();
    const customerPage = await browser.newPage();
    for (const page of [adminPage, customerPage]) page.setDefaultTimeout(15000);
    await customerPage.context().addCookies([{ name: "townneed-service-city", value: encodeURIComponent(city), url: origin }]);
    await adminPage.addInitScript((token) => sessionStorage.setItem("admin-auth", JSON.stringify({ token, user: { name: "QA Admin" } })), admin.token);
    // Start checkout anonymously.

    await customerPage.goto(origin + "/transport?subcategory=" + child.id);
    for (const entry of ["Pickup", "Drop"]) {
      const group = customerPage.locator("fieldset").filter({ has: customerPage.getByText(entry, { exact: true }) });
      await customerPage.getByLabel(entry + " address search").fill("Fixture " + entry);
      await group.getByRole("button", { name: "Fixture " + entry, exact: true }).waitFor();
      await group.getByRole("button", { name: "Fixture " + entry, exact: true }).click();
      await group.getByRole("button", { name: "Confirm " + entry + " Location", exact: true }).click();
      await group.getByText(entry + " location confirmed.", { exact: true }).waitFor();
    }
    await customerPage.getByRole("status").filter({ hasText: "8.00 km" }).waitFor();
    await customerPage.locator("[name=goods]").fill("Boxes");
    await customerPage.locator("[name=weight]").fill("20");
    await customerPage.getByRole("textbox", { name: "Goods description" }).fill("Keep upright");
    await customerPage.locator("[name=helper]").check();
    await customerPage.locator("[name=instructions]").fill("Use the side gate");
    await customerPage.getByLabel("Full name").fill("QA Customer");
    await customerPage.getByLabel("Phone number").fill(contactNumber);
    await customerPage.getByText("Estimated fare", { exact: true }).waitFor();

    const widths = [1920, 1440, 1366, 1024, 768, 390, 360];
    const screenshots = process.env.TOWNNEED_TRANSPORT_SCREENSHOTS_DIR;
    if (screenshots) fs.mkdirSync(screenshots, { recursive: true });
    async function responsive(page, name) {
      for (const width of widths) {
        await page.setViewportSize({ width, height: 900 });
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), name + " overflow at " + width);
        if (screenshots && [1440, 390].includes(width)) {
          await page.screenshot({ path: path.join(screenshots, name + "-" + width + ".png"), fullPage: true });
        }
      }
      await page.setViewportSize({ width: 1280, height: 900 });
    }
    await responsive(customerPage, "transport-checkout");

    const { data: signedRoute } = await call(transport + "/route", { data: trial });
    const quotedTrip = { ...trial, routeToken: signedRoute.routeToken };
    const publicQuote = (await call(transport + "/fare-estimate", { data: quotedTrip })).data;
    assert.equal(publicQuote.fare.totalMinor, 15600);
    assert.equal(publicQuote.customerMobile, undefined);
    assert.equal(await prisma.transportFareQuote.count({ where: { cityKey } }), 0);
    assert.equal(await customerPage.evaluate(() => sessionStorage.getItem("townneed-auth")), null);
    await call(transport + "/bookings", { status: 401,
      data: { quoteId: publicQuote.id, quoteToken: publicQuote.quoteToken } });
    const inactiveToken = customer.token.split(".");
    inactiveToken[2] = (inactiveToken[2][0] === "A" ? "B" : "A") + inactiveToken[2].slice(1);
    await customerPage.evaluate((token) => sessionStorage.setItem("townneed-auth", JSON.stringify({ token })), inactiveToken.join("."));
    const rejectedSession = customerPage.waitForResponse((response) =>
      response.url().endsWith("/transport/bookings") && response.request().method() === "POST" && response.status() === 401);
    await customerPage.getByRole("button", { name: /^Confirm Loading(?: Auto)? booking$/ }).click();
    await rejectedSession;
    await customerPage.getByRole("heading", { name: "Booking Successful!" }).waitFor();
    const { signJwt } = require(path.join(backend, "backend/auth"));
    const { createHmac } = require("node:crypto");
    const quoteKey = createHmac("sha256", process.env.TRANSPORT_SESSION_SECRET).update("transport-fare-quote").digest("hex");
    const expiredToken = signJwt({ ...publicQuote, type: "transport-fare-quote" }, quoteKey, -60);
    const tamperedParts = publicQuote.quoteToken.split(".");
    tamperedParts[2] = (tamperedParts[2][0] === "A" ? "B" : "A") + tamperedParts[2].slice(1);
    for (const quoteToken of [expiredToken, tamperedParts.join(".")]) {
      await call(transport + "/bookings", { token: customer.token, status: 409,
        data: { quoteId: publicQuote.id, quoteToken } });
    }
    await prisma.transportFareRule.update({ where: { cityKey_vehicleTypeId: { cityKey, vehicleTypeId: type.id } }, data: { startingMinor: 5500 } });
    const trip = await prisma.transportBooking.findFirstOrThrow({ where: { cityKey } });
    assert.equal(trip.fare.totalMinor, 15600);
    const repeated = await Promise.all([1, 2].map(() => call(transport + "/bookings", { token: customer.token, data: { quoteId: trip.quoteId, quoteToken: publicQuote.quoteToken, customerName: "QA Customer" } })));
    assert.ok(repeated.every(({ data }) => data.id === trip.id));
    await call(transport + "/bookings/" + trip.id, { token: other.token, status: 404 });
    await call(dispatch + trip.id, { token: customer.token, status: 403 });
    await call(dispatch + trip.id + "/actions", { token: admin.token, status: 409, data: { action: "complete", version: 0 } });

    const competingQuote = (await call(transport + "/fare-estimate", { token: customer.token, data: quotedTrip })).data;
    assert.equal(competingQuote.fare.totalMinor, 17100);
    const createdTogether = await Promise.all([1, 2].map(() =>
      call(transport + "/bookings", { token: customer.token, data: { quoteId: competingQuote.id, quoteToken: competingQuote.quoteToken, customerName: "QA Customer" } })));
    const competingTrip = createdTogether[0].data;
    assert.equal(createdTogether[1].data.id, competingTrip.id);
    const vehicleId = vendors[0].transportVehicles[0].id;
    const attempts = await Promise.all([trip.id, competingTrip.id].map((id) => fetch(api + prefix + dispatch + id + "/actions", {
      method: "POST", headers: { Authorization: "Bearer " + admin.token, "Content-Type": "application/json" },
      body: JSON.stringify({ action: "assign", version: 0, vehicleId }),
    })));
    assert.deepEqual(attempts.map((response) => response.status).sort(), [200, 409]);
    const winning = (await attempts.find((response) => response.ok).json()).data;
    const assignmentId = winning.assignments[0].id;
    await call(dispatch + winning.id + "/actions", { token: admin.token, data: {
      action: "decline", version: winning.version, assignmentId, reason: "Driver unavailable",
    } });
    const otherTrip = await call(transport + "/bookings/" + competingTrip.id + "/cancel", { token: customer.token, data: { reason: "Change of travel plan" } });
    assert.equal(otherTrip.data.status, "cancelled");

    await adminPage.goto(origin + dispatch + trip.id);
    await adminPage.locator("input[name=vehicleId][value='" + vehicleId + "']").check();
    await adminPage.getByText("Total required reservation", { exact: true }).waitFor();
    await responsive(adminPage, "after-driver-selection");
    await adminPage.getByRole("button", { name: "Assign Driver", exact: true }).click();
    await adminPage.getByRole("dialog", { name: "Confirm Driver Assignment" }).getByRole("button", { name: "Confirm Driver Assignment" }).click();
    await adminPage.getByRole("heading", { name: "Assigned driver", exact: true }).waitFor();
    await adminPage.getByRole("button", { name: "Share on WhatsApp" }).click();
    const share = new URL(await adminPage.getByRole("link", { name: "Open WhatsApp" }).getAttribute("href"));
    assert.equal(share.origin + share.pathname, "https://wa.me/918888888880");
    const message = share.searchParams.get("text");
    const riderReference = "#TN-" + trip.id.replace(/\D/g, "").slice(-5).padStart(5, "0");
    for (const value of [riderReference, contactNumber, "Fixture Pickup", "Fixture Drop", "8.00 km", "10 min", "₹156.00", "Payment: Cash", "Boxes", "Use the side gate"]) {
      assert.ok(message.includes(value), "Missing message field: " + value);
    }
    assert.equal((message.match(/https:\/\/www\.google\.com\/maps\/search/g) || []).length, 2);
    const beforeShare = (await call(dispatch + trip.id, { token: admin.token })).data;
    await adminPage.context().route("https://wa.me/**", (route) => route.abort());
    await adminPage.getByRole("link", { name: "Open WhatsApp" }).click();
    const afterShare = (await call(dispatch + trip.id, { token: admin.token })).data;
    assert.equal(afterShare.version, beforeShare.version);
    assert.equal((await call(transport + "/bookings/" + trip.id, { token: customer.token })).data.driver, null);

    await adminPage.locator("input[name=vehicleId][value='" + vendors[1].transportVehicles[0].id + "']").check();
    await adminPage.getByRole("button", { name: "Reassign Driver" }).click();
    await adminPage.getByRole("dialog", { name: "Confirm Driver Reassignment" }).getByRole("button", { name: "Confirm Driver Reassignment" }).click();
    await adminPage.locator("section").filter({ has: adminPage.getByRole("heading", { name: "Assigned driver", exact: true }) }).getByText(vendors[1].name, { exact: true }).waitFor();
    const current = (await call(dispatch + trip.id, { token: admin.token })).data;
    await call(dispatch + trip.id + "/actions", { token: admin.token, status: 409, data: {
      action: "confirm", version: current.version, assignmentId: beforeShare.assignments[0].id, channel: "phone",
    } });
    await adminPage.locator("[name=channel]").selectOption("phone");
    await adminPage.getByRole("button", { name: "Confirm Driver Acceptance" }).click();
    await adminPage.getByRole("button", { name: "Mark Picked Up" }).waitFor();
    await customerPage.goto(origin + "/bookings?type=transport");
    await customerPage.getByText(vendors[1].name, { exact: false }).waitFor();
    await adminPage.getByRole("button", { name: "Mark Picked Up" }).click();
    await adminPage.getByRole("button", { name: "Mark Completed" }).click();
    await adminPage.getByRole("dialog", { name: "Complete Ride" }).getByRole("button", { name: "Complete Ride" }).click();
    await adminPage.getByRole("button", { name: "Confirm Cash Collected" }).click();
    await adminPage.getByRole("dialog", { name: "Confirm Cash Collected" }).getByRole("button", { name: "Confirm Cash Collected" }).click();
    await adminPage.getByRole("status").filter({ hasText: "Cash collection recorded" }).waitFor();
    await customerPage.reload();
    const completedTransport = customerPage.locator("article").filter({ hasText: "Cash Collected" }).first();
    await completedTransport.getByText("Ride fare subtotal", { exact: true }).waitFor();
    await completedTransport.getByText("₹156.00", { exact: true }).last().waitFor();
    await responsive(customerPage, "transport-my-bookings");
    await responsive(adminPage, "transport-admin-completed");
    await customerPage.goto(origin + "/bookings");
    await customerPage.getByRole("button", { name: /^Completed/ }).click();
    await customerPage.getByText(existingBooking.data.reference || existingBooking.data.bookingId, { exact: true }).waitFor();

    await responsive(customerPage, "service-my-bookings");
    while (upstreamRequests < 12) {
      await call(transport + "/route", { data: { ...trial, drop: [76.5, 23.4 + upstreamRequests / 1000] } });
    }
    const limited = await fetch(api + prefix + transport + "/route", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...trial, drop: [76.55, 23.45] }),
    });
    assert.equal(limited.status, 429);
    assert.ok(Number(limited.headers.get("retry-after")) > 0);
    assert.equal(upstreamRequests, 12);
    await call(transport + "/fare-estimate", { data: quotedTrip });
    let cachedRateLimited = false;
    for (let attempt = 0; attempt < 31; attempt += 1) {
      const response = await fetch(api + prefix + transport + "/fare-estimate", {
        method: "POST", headers: { "Content-Type": "application/json", "X-Forwarded-For": "192.0.2." + (attempt + 1) },
        body: JSON.stringify(quotedTrip),
      });
      if (response.status === 429) {
        assert.ok(Number(response.headers.get("retry-after")) > 0);
        cachedRateLimited = true;
        break;
      }
      assert.equal(response.status, 200);
    }
    assert.ok(cachedRateLimited, "Anonymous fare requests must also be rate limited");
    assert.equal(upstreamRequests, 12);
    console.log("Transport Playwright passed: anonymous quotes, cash checkout, session reuse, rate limiting, manual dispatch, WhatsApp, private bookings, service regression, and seven widths.");
  } finally {
    if (browser) await browser.close();
    next.kill();
    await new Promise((resolve) => server.close(resolve));
    await prisma.$disconnect();
  }
}

run().catch((error) => { console.error(error); process.exitCode = 1; });
