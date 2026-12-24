"""Real Chromium UI smoke test with mocked API/SSE, not live Gemini acceptance."""
import asyncio
import json
from pathlib import Path
from playwright.async_api import async_playwright, expect

async def main():
    async with async_playwright() as p:
        browser = await p.chromium.launch()
        page = await browser.new_page(viewport={'width':1440,'height':1000})
        errors = []; page.on('pageerror', lambda e: errors.append(str(e)))
        await page.route('**/api/runs', lambda r: r.fulfill(json=[]))
        approved = False; submissions = []
        async def create(route):
            submissions.append(route.request.post_data_json)
            await route.fulfill(status=202, json={'run_id':'b'*32,'status':'queued'})
        async def approve(route):
            nonlocal approved
            assert route.request.post_data_json == {'approved':True}
            approved = True
            await route.fulfill(json={'approved':True})
        async def events(route):
            def frame(name, data):
                return 'event: ' + name + '\ndata: ' + json.dumps(data) + '\n\n'
            stream = frame('run_started', {'url':'https://www.youtube.com/','goal':'Search YouTube for Playwright tutorials'})
            if not approved:
                stream += frame('approval_required', {'index':1,'action':'click','element_label':'Search','reasoning':'Open search'})
            else:
                stream += frame('approval_result', {'approved':True})
                stream += frame('step_result', {'index':1,'action':'click','element_label':'Search','reasoning':'Open search','status':'ok','screenshot_url':'','url':'https://www.youtube.com/'})
                stream += frame('run_finished', {'status':'inconclusive','reason_code':'assistant_inspection_finished','summary':'AI observation (unverified): search results inspected.','steps':1,'heals':0})
            await route.fulfill(content_type='text/event-stream', body=stream)
        await page.route('**/api/browser-tasks', create)
        await page.route('**/api/runs/*/approval', approve)
        await page.route('**/api/runs/*/events', events)
        await page.goto('http://127.0.0.1:7860/assistant/', wait_until='networkidle')
        await expect(page.get_by_role('heading', name='Browser Assistant', exact=True)).to_be_visible()
        await page.get_by_label('Your request', exact=True).fill('Search YouTube for Playwright tutorials')
        await page.get_by_role('button', name='Start browser task', exact=True).click()
        await expect(page.get_by_role('heading', name='Approve next action?')).to_be_visible()
        await expect(page.get_by_role('button', name='Start browser task')).to_be_disabled()
        assert submissions == [{'goal':'Search YouTube for Playwright tutorials','max_steps':20}], submissions
        await page.get_by_role('button', name='Approve once', exact=True).click()
        await expect(page.get_by_role('heading', name='AI observation — not independently verified')).to_be_visible(timeout=10000)
        await expect(page.get_by_text('Inspection finished — review evidence', exact=False)).to_be_visible()
        assert await page.get_by_text('PASSED', exact=True).count() == 0
        detail = page.locator('details.tf-chat-step').first
        await detail.locator('summary').click()
        assert await detail.evaluate('(el) => el.open')
        await expect(detail.get_by_text('Open search', exact=True)).to_be_visible()
        await detail.locator('summary').click()
        assert not await detail.evaluate('(el) => el.open')
        assert await page.locator('.tf-chat-composer').evaluate('(el) => el.getBoundingClientRect().bottom <= innerHeight')
        await page.locator('.tf-chat-feed').evaluate('el => { const filler = document.createElement("div"); filler.style.height = "1800px"; el.appendChild(filler); el.scrollTop = el.scrollHeight; }')
        assert await page.locator('.tf-chat-feed').evaluate('el => el.scrollTop > 0')
        assert await page.locator('.tf-chat-composer').evaluate('(el) => el.getBoundingClientRect().bottom <= innerHeight')
        await page.locator('.tf-chat-feed').evaluate('el => { el.lastChild.remove(); el.scrollTop = 0; }')
        out = Path('/home/user/nexora-artifacts'); out.mkdir(exist_ok=True)
        await page.screenshot(path=str(out/'browser-assistant-desktop.png'), full_page=True)
        await page.reload(wait_until='networkidle')
        await expect(page.get_by_role('heading', name='AI observation — not independently verified')).to_be_visible(timeout=10000)
        await page.set_viewport_size({'width':390,'height':844})
        assert await page.evaluate('document.documentElement.scrollWidth <= innerWidth')
        await page.screenshot(path=str(out/'browser-assistant-mobile.png'), full_page=True)
        assert not errors, errors
        print('Passed: task submission, optional website, approvals, active-submit guard, streamed timeline, non-QA result, reload restoration, mobile layout, no JS errors. API/SSE mocked.')
        await browser.close()

asyncio.run(main())
