
from browser_assets import inline_assets, open_legacy_local_login, seed_legacy_account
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
        seed_legacy_account(page, 'petaltest', 'petal-pass-2026', {
            'version':5,'zone':'garden','p':{'level':1,'xp':0,'kills':0,'hp':100},
            'bag':{'rose@0':2},'slots':[{'t':'basic','r':0}],
        })
        page.reload()
        page.locator('#welcomeContinue').click()
        page.wait_for_function('!document.getElementById("authSubmit").disabled')
        def check(name, value):
            checks.append({'viewport': label, 'test': name, 'passed': bool(value)})
            assert value, f'{label}: {name}'

        open_legacy_local_login(page)
        check('legacy_login_only', page.locator('#authName').get_attribute('type') == 'text' and page.locator('#tabRegister').is_hidden())
        page.locator('#authName').fill('petaltest')
        page.locator('#authPass').fill('petal-pass-2026')
        page.locator('#authSubmit').click()
        page.locator('#exportLocalSave').wait_for()
        check('old_role_cannot_resume_adventure', page.locator('#resumeBtn').count() == 0)
        check('local_verification_without_any_email_request', len(network) == 0)
        with page.expect_download() as downloaded:
            page.locator('#exportLocalSave').click()
        download = downloaded.value
        exported = Path(download.path()).read_text()
        data = json.loads(exported)
        check('export_has_progress_without_password', data['payload']['p']['level'] == 1 and 'petal-pass-2026' not in exported)
        data['payload']['p']['level'] = 9
        page.locator('#importLocalSave').set_input_files({'name': 'backup.json', 'mimeType': 'application/json', 'buffer': json.dumps(data).encode()})
        page.locator('#confirmAccept').click()
        page.wait_for_function('window.PetalRealmsInfo.snapshot().level === 9')
        check('backup_import_applied', True)
        page.locator('#restoreLocalSave').click()
        page.locator('#confirmAccept').click()
        page.wait_for_function('window.PetalRealmsInfo.snapshot().level === 1')
        check('import_can_be_rolled_back', page.evaluate('window.PetalRealmsInfo.snapshot().level') == 1)
        page.locator('#leaveBtn').click()
        page.locator('#welcomeContinue').click()
        if page.locator('#legacyAccounts').get_attribute('open') is None:
            page.locator('#legacyAccounts summary').click()
        page.locator('#cloudModeBtn').click()
        page.locator('#authName').fill('qa@example.invalid')
        check('legacy_email_cannot_register', page.locator('#tabRegister').is_hidden())
        page.locator('#forgotPasswordBtn').click()
        page.wait_for_function("document.getElementById('mailCooldown').textContent.length > 0")
        check('recovery_wait_does_not_block_legacy_login', page.locator('#forgotPasswordBtn').is_disabled() and page.locator('#authSubmit').is_enabled())
        check('only_the_legacy_recovery_endpoint_called', any('/recover?' in url for url in network) and not any('/signup?' in url for url in network))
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
        check('no_runtime_errors', not errors)
        ctx.close()
    browser.close()
print(json.dumps(checks, ensure_ascii=False, indent=2))
print('PASSED', sum(x['passed'] for x in checks), '/', len(checks))
