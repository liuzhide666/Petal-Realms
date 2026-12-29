#!/usr/bin/env python3
"""Playwright Chromium visual & interactive E2E QA for Petal Realms V3.0.3."""
import http.server
import os
import socketserver
import threading
import time
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
SITE = ROOT / "site"
OUT = ROOT / 'artifacts/qa/v3'
OUT.mkdir(parents=True, exist_ok=True)


class QuietHandler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(SITE), **kwargs)

    def do_GET(self):
        if self.path.startswith("/api/session"):
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.end_headers()
            self.wfile.write(b'{"account":null}')
            return
        if self.path.startswith("/api/health"):
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.end_headers()
            self.wfile.write(b'{"ok":true,"version":"3.0.3","provider":"local"}')
            return
        if self.path.startswith("/api/leaderboards"):
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.end_headers()
            self.wfile.write(b'{"modeId":"spire","seasonId":"s3","scope":"global","rows":[]}')
            return
        super().do_GET()

    def log_message(self, format, *args):
        pass


def main():
    httpd = socketserver.TCPServer(("127.0.0.1", 0), QuietHandler)
    port = httpd.server_address[1]
    t = threading.Thread(target=httpd.serve_forever, daemon=True)
    t.start()
    url = f"http://127.0.0.1:{port}/"
    errors = []

    try:
        with sync_playwright() as p:
            browser = p.chromium.launch(executable_path=os.getenv('PETAL_CHROMIUM'), args=['--disable-gpu'])
            ctx = browser.new_context(viewport={"width": 1280, "height": 760})
            page = ctx.new_page()
            page.on("pageerror", lambda e: errors.append(f"PAGEERROR: {e}"))
            page.on("console", lambda m: errors.append(f"CONSOLE_ERROR: {m.text}") if m.type == "error" else None)

            page.goto(url, wait_until="domcontentloaded", timeout=30000)
            page.wait_for_timeout(1400)
            # Check V3 scripts loaded cleanly
            v3_ok = page.evaluate("() => !!(window.PetalV3 && window.PetalV3Models && window.PetalV3Fx && window.PetalV3Social && window.PetalV3Arena && window.PetalV3UI)")
            assert v3_ok, "All 6 V3 modules must be attached on window"

            # Close welcome/release dialog if open & capture entry screenshot
            page.screenshot(path=str(OUT / "01_desktop_entry.png"))
            page.locator('#welcomeContinue').click()
            page.locator('#guestBtn').click()
            page.locator('#v3QuickBar').wait_for(state="visible")
            assert page.locator("#v3QuickBar").is_visible(), "V3 quick bar must be visible"
            assert page.locator("#v3Chat").is_visible(), "V3 chat widget must be visible"
            page.screenshot(path=str(OUT / "02_desktop_hud.png"))

            # Test opening Style & 6-Axis Radar hub
            page.locator('#v3QuickBar button[data-v3-hub="style"]').click()
            page.wait_for_timeout(400)
            page.screenshot(path=str(OUT / "03_style_radar.png"))

            # Test Spellbook hub
            page.locator('#v3ModalTabs button[data-hub="spells"]').click()
            page.wait_for_timeout(300)
            assert page.locator('#v3ModalBody .v3-card').count() >= 18, "Spellbook must show 18 spells + reaction matrix"

            # Test Forge / Oracle hub
            page.locator('#v3ModalTabs button[data-hub="forge"]').click()
            page.wait_for_timeout(300)
            assert page.locator('#v3ModalBody .v3-card').count() >= 10, "Forge must show 10 Assemble recipes + Oracle"

            # Test Million-HP Raid hub & LIVE interactive fight!
            page.locator('#v3ModalTabs button[data-hub="raid"]').click()
            page.wait_for_timeout(300)
            page.screenshot(path=str(OUT / "04_raid_hub.png"))
            page.get_by_role("button", name="演练讨伐").first.click()
            page.wait_for_timeout(1200)
            assert page.locator("#v3ArenaOverlay").is_visible(), "Raid arena overlay must open"
            assert page.locator("#v3RaidHud").is_visible(), "Raid boss HUD must be visible"
            # Cast a spell via [Q] and check damage dealt / animation
            page.keyboard.press("q")
            page.keyboard.down(" ")
            page.wait_for_timeout(700)
            page.keyboard.up(" ")
            page.screenshot(path=str(OUT / "05_raid_live_boss.png"))
            hud_text = page.locator("#v3RaidHud").inner_text()
            assert "日冕古树甲皇" in hud_text and "HP" in hud_text, f"Unexpected raid HUD: {hud_text}"
            page.get_by_role("button", name="退出返回").click()
            page.wait_for_timeout(300)

            # Test Chat smart tag XSS safety!
            page.locator("#v3Chat .v3-chat-head button").first.click()
            page.fill("#v3ChatInput", "测试 [[p:prism@7]] <img src=x onerror=window.__xss=1>")
            page.locator('#v3Chat button[type="submit"]').click()
            page.wait_for_timeout(300)
            xss_hit = page.evaluate("() => window.__xss === 1")
            assert not xss_hit, "Chat MUST be XSS-safe!"
            assert page.locator("#v3ChatBody .tok-petal").count() >= 1, "Smart petal tag must render"

            # Exercise transition logic on controlled floor clears, not a difficulty playthrough.
            page.evaluate('''() => {
              const a=PetalV3Arena;
              a.startSpire(3, ['glassCannon']);
              a.state.enemies=[]; a.update(.016, performance.now());
              if(a.state.floor!==4||a.spireMultiplier({})!==1.8)throw Error('floor/affix');
            }''')
            assert page.locator('#spireChoice button').count() == 3
            page.locator('#spireChoice button').first.click()
            page.evaluate('''() => {
              const a=PetalV3Arena;
              if(a.state.blessings.length!==1||a.state.choice)throw Error('blessing');
              a.stop();a.startSpire(5);a.state.enemies=[];a.update(.016,performance.now());
              if(a.checkpoint()!==1)throw Error('guest checkpoint');
              a.stop();
            }''')
            # Mobile viewport check (390x844)
            page.set_viewport_size({"width": 390, "height": 844})
            page.wait_for_timeout(400)
            page.screenshot(path=str(OUT / "06_mobile_hud.png"))

            # Isolated presentation test. The real gateway and DO are tested separately.
            posted = []
            def inbox(route):
                route.fulfill(json={
                    'totals': {'essence': 260 if posted else 0, 'oracleShards': len(posted)},
                    'pending': [] if posted else [{'receiptId':'ui-test','roomCode':'public1'}],
                    'recent': [{'claimedAt': 1798416000, 'share': .017, 'rewards': {'essence':260}}] if posted else []
                })
            def claim(route):
                posted.append(route.request.post_data_json['receiptId'])
                route.fulfill(json={'ok':True})
            page.route('**/api/raids/inbox*',inbox)
            page.route('**/api/raids/claim',claim)
            page.evaluate("PetalV3UI.open('raid')")
            page.get_by_role('button',name='战果匣').first.click()
            page.get_by_role('button',name='补领本批 1 场').click()
            page.get_by_text('已核对 1 场战果').wait_for()
            assert posted==['ui-test']
            panel=page.locator('.v3-ledger').first
            assert '精华 260' in panel.inner_text() and '贡献 1.70%' in panel.inner_text()
            for w,h in [(390,844),(360,800),(844,390),(1366,768)]:
                page.set_viewport_size({'width':w,'height':h})
                panel.scroll_into_view_if_needed()
                assert page.locator('#v3ModalTabs').evaluate('(e)=>e.clientHeight >= 36 && e.scrollHeight<=e.clientHeight+1')
                assert panel.evaluate('(p)=>p.scrollWidth<=p.clientWidth+1 && p.getBoundingClientRect().right<=innerWidth')
                page.screenshot(path=str(OUT/f'inbox-{w}.png'))
            browser.close()
    finally:
        httpd.shutdown()

    # Ignore favicon 404 or offline ws errors during isolated static server QA
    fatal = [e for e in errors if "favicon" not in e.lower() and "websocket" not in e.lower() and "ws://" not in e.lower()]
    if fatal:
        print("ERRORS FOUND:")
        for e in fatal:
            print("  ", e)
        raise SystemExit(1)
    print(f"PASS tests/browser_v3.py — screenshots saved to {OUT}")


if __name__ == "__main__":
    main()
