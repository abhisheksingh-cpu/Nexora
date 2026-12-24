"""UI-only regression with mocked run events: disclosed limitation and evidence fallback."""
import asyncio
import json
from io import BytesIO
from PIL import Image
from pathlib import Path
from playwright.async_api import async_playwright, expect

async def main():
    async with async_playwright() as p:
        browser = await p.chromium.launch()
        page = await browser.new_page(viewport={'width':1366,'height':650})
        errors=[]
        page.on('pageerror', lambda e: errors.append(str(e)))
        await page.route('**/api/runs', lambda r: r.fulfill(json=[]))
        await page.route('**/api/browser-tasks', lambda r: r.fulfill(status=202,json={'run_id':'c'*32,'status':'queued'}))
        async def events(route):
            def frame(name,data): return 'event: '+name+'\ndata: '+json.dumps(data)+'\n\n'
            image='/api/runs/'+('c'*32)+'/steps/1/screenshot'
            stream=frame('run_started',{'url':'https://example.com/','goal':'Compare three keyboards. Report any limitation.'})
            stream+=frame('step_result',{'index':1,'action':'navigate','status':'ok','screenshot_url':image,'url':'https://example.com/'})
            stream+=frame('step_result',{'index':2,'action':'done','status':'inconclusive','screenshot_url':'','url':'https://example.com/'})
            stream+=frame('run_finished',{'status':'inconclusive','reason_code':'assistant_limited','summary':'Could not complete the requested task. This is an AI observation.\n\nAI report (unverified):\nThe page contains no wireless keyboards, prices, or ratings.','steps':2,'heals':0})
            await route.fulfill(content_type='text/event-stream',body=stream)
        await page.route('**/api/runs/*/events',events)
        # Locally generated UI artifact stands in for a browser evidence blob.
        png = BytesIO(); Image.new('RGB', (800, 450), '#f4f4f2').save(png, format='PNG')
        await page.route('**/api/runs/*/steps/1/screenshot',lambda r:r.fulfill(content_type='image/png',body=png.getvalue()))
        await page.goto('http://127.0.0.1:7860/assistant/',wait_until='networkidle')
        await page.get_by_role('textbox',name='Website').fill('https://example.com/')
        await page.get_by_role('textbox',name='Your request').fill('Compare three keyboards. Report any limitation.')
        await page.get_by_role('button',name='Start browser task').click()
        await expect(page.get_by_role('heading',name='Couldn’t complete — page limitation')).to_be_visible()
        await expect(page.get_by_role('img',name='Latest browser screenshot evidence')).to_be_visible()
        await expect(page.get_by_role('status')).to_have_text('Couldn’t complete')
        assert await page.get_by_text('Inspection finished',exact=True).count()==0
        assert await page.get_by_text('The report needs',exact=False).count()==0
        await page.screenshot(path='/home/user/nexora-window-audit/limitation-1366x650.png',full_page=True)
        await page.reload(wait_until='networkidle')
        await expect(page.get_by_role('heading',name='Couldn’t complete — page limitation')).to_be_visible()
        assert not errors,errors
        print('Passed: limitation label, no misleading finish or missing-field demands, previous-step screenshot fallback, reload restoration; API/SSE mocked.')
        await browser.close()

asyncio.run(main())
