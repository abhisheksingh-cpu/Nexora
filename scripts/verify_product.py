"""UI regression test against a running exported app.

Usage: backend/.venv/bin/python scripts/verify_product.py --url http://localhost:7860
Uses real Chromium and real runtime diagnostics. Planning/queue responses are mocked
for the review-gate tests so this script needs no Gemini key or inference spend.
"""
import argparse
import asyncio
import json
from pathlib import Path

from playwright.async_api import async_playwright, expect


async def verify(url: str, output: Path):
    output.mkdir(parents=True, exist_ok=True)
    async with async_playwright() as pw:
        browser = await pw.chromium.launch(headless=True)
        try:
            page = await browser.new_page(viewport={"width": 1440, "height": 1000})
            errors = []
            page.on("pageerror", lambda error: errors.append(str(error)))
            await page.goto(url, wait_until="networkidle")
            await expect(page.get_by_role("heading", name="Make every journey work.")).to_be_visible()
            await expect(page.get_by_label("Website", exact=False)).to_be_visible()
            await page.screenshot(path=str(output / "dashboard-desktop.png"), full_page=True)
            status = await page.request.get(url.rstrip("/") + "/api/system/status")
            assert status.ok, await status.text()
            runtime = await status.json()
            assert runtime["execution"]["browser_ready"], runtime
            assert runtime["provider_verified"] is False

            requests = []
            fingerprint = "a" * 64
            contract = {
                "contract_id": "ui-contract", "version": 1, "schema_version": 1,
                "verbatim_goal": "Check that the search results are visible",
                "scope": {"start_url": "https://example.com/"},
                "requirements": [{"requirement_id": "search", "display_text": "Search results are visible", "support": "supported", "kind": "assertion", "origin": "user"}],
                "verifier_registry_version": "1", "contract_sha256": fingerprint,
            }
            async def draft(route):
                requests.append(("draft", route.request.post_data_json))
                await route.fulfill(json={"status": "draft", "draft_id": "b" * 32, "draft": contract})
            async def confirm(route):
                requests.append(("confirm", None))
                await route.fulfill(json={"status": "confirmed", "draft_id": "b" * 32, "draft": contract})
            async def queue(route):
                requests.append(("queue", route.request.headers.get("idempotency-key")))
                # Exercise a failed queue request and recovery on the same confirmed plan.
                await route.fulfill(status=503, json={"detail": "Worker temporarily unavailable; retry starting this run."})
            await page.route("**/api/verification/contract-draft", draft)
            await page.route("**/api/verification/contract-drafts/*/confirm", confirm)
            await page.route("**/api/runs/queued", queue)
            await page.locator("#test-target").fill("https://example.com")
            await page.locator("#test-goal").fill(contract["verbatim_goal"])
            await page.get_by_role("button", name="Prepare test plan", exact=True).click()
            await expect(page.get_by_role("heading", name="Review before execution")).to_be_visible()
            assert [item[0] for item in requests] == ["draft"], requests
            await page.screenshot(path=str(output / "review-before-execution.png"), full_page=True)
            await page.get_by_role("button", name="Confirm & Run").click()
            await expect(page.get_by_role("button", name="Retry starting run")).to_be_visible()
            await page.get_by_role("button", name="Retry starting run").click()
            await expect(page.get_by_role("button", name="Retry starting run")).to_be_enabled()
            assert [item[0] for item in requests] == ["draft", "confirm", "queue", "queue"], requests
            assert requests[-1][1] == requests[-2][1]
            await page.locator("#test-goal").fill("Check the updated search results instead")
            await expect(page.get_by_role("heading", name="Review before execution")).to_have_count(0)

            await page.set_viewport_size({"width": 390, "height": 844})
            await page.screenshot(path=str(output / "dashboard-mobile.png"), full_page=True)
            assert await page.evaluate("document.documentElement.scrollWidth <= window.innerWidth"), "Mobile layout overflows horizontally"
            assert not errors, errors
            print(json.dumps({"ui": "passed", "runtime": runtime["mode"], "provider_probe": "not performed", "checks": ["real runtime endpoint", "dashboard", "explicit target", "review before execution", "failed queue recovery", "stable retry idempotency", "edit invalidates plan", "mobile overflow", "no browser exceptions"], "artifacts": str(output)}, indent=2))
        finally:
            await browser.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--url", default="http://localhost:7860")
    parser.add_argument("--output", type=Path, default=Path("artifacts/product-verification"))
    args = parser.parse_args()
    asyncio.run(verify(args.url, args.output))
