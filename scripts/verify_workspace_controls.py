"""Read-only workspace controls, navigation scrolling and settings layout checks."""
import asyncio
import re
from playwright.async_api import async_playwright, expect

async def main():
    async with async_playwright() as p:
        browser=await p.chromium.launch()
        page=await browser.new_page(viewport={'width':1280,'height':500})
        errors=[]; page.on('pageerror',lambda e:errors.append(str(e)))
        await page.goto('http://127.0.0.1:7860/assistant/',wait_until='networkidle')
        settings=page.locator('.tf-left-bottom').get_by_role('link',name='Settings')
        await expect(settings).to_be_in_viewport()
        body=page.locator('.tf-sidebar-body')
        await body.hover(); await page.mouse.wheel(0,700); await page.wait_for_timeout(150)
        assert await body.evaluate('e => e.scrollTop > 0')
        await expect(settings).to_be_in_viewport()
        await page.keyboard.press('Control+k')
        await expect(page.get_by_role('dialog')).to_be_visible()
        await page.get_by_role('textbox',name='Search sessions').fill('not-a-real-session')
        await page.keyboard.press('Escape')
        await expect(page.get_by_role('dialog')).not_to_be_visible()
        resize=page.get_by_role('separator',name='Resize navigation sidebar')
        await resize.focus(); await page.keyboard.press('ArrowRight')
        width=await resize.get_attribute('aria-valuenow')
        await page.reload(wait_until='networkidle')
        assert await resize.get_attribute('aria-valuenow')==width
        await resize.focus(); await page.keyboard.press('Home')
        assert await resize.get_attribute('aria-valuenow')=='240'
        await expect(page.get_by_role('button',name='Start browser task')).to_be_in_viewport()
        # Oversized home content begins at a reachable scroll origin.
        await page.goto('http://127.0.0.1:7860/',wait_until='networkidle')
        await expect(page.get_by_role('heading',name='Make every journey work.')).to_be_in_viewport()
        await page.locator('.tf-home-mode').hover(); await page.mouse.wheel(0,2000); await page.wait_for_timeout(150)
        await expect(page.get_by_role('button',name='Test a spec',exact=False)).to_be_in_viewport()
        sections=['Profile','Notifications','Repositories','Integrations','General','PR testing','Network policies','Google sign-in','Classification','Triage']
        checks=0
        for width,height in [(1366,650),(1280,500),(390,740)]:
            await page.set_viewport_size({'width':width,'height':height})
            await page.goto('http://127.0.0.1:7860/settings/',wait_until='networkidle')
            for name in sections:
                await page.locator('.tf-settings-sidebar').get_by_role('button',name=re.compile(re.escape(name))).first.click()
                assert await page.evaluate('document.documentElement.scrollWidth <= innerWidth + 1'),(width,name)
                save=page.get_by_role('button',name='Save changes')
                if await save.count():
                    await save.scroll_into_view_if_needed(); await expect(save).to_be_in_viewport()
                checks+=1
        assert not errors,errors
        print(f'Passed: sidebar wheel scrolling and fixed Settings, search open/close, keyboard resize/persistence, home scroll origin and bottom briefs, {checks} settings layout checks. No settings saved.')
        await browser.close()

asyncio.run(main())
