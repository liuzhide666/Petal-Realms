
from browser_assets import inline_assets
import os
"""Isolated HTTPS-origin account/backup/workbench acceptance; never creates live users."""
from pathlib import Path
import json
from playwright.sync_api import sync_playwright

HTML = (Path(__file__).resolve().parent.parent / 'site/index.html').read_text()
HTML=inline_assets(HTML)
OUT = Path('artifacts/qa')
OUT.mkdir(parents=True, exist_ok=True)
checks = []
with sync_playwright() as pw:
    browser = pw.chromium.launch(headless=True, executable_path=os.environ.get('PETAL_CHROMIUM'), args=['--no-sandbox', '--disable-dev-shm-usage'])
    for label, viewport in [('desktop', {'width': 1280, 'height': 800}), ('mobile', {'width': 390, 'height': 844})]:
        ctx = browser.new_context(viewport=viewport, has_touch=label == 'mobile', is_mobile=label == 'mobile')
        page = ctx.new_page()
        errors, network = [], []
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.route('https://petal-qa.invalid/**', lambda r: r.fulfill(status=200, content_type='text/html', body=HTML))

        def auth_route(route):
            network.append(route.request.url)
            headers = {'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*', 'access-control-expose-headers': 'Retry-After'}
            if route.request.method == 'OPTIONS':
                return route.fulfill(status=200, headers=headers, body='{}')
            if '/auth/v1/settings' in route.request.url:
                return route.fulfill(status=200, headers=headers, json={'autoconfirm': False})
            return route.fulfill(status=429, headers={**headers, 'Retry-After': '180'}, json={'code': 'over_email_send_rate_limit', 'msg': 'Email rate limit exceeded'})

        page.route('https://*.supabase.co/**', auth_route)
        page.goto('https://petal-qa.invalid/')
        page.locator('#welcomeContinue').click()
        page.wait_for_function('!document.getElementById("authSubmit").disabled')
        def check(name, value):
            checks.append({'viewport': label, 'test': name, 'passed': bool(value)})
            assert value, f'{label}: {name}'

        check('cloud_is_only_account_form',page.locator('#authName').get_attribute('type')=='email' and page.locator('#legacyAccounts').count()==0)
        page.locator('#guestBtn').click()
        check('guest_needs_no_account', page.evaluate('window.PetalRealmsInfo.snapshot() !== null') and page.locator('#saveText').inner_text() == '游客不存档')
        page.evaluate("document.getElementById('bagBtn').click()")
        page.locator('[data-equip="rose@0"]').click()
        check('preview_before_equipping', '玫瑰' in page.locator('#petalWorkbench').inner_text())
        page.locator('#protectPreview').click()
        check('protected_material_visible', '材料已保护' in page.locator('#petalWorkbench').inner_text())
        page.locator('#equipPreview').click()
        check('confirmed_equip', '玫瑰' in page.locator('#slots .slot').first.get_attribute('title'))
        page.locator('#panelBody').evaluate('(el) => el.scrollTop = 0')
        page.screenshot(path=str(OUT / f'v510_{label}_workbench.png'))
        page.locator('#craftPreview').click()
        check('locked_recipe_cannot_craft', page.locator('#doCraft').is_disabled() and page.locator('#batchCraft').is_disabled())
        check('retired_provider_has_zero_requests', len(network)==0)
        check('runtime_error_count_is_zero', len(errors)==0)
        ctx.close()
    browser.close()
print(json.dumps(checks, ensure_ascii=False, indent=2))
print('PASSED', sum(x['passed'] for x in checks), '/', len(checks))
