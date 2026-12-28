const { chromium } = require("playwright-core");

async function main() {
  const executablePath = process.env.PLAYWRIGHT_EXECUTABLE_PATH || "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
  const browser = await chromium.launch({ headless: true, executablePath });
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await page.route("**/api/v1/customer/cities", (route) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ data: ["Agar"] }) }));
  await page.route("**/api/v1/vendor-agreement/current", (route) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ data: { version: "1.0-draft", published: false, draftWarning: true, content: "## 1. Definitions\n## 24. Contact Information" } }) }));
  const failures = [];
  page.on("console", (message) => { if (message.type() === "error") failures.push(message.text()); });
  await page.goto(process.env.TEST_BASE_URL || "http://localhost:3000/become-a-vendor", { waitUntil: "domcontentloaded" });
  await page.getByRole("button", { name: "Agar", exact: true }).first().click();
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await page.getByRole("heading", { name: "Become a Vendor" }).waitFor();
  await page.getByLabel("Mobile number *").fill("9876543210");
  await page.getByLabel("WhatsApp number *").fill("9876543210");
  await page.getByLabel("I have read, understood and agree to the TownNeed Vendor & Service Provider Agreement.").check();
  await page.screenshot({ path: require("path").join(require("os").tmpdir(), "townneed-vendor-registration-form.png"), fullPage: true });
  if (failures.length) throw new Error(`Browser console errors: ${failures.join(" | ")}`);
  await browser.close();
  console.log("vendor-registration.playwright: passed public form smoke");
}
main().catch((error) => { console.error(error.stack || error); process.exitCode = 1; });
