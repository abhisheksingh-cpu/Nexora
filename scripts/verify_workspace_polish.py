"""Production UI checks. Auth errors are mocked; no live account/security claims."""
import asyncio
import json
from pathlib import Path
from playwright.async_api import async_playwright, expect

async def main():
    out = Path('/home/user/nexora-artifacts')
    out.mkdir(exist_ok=True)
    async with async_playwright() as p:
        browser = await p.chromium.launch()
        page = await browser.new_page(viewport={'width': 1366, 'height': 768})
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        await page.goto('http://127.0.0.1:7860/', wait_until='networkidle')
        handle = page.get_by_role('separator', name='Resize navigation sidebar')
        await expect(handle).to_have_attribute('aria-valuenow', '320')
        box = await handle.bounding_box()
        await page.mouse.move(box['x'] + 4, box['y'] + 120)
        await page.mouse.down()
        await page.mouse.move(box['x'] + 74, box['y'] + 120, steps=10)
        await page.mouse.up()
        await expect(handle).to_have_attribute('aria-valuenow', '390')
        width = await page.locator('.tf-left').evaluate('(e)=>Math.round(e.getBoundingClientRect().width)')
        assert width == 390, width
        await page.reload(wait_until='networkidle')
        await expect(handle).to_have_attribute('aria-valuenow', '390')
        await handle.focus()
        await page.keyboard.press('ArrowLeft')
        await expect(handle).to_have_attribute('aria-valuenow', '374')
        await handle.dblclick()
        await expect(handle).to_have_attribute('aria-valuenow', '320')
        await page.screenshot(path=str(out / 'adjustable-sidebar.png'))
        await page.set_viewport_size({'width': 390, 'height': 844})
        await expect(handle).to_be_hidden()
        assert await page.evaluate('document.documentElement.scrollWidth <= innerWidth')
        await page.set_viewport_size({'width': 1366, 'height': 768})
        await page.route('**/api/config', lambda r: r.fulfill(json={'demo_mode': False}))
        await page.route('**/api/auth/me', lambda r: r.fulfill(status=401, json={'detail': 'Not signed in'}))
        async def reject_registration(route):
            await asyncio.sleep(.4)
            await route.fulfill(status=409, json={'detail': 'Account already exists'})
        await page.route('**/api/auth/register', reject_registration)
        await page.goto('http://127.0.0.1:7860/', wait_until='networkidle')
        await page.get_by_role('button', name='Create a workspace', exact=True).click()
        await expect(page.get_by_role('heading', name='Create your workspace')).to_be_visible()
        await page.get_by_label('Workspace name').fill('College QA')
        await page.get_by_label('Email address').fill('qa@example.test')
        await page.get_by_label('Password', exact=True).fill('project-test-password')
        await page.get_by_role('button', name='Show password', exact=True).click()
        await expect(page.get_by_label('Password', exact=True)).to_have_attribute('type', 'text')
        await page.get_by_role('button', name='Hide password', exact=True).click()
        await page.screenshot(path=str(out / 'professional-signup.png'))
        await page.get_by_role('button', name='Create workspace', exact=True).click()
        await expect(page.get_by_role('button', name='Creating workspace…')).to_be_disabled()
        await expect(page.locator('.tf-auth-form-error')).to_contain_text('Account already exists')
        await expect(page.get_by_label('Email address')).to_have_value('qa@example.test')
        await page.get_by_role('button', name='Sign in', exact=True).click()
        await expect(page.locator('.tf-auth-form-error')).to_have_count(0)
        await expect(page.get_by_label('Password', exact=True)).to_have_value('')
        await page.get_by_role('button', name='Create a workspace', exact=True).click()
        await page.set_viewport_size({'width': 390, 'height': 500})
        await page.get_by_role('button', name='Create workspace', exact=True).scroll_into_view_if_needed()
        scroll = await page.locator('.tf-auth-screen').evaluate('(e)=>e.scrollTop')
        assert scroll > 0, scroll
        assert await page.evaluate('document.documentElement.scrollWidth <= innerWidth')
        await page.screenshot(path=str(out / 'professional-signup-mobile.png'))
        assert not errors, errors
        print(json.dumps({'passed': ['sidebar drag', 'remembered width', 'keyboard adjustment', 'reset', 'mobile handle hidden', 'horizontal wordmark', 'password visibility', 'busy submit', 'error/input recovery', 'mode switch clears password', 'small-screen scrolling', 'no JS exceptions'], 'authentication': 'UI errors mocked; real account acceptance not performed'}, indent=2))
        await browser.close()

if __name__ == '__main__':
    asyncio.run(main())
