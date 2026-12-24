"""Normal-window layout regression; read-only local pages, no Gemini calls."""
import asyncio
import json
from pathlib import Path
from playwright.async_api import async_playwright, expect

BASE = 'http://127.0.0.1:7860'
OUT = Path('/home/user/nexora-window-audit')
ROUTES = ['/', '/assistant/', '/runs/', '/settings/', '/test-cases/', '/explore/', '/findings/', '/pull-requests/', '/schedules/', '/twin/', '/pocket/', '/remote/', '/knowledge/', '/analytics/', '/contracts/', '/evidence/', '/credentials/']
SIZES = [(1366, 650), (1280, 500), (1024, 640), (390, 740)]

async def main():
    OUT.mkdir(exist_ok=True)
    results = []
    async with async_playwright() as p:
        browser = await p.chromium.launch()
        page = await browser.new_page()
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        for width, height in SIZES:
            await page.set_viewport_size({'width': width, 'height': height})
            for route in ROUTES:
                await page.goto(BASE + route, wait_until='networkidle')
                await page.wait_for_timeout(100)
                dimensions = await page.evaluate('''() => ({w: innerWidth, h: innerHeight, sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight})''')
                result = {'route': route, 'size': [width, height], **dimensions}
                result['horizontal_overflow'] = dimensions['sw'] > width + 1
                if route == '/assistant/' and width > 900:
                    result['composer_reachable'] = await page.locator('.tf-chat-composer').evaluate('(e) => e.getBoundingClientRect().bottom <= innerHeight && e.getBoundingClientRect().top >= 0')
                    await page.locator('.tf-chat-feed').evaluate('e => { const x=document.createElement("div"); x.style.height="2000px"; e.appendChild(x); }')
                    await page.locator('.tf-chat-feed').hover()
                    await page.mouse.wheel(0, 600)
                    await page.wait_for_timeout(100)
                    result['feed_scrolls'] = await page.locator('.tf-chat-feed').evaluate('e => e.scrollTop > 0')
                    await page.locator('.tf-chat-feed').evaluate('e => e.lastChild.remove()')
                    await page.locator('.tf-chat-evidence').evaluate('e => { const x=document.createElement("div"); x.style.height="2000px"; e.appendChild(x); }')
                    await page.locator('.tf-chat-evidence').hover()
                    await page.mouse.wheel(0, 600)
                    await page.wait_for_timeout(100)
                    result['evidence_scrolls'] = await page.locator('.tf-chat-evidence').evaluate('e => e.scrollTop > 0')
                    await page.locator('.tf-chat-evidence').evaluate('e => { e.lastChild.remove(); e.scrollTop=0; }')
                if route in ['/', '/assistant/', '/settings/', '/twin/', '/remote/']:
                    await page.screenshot(path=str(OUT / f'{route.strip("/") or "home"}-{width}x{height}.png'), full_page=True)
                results.append(result)
        # Real auth layout via mocked signed-out prerequisites only; never submit credentials.
        await page.route('**/api/config', lambda r: r.fulfill(json={'demo_mode':False}))
        await page.route('**/api/auth/me', lambda r: r.fulfill(status=401, json={'detail':'Not authenticated'}))
        for width, height in [(1366,650), (1280,500), (390,600)]:
            await page.set_viewport_size({'width':width,'height':height})
            await page.goto(BASE, wait_until='networkidle')
            await expect(page.get_by_role('heading', name='Welcome back')).to_be_visible()
            await page.get_by_role('button', name='Create a workspace', exact=True).click()
            await expect(page.get_by_role('heading', name='Create your workspace')).to_be_visible()
            button=page.get_by_role('button', name='Create workspace', exact=False)
            await button.scroll_into_view_if_needed()
            await expect(button).to_be_in_viewport()
            assert await page.evaluate('document.documentElement.scrollWidth <= innerWidth')
            await page.screenshot(path=str(OUT / f'auth-{width}x{height}.png'), full_page=True)
        (OUT / 'results.json').write_text(json.dumps({'cases':results,'errors':errors},indent=2))
        failures=[r for r in results if r['horizontal_overflow'] or any(r.get(k) is False for k in ['composer_reachable','feed_scrolls','evidence_scrolls'])]
        print(json.dumps({'layout_cases':len(results),'failures':failures,'js_errors':errors},indent=2))
        await browser.close()
        assert not failures and not errors

asyncio.run(main())
