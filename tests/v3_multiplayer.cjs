'use strict';
const path = require('node:path');
const fs = require('node:fs');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const crypto = require('node:crypto');

const source = path.resolve(__dirname, '..');
const { Miniflare, convertV4MiniflareOptions } = require(path.join(source, 'node_modules/miniflare'));

const v3Code = fs.readFileSync(path.join(source, 'site/v3-core.js'), 'utf8');
const ctx = { TextEncoder, TextDecoder, Math, Object, Array, Number, String, JSON, Map, Set, Uint8Array, ArrayBuffer, DataView, Date, crypto: crypto.webcrypto };
vm.runInNewContext(v3Code, ctx, { filename: 'site/v3-core.js' });
const V3 = ctx.PetalV3;

const testWorkerCode = `
export { ProtectedRoom } from './room.mjs';
export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    const roomName = url.searchParams.get('room') || 'default';
    const actor = url.searchParams.get('actor') || '0'.repeat(32);
    const playerId = url.searchParams.get('playerId') || actor.slice(0, 12);
    const tag = url.searchParams.get('tag') || 'Florist#A2B3';
    const name = url.searchParams.get('name') || '测试花灵';
    const squad = url.searchParams.get('squad') || '';
    const boss = url.searchParams.get('boss') || 'raid.sunlitBeetle';
    const mode = url.searchParams.get('mode') || 'rift';
    const id = env.BEACONS.idFromName(roomName);
    const headers = new Headers(req.headers);
    headers.set('x-room-actor', actor);
    headers.set('x-player-id', playerId);
    headers.set('x-public-tag', encodeURIComponent(tag));
    headers.set('x-display-name', encodeURIComponent(name));
    if (squad) headers.set('x-squad-id', squad);
    if (url.pathname.startsWith('/raid/')) headers.set('x-raid-boss', boss);
    if (url.pathname.startsWith('/arena/')) headers.set('x-arena-mode', mode);
    return env.BEACONS.get(id).fetch(new Request(url.origin + url.pathname, { headers }));
  }
};
`;

function waitMsg(ws, cond = () => true, timeoutMs = 4000, label = 'msg') {
  const buf = ws._msgBuf || (ws._msgBuf = []);
  for (let i = 0; i < buf.length; i++) {
    const item = buf[i];
    if (cond(item)) { buf.splice(i, 1); return Promise.resolve(item); }
  }
  const waiters = ws._waiters || (ws._waiters = []);
  const timeoutErr = new Error(`WS message timeout: ${label}`);
  return new Promise((resolve, reject) => {
    const waiter = { cond, resolve: null };
    const timer = setTimeout(() => {
      const idx = waiters.indexOf(waiter);
      if (idx >= 0) waiters.splice(idx, 1);
      reject(timeoutErr);
    }, timeoutMs);
    waiter.resolve = (data) => { clearTimeout(timer); resolve(data); };
    waiters.push(waiter);
  });
}

