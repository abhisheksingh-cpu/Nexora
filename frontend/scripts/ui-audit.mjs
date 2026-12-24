import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { chromium } from "playwright";

const baseUrl = process.env.BASE_URL || "http://127.0.0.1:3000";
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
    body: JSON.stringify({ demo_mode: true, replay: false, scenarios: [] }),
  }));
  await page.route("**/api/runs**", route => route.fulfill({
    status: 200,
    contentType: "application/json",
    body: "[]",
  }));

  await page.goto(baseUrl, { waitUntil: "networkidle" });
  await page.locator("#test-goal").waitFor({ state: "visible" });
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
  }));
  assert.ok(mobile.documentWidth <= mobile.viewportWidth, "Mobile layout must not overflow horizontally.");
  assert.ok(mobile.content.x >= 0 && mobile.content.right <= mobile.viewportWidth, "Mobile content must stay inside the viewport.");

  console.log(JSON.stringify({ desktop: boxes, mobile, screenshots: ["nexora-desktop.png", "nexora-mobile.png"], disabledControls }, null, 2));
} finally {
  await browser.close();
}
