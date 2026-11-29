"""Retired identity provider fixture. Only existing-account migration is supported."""
import json
import os
from pathlib import Path
from playwright.sync_api import sync_playwright
from browser_assets import inline_assets

HTML = inline_assets((Path(__file__).resolve().parent.parent / 'site/index.html').read_text())
ORIGIN = 'https://petal-legacy-qa.invalid'
UID = 'cc901c93-aaaa-4aa4-bbbb-2389d1e34a7a'
payload = {
    'version': 5, 'zone': 'garden', 'p': {'level': 9, 'xp': 10, 'kills': 4, 'hp': 100},
    'bag': {'basic@0': 5}, 'slots': [{'t': 'basic', 'r': 0}] * 7,
}
database = {'revision': 2, 'payload': payload}
requests = []
checks = []

def check(label, passed):
    assert passed, label
    checks.append(label)

with sync_playwright() as pw:
    browser = pw.chromium.launch(
        headless=True, executable_path=os.environ.get('PETAL_CHROMIUM'),
        args=['--no-sandbox', '--disable-dev-shm-usage'],
    )
    page = browser.new_page()
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.route(ORIGIN+'/**', lambda route: route.fulfill(content_type='text/html', body=HTML))
    page.route('**/api/session', lambda route: route.fulfill(json={'account': None}))

    def legacy_request(route):
        req = route.request
        headers = {
            'access-control-allow-origin': ORIGIN,
            'access-control-allow-methods': 'GET,POST,OPTIONS',
            'access-control-allow-headers': 'apikey,authorization,content-type',
        }
        if req.method == 'OPTIONS':
            return route.fulfill(status=204, headers=headers)
        requests.append((req.method, req.url))
        if '/auth/v1/user' in req.url and req.method == 'GET':
            response = {'id': UID}
        elif '/auth/v1/token?grant_type=password' in req.url and req.method == 'POST':
            response = {'access_token': 'test-only-access', 'refresh_token': 'test-only-refresh',
                        'user': {'id': UID}, 'expires_in': 3600}
        elif '/rest/v1/petal_realms_saves' in req.url and req.method == 'GET':
            response = [database]
        else:
            return route.fulfill(status=400, headers=headers, json={'error': 'unhandled fixture request'})
        return route.fulfill(headers=headers, json=response)

    page.route('https://*.supabase.co/**', legacy_request)

    def login():
        page.locator('#welcomeContinue').click()
        page.wait_for_function('!document.querySelector("#authSubmit").disabled')
        if page.locator('#legacyAccounts').get_attribute('open') is None:
            page.locator('#legacyAccounts summary').click()
        page.locator('#cloudModeBtn').click()
        page.locator('#authName').fill('qa@example.invalid')
        page.locator('#authPass').fill('temporary-mock-password')
        page.locator('#authSubmit').click()

    page.goto(ORIGIN)
    login()
    page.locator('#cfMigrateForm').wait_for()
    check('old cloud login opens migration', page.locator('#panelTitle').inner_text() == '旧角色迁移')
    check('migration reads the old role', page.evaluate('PetalRealmsInfo.snapshot().level') == 9)
    page.locator('#leaveBtn').click()
    page.evaluate('''({uid, base, payload}) => {
      localStorage.setItem('petal_realms_cloud_outbox_' + uid, JSON.stringify({
        format: 1, baseRevision: base, snapshot: payload, time: new Date().toISOString(),
      }));
    }''', {'uid': UID, 'base': 2, 'payload': {**payload, 'p': {**payload['p'], 'level': 16}}})
    page.locator('#welcomeDialog').wait_for()
    login()
    page.locator('#cfMigrateForm').wait_for()
    check('matching local pending progress is available', page.evaluate('PetalRealmsInfo.snapshot().level') == 16)
    page.locator('#leaveBtn').click()
    check('leaving migration preserves the local pending record',
          page.evaluate('uid=>localStorage.getItem("petal_realms_cloud_outbox_"+uid)!==null', UID))
    check('old provider receives no gameplay save',
          all(method == 'GET' or '/auth/v1/token?' in url for method, url in requests))
    database['revision'] = 3
    login()
    page.wait_for_function('document.querySelector("#authError").textContent.includes("基线")')
    check('stale pending revision cannot enter migration', page.locator('#cfMigrateForm').count() == 0)
    check('old progress was never altered', database == {'revision': 3, 'payload': payload})
    check('no browser errors', not errors)
    browser.close()

print(json.dumps({'passed': len(checks), 'checks': checks}, ensure_ascii=False))
