"""Inline the real local assets for isolated set_content/synthetic-origin fixtures."""
import hashlib
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent / 'site'

def inline_assets(source):
    source = re.sub(
        r'<script(?: defer)? src="([a-z][a-z0-9-]*\.js)(?:\?[^\"]*)?"></script>',
        lambda match: '<script>' + (ROOT / match.group(1)).read_text() + '</script>', source)
    return re.sub(
        r'<link rel="stylesheet" href="([a-z][a-z0-9-]*\.css)(?:\?[^\"]*)?">',
        lambda match: '<style>' + (ROOT / match.group(1)).read_text() + '</style>', source)


def seed_legacy_account(page, name, password, payload):
    # Install a prior version's record on an isolated test origin.
    salt = bytes(16)
    digest = hashlib.pbkdf2_hmac('sha256', password.encode(), salt, 120000).hex()
    page.evaluate(
        '''({name, hash, salt, payload}) => {
          const key = 'petal_realms_accounts_v1';
          const accounts = JSON.parse(localStorage.getItem(key) || '{}');
          accounts[name] = {salt, hash};
          localStorage.setItem(key, JSON.stringify(accounts));
          localStorage.setItem('petal_realms_save_' + name, JSON.stringify(payload));
        }''',
        {'name': name, 'salt': salt.hex(), 'hash': digest, 'payload': payload},
    )


def open_legacy_local_login(page):
    details = page.locator('#legacyAccounts')
    if details.get_attribute('open') is None:
        details.locator('summary').click()
    page.locator('#localModeBtn').click()
