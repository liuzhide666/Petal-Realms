import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { createHmac } from 'node:crypto';
import { onRequest } from '../functions/api/[[path]].js';

function fixture() {
  const db = new DatabaseSync(':memory:');
  db.exec(readFileSync(new URL('../database/cloudflare/0001_accounts.sql', import.meta.url), 'utf8'));
  db.exec(readFileSync(new URL('../database/cloudflare/0002_social_raids_seasons.sql', import.meta.url), 'utf8'));
  const wrap = (sql, args = []) => ({
    bind: (...values) => wrap(sql, values),
    first: async () => db.prepare(sql).get(...args) ?? null,
    all: async () => ({ results: db.prepare(sql).all(...args) }),
    run: async () => ({ meta: { changes: Number(db.prepare(sql).run(...args).changes) } }),
  });
  const secret = 'v3-api-test-receipt-secret-32chars!';
  const env = {
    RECEIPT_SECRET: secret,
    PETAL_DB: {
      prepare: sql => wrap(sql),
      batch: async statements => {
        db.exec('BEGIN');
        try { const out = []; for (const s of statements) out.push(await s.run()); db.exec('COMMIT'); return out; }
        catch (e) { db.exec('ROLLBACK'); throw e; }
      },
    },
  };
  const ids = new Map();
  async function call(path, { method = 'GET', body, cookie = '', origin = 'https://petal.test', ip = '127.0.0.1' } = {}) {
    const response = await onRequest({
      env,
      request: new Request('https://petal.test/api/' + path, {
        method,
        headers: {
          'Content-Type': 'application/json',
          Origin: origin,
          Cookie: cookie,
          'CF-Connecting-IP': ip,
          ...(ids.get(cookie) ? { 'X-Petal-Account': ids.get(cookie) } : {}),
        },
        body: body === undefined ? undefined : JSON.stringify(body),
      }),
    });
    if (response.headers.has('Set-Cookie')) {
      const data = await response.clone().json();
      const id = data.account?.id || ids.get(cookie);
      if (id) ids.set(response.headers.get('Set-Cookie').split(';')[0], id);
    }
    return response;
  }
  return { db, env, secret, call };
}

async function reg(f, email, ip) {
  const r = await f.call('auth/register', { method: 'POST', body: { username: email, password: 'safe-password-2026', remember: true }, ip });
  assert.equal(r.status, 201);
  const data = await r.json();
  return { ...data, cookie: r.headers.get('Set-Cookie').split(';')[0] };
}

test('profile creates unique public_tag and never exposes emails', async () => {
  const f = fixture();
  const a = await reg(f, 'alice@example.com', '10.0.0.1');
  const b = await reg(f, 'bob@example.com', '10.0.0.2');

  const pa = await (await f.call('profile', { cookie: a.cookie })).json();
  const pb = await (await f.call('profile', { cookie: b.cookie })).json();
  assert.ok(pa.profile.publicTag && pa.profile.publicTag.includes('#'));
  assert.notEqual(pa.profile.publicTag, pb.profile.publicTag);
  assert.equal(JSON.stringify(pa).includes('alice@example.com'), false, 'Profile response must never leak email');

  const upd = await f.call('profile', {
    method: 'PUT', cookie: a.cookie,
    body: { nickname: '樱花旅人', avatarSkin: 'sakura', presencePolicy: 'friends', lastZone: 'ocean', lastShard: 2, lastX: 1200, lastY: 3400, lastActivity: '讨伐裂潮巨蟹' },
  });
  assert.equal(upd.status, 200);
  const upData = await upd.json();
  assert.equal(upData.profile.nickname, '樱花旅人');
  assert.equal(upData.profile.lastZone, 'ocean');
});

