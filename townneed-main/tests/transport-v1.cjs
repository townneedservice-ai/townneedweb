const assert = require("node:assert/strict");
const { createServer } = require("node:http");
const { once } = require("node:events");
const path = require("node:path");
const fs = require("node:fs");
const { spawn } = require("node:child_process");
const { createHmac, randomBytes, randomInt } = require("node:crypto");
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
  OPENROUTESERVICE_API_KEY: "local-fixture",
  TRANSPORT_MAP_DAILY_BUDGET: "8",
  TELEGRAM_BOT_TOKEN: "",
  TELEGRAM_CHAT_ID: "",
  ADMIN_EMAIL: "transport-test@example.invalid",
  ADMIN_PASSWORD: randomBytes(24).toString("hex"),
});
let upstreamRequests = 0;
const fixture = createServer(async (req, res) => {
  upstreamRequests += 1;
  res.setHeader("Content-Type", "application/json");
  assert.equal(req.headers.authorization, "local-fixture");
  if (req.url.startsWith("/geocode/search")) {
    const query = new URL(req.url, "http://localhost").searchParams.get("text");
    const pickup = query.includes("Pickup");
    res.end(JSON.stringify({ features: [{
      geometry: { coordinates: pickup ? [76.2, 23.2] : [76.4, 23.4] },
      properties: { label: pickup ? "Fixture Pickup" : "Fixture Drop" },
    }] }));
    return;
  }
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const { coordinates } = JSON.parse(Buffer.concat(chunks));
  if (coordinates[1][0] === 76.6) {
    res.statusCode = 404;
    res.end("{}");
    return;
  }
  res.end(JSON.stringify({ features: [{
    geometry: { type: "LineString", coordinates },
    properties: { summary: { distance: 8000, duration: 600 } },
  }] }));
});

async function listen(server) {
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  return "http://127.0.0.1:" + server.address().port;
}

