"""Real PocketQA pairing/revocation and Twin browser comparison on a running app.
No model responses or endpoints are mocked. Intended for the local replay deployment.
"""
import argparse
import asyncio
import json
import uuid
from pathlib import Path

from playwright.async_api import async_playwright, expect


async def verify(url, output):
    output.mkdir(parents=True, exist_ok=True)
    errors = []
    device_name = "QA phone " + uuid.uuid4().hex[:10]
    async with async_playwright() as pw:
        browser = await pw.chromium.launch(headless=True)
        desktop = await browser.new_context(viewport={"width": 1440, "height": 1000})
        phone = await browser.new_context(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True)
        try:
            page = await desktop.new_page()
            page.on("pageerror", lambda e: errors.append(str(e)))
            await page.goto(url + "/pocket/", wait_until="networkidle")
            await page.get_by_role("button", name="Create pairing code").click()
            await expect(page.locator(".tf-pair-code strong")).to_be_visible()
            code = await page.locator(".tf-pair-code strong").inner_text()
            await page.screenshot(path=str(output / "pocket-desktop.png"), full_page=True)
            mobile = await phone.new_page()
            mobile.on("pageerror", lambda e: errors.append(str(e)))
            await mobile.goto(url + "/remote/", wait_until="networkidle")
            await mobile.get_by_label("Pairing code").fill(code)
            await mobile.get_by_label("Device name").fill(device_name)
            await mobile.get_by_role("button", name="Pair phone", exact=True).click()
            await expect(mobile.get_by_role("heading", name="Your testing browser")).to_be_visible()
            await expect(mobile.get_by_role("button", name="Practice checkout test")).to_be_visible()
            await mobile.get_by_role("button", name="Practice checkout test").click()
            await expect(mobile.locator(".tf-remote-run").first).to_be_visible(timeout=15000)
            await expect(mobile.locator(".tf-remote-screen")).to_be_visible(timeout=45000)
            await mobile.screenshot(path=str(output / "pocket-phone.png"), full_page=True)
            assert await mobile.evaluate("document.documentElement.scrollWidth <= innerWidth"), "Remote page overflows"
            await page.get_by_role("button", name="Refresh", exact=True).click()
            device = page.locator(".tf-device").filter(has_text=device_name)
            await expect(device).to_be_visible()
            await device.get_by_role("button", name="Revoke").click()
            await expect(mobile.get_by_role("heading", name="Pair with your computer")).to_be_visible(timeout=10000)
            await page.goto(url + "/twin/", wait_until="networkidle")
            await page.get_by_role("button", name="Compare prototypes").click()
            await expect(page.get_by_role("heading", name="Comparison evidence")).to_be_visible(timeout=30000)
            await expect(page.get_by_role("heading", name="Original · Journey passed")).to_be_visible()
            await expect(page.get_by_role("heading", name="Proposed · Journey failed")).to_be_visible()
            await expect(page.get_by_text("Step 3: regression", exact=True)).to_be_visible()
            await page.get_by_role("heading", name="Comparison evidence").scroll_into_view_if_needed()
            await page.screenshot(path=str(output / "twin-desktop.png"), full_page=True)
            async with page.expect_download() as captured:
                await page.get_by_role("button", name="Download report").click()
            download = await captured.value
            await download.save_as(output / "twin-report.json")
            report = json.loads((output / "twin-report.json").read_text())
            assert report["baseline"]["passed"] and not report["candidate"]["passed"]
            await page.get_by_label("Proposed HTML").fill(await page.get_by_label("Original HTML").input_value())
            await expect(page.get_by_text("Inputs changed. These results belong to the previous comparison.")).to_be_visible()
            await page.get_by_role("button", name="Compare prototypes").click()
            await expect(page.get_by_role("heading", name="Proposed · Journey passed")).to_be_visible(timeout=30000)
            await page.set_viewport_size({"width": 390, "height": 844})
            await page.screenshot(path=str(output / "twin-phone.png"), full_page=True)
            assert await page.evaluate("document.documentElement.scrollWidth <= innerWidth"), "Twin page overflows"
            assert not errors, errors
            result = {"checks": ["desktop pairing", "isolated phone pairing", "real replay run start", "phone browser screenshot", "device revocation", "Twin real regression", "report download", "stale result warning", "corrected candidate passes", "mobile layouts", "no JavaScript errors"], "model_inference": "not exercised: replay mode", "physical_phone": "not exercised: mobile browser emulation"}
            (output / "extensions-verification.json").write_text(json.dumps(result, indent=2))
            print(json.dumps(result, indent=2))
        finally:
            await desktop.close()
            await phone.close()
            await browser.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--url", default="http://localhost:7860")
    parser.add_argument("--output", type=Path, default=Path("artifacts/product"))
    args = parser.parse_args()
    asyncio.run(verify(args.url.rstrip("/"), args.output))