test('friends lifecycle, location privacy policy, and block filtering', async () => {
  const f = fixture();
  const a = await reg(f, 'alice2@example.com', '10.0.1.1');
  const b = await reg(f, 'bob2@example.com', '10.0.1.2');
  const pa = (await (await f.call('profile', { cookie: a.cookie })).json()).profile;
  const pb = (await (await f.call('profile', { cookie: b.cookie })).json()).profile;

  await f.call('profile', { method: 'PUT', cookie: a.cookie, body: { nickname: '甲', lastZone: 'garden', lastShard: 3, lastX: 500, lastY: 600, presencePolicy: 'friends', lastActivity: '刷怪' } });
  const reqRes = await f.call('friends/request', { method: 'POST', cookie: b.cookie, body: { publicTag: pa.publicTag, note: '一起打团本' } });
  assert.equal(reqRes.status, 201);

  const aList = await (await f.call('friends', { cookie: a.cookie })).json();
  assert.equal(aList.incoming.length, 1);
  assert.equal(JSON.stringify(aList).includes('bob2@example.com'), false, 'Friends list must never leak emails');

  const acc = await f.call('friends/respond', { method: 'POST', cookie: a.cookie, body: { requestId: aList.incoming[0].id, accept: true } });
  assert.equal(acc.status, 200);

  // Visible when policy=friends
  let bList = await (await f.call('friends', { cookie: b.cookie })).json();
  assert.equal(bList.friends.length, 1);
  assert.equal(bList.friends[0].lastZone, 'garden');
  assert.equal(bList.friends[0].lastShard, 3);

  // Hidden when policy=hidden
  await f.call('profile', { method: 'PUT', cookie: a.cookie, body: { presencePolicy: 'hidden' } });
  bList = await (await f.call('friends', { cookie: b.cookie })).json();
  assert.equal(bList.friends[0].lastZone, null, 'Hidden policy must mask friend location');
  assert.equal(bList.friends[0].lastX, null);

  // Chat + block filter
  const c1 = await f.call('chat', { method: 'POST', cookie: a.cookie, body: { channel: 'local', scope: 'garden:1', body: '大家好 [[p:prism@5]]' } });
  assert.equal(c1.status, 201);
  let chatB = await (await f.call('chat?channel=local&scope=garden:1', { cookie: b.cookie })).json();
  assert.equal(chatB.messages.length, 1);

  await f.call('blocks', { method: 'POST', cookie: b.cookie, body: { targetId: a.account.id, block: true } });
  chatB = await (await f.call('chat?channel=local&scope=garden:1', { cookie: b.cookie })).json();
  assert.equal(chatB.messages.length, 0, 'Blocked sender messages must be filtered out');

  // Alias & remove
  await f.call('friends/note', { method: 'POST', cookie: b.cookie, body: { friendId: a.account.id, alias: '队长', starred: true } });
  const rm = await f.call('friends/remove', { method: 'POST', cookie: b.cookie, body: { friendId: a.account.id } });
  assert.equal(rm.status, 200);
  bList = await (await f.call('friends', { cookie: b.cookie })).json();
  assert.equal(bList.friends.length, 0);
  void pb;
});

