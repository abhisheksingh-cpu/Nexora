import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { chromium } from "playwright";

const baseUrl = process.env.BASE_URL || "http://127.0.0.1:3000";
const appUrl = new URL("/workspace/", baseUrl).toString();
const outputDir = new URL("../artifacts/", import.meta.url);
await mkdir(outputDir, { recursive: true });

let serverReady = false;
for (let attempt = 0; attempt < 60; attempt += 1) {
  try {
    const response = await fetch(baseUrl);
    if (response.ok) { serverReady = true; break; }
  } catch { /* Next.js is still starting. */ }
  await new Promise(resolve => setTimeout(resolve, 1000));
}
assert.ok(serverReady, "Next.js did not become ready within 60 seconds.");

const browser = await chromium.launch({ headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1 });
  await page.route("**/api/config", route => route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({ demo_mode: true, replay: true, scenarios: [
      { id: "checkout", title: "Sign up and check out", description: "Complete a sample purchase in the practice shop.", goal: "Complete the sample checkout." },
      { id: "healing", title: "Self-healing locators", description: "Watch the shop regenerate element ids and observe locator recovery.", goal: "Observe locator healing." },
      { id: "broken", title: "Find a bug", description: "Detect the intentionally broken checkout flow.", goal: "Find the checkout defect." }
    ] }),
  }));
  await page.route("**/api/runs**", route => route.request().method() === "POST"
    ? route.fulfill({ status: 202, contentType: "application/json", body: JSON.stringify({ run_id: "0123456789abcdef0123456789abcdef", status: "queued" }) })
    : route.fulfill({ status: 200, contentType: "application/json", body: "[]" }));

  const landingPage = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  await landingPage.goto(baseUrl, { waitUntil: "networkidle" });
  assert.match(await landingPage.locator("body").innerText(), /Ship with confidence/i, "Public landing page must communicate the Nexora product proposition.");
  assert.ok(await landingPage.getByRole("link", { name: /Get started|Open workspace|Launch workspace/i }).count() > 0, "Landing page must provide a clear path into the product workspace.");
  await landingPage.screenshot({ path: new URL("nexora-landing-desktop.png", outputDir).pathname, fullPage: true });
  const decomposition = await landingPage.locator(".nx-decompose").evaluate(element => ({
    top: element.getBoundingClientRect().top + window.scrollY,
    height: element.offsetHeight,
  }));
  for (const [label, progress] of [["start", 0.08], ["actions", 0.5], ["engine", 0.9]]) {
    await landingPage.evaluate(({ top, height, progress }) => {
      window.scrollTo(0, top + progress * Math.max(1, height - window.innerHeight));
    }, { ...decomposition, progress });
    await landingPage.waitForTimeout(220);
    const frame = await landingPage.evaluate(() => {
      const opacity = selector => {
        const element = document.querySelector(selector);
        return element ? Number.parseFloat(getComputedStyle(element).opacity) : null;
      };
      const sticky = document.querySelector(".nx-decompose-sticky").getBoundingClientRect();
      const stage = document.querySelector(".nx-decompose-stage").getBoundingClientRect();
      return {
        stickyTop: sticky.top,
        stageRight: stage.right,
        viewportWidth: document.documentElement.clientWidth,
        testPlanOpacity: opacity(".nx-code-stack"),
        engineOpacity: opacity(".nx-engine-core"),
      };
    });
    assert.ok(Math.abs(frame.stickyTop) <= 2, `Decomposition must remain pinned during the ${label} phase.`);
    assert.ok(frame.stageRight <= frame.viewportWidth, `Decomposition stage must stay inside the viewport during the ${label} phase.`);
    if (label === "actions") assert.ok(frame.testPlanOpacity >= 0.5, "Test-plan components must be visible during the action phase.");
    if (label === "engine") assert.ok(frame.engineOpacity >= 0.5, "Nexora Engine must assemble visibly at the end of the scroll story.");
    await landingPage.screenshot({ path: new URL(`nexora-scroll-${label}.png`, outputDir).pathname });
  }
  await landingPage.evaluate(() => window.scrollTo(0, 0));
  await landingPage.waitForTimeout(100);

  await landingPage.setViewportSize({ width: 390, height: 844 });
  await landingPage.waitForTimeout(100);
  const landingMobile = await landingPage.evaluate(() => ({ viewportWidth: document.documentElement.clientWidth, documentWidth: document.documentElement.scrollWidth }));
  assert.ok(landingMobile.documentWidth <= landingMobile.viewportWidth, "Marketing landing page overflows horizontally on mobile.");
  await landingPage.screenshot({ path: new URL("nexora-landing-mobile.png", outputDir).pathname, fullPage: true });
  await landingPage.close();

  await page.goto(appUrl, { waitUntil: "networkidle" });
  await page.locator(".tf-demo-picker").waitFor({ state: "visible" });
  assert.equal(await page.locator(".tf-demo-scenario").count(), 3, "Public demo must show all three supported scenarios.");
  assert.equal(await page.locator("#test-goal").count(), 0, "Public demo must not show an unsupported free-form URL/goal form.");
  await page.getByRole("button", { name: /Find a bug/ }).click();
  assert.equal(await page.getByRole("button", { name: /Find a bug/ }).getAttribute("aria-pressed"), "true", "Scenario selection must be interactive.");
  await page.getByRole("button", { name: /Sign up and check out/ }).click();
  assert.equal(await page.getByRole("button", { name: /Sign up and check out/ }).getAttribute("aria-pressed"), "true", "The default scenario must be reselectable.");
  await page.screenshot({ path: new URL("nexora-desktop.png", outputDir).pathname, fullPage: true });

  const disabledControls = await page.locator("button:visible:disabled, a:visible[aria-disabled='true']").evaluateAll(nodes =>
    nodes.map(node => (node.textContent || node.getAttribute("aria-label") || node.tagName).trim())
  );
  assert.deepEqual(disabledControls, [], "The home UI must not display inactive controls.");
  const unnamedControls = await page.locator("button:visible").evaluateAll(nodes =>
    nodes.filter(node => !(node.getAttribute("aria-label") || node.textContent || "").trim())
      .map(node => node.outerHTML)
  );
  const brokenLinks = await page.locator("a:visible").evaluateAll(nodes =>
    nodes.filter(node => !node.getAttribute("href")).map(node => node.textContent.trim())
  );
  assert.deepEqual(unnamedControls, [], "Every visible button must have an accessible name.");
  assert.deepEqual(brokenLinks, [], "Every visible link must have a destination.");

  const boxes = await page.evaluate(() => {
    const rect = selector => {
      const element = document.querySelector(selector);
      if (!element) throw new Error(`Missing layout element: ${selector}`);
      const box = element.getBoundingClientRect();
      return { x: box.x, y: box.y, width: box.width, height: box.height };
    };
    return {
      heading: rect(".tf-home-heading"),
      composer: rect(".tf-home-composer"),
      sidebar: rect(".tf-left"),
      viewportWidth: document.documentElement.clientWidth,
      documentWidth: document.documentElement.scrollWidth,
    };
  });
  assert.ok(Math.abs(boxes.heading.x - boxes.composer.x) <= 2, "Heading and composer left edges must align.");
  assert.ok(boxes.documentWidth <= boxes.viewportWidth, "Desktop layout must not overflow horizontally.");

  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(150);
  await page.screenshot({ path: new URL("nexora-mobile.png", outputDir).pathname, fullPage: true });
  const mobile = await page.evaluate(() => ({
    viewportWidth: document.documentElement.clientWidth,
    documentWidth: document.documentElement.scrollWidth,
    content: (() => {
      const box = document.querySelector(".tf-home-content").getBoundingClientRect();
      return { x: box.x, right: box.right, width: box.width };
    })(),
    navigation: [...document.querySelectorAll(".tf-top-links .tf-top-link")].map(link => {
      const box = link.getBoundingClientRect();
      return { label: link.textContent.trim(), left: box.left, right: box.right };
    }),
  }));
  assert.ok(mobile.documentWidth <= mobile.viewportWidth, "Mobile layout must not overflow horizontally.");
  assert.ok(mobile.content.x >= 0 && mobile.content.right <= mobile.viewportWidth, "Mobile content must stay inside the viewport.");
  assert.ok(mobile.navigation.length > 0, "Primary navigation must render on mobile.");
  assert.ok(mobile.navigation.every(link => link.label.length > 0 && link.left >= 0 && link.right <= mobile.viewportWidth && link.right > link.left), "Every rendered primary navigation link must have a label and remain visible without clipping on mobile.");

  const authPage = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  const authErrors = [];
  authPage.on("pageerror", error => authErrors.push(error.message));
  await authPage.route("**/api/config", route => route.fulfill({
    status: 200, contentType: "application/json",
    body: JSON.stringify({ demo_mode: false, replay: false, scenarios: [] })
  }));
  await authPage.route("**/api/auth/me", route => route.fulfill({
    status: 401, contentType: "application/json", body: JSON.stringify({ detail: "Not signed in" })
  }));
  await authPage.goto(appUrl, { waitUntil: "domcontentloaded" });
  await authPage.locator("#tf-account-heading").waitFor({ state: "visible" });
  await authPage.screenshot({ path: new URL("nexora-auth-desktop.png", outputDir).pathname, fullPage: true });
  await authPage.getByLabel("Email address").fill("qa@example.com");
  await authPage.locator("#tf-account-password").fill("shortpass");
  assert.equal(await authPage.locator("#tf-account-password").evaluate(input => input.checkValidity()), true, "Sign-in must not impose the registration-only 12-character password minimum.");
  await authPage.getByRole("button", { name: "Show password" }).click();
  assert.equal(await authPage.locator("#tf-account-password").getAttribute("type"), "text", "Password visibility toggle must work.");
  await authPage.getByRole("button", { name: "Hide password" }).click();
  assert.equal(await authPage.locator("#tf-account-password").getAttribute("type"), "password", "Password visibility toggle must restore masking.");
  await authPage.getByRole("button", { name: "Create a workspace" }).click();
  await authPage.locator("#tf-account-password").fill("shortpass");
  assert.equal(await authPage.locator("#tf-account-password").evaluate(input => input.checkValidity()), false, "Registration must enforce the 12-character password minimum.");
  await authPage.locator("#tf-account-password").fill("a-secure-password");
  assert.equal(await authPage.locator("#tf-account-password").evaluate(input => input.checkValidity()), true, "A compliant registration password must pass native validation.");
  await authPage.setViewportSize({ width: 390, height: 844 });
  const authMobile = await authPage.evaluate(() => ({
    viewportWidth: document.documentElement.clientWidth,
    documentWidth: document.documentElement.scrollWidth
  }));
  assert.ok(authMobile.documentWidth <= authMobile.viewportWidth, "Authentication screen overflows horizontally on mobile.");
  await authPage.screenshot({ path: new URL("nexora-auth-mobile.png", outputDir).pathname, fullPage: true });
  assert.deepEqual(authErrors, [], `Authentication browser errors: ${authErrors.join("; ")}`);
  await authPage.close();

  const settingsPage = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  await settingsPage.route("**/api/config", route => route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({ demo_mode: true, replay: true, scenarios: [
      { id: "checkout", title: "Sign up and check out", description: "Complete a sample purchase in the practice shop.", goal: "Complete the sample checkout." },
      { id: "healing", title: "Self-healing locators", description: "Watch the shop regenerate element ids and observe locator recovery.", goal: "Observe locator healing." },
      { id: "broken", title: "Find a bug", description: "Detect the intentionally broken checkout flow.", goal: "Find the checkout defect." }
    ] }),
  }));
  await settingsPage.route("**/api/runs**", route => route.fulfill({
    status: 200, contentType: "application/json", body: "[]"
  }));
  let preferenceReads = 0;
  await settingsPage.route("**/api/auth/preferences", route => {
    if (route.request().method() === "GET") {
      preferenceReads += 1;
      return route.fulfill(preferenceReads === 1
        ? { status: 503, contentType: "application/json", body: JSON.stringify({ detail: "Temporary service issue" }) }
        : { status: 200, contentType: "application/json", body: JSON.stringify({ profile: { firstName: "QA", lastName: "User" }, preferences: { toggles: {}, selects: {} } }) });
    }
    return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ saved: true }) });
  });
  await settingsPage.goto(new URL("/settings/", baseUrl).toString(), { waitUntil: "domcontentloaded" });
  await settingsPage.getByRole("status").filter({ hasText: "Could not load your profile" }).waitFor({ state: "visible" });
  assert.equal(await settingsPage.getByRole("button", { name: "Save changes" }).isDisabled(), true, "Saving must be disabled when profile data failed to load.");
  await settingsPage.getByRole("button", { name: "Retry" }).click();
  await settingsPage.waitForFunction(() => document.querySelector('input[autocomplete="given-name"]')?.value === "QA");
  assert.equal(await settingsPage.locator('input[autocomplete="given-name"]').inputValue(), "QA", "Retry must restore the saved profile values.");
  assert.equal(await settingsPage.getByRole("button", { name: "Save changes" }).isDisabled(), false, "Saving must become available after a successful profile retry.");
  await settingsPage.getByLabel("First name").fill("Nexora");
  await settingsPage.getByRole("button", { name: "Save changes" }).click();
  await settingsPage.getByRole("status").filter({ hasText: "Profile saved." }).waitFor({ state: "visible" });
  await settingsPage.getByRole("link", { name: "Back to dashboard" }).click();
  await settingsPage.waitForURL(url => url.pathname.replace(/\\/+$/, "") === "/workspace");
  await settingsPage.locator(".tf-home-heading").waitFor({ state: "visible" });
  assert.match(await settingsPage.locator(".tf-home-heading").innerText(), /Make every journey work/i, "Settings dashboard navigation must open the actual workspace, not the marketing landing page.");
  await settingsPage.close();

  const routes = [
    "/workspace/", "/runs/", "/settings/", "/pocket/", "/twin/", "/remote/",
    "/analytics/", "/assistant/", "/contracts/", "/credentials/",
    "/evidence/", "/explore/", "/findings/", "/pull-requests/",
    "/schedules/", "/test-cases/"
  ];
  const routeResults = [];
  const pageErrors = [];
  page.on("pageerror", error => pageErrors.push(error.message));
  for (const route of routes) {
    await page.setViewportSize({ width: 1440, height: 1000 });
    const response = await page.goto(new URL(route, baseUrl).toString(), { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(250);
    const result = await page.evaluate(() => ({
      title: document.title,
      bodyText: (document.body.innerText || "").trim().slice(0, 180),
      viewportWidth: document.documentElement.clientWidth,
      documentWidth: document.documentElement.scrollWidth,
      mainCount: document.querySelectorAll("main").length,
      background: getComputedStyle(document.body).backgroundColor,
      unnamedButtons: [...document.querySelectorAll("button")].filter(node => node.getClientRects().length && !(node.getAttribute("aria-label") || node.textContent || "").trim()).map(node => node.outerHTML),
      unnamedFields: [...document.querySelectorAll("input:not([type='hidden']), textarea, select")].filter(node => node.getClientRects().length && !(node.getAttribute("aria-label") || node.getAttribute("aria-labelledby") || node.labels?.length)).map(node => node.outerHTML),
      emptyLinks: [...document.querySelectorAll("a")].filter(node => node.getClientRects().length && !(node.getAttribute("href") || "").trim()).map(node => node.outerHTML),
      navigation: (() => {
        const nav = document.querySelector(".tf-top-navigation");
        const main = document.querySelector(".tf-product-main");
        if (!nav || !main) return null;
        const navBox = nav.getBoundingClientRect();
        const mainBox = main.getBoundingClientRect();
        return { width: navBox.width, bottom: navBox.bottom, mainTop: mainBox.top, activeCount: nav.querySelectorAll('[aria-current="page"]').length };
      })()
    }));
    assert.ok(response, `Route ${route} did not return a response.`);
    assert.equal(response.status(), 200, `Route ${route} returned HTTP ${response.status()}.`);
    assert.ok(result.mainCount >= 1, `Route ${route} is missing a main landmark.`);
    assert.ok(result.bodyText.length > 0, `Route ${route} rendered an empty page.`);
    assert.deepEqual(result.unnamedButtons, [], `Route ${route} has visible buttons without accessible names.`);
    assert.deepEqual(result.unnamedFields, [], `Route ${route} has visible form fields without labels.`);
    assert.deepEqual(result.emptyLinks, [], `Route ${route} has visible links without destinations.`);
    assert.ok(result.documentWidth <= result.viewportWidth, `Route ${route} overflows horizontally on desktop.`);
    if (result.navigation) {
      assert.equal(result.navigation.activeCount, 1, `Route ${route} must expose exactly one active primary navigation link.`);
    }
    if (["/pocket/", "/twin/"].includes(route)) {
      assert.ok(result.navigation, `Route ${route} is missing product navigation.`);
      assert.ok(Math.abs(result.navigation.width - result.viewportWidth) <= 1, `Route ${route} navigation must span the viewport.`);
      assert.ok(result.navigation.bottom <= result.navigation.mainTop + 1, `Route ${route} content must start below the navigation.`);
    }
    if (["/settings/", "/pocket/", "/twin/"].includes(route)) {
      await page.screenshot({ path: new URL(`nexora-${route.replaceAll("/", "")}.png`, outputDir).pathname, fullPage: true });
    }
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(100);
    const mobile = await page.evaluate(() => ({
      viewportWidth: document.documentElement.clientWidth,
      documentWidth: document.documentElement.scrollWidth
    }));
    assert.ok(mobile.documentWidth <= mobile.viewportWidth, `Route ${route} overflows horizontally on mobile.`);
    routeResults.push({ route, status: response.status(), desktopWidth: result.documentWidth, mobileWidth: mobile.documentWidth, mainCount: result.mainCount });
  }
  assert.deepEqual(pageErrors, [], `Unhandled browser errors: ${pageErrors.join("; ")}`);
  console.log(JSON.stringify({ desktop: boxes, mobile, routes: routeResults, pageErrors, screenshots: ["nexora-landing-desktop.png", "nexora-landing-mobile.png", "nexora-desktop.png", "nexora-mobile.png", "nexora-auth-desktop.png", "nexora-auth-mobile.png", "nexora-settings.png", "nexora-pocket.png", "nexora-twin.png"], disabledControls }, null, 2));
} finally {
  await browser.close();
}
