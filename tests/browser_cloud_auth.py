"""A stored legacy callback must never contact its former provider."""
import json
import os
from pathlib import Path
from playwright.sync_api import sync_playwright
from browser_assets import inline_assets

origin = 'https://petal-retired-qa.invalid'
html = inline_assets((Path(__file__).resolve().parent.parent / 'site/index.html').read_text())
with sync_playwright() as pw:
    browser = pw.chromium.launch(headless=True, executable_path=os.environ.get('PETAL_CHROMIUM'), args=['--no-sandbox'])
    page = browser.new_page()
    external = []
    def blocked(route):
        external.append(route.request.method)
        route.abort()
    page.route('https://*.supabase.co/**', blocked)
    page.route(origin + '/**', lambda r: r.fulfill(content_type='text/html', body=html))
    page.route('**/api/session', lambda r: r.fulfill(json={'account': None}))
    page.goto(origin + '/#type=recovery&access_token=retired-test-access&refresh_token=retired-test-refresh')
    page.locator('#welcomeContinue').click()
    page.wait_for_function('!document.querySelector("#authSubmit").disabled')
    assert page.locator('#legacyAccounts,#cfMigrateForm').count() == 0
    assert page.locator('#authName').get_attribute('type') == 'email'
    assert page.evaluate('PetalAccountStatus.accountId()') is None
    assert page.evaluate('location.hash') == ''
    assert external == []
    browser.close()
print(json.dumps({'retired_legacy_identity': None, 'retired_endpoint_requests': len(external)}))