async function run() {
  process.env.OPENROUTESERVICE_BASE_URL = await listen(fixture);
  const { prisma } = require(path.join(backend, "backend/prisma"));
  const app = require(path.join(backend, "backend/app"));
  app.locals.prisma = prisma;
  const server = createServer(app);
  const api = await listen(server);
  const next = spawn(process.execPath, ["node_modules/next/dist/bin/next", "dev", "-H", "127.0.0.1", "-p", "3138"], {
    cwd: frontend, windowsHide: true, stdio: "inherit",
    env: { ...process.env, NEXT_PUBLIC_API_BASE: api, NEXT_PUBLIC_SUPPORT_API_BASE: api, NEXT_DIST_DIR: ".next/transport-v1-qa" },
  });

  const prefix = "/api/v1";
  let admin;
  let browser;
  async function call(route, { data, token, verified, status = 200, method = data ? "POST" : "GET" } = {}) {
    const response = await fetch(api + prefix + route, {
      method, headers: { "Content-Type": "application/json", ...(token ? { Authorization: "Bearer " + token } : {}),
        ...(verified ? { "X-TownNeed-Transport-Session": verified } : {}) },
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
  async function issue(token, contactNumber) {
    return (await call("/admin/transport/verification-codes", { token, data: { contactNumber } })).data.code;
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
    await call(transport + "/bookings", { token: customer.token, status: 401 });
    const otherCode = await issue(admin.token, otherPhone);
    const otherVerified = (await call(transport + "/verification", { token: other.token, data: { code: otherCode } })).data.token;
    await call(transport + "/verification", { token: other.token, data: { code: otherCode }, status: 401 });
    await call(transport + "/bookings", { token: customer.token, verified: otherVerified, status: 401 });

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
    await customerPage.route("https://tile.openstreetmap.org/**", (route) => route.abort());
    await adminPage.addInitScript((token) => sessionStorage.setItem("admin-auth", JSON.stringify({ token, user: { name: "QA Admin" } })), admin.token);
    // Start checkout anonymously.

    await adminPage.goto(origin + "/admin/transport/bookings");
    await adminPage.locator("[name=contactNumber]").fill(contactNumber);
    await adminPage.getByRole("button", { name: "Generate phone verification code" }).click();
    const code = await adminPage.locator('[role=status] strong').innerText();

    await customerPage.goto(origin + "/transport?subcategory=" + child.id);
    for (const entry of ["Pickup", "Drop"]) {
      const group = customerPage.locator("fieldset").filter({ has: customerPage.getByText(entry, { exact: true }) });
      await customerPage.getByLabel(entry + " address search").fill("Fixture " + entry);
      await group.getByRole("button", { name: "Search", exact: true }).click();
      await group.getByRole("button", { name: "Fixture " + entry, exact: true }).click();
    }
    await customerPage.getByRole("button", { name: "Calculate road distance" }).click();
    assert.equal(await customerPage.getByLabel("Verification code").count(), 0);
    await customerPage.locator("[name=goods]").fill("Boxes");
    await customerPage.locator("[name=weight]").fill("20");
    await customerPage.getByRole("textbox", { name: "Goods description" }).fill("Keep upright");
    await customerPage.locator("[name=helper]").check();
    await customerPage.locator("[name=instructions]").fill("Use the side gate");
    await customerPage.getByRole("button", { name: "Calculate fare", exact: true }).click();
    await customerPage.getByText("₹156.00", { exact: true }).waitFor();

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

    const publicQuote = (await call(transport + "/fare-estimate", { data: trial })).data;
    assert.equal(publicQuote.fare.totalMinor, 15600);
    assert.equal(publicQuote.customerMobile, undefined);
    assert.equal(await prisma.transportFareQuote.count({ where: { cityKey } }), 0);
    assert.equal(await customerPage.evaluate(() => sessionStorage.getItem("townneed-auth")), null);
    await call(transport + "/bookings", { token: customer.token, status: 401,
      data: { quoteId: publicQuote.id, quoteToken: publicQuote.quoteToken } });
    await customerPage.getByRole("button", { name: "Confirm cash booking" }).click();
    await customerPage.getByLabel("TownNeed phone number").fill(contactNumber);
    await customerPage.getByRole("button", { name: "Continue with phone" }).click();
    await customerPage.getByLabel("Verification code").fill(code);
    await customerPage.getByRole("button", { name: "Verify phone" }).click();
    await customerPage.getByRole("button", { name: "Verify phone" }).waitFor({ state: "hidden" });
    const verified = await customerPage.evaluate(() => sessionStorage.getItem("townneed-transport-session"));
    const { signJwt } = require(path.join(backend, "backend/auth"));
    const quoteKey = createHmac("sha256", process.env.TRANSPORT_SESSION_SECRET).update("transport-fare-quote").digest("hex");
    const expiredToken = signJwt({ ...publicQuote, type: "transport-fare-quote" }, quoteKey, -60);
    const tamperedParts = publicQuote.quoteToken.split(".");
    tamperedParts[2] = (tamperedParts[2][0] === "A" ? "B" : "A") + tamperedParts[2].slice(1);
    for (const quoteToken of [expiredToken, tamperedParts.join(".")]) {
      await call(transport + "/bookings", { token: customer.token, verified, status: 409,
        data: { quoteId: publicQuote.id, quoteToken } });
    }
    await prisma.transportFareRule.update({ where: { cityKey_vehicleTypeId: { cityKey, vehicleTypeId: type.id } }, data: { startingMinor: 5500 } });
    await customerPage.getByRole("button", { name: "Confirm cash booking" }).click();
    await customerPage.getByRole("heading", { name: "Ride requested" }).waitFor();
    const trip = await prisma.transportBooking.findFirstOrThrow({ where: { cityKey } });
    assert.equal(trip.fare.totalMinor, 15600);
    const repeated = await Promise.all([1, 2].map(() => call(transport + "/bookings", { token: customer.token, verified, data: { quoteId: trip.quoteId } })));
    assert.ok(repeated.every(({ data }) => data.id === trip.id));
    await call(transport + "/bookings/" + trip.id, { token: other.token, verified: otherVerified, status: 404 });
    await call(dispatch + trip.id, { token: customer.token, status: 403 });
    await call(dispatch + trip.id + "/actions", { token: admin.token, status: 409, data: { action: "complete", version: 0 } });

    const competingQuote = (await call(transport + "/fare-estimate", { token: customer.token, verified, data: trial })).data;
    assert.equal(competingQuote.fare.totalMinor, 17100);
    const createdTogether = await Promise.all([1, 2].map(() =>
      call(transport + "/bookings", { token: customer.token, verified, data: { quoteId: competingQuote.id, quoteToken: competingQuote.quoteToken } })));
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
    const otherTrip = await call(transport + "/bookings/" + competingTrip.id + "/cancel", { token: customer.token, verified, data: { reason: "Change of travel plan" } });
    assert.equal(otherTrip.data.status, "cancelled");

    await adminPage.goto(origin + dispatch + trip.id);
    await adminPage.locator("[name=vehicleId]").selectOption(String(vehicleId));
    await adminPage.getByRole("button", { name: "Assign Driver", exact: true }).click();
    await adminPage.getByRole("heading", { name: "Driver Assigned" }).waitFor();
    await adminPage.getByRole("button", { name: "Share on WhatsApp" }).click();
    const share = new URL(await adminPage.getByRole("link", { name: "Open WhatsApp" }).getAttribute("href"));
    assert.equal(share.origin + share.pathname, "https://wa.me/918888888880");
    const message = share.searchParams.get("text");
    for (const value of [trip.id, contactNumber, "Fixture Pickup", "Fixture Drop", "8.00 km", "10 min", "₹156.00", "Payment: Cash", "Boxes", "Use the side gate"]) {
      assert.ok(message.includes(value), "Missing message field: " + value);
    }
    assert.equal((message.match(/https:\/\/www.openstreetmap.org/g) || []).length, 2);
    const beforeShare = (await call(dispatch + trip.id, { token: admin.token })).data;
    await adminPage.context().route("https://wa.me/**", (route) => route.abort());
    await adminPage.getByRole("link", { name: "Open WhatsApp" }).click();
    const afterShare = (await call(dispatch + trip.id, { token: admin.token })).data;
    assert.equal(afterShare.version, beforeShare.version);
    assert.equal((await call(transport + "/bookings/" + trip.id, { token: customer.token, verified })).data.driver, null);

    await adminPage.locator("[name=vehicleId]").selectOption(String(vendors[1].transportVehicles[0].id));
    await adminPage.getByRole("button", { name: "Reassign Driver" }).click();
    await adminPage.getByText("Assigned driver · " + vendors[1].name, { exact: false }).waitFor();
    const current = (await call(dispatch + trip.id, { token: admin.token })).data;
    await call(dispatch + trip.id + "/actions", { token: admin.token, status: 409, data: {
      action: "confirm", version: current.version, assignmentId: beforeShare.assignments[0].id, channel: "phone",
    } });
    await adminPage.locator("[name=channel]").selectOption("phone");
    await adminPage.getByRole("button", { name: "Confirm Driver Acceptance" }).click();
    await adminPage.getByRole("heading", { name: "Driver Confirmed" }).waitFor();
    await customerPage.goto(origin + "/bookings?type=transport");
    await customerPage.getByText(vendors[1].name, { exact: false }).waitFor();
    await adminPage.getByRole("button", { name: "Mark Picked Up" }).click();
    await adminPage.getByRole("button", { name: "Mark Completed" }).click();
    await adminPage.getByRole("button", { name: "Confirm Cash Collected" }).click();
    await adminPage.getByText("Cash Collected", { exact: true }).waitFor();
    await customerPage.reload();
    await customerPage.getByText("₹156.00 · Cash Collected", { exact: true }).waitFor();
    await responsive(customerPage, "transport-my-bookings");
    await responsive(adminPage, "transport-admin-completed");
    await customerPage.goto(origin + "/bookings");
    await customerPage.getByRole("button", { name: /^Completed/ }).click();
    await customerPage.getByText(existingBooking.data.reference || existingBooking.data.bookingId, { exact: true }).waitFor();

    await responsive(customerPage, "service-my-bookings");
    while (upstreamRequests < 8) {
      await call(transport + "/route", { data: { ...trial, drop: [76.5, 23.4 + upstreamRequests / 1000] } });
    }
    const limited = await fetch(api + prefix + transport + "/route", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...trial, drop: [76.55, 23.45] }),
    });
    assert.equal(limited.status, 429);
    assert.ok(Number(limited.headers.get("retry-after")) > 0);
    assert.equal(upstreamRequests, 8);
    await call(transport + "/fare-estimate", { data: trial });
    let cachedRateLimited = false;
    for (let attempt = 0; attempt < 31; attempt += 1) {
      const response = await fetch(api + prefix + transport + "/fare-estimate", {
        method: "POST", headers: { "Content-Type": "application/json", "X-Forwarded-For": "192.0.2." + (attempt + 1) },
        body: JSON.stringify(trial),
      });
      if (response.status === 429) {
        assert.ok(Number(response.headers.get("retry-after")) > 0);
        cachedRateLimited = true;
        break;
      }
      assert.equal(response.status, 200);
    }
    assert.ok(cachedRateLimited, "Cached anonymous requests must also be rate limited");
    assert.equal(upstreamRequests, 8);
    console.log("Transport Playwright passed: anonymous quotes, checkout verification, session reuse, rate limiting, manual dispatch, WhatsApp, private bookings, service regression, and seven widths.");
  } finally {
    if (browser) await browser.close();
    next.kill();
    await Promise.all([server, fixture].map((item) => new Promise((resolve) => item.close(resolve))));
    await prisma.$disconnect();
  }
}

run().catch((error) => { console.error(error); process.exitCode = 1; });
