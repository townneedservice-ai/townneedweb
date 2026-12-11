const assert = require("node:assert/strict");
const { createServer } = require("node:http");
const { once } = require("node:events");
const { randomBytes, randomInt, randomUUID } = require("node:crypto");
const { spawn } = require("node:child_process");
const { setTimeout: pause } = require("node:timers/promises");
const path = require("node:path");
const fs = require("node:fs");
const { chromium } = require("playwright-core");

const frontend = path.resolve(__dirname, "..");
const backend = path.resolve(frontend, "../townneed-backend-main");
const database = new URL(process.env.TOWNNEED_TRANSPORT_TEST_DATABASE_URL || "postgresql://127.0.0.1/invalid");
assert.ok(["127.0.0.1", "localhost"].includes(database.hostname) && database.pathname === "/townneed_transport_test",
  "Point TOWNNEED_TRANSPORT_TEST_DATABASE_URL to the disposable townneed_transport_test database.");
const origin = "http://127.0.0.1:3143";
Object.assign(process.env, {
  DATABASE_URL: database.href, CORS_ORIGIN: origin, JWT_SECRET: randomBytes(32).toString("hex"),
  TRANSPORT_SESSION_SECRET: randomBytes(32).toString("hex"), GOOGLE_MAPS_API_KEY: "",
  TELEGRAM_BOT_TOKEN: "", TELEGRAM_CHAT_ID: "", ADMIN_EMAIL: "wallet-test@example.invalid",
  ADMIN_PASSWORD: randomBytes(32).toString("hex"),
});