test('guilds lifecycle and idempotent raid receipt claim', async () => {
  const f = fixture();
  const a = await reg(f, 'leader@example.com', '10.0.2.1');
  const b = await reg(f, 'member@example.com', '10.0.2.2');
  await f.call('profile', { cookie: a.cookie });
  await f.call('profile', { cookie: b.cookie });

  const cg = await f.call('guilds', { method: 'POST', cookie: a.cookie, body: { action: 'create', tag: 'ROSE', name: '蔷薇花社' } });
  assert.equal(cg.status, 201);
  const guild = (await cg.json()).guild;
  const jg = await f.call('guilds', { method: 'POST', cookie: b.cookie, body: { action: 'join', guildId: guild.id } });
  assert.equal(jg.status, 200);
  const gState = await (await f.call('guilds', { cookie: b.cookie })).json();
  assert.equal(gState.guild.members.length, 2);

  // Raid receipt claim — HMAC valid (with totalHp) succeeds once, double claim returns 409, tampered returns 403, share>1 rejected
  const receiptId = 'rcpt_test1234567890abcd';
  const roomInstanceId = 'room_abc';
  const bossId = 'raid.sunlitBeetle';
  const damage = 150000;
  const totalHp = 1200000;
  const share = 0.125;
  const base = `${receiptId}|${roomInstanceId}|${bossId}|${a.account.id}|${damage}|${totalHp}|${share}|1`;
  const sig = createHmac('sha256', f.secret).update(base).digest('hex');

  const inflated = await f.call('raids/claim', { method: 'POST', cookie: a.cookie, body: { receiptId, roomInstanceId, bossId, damage, totalHp, share: 99, qualified: true, signature: sig } });
  assert.equal(inflated.status, 400);

  const bad = await f.call('raids/claim', { method: 'POST', cookie: a.cookie, body: { receiptId, roomInstanceId, bossId, damage, totalHp, share, qualified: true, signature: '0'.repeat(64) } });
  assert.equal(bad.status, 403);

  const ok = await f.call('raids/claim', { method: 'POST', cookie: a.cookie, body: { receiptId, roomInstanceId, bossId, damage, totalHp, share, qualified: true, signature: sig } });
  assert.equal(ok.status, 200);
  const okData = await ok.json();
  assert.ok(okData.rewards && okData.rewards.essence > 0);

  const dup = await f.call('raids/claim', { method: 'POST', cookie: a.cookie, body: { receiptId, roomInstanceId, bossId, damage, totalHp, share, qualified: true, signature: sig } });
  assert.equal(dup.status, 409, 'Double-claim of raid receipt must return 409');

  // Security guards: system channel blocked, guild/whisper IDOR blocked, unverified PvP win rejected
  const sysChat = await f.call('chat', { method: 'POST', cookie: a.cookie, body: { channel: 'system', scope: 'global', body: 'fake sys' } });
  assert.equal(sysChat.status, 403, 'Client must not write to system channel');
  const dmIdor = await f.call('chat?channel=whisper&scope=dm:user1:user2', { cookie: a.cookie });
  assert.equal(dmIdor.status, 403, 'Third party must not read others whisper channel');
  const fakePvp = await f.call('pvp/record', { method: 'POST', cookie: a.cookie, body: { won: true } });
  assert.equal(fakePvp.status, 403, 'Unverified client-claimed PvP win must be rejected');
  const noAuthChat = await f.call('chat', { method: 'POST', body: { channel: 'local', scope: 'garden:1', body: 'hi' } });
  assert.equal(noAuthChat.status, 401, 'Unauthenticated chat POST must return 401');
});

test('challenge leaderboards and friend-scoped filter without leaking emails', async () => {
  const f = fixture();
  const a = await reg(f, 'p1@example.com', '10.0.3.1');
  const b = await reg(f, 'p2@example.com', '10.0.3.2');
  const pa = (await (await f.call('profile', { cookie: a.cookie })).json()).profile;
  await f.call('profile', { cookie: b.cookie });

  await f.call('challenges/submit', { method: 'POST', cookie: a.cookie, body: { modeId: 'spire', seasonId: 's3', seed: 20261227, score: 42, durationMs: 180000, crisisLevel: 8, buildDigest: 'stinger+ring', replayHash: 'a'.repeat(64) } });
  await f.call('challenges/submit', { method: 'POST', cookie: b.cookie, body: { modeId: 'spire', seasonId: 's3', seed: 20261227, score: 65, durationMs: 150000, crisisLevel: 12, buildDigest: 'magicClaw+manaOrb', replayHash: 'b'.repeat(64) } });

  const globalBoard = await (await f.call('leaderboards?modeId=spire&seasonId=s3&scope=global', { cookie: a.cookie })).json();
  assert.equal(globalBoard.rows.length, 2);
  assert.equal(globalBoard.rows[0].score, 65);
  assert.equal(JSON.stringify(globalBoard).includes('@example.com'), false);

  const friendBoardBefore = await (await f.call('leaderboards?modeId=spire&seasonId=s3&scope=friends', { cookie: a.cookie })).json();
  assert.equal(friendBoardBefore.rows.length, 1, 'Before friending, friend board shows only self');

  await f.call('friends/request', { method: 'POST', cookie: b.cookie, body: { publicTag: pa.publicTag } });
  const incoming = (await (await f.call('friends', { cookie: a.cookie })).json()).incoming;
  await f.call('friends/respond', { method: 'POST', cookie: a.cookie, body: { requestId: incoming[0].id, accept: true } });

  const friendBoardAfter = await (await f.call('leaderboards?modeId=spire&seasonId=s3&scope=friends', { cookie: a.cookie })).json();
  assert.equal(friendBoardAfter.rows.length, 2);
});