(async () => {
  const mf = new Miniflare(convertV4MiniflareOptions({
    host: '127.0.0.1',
    port: 0,
    modules: [
      { type: 'ESModule', path: path.resolve(source, 'multiplayer/_test_entry.mjs'), contents: testWorkerCode },
      { type: 'ESModule', path: path.resolve(source, 'multiplayer/room.mjs'), contents: fs.readFileSync(path.join(source, 'multiplayer/room.mjs'), 'utf8') },
      { type: 'ESModule', path: path.resolve(source, 'site/v3-core.js'), contents: v3Code },
    ],
    compatibilityDate: '2026-10-18',
    compatibilityFlags: ['nodejs_compat'],
    durableObjects: { BEACONS: 'ProtectedRoom' },
    bindings: { TEST_TTL_MS: '15000', RECEIPT_SECRET: 'test-receipt-secret-32-bytes-long!!', ALLOW_FAST_TEST_TICKS: '1', ALLOW_OPEN_SOCIAL_TEST: '1' },
  }));

  try {
    const openWs = async (pathname, params, proto = 'petal-world-v1') => {
      const q = new URLSearchParams(params).toString();
      const res = await mf.dispatchFetch(`http://localhost${pathname}?${q}`, {
        headers: { Upgrade: 'websocket', 'Sec-WebSocket-Protocol': proto },
      });
      assert.equal(res.status, 101, `Expected 101 for ${pathname}, got ${res.status}`);
      assert.ok(res.webSocket);
      const ws = res.webSocket;
      ws._msgBuf = [];
      ws._waiters = [];
      ws.addEventListener('message', (ev) => {
        let d = ev.data;
        if (typeof d === 'string') { try { d = JSON.parse(d); } catch {} }
        const idx = ws._waiters.findIndex(w => w.cond(d));
        if (idx >= 0) {
          const w = ws._waiters.splice(idx, 1)[0];
          w.resolve(d);
        } else {
          if (ws._msgBuf.length > 200) ws._msgBuf.shift();
          ws._msgBuf.push(d);
        }
      });
      ws.accept();
      return ws;
    };

    // 1. World binary frame relay (opt-in) + rich chat/ping
    const w1 = await openWs('/world', { room: 'w1', actor: 'a'.repeat(32), playerId: 'p1', name: '花一', tag: 'One#2345' });
    const w2 = await openWs('/world', { room: 'w1', actor: 'b'.repeat(32), playerId: 'p2', name: '花二', tag: 'Two#6789' });
    await waitMsg(w1, m => m.event === 'ready');
    await waitMsg(w2, m => m.event === 'ready');
    // w2 opts into binary movement relay
    w2.send(V3.encodeWorldFrame({ slot: 99, x: 500, y: 500, angle: 0, posture: 0, skin: 0, flags: 0 }));
    await new Promise(r => setTimeout(r, 100));

    const binHeard = waitMsg(w2, m => typeof m !== 'string' && (m instanceof ArrayBuffer || ArrayBuffer.isView(m)));
    const binFrame = V3.encodeWorldFrame({ slot: 1, x: 1000, y: 1000, angle: 1.2, posture: 1, skin: 2, flags: 3 });
    w1.send(binFrame);
    const recvBin = await binHeard;
    const dec = V3.decodeWorldFrame(recvBin instanceof ArrayBuffer ? new Uint8Array(recvBin) : recvBin);
    assert.equal(dec.x, 1000);
    assert.equal(dec.y, 1000);
    assert.equal(dec.skin, 2);

    const chatHeard = waitMsg(w2, m => m && m.event === 'chat');
    w1.send(JSON.stringify({ event: 'chat', text: '集合打日冕甲皇 [[pos:garden:1000,1000]]' }));
    const chatMsg = await chatHeard;
    assert.equal(chatMsg.tag, 'One#2345');
    assert.ok(chatMsg.text.includes('日冕甲皇'));

    const pingHeard = waitMsg(w2, m => m && m.event === 'ping');
    w1.send(JSON.stringify({ event: 'ping', kind: 'gather', x: 1020, y: 980 }));
    const pingMsg = await pingHeard;
    assert.equal(pingMsg.kind, 'gather');
    w1.close(); w2.close();

    // 2. Raid 1M+ HP authoritative boss, elastic scaling, parts, stagger, victory receipt & reconnect preserve
    const r1 = await openWs('/raid/sunlit', { room: 'raid1', boss: 'raid.sunlitBeetle', actor: '1'.repeat(32), playerId: 'raider1', tag: 'R1#AAAA', squad: 'sq1' }, 'petal-raid-v1');
    const st1 = await waitMsg(r1, m => m && m.event === 'raid-state');
    assert.equal(st1.maxHp, 1_200_000, 'Solo raid HP = base 1.2M');
    const r2 = await openWs('/raid/sunlit', { room: 'raid1', boss: 'raid.sunlitBeetle', actor: '2'.repeat(32), playerId: 'raider2', tag: 'R2#BBBB', squad: 'sq1' }, 'petal-raid-v1');
    const st2 = await waitMsg(r2, m => m && m.event === 'raid-state' && m.players.length === 2);
    assert.ok(st2.maxHp > 1_200_000 && st2.maxHp < 2_400_000, '2-player elastic HP scales sublinearly');

    // Deal damage until phase breaks, test part break & reconnect
    r1.send(JSON.stringify({ action: 'hit', dmg: 18000, stagger: 400, part: 0 }));
    const afterHit = await waitMsg(r1, m => m && m.event === 'raid-state' && m.hp < st2.maxHp);
    assert.ok(afterHit.damageByPlayer.raider1 > 0);
    // Disconnect and reconnect raider1 — cumulative damage must survive
    r1.close(1000, 'Drop');
    await new Promise(r => setTimeout(r, 80));
    const r1Back = await openWs('/raid/sunlit', { room: 'raid1', boss: 'raid.sunlitBeetle', actor: '1'.repeat(32), playerId: 'raider1', tag: 'R1#AAAA', squad: 'sq1' }, 'petal-raid-v1');
    const restored = await waitMsg(r1Back, m => m && m.event === 'raid-state');
    assert.ok(restored.damageByPlayer.raider1 >= afterHit.damageByPlayer.raider1, 'Reconnect must preserve cumulative raid damage');

    // Finish boss in bounded hits (respecting server hit sanity cap per packet)
    const victoryPromise = waitMsg(r1Back, m => m && m.event === 'raid-victory', 6000);
    for (let i = 0; i < 140; i++) {
      r1Back.send(JSON.stringify({ action: 'hit', dmg: 24000, stagger: 200, part: i % 3 }));
      if (i < 3) r2.send(JSON.stringify({ action: 'hit', dmg: 16000, stagger: 120, part: 1 }));
    }
    const victory = await victoryPromise;
    assert.equal(victory.bossId, 'raid.sunlitBeetle');
    assert.ok(Array.isArray(victory.receipts) && victory.receipts.length >= 1, 'Victory must issue signed loot receipts');
    const myReceipt = victory.receipts.find(x => x.playerId === 'raider1');
    assert.ok(myReceipt && myReceipt.receiptId && myReceipt.signature && myReceipt.mvp === true);
    assert.equal(myReceipt.qualified, true);
    r1Back.close(); r2.close();

    // 3. Arena PvP fog-of-war culling, CC DR, parry
    const a1 = await openWs('/arena/rift', { room: 'ar1', mode: 'rift', actor: '3'.repeat(32), playerId: 'pvp1', tag: 'A1#CCCC' }, 'petal-arena-v1');
    const a2 = await openWs('/arena/rift', { room: 'ar1', mode: 'rift', actor: '4'.repeat(32), playerId: 'pvp2', tag: 'A2#DDDD' }, 'petal-arena-v1');
    await waitMsg(a1, m => m && m.event === 'arena-state');
    await waitMsg(a2, m => m && m.event === 'arena-state');

    a1.send(JSON.stringify({ action: 'move', x: 100, y: 100, angle: 0, posture: 1 }));
    a2.send(JSON.stringify({ action: 'move', x: 1800, y: 1800, angle: 0, posture: 1 }));
    const farSnap = await waitMsg(a1, m => m && m.event === 'arena-state' && m.self && m.self.x === 100);
    assert.equal(farSnap.enemies.length, 0, 'Fog-of-war must hide enemies beyond vision radius in Rift');

    a2.send(JSON.stringify({ action: 'move', x: 200, y: 150, angle: 0, posture: 1 }));
    const nearSnap = await waitMsg(a1, m => m && m.event === 'arena-state' && m.enemies.length === 1);
    assert.equal(nearSnap.enemies[0].codename.startsWith('无名花'), true, 'Rift hides real identity behind anonymous codename');

    // CC diminishing returns (4th CC inside 8s -> 0 duration)
    a1.send(JSON.stringify({ action: 'cc', target: 'pvp2', duration: 2.0 }));
    const cc1 = await waitMsg(a2, m => m && m.event === 'cc-applied');
    assert.equal(cc1.duration, 2.0);
    a1.send(JSON.stringify({ action: 'cc', target: 'pvp2', duration: 2.0 }));
    const cc2 = await waitMsg(a2, m => m && m.event === 'cc-applied');
    assert.equal(cc2.duration, 1.0);
    a1.send(JSON.stringify({ action: 'cc', target: 'pvp2', duration: 2.0 }));
    const cc3 = await waitMsg(a2, m => m && m.event === 'cc-applied');
    assert.equal(cc3.duration, 0.5);
    a1.send(JSON.stringify({ action: 'cc', target: 'pvp2', duration: 2.0 }));
    const cc4 = await waitMsg(a2, m => m && m.event === 'cc-applied');
    assert.equal(cc4.duration, 0.0);

    // Parry window check
    a1.send(JSON.stringify({ action: 'clash', extendMs: 90 }));
    const parryMsg = await waitMsg(a1, m => m && m.event === 'parry');
    assert.equal(parryMsg.parried, true);
    a1.close(); a2.close();

    // 4. Social presence & cross-shard whisper relay
    const s1 = await openWs('/social', { room: 'soc', actor: '5'.repeat(32), playerId: 'soc1', tag: 'S1#EEEE' }, 'petal-social-v1');
    const s2 = await openWs('/social', { room: 'soc', actor: '6'.repeat(32), playerId: 'soc2', tag: 'S2#FFFF' }, 'petal-social-v1');
    await waitMsg(s1, m => m && m.event === 'ready');
    await waitMsg(s2, m => m && m.event === 'ready');

    const presHeard = waitMsg(s2, m => m && m.event === 'presence' && m.playerId === 'soc1');
    s1.send(JSON.stringify({ action: 'presence', zone: 'blacktide', shard: 2, activity: '讨伐裂潮巨蟹', privacy: 'friends' }));
    const presMsg = await presHeard;
    assert.equal(presMsg.zone, 'blacktide');
    assert.equal(presMsg.shard, 2);

    const whispHeard = waitMsg(s2, m => m && m.event === 'whisper');
    s1.send(JSON.stringify({ action: 'whisper', to: 'soc2', text: '黑潮2线差输出' }));
    const whispMsg = await whispHeard;
    assert.equal(whispMsg.fromTag, 'S1#EEEE');
    assert.equal(whispMsg.text, '黑潮2线差输出');
    s1.close(); s2.close();

    console.log('PASS tests/v3_multiplayer.cjs — world binary, 1M+ raid + receipts, PvP fog-of-war/CC-DR/parry, social presence/whisper passed');
  } finally {
    await mf.dispose();
  }
})().catch(err => {
  console.error(err);
  process.exitCode = 1;
});