async function run() {
  const { prisma: db } = require(path.join(backend, "backend/prisma"));
  const maps = require(path.join(backend, "backend/transport/googlemaps"));
  const productionProvider = maps.createGoogleMapsProvider;
  maps.createGoogleMapsProvider = () => ({ route: async (pickup, drop) => ({
    geometry: { type: "LineString", coordinates: [pickup, drop] }, distanceMetres: 1000, durationSeconds: 180,
  }) });
  let app;
  try { app = require(path.join(backend, "backend/app")); }
  finally { maps.createGoogleMapsProvider = productionProvider; }
  app.locals.prisma = db;
  const server = createServer(app);
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const api = "http://127.0.0.1:" + server.address().port;
  const wallet = "/admin/transport/wallet";
  const dispatch = "/admin/transport/bookings/";
  let browser, next;
  async function fetchApi(route, options = {}) {
    const { body, method = body ? "POST" : "GET", token } = options;
    const form = body instanceof FormData;
    return fetch(api + "/api/v1" + route, { method, headers: {
      ...(body && !form ? { "Content-Type": "application/json" } : {}),
      ...(token ? { Authorization: "Bearer " + token } : {}),
    }, body: form ? body : body ? JSON.stringify(body) : undefined });
  }
  async function call(route, options = {}) {
    const response = await fetchApi(route, options);
    const result = await response.json();
    assert.equal(response.status, options.status || 200, route + ": " + JSON.stringify(result));
    return result;
  }

  try {
    const admin = await call("/admin/login", { body: { email: process.env.ADMIN_EMAIL, password: process.env.ADMIN_PASSWORD } });
    const adminToken = admin.token;
    const customer = await call("/auth/login", { body: { contactNumber: String(randomInt(9000000000, 9999999999)) } });
    const token = customer.token;
    await call(wallet + "/drivers", { status: 401 });
    await call(wallet + "/drivers", { token, status: 403 });
    const defaults = (await call(wallet + "/settings", { token: adminToken })).data.settings;
    assert.equal(defaults.enabled, false);
    const initial = (await call(wallet + "/revenue", { token: adminToken })).data;

    const suffix = randomBytes(4).toString("hex");
    const city = "Wallet QA " + suffix;
    const cityKey = city.toLowerCase();
    await db.city.create({ data: { key: cityKey, name: city } });
    const boundary = { type: "Polygon", coordinates: [[[76, 23], [77, 23], [77, 24], [76, 24], [76, 23]]] };
    await db.transportServiceArea.create({ data: { cityKey, boundary, active: true } });
    const category = await db.category.create({ data: { label: "Wallet Transport " + suffix, bookingType: "transport", meta: "", icon: "car" } });
    const child = await db.category.create({ data: { label: "Wallet Auto " + suffix, parentId: category.id, meta: "", icon: "car" } });
    const type = await db.transportVehicleType.create({ data: { subcategoryId: child.id, active: true, passengerCapacity: 3 } });
    const optionKey = { cityKey, vehicleTypeId: type.id };
    await db.transportCityVehicle.create({ data: { ...optionKey, active: true, fareRule: { create: { active: true,
      startingMinor: 4000, perKmMinor: 1200, minimumMinor: 5000,
    } } } });
    const fareScope = "city:" + cityKey;
    function configureFee(amount) {
      const config = { platformFee: { enabled: Boolean(amount), type: "fixed", valueMinor: amount },
        tax: { enabled: Boolean(amount), name: "QA tax", percentBps: 2000, base: "platform_only" } };
      return db.transportFeeTaxConfig.upsert({ where: { scope: fareScope }, create: { scope: fareScope, cityKey, config }, update: { config } });
    }
    await configureFee(2500);
    const vendors = await Promise.all(["Driver One", "Driver Two"].map((name, idx) => db.vendor.create({ data: {
      name: name + " " + suffix, category: category.label, city, zone: city, rating: 0, jobs: 0, status: "online",
      distanceKm: 0, price: 0, badge: "", mobileNumber: "120255501" + (31 + idx), whatsappNumber: "120255501" + (31 + idx),
      transportVerification: "verified", transportVehicles: { create: {
        vehicleTypeId: type.id, registrationNumber: "WALLET" + suffix + idx, passengerCapacity: 3,
        active: true, verification: "verified",
      } },
    }, include: { transportVehicles: true } })));
    const [first, second] = vendors;
    const vehicleId = (driver) => driver.transportVehicles[0].id;
    const trip = { cityKey, pickup: [76.2, 23.2], drop: [76.4, 23.4], vehicleTypeId: type.id, passengers: 1 };
    const route = (await call("/transport/route", { body: trip })).data;
    async function book() {
      const quote = (await call("/transport/fare-estimate", { body: { ...trip, routeToken: route.routeToken } })).data;
      return (await call("/transport/bookings", { token, body: {
        quoteId: quote.id, quoteToken: quote.quoteToken, customerName: "Wallet QA Customer",
      } })).data;
    }
    const uncharged = await book();
    assert.equal((await db.transportBooking.findUnique({ where: { id: uncharged.id } })).walletAssessment, null);

    const settings = { enabled: true, minimumRechargeMinor: 100, recommendedRechargeMinor: 20000,
      minimumAssignmentMinor: 1000, lowBalanceMinor: 10000, taxSettlement: "all", taxApproval: "Local QA approval only" };
    await call(wallet + "/settings", { method: "PUT", token: adminToken, status: 400, body: {
      cityKey, settings: { ...settings, taxApproval: "" },
    } });
    await call(wallet + "/settings", { method: "PUT", token: adminToken, body: { cityKey, settings } });

    async function act(item, action, extra = {}, status = 200) {
      const current = item.assignments?.find((row) => !row.releasedAt);
      const result = await call(dispatch + item.id + "/actions", { token: adminToken, status, body: {
        action, version: item.version ?? 0, assignmentId: current?.id, ...extra,
      } });
      return result.data;
    }
    let old = await act(uncharged, "assign", { vehicleId: vehicleId(first) });
    assert.equal(await db.transportWalletHold.count({ where: { bookingId: old.id } }), 0);
    old = await act(old, "cancel", { reason: "Historical booking QA" });
    assert.equal(old.status, "cancelled");

    const rechargeBody = (driver, amountMinor, reference = randomUUID()) => ({
      vendorId: driver.id, amountMinor, requestKey: randomUUID(), paymentMethod: "upi",
      paymentReference: reference, paymentReceivedAt: "2020-01-01", remarks: "Local QA payment",
    });
    const firstPayment = rechargeBody(first, 20000);
    const upload = new FormData();
    for (const [key, value] of Object.entries(firstPayment)) upload.set(key, value);
    upload.set("receipt", new Blob(["%PDF-1.7\nTest receipt"], { type: "application/pdf" }), "receipt.pdf");
    const rechargeOne = (await call(wallet + "/recharges", { token: adminToken, body: upload })).data;
    assert.equal((await call(wallet + "/recharges", { token: adminToken, body: firstPayment })).data.id, rechargeOne.id);
    assert.equal((await call(wallet + "/recharges", { token: adminToken, body: { ...firstPayment, requestKey: randomUUID() } })).data.id, rechargeOne.id);
    await call(wallet + "/recharges", { token: adminToken, status: 409, body: { ...firstPayment, vendorId: second.id } });
    assert.equal((await fetchApi(wallet + "/ledger/" + rechargeOne.id + "/receipt", { token: adminToken })).status, 200);
    assert.equal((await fetchApi(wallet + "/ledger/" + rechargeOne.id + "/receipt?attachment=1", { token: adminToken })).status, 200);

    const ride = await book();
    const competing = await book();
    await act(ride, "assign", { vehicleId: vehicleId(second) }, 409);
    const assignmentAttempts = await Promise.all([ride, competing].map((item) => fetchApi(dispatch + item.id + "/actions", {
      token: adminToken, body: { action: "assign", version: 0, vehicleId: vehicleId(first) },
    })));
    assert.deepEqual(assignmentAttempts.map((res) => res.status).sort(), [200, 409]);
    let winner = (await assignmentAttempts.find((res) => res.ok).json()).data;
    const loser = winner.id === ride.id ? competing : ride;
    assert.equal((await db.transportWallet.findUnique({ where: { vendorId: first.id } })).reservedMinor, 3000);
    await configureFee(4000);
    await call(wallet + "/recharges", { token: adminToken, body: rechargeBody(second, 10000) });
    winner = await act(winner, "reassign", { vehicleId: vehicleId(second) });
    assert.equal((await db.transportWallet.findUnique({ where: { vendorId: first.id } })).reservedMinor, 0);
    assert.equal((await db.transportWallet.findUnique({ where: { vendorId: second.id } })).reservedMinor, 3000);
    let cancelRide = await act(loser, "assign", { vehicleId: vehicleId(first) });
    cancelRide = await act(cancelRide, "cancel", { reason: "Release test" });
    assert.equal(cancelRide.status, "cancelled");
    await act(cancelRide, "cancel", { reason: "Repeated cancellation" }, 409);
    assert.equal((await db.transportWallet.findUnique({ where: { vendorId: first.id } })).balanceMinor, 20000);
    assert.equal((await db.transportWallet.findUnique({ where: { vendorId: first.id } })).reservedMinor, 0);
    winner = await act(winner, "confirm", { channel: "phone" });
    winner = await act(winner, "pickup");
    const pickupStatus = winner;
    winner = await act(winner, "complete");
    assert.equal(winner.walletDispatch.hold, null);
    assert.deepEqual(winner.walletDispatch.settlement.map((entry) => entry.kind).sort(), ["fee", "tax"]);
    await act(pickupStatus, "complete", {}, 409);
    winner = await act(winner, "cash");
    const deductions = await db.transportWalletEntry.findMany({ where: { bookingId: winner.id, kind: { in: ["fee", "tax"] } } });
    assert.deepEqual(deductions.map((entry) => [entry.kind, entry.amountMinor]).sort(), [["fee", 2500], ["tax", 500]]);
    assert.equal((await db.transportWallet.findUnique({ where: { vendorId: second.id } })).balanceMinor, 7000);
    assert.equal(await db.transportWalletHold.count({ where: { bookingId: winner.id } }), 0);
    const statement = (await call(wallet + "/statements/" + winner.id, { token: adminToken })).data;
    assert.equal(statement.platformFeeMinor, 2500);
    assert.equal(statement.taxMinor, 500);
    assert.equal(statement.availableMinor, 7000);

    const originalFee = deductions.find((entry) => entry.kind === "fee");
    const reversal = { kind: "reversal", entryId: originalFee.id, requestKey: randomUUID(), remarks: "Local QA reversal" };
    const reversed = (await call(wallet + "/drivers/" + second.id + "/adjustments", { token: adminToken, body: reversal })).data;
    assert.equal(reversed.feeRevenueMinor, -2500);
    assert.equal((await call(wallet + "/drivers/" + second.id + "/adjustments", { token: adminToken, body: reversal })).data.id, reversed.id);
    await call(wallet + "/drivers/" + second.id + "/adjustments", { token: adminToken, status: 409, body: { ...reversal, requestKey: randomUUID() } });
    await call(wallet + "/drivers/" + second.id + "/adjustments", { token: adminToken, body: {
      kind: "refund", amountMinor: 1000, remarks: "Local QA refund", requestKey: randomUUID(),
    } });
    assert.equal((await db.transportWallet.findUnique({ where: { vendorId: second.id } })).balanceMinor, 8500);
    await assert.rejects(db.transportWalletEntry.update({ where: { id: reversed.id }, data: { remarks: "Edited" } }));
    await assert.rejects(db.transportWalletEntry.delete({ where: { id: reversed.id } }));
    const exported = await fetchApi(wallet + "/ledger.csv?vendorId=" + second.id, { token: adminToken });
    assert.equal(exported.status, 200);
    assert.match(await exported.text(), /reversal/);

    await configureFee(0);
    const zero = await book();
    const assignedZero = await act(zero, "assign", { vehicleId: vehicleId(first) });
    assert.equal(await db.transportWalletHold.count({ where: { bookingId: zero.id } }), 0);
    let completedZero = await act(assignedZero, "confirm", { channel: "phone" });
    completedZero = await act(completedZero, "pickup");
    completedZero = await act(completedZero, "complete");
    assert.equal(completedZero.status, "completed");
    assert.equal(await db.transportWalletEntry.count({ where: { bookingId: zero.id } }), 0);
    const revenue = (await call(wallet + "/revenue", { token: adminToken })).data;
    assert.equal(Number(revenue.rechargedMinor) - Number(initial.rechargedMinor), 30000);
    assert.equal(Number(revenue.earnedMinor) - Number(initial.earnedMinor), 2500);
    assert.equal(Number(revenue.netRevenueMinor) - Number(initial.netRevenueMinor), 0);
    assert.equal(Number(revenue.taxMinor) - Number(initial.taxMinor), 500);
    assert.equal(Number(revenue.balanceMinor) - Number(initial.balanceMinor), 28500);
    assert.equal(Number(revenue.refundedMinor) - Number(initial.refundedMinor), 1000);
    assert.equal(revenue.reconciled, true);
    assert.equal(String(revenue.reservedMinor), revenue.holdTotalMinor);
    console.log("Wallet API passed: Rs 300 recharge, Rs 25 gross fee, Rs 0 net after reversal, Rs 5 tax, Rs 10 refund, Rs 285 liability, Rs 0 reserved for the test rides.");

    next = spawn(process.execPath, ["node_modules/next/dist/bin/next", "dev", "-H", "127.0.0.1", "-p", "3143"], {
      cwd: frontend, windowsHide: true, stdio: "inherit",
      env: { ...process.env, NEXT_PUBLIC_API_BASE: api, NEXT_PUBLIC_SUPPORT_API_BASE: api,
        NEXT_PUBLIC_GOOGLE_MAPS_API_KEY: "", NEXT_DIST_DIR: ".next/wallet-qa" },
    });
    let ready = false;
    for (let i = 0; i < 50 && !ready; i++) {
      ready = await fetch(origin + "/admin/transport/wallet", { signal: AbortSignal.timeout(30000) })
        .then((response) => response.ok).catch(() => false);
      if (!ready) await pause(500);
    }
    assert.ok(ready, "Wallet test frontend could not start.");
    browser = await chromium.launch({ channel: "chrome", headless: true });
    const page = await browser.newPage();
    page.setDefaultTimeout(18000);
    await page.addInitScript(({ token, user }) => sessionStorage.setItem("admin-auth", JSON.stringify({ token, user })),
      { token: adminToken, user: admin.data });
    await page.goto(origin + "/admin/transport/wallet");
    const browserErrors = [];
    page.on("pageerror", (error) => browserErrors.push(error.message));
    const artifacts = process.env.TOWNNEED_WALLET_ARTIFACTS;
    if (artifacts) fs.mkdirSync(artifacts, { recursive: true });
    const capture = async (name) => {
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), name + " horizontal overflow");
      if (artifacts) await page.screenshot({ path: path.join(artifacts, name + ".png"), fullPage: true, animations: "disabled" });
    };
    await page.setViewportSize({ width: 1440, height: 960 });
    await page.getByLabel("Search", { exact: true }).fill(second.name);
    await page.getByRole("button", { name: "Apply filters" }).click();
    await page.getByRole("button", { name: "Recharge " + second.name }).click();
    const dialog = page.getByRole("dialog", { name: "Recharge driver wallet" });
    await dialog.getByRole("button", { name: "₹200", exact: true }).click();
    assert.equal(await dialog.getByRole("spinbutton", { name: "Amount (₹)" }).inputValue(), "200");
    await dialog.getByRole("radio", { name: "UPI" }).check();
    assert.equal(await dialog.getByLabel("Payment reference").getAttribute("required"), "");
    await dialog.getByRole("radio", { name: "Cash" }).check();
    assert.equal(await dialog.getByLabel(/Payment reference/).getAttribute("required"), null);
    await capture("wallet-recharge-desktop");
    await page.setViewportSize({ width: 390, height: 960 });
    await capture("wallet-recharge-mobile");
    await page.setViewportSize({ width: 1440, height: 960 });
    await dialog.getByRole("spinbutton", { name: "Amount (₹)" }).fill("25.00");
    await page.route("**/wallet/recharges", async (route) => {
      const response = await route.fetch();
      assert.ok(response.ok());
      await route.abort("failed");
    }, { times: 1 });
    await dialog.getByRole("button", { name: "Confirm recharge" }).click();
    await dialog.getByRole("alert").waitFor();
    await dialog.getByRole("button", { name: "Confirm recharge" }).click();
    await page.getByText("Recharge recorded successfully.").waitFor();
    assert.equal(await dialog.count(), 0);
    const receipt = page.waitForEvent("download");
    await page.getByRole("button", { name: "Download recharge receipt" }).click();
    assert.match((await receipt).suggestedFilename(), /^recharge-.*\.txt$/);
    await page.getByRole("button", { name: "Dismiss notification" }).click();
    await page.getByRole("button", { name: "View details for " + second.name }).click();
    await page.getByRole("heading", { name: second.name, exact: true }).waitFor();
    const driverEntries = (await call(wallet + "/ledger?vendorId=" + second.id, { token: adminToken })).data.rows;
    const matchingRecharges = driverEntries.filter((entry) => entry.kind === "recharge" && entry.amountMinor === 2500);
    assert.equal(matchingRecharges.length, 1);
    const [cash] = matchingRecharges;
    assert.match(cash.paymentReference, /^CASH-/);
    const cashRetry = new FormData();
    Object.entries({ vendorId: second.id, amountMinor: 2500, paymentMethod: "cash",
      paymentReceivedAt: cash.paymentReceivedAt.slice(0, 10), requestKey: cash.submissionId,
    }).forEach(([key, value]) => cashRetry.set(key, value));
    assert.equal((await call(wallet + "/recharges", { body: cashRetry, token: adminToken })).data.id, cash.id);
    const statementDownload = page.waitForEvent("download");
    await page.getByRole("button", { name: "Download wallet statement" }).click();
    assert.equal((await statementDownload).suggestedFilename(), "driver-wallet-" + second.id + ".csv");
    await page.getByRole("button", { name: "Details", exact: true }).first().click();
    await page.getByRole("dialog", { name: "Transaction details" }).waitFor();
    await page.keyboard.press("Escape");
    await capture("wallet-driver-detail-desktop");
    page.once("dialog", (confirmation) => confirmation.dismiss());
    await page.getByRole("button", { name: "Pause wallet" }).click();
    await page.getByRole("button", { name: "Pause wallet" }).waitFor();
    page.once("dialog", (confirmation) => confirmation.accept());
    await page.getByRole("button", { name: "Pause wallet" }).click();
    await page.getByRole("button", { name: "Activate wallet" }).waitFor();
    page.once("dialog", (confirmation) => confirmation.accept());
    await page.getByRole("button", { name: "Activate wallet" }).click();
    await page.getByRole("button", { name: "Pause wallet" }).waitFor();
    await page.getByRole("button", { name: "Dismiss notification" }).click();
    await page.getByRole("button", { name: "All driver wallets" }).click();
    await page.getByLabel("Search", { exact: true }).fill(second.name);
    await page.getByRole("button", { name: "Apply filters" }).click();
    await page.getByRole("button", { name: "View details for " + second.name }).waitFor();
    for (const width of [1440, 768, 390]) {
      await page.setViewportSize({ width, height: 960 });
      await capture("wallet-drivers-" + width);
    }
    await page.getByRole("button", { name: "Clear filters" }).click();
    assert.equal(await page.getByLabel("Search", { exact: true }).inputValue(), "");
    for (const [label, name, ready] of [
      ["Transaction ledger", "ledger", () => page.getByRole("button", { name: "Details", exact: true }).first()],
      ["Revenue & earnings", "revenue", () => page.getByText(/Ledger reconciliation matched/)],
      ["Wallet settings", "settings", () => page.getByRole("button", { name: "Save wallet settings" })],
    ]) {
      await page.getByRole("button", { name: label, exact: true }).click();
      for (const width of [1440, 390]) {
        await page.setViewportSize({ width, height: 960 });
        await ready().waitFor();
        await capture("wallet-" + name + "-" + width);
      }
    }
    const filtered = (await call(wallet + "/revenue?from=2000-01-01&to=2000-01-02", { token: adminToken })).data;
    assert.equal(filtered.netRevenueMinor, "0");
    assert.equal(filtered.rechargedMinor, "0");
    assert.equal(filtered.taxMinor, "0");
    assert.equal(filtered.balanceMinor, revenue.balanceMinor + 2500);
    assert.equal(filtered.reconciled, true);
    assert.deepEqual(filtered.groups, []);
    assert.deepEqual(filtered.periods, []);
    await page.goto(origin + dispatch + winner.id);
    await page.getByRole("heading", { name: "Wallet settlement", exact: true }).waitFor();
    assert.equal(await page.getByRole("link", { name: "View Wallet Transaction" }).count(), 3);
    if (process.env.TOWNNEED_DISPATCH_SHOTS) await page.screenshot({
      path: path.join(process.env.TOWNNEED_DISPATCH_SHOTS, "after-wallet-settlement.png"), fullPage: true,
    });
    await page.getByRole("link", { name: "View Wallet Transaction" }).first().click();
    await page.getByRole("heading", { name: "Transactions", exact: true }).waitFor();

    await configureFee(2500);
    const cancellation = await book();
    await page.goto(origin + dispatch + cancellation.id);
    await page.locator("input[name=vehicleId][value='" + vehicleId(first) + "']").check();
    await page.getByText("Total required reservation", { exact: true }).waitFor();
    if (process.env.TOWNNEED_DISPATCH_SHOTS) await page.screenshot({
      path: path.join(process.env.TOWNNEED_DISPATCH_SHOTS, "after-wallet-preview.png"), fullPage: true,
    });
    await page.getByRole("button", { name: "Assign Driver", exact: true }).click();
    await page.getByRole("dialog", { name: "Confirm Driver Assignment" }).getByRole("button", { name: "Confirm Driver Assignment" }).click();
    await page.getByText("Reserved wallet amount", { exact: false }).waitFor();
    await page.getByRole("button", { name: "Cancel Booking", exact: true }).click();
    const cancelDialog = page.getByRole("dialog", { name: "Cancel Booking" });
    await cancelDialog.getByText(/will be released/).waitFor();
    await cancelDialog.getByLabel("Cancellation reason").fill("Admin UI regression");
    await cancelDialog.getByRole("button", { name: "Confirm cancellation" }).click();
    await page.getByText("Admin UI regression", { exact: true }).waitFor();
    assert.equal(await db.transportWalletHold.count({ where: { bookingId: cancellation.id } }), 0);
    assert.deepEqual(browserErrors, []);
    console.log("Wallet Playwright passed: recharge modal and receipt, driver details and statement, status confirmations, filters, date-scoped revenue, all four tabs, and three viewport widths.");
  } finally {
    if (browser) await browser.close();
    if (next) next.kill();
    await new Promise((resolve) => server.close(resolve));
    await db.$disconnect();
  }
}

run().catch((error) => { console.error(error); process.exitCode = 1; });
