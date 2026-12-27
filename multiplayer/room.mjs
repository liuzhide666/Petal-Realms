import { DurableObject } from 'cloudflare:workers';
import '../site/v3-core.js';

const V3 = globalThis.PetalV3;
const fail = (status, error) => Response.json({ error }, { status, headers: { 'Cache-Control': 'no-store' } });
const ACTOR = /^[a-f0-9]{32}$/;
const encoder = new TextEncoder();

function cleanText(raw, maxLen = 200) {
  return String(raw ?? '')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .trim()
    .slice(0, maxLen);
}

function safeDecode(raw, fallback = '') {
  if (!raw) return fallback;
  try { return cleanText(decodeURIComponent(raw), 40); } catch { return cleanText(raw, 40); }
}

function hex(buf) {
  const bytes = new Uint8Array(buf);
  let out = '';
  for (let i = 0; i < bytes.length; i++) out += bytes[i].toString(16).padStart(2, '0');
  return out;
}

async function hmacSign(secret, payloadStr) {
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', key, encoder.encode(payloadStr));
  return hex(sig);
}

export class ProtectedRoom extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this._raid = null;
    this._arena = null;
  }

  sockets() {
    return this.ctx.getWebSockets();
  }

  activePeers(mode) {
    const now = Date.now();
    const out = [];
    for (const ws of this.sockets()) {
      const a = ws.deserializeAttachment();
      if (!a || a.until <= now) continue;
      if (mode && a.mode !== mode) continue;
      out.push({ ws, a });
    }
    return out;
  }

  async prune() {
    const now = Date.now();
    let next = Infinity;
    for (const ws of this.sockets()) {
      const s = ws.deserializeAttachment();
      if (!s) continue;
      if (s.until <= now) {
        ws.serializeAttachment(null);
        try { ws.close(4001, 'Seat expired'); } catch {}
        this.notify(s.id, s.mode);
      } else {
        next = Math.min(next, s.until);
      }
    }
    if (Number.isFinite(next)) await this.ctx.storage.setAlarm(next);
    else await this.ctx.storage.deleteAlarm();
  }

  notify(id, mode) {
    for (const sock of this.sockets()) {
      const s = sock.deserializeAttachment();
      if (sock.readyState === 1 && s && (!mode || s.mode === mode)) {
        try { sock.send(JSON.stringify({ event: 'peer-left', id })); } catch {}
      }
    }
  }

  async alarm() {
    await this.prune();
  }

  async getReceiptSecret() {
    if (this.env.RECEIPT_SECRET && this.env.RECEIPT_SECRET.length >= 16) return this.env.RECEIPT_SECRET;
    let stored = await this.ctx.storage.get('room_receipt_key');
    if (!stored) {
      const bytes = new Uint8Array(32);
      crypto.getRandomValues(bytes);
      stored = hex(bytes);
      await this.ctx.storage.put('room_receipt_key', stored);
    }
    return stored;
  }

  async ensureRaidState(bossId) {
    if (this._raid) return this._raid;
    const saved = await this.ctx.storage.get('raid_state');
    if (saved && saved.bossId === bossId && !saved.defeated) {
      this._raid = saved;
      return this._raid;
    }
    const spec = V3.raidBosses.find(b => b.id === bossId) || V3.raidBosses[0];
    const partHp = Math.round(spec.baseHp * 0.22);
    this._raid = {
      roomInstanceId: crypto.randomUUID(),
      bossId: spec.id,
      name: spec.name,
      zone: spec.zone,
      color: spec.color,
      baseHp: spec.baseHp,
      maxHp: spec.baseHp,
      hp: spec.baseHp,
      staggerMax: spec.staggerMax,
      stagger: 0,
      staggeredUntil: 0,
      phaseIndex: 0,
      phases: [...spec.phases],
      parts: spec.parts.map((name, idx) => ({ idx, name, maxHp: partHp, hp: partHp, broken: false })),
      startedAt: Date.now(),
      enrageAt: Date.now() + spec.enrageSec * 1000,
      defeated: false,
      peakPlayers: 1,
      players: {},
      damageByPlayer: {},
      lastCast: null,
      receipts: [],
    };
    await this.ctx.storage.put('raid_state', this._raid);
    return this._raid;
  }

  ensureArenaState(mode) {
    if (this._arena) return this._arena;
    this._arena = {
      mode: ['rift', 'duel', 'control'].includes(mode) ? mode : 'rift',
      startedAt: Date.now(),
      ringRadius: mode === 'rift' ? 1400 : 900,
      ringCenter: { x: 1000, y: 1000 },
      shrines: mode === 'control'
        ? [{ id: 'north', x: 1000, y: 520, owner: null, pct: 0 }, { id: 'mid', x: 1000, y: 1000, owner: null, pct: 0 }, { id: 'south', x: 1000, y: 1480, owner: null, pct: 0 }]
        : [],
      fighters: {},
      ccHistory: {},
      matchId: crypto.randomUUID(),
    };
    return this._arena;
  }

  async fetch(req) {
    const url = new URL(req.url);
    const pathname = url.pathname;

    // Internal DO verification endpoint for Pages API /api/raids/claim
    if (pathname === '/raid/verify' && req.method === 'POST') {
      const body = await req.json().catch(() => null);
      if (!body || !body.receiptId || !body.playerId) return fail(400, 'Missing receipt');
      const receipts = (await this.ctx.storage.get('raid_receipts')) || [];
      const found = receipts.find(r => r.receiptId === body.receiptId && r.playerId === body.playerId);
      if (!found || found.signature !== body.signature) return fail(403, 'Invalid receipt');
      return Response.json({ ok: true, receipt: found });
    }

    const actor = req.headers.get('x-room-actor');
    if (!actor || !ACTOR.test(actor) || req.headers.get('Upgrade')?.toLowerCase() !== 'websocket') {
      return fail(403, 'Not authorized');
    }

    let mode = 'beacon';
    let proto = 'petal-v1';
    let maxPeers = 2;
    if (pathname === '/world') {
      mode = 'world'; proto = 'petal-world-v1'; maxPeers = 32;
    } else if (pathname.startsWith('/raid/')) {
      mode = 'raid'; proto = 'petal-raid-v1'; maxPeers = 16;
    } else if (pathname.startsWith('/arena/')) {
      mode = 'arena'; proto = 'petal-arena-v1'; maxPeers = 16;
    } else if (pathname === '/social') {
      mode = 'social'; proto = 'petal-social-v1'; maxPeers = 64;
    }

    const playerId = cleanText(req.headers.get('x-player-id') || actor.slice(0, 12), 64);
    const publicTag = safeDecode(req.headers.get('x-public-tag'), 'Florist#0000');
    const displayName = safeDecode(req.headers.get('x-display-name'), '花灵');
    const squadId = cleanText(req.headers.get('x-squad-id') || '', 48);
    const raidBossId = cleanText(req.headers.get('x-raid-boss') || 'raid.sunlitBeetle', 48);
    const arenaMode = cleanText(req.headers.get('x-arena-mode') || pathname.split('/')[2] || 'rift', 24);

    return this.ctx.blockConcurrencyWhile(async () => {
      await this.prune();
      const peers = this.sockets().map(w => w.deserializeAttachment()).filter(Boolean);
      if (peers.some(p => p.actor === actor && p.mode === mode) || peers.length >= maxPeers) {
        return fail(409, 'Seat unavailable');
      }

      const sockets = new WebSocketPair();
      const ws = sockets[1];
      this.ctx.acceptWebSocket(ws);
      const ttl = this.env.TEST_TTL_MS ? Number(this.env.TEST_TTL_MS) : 900000;
      const now = Date.now();
      const ticket = {
        mode,
        world: mode === 'world',
        actor,
        playerId,
        publicTag,
        displayName,
        squadId,
        id: crypto.randomUUID(),
        seq: -1,
        site: null,
        stamp: 0,
        joinedAt: now,
        chatStamp: 0,
        pingStamp: 0,
        until: now + ttl,
        slot: peers.length + 1,
        skin: 0,
        zone: 'garden',
        shard: 1,
        activity: '探索中',
        privacy: 'friends',
        x: 1000,
        y: 1000,
      };
      ws.serializeAttachment(ticket);
      await this.prune();

      if (mode === 'raid') {
        const raid = await this.ensureRaidState(raidBossId);
        // Restore or register player seat (90s reconnect window keeps cumulative damage!)
        const existing = raid.players[playerId];
        raid.players[playerId] = {
          playerId,
          tag: publicTag,
          name: displayName,
          squadId: squadId || '',
          connected: true,
          disconnectedAt: null,
          joinedAt: existing?.joinedAt || now,
          activeSeconds: existing?.activeSeconds || 0,
          lastHitAt: existing?.lastHitAt || 0,
          role: existing?.role || 'dps',
        };
        if (raid.damageByPlayer[playerId] == null) raid.damageByPlayer[playerId] = 0;

        const connectedCount = Object.values(raid.players).filter(p => p.connected).length;
        if (!raid.defeated && connectedCount > raid.peakPlayers) {
          const newMax = V3.raidScaledHp(raid.baseHp, connectedCount);
          const ratio = raid.maxHp > 0 ? raid.hp / raid.maxHp : 1;
          raid.peakPlayers = connectedCount;
          raid.maxHp = newMax;
          raid.hp = Math.max(1, Math.round(newMax * ratio));
        }
        await this.ctx.storage.put('raid_state', raid);
        this.broadcastRaidState();
      } else if (mode === 'arena') {
        const arena = this.ensureArenaState(arenaMode);
        const codenameIdx = Object.keys(arena.fighters).length + 1;
        arena.fighters[playerId] = {
          playerId,
          codename: arena.mode === 'rift' ? `无名花${codenameIdx}` : displayName,
          tag: arena.mode === 'rift' ? '' : publicTag,
          x: 600 + (codenameIdx % 4) * 260,
          y: 600 + Math.floor(codenameIdx / 4) * 260,
          angle: 0,
          posture: 0,
          hp: 100,
          maxHp: 100,
          alive: true,
          revealedUntil: 0,
          team: codenameIdx % 2 === 1 ? 'jade' : 'rose',
        };
        this.broadcastArenaState();
      } else {
        ws.send(JSON.stringify({ event: 'ready', id: ticket.id, mode, slot: ticket.slot }));
      }

      return new Response(null, { status: 101, headers: { 'Sec-WebSocket-Protocol': proto }, webSocket: sockets[0] });
    });
  }

  broadcastRaidState(extraEvent) {
    if (!this._raid) return;
    const r = this._raid;
    const playerList = Object.values(r.players).map(p => ({
      playerId: p.playerId,
      tag: p.tag,
      name: p.name,
      squadId: p.squadId,
      connected: p.connected,
      damage: r.damageByPlayer[p.playerId] || 0,
    })).sort((a, b) => b.damage - a.damage);
    const payload = JSON.stringify({
      event: extraEvent || 'raid-state',
      roomInstanceId: r.roomInstanceId,
      bossId: r.bossId,
      name: r.name,
      zone: r.zone,
      color: r.color,
      hp: r.hp,
      maxHp: r.maxHp,
      stagger: r.stagger,
      staggerMax: r.staggerMax,
      staggered: Date.now() < r.staggeredUntil,
      phaseIndex: r.phaseIndex,
      phases: r.phases,
      parts: r.parts,
      enraged: Date.now() > r.enrageAt,
      defeated: r.defeated,
      players: playerList,
      damageByPlayer: r.damageByPlayer,
      lastCast: r.lastCast,
      receipts: r.defeated ? r.receipts : undefined,
    });
    for (const { ws } of this.activePeers('raid')) {
      if (ws.readyState === 1) try { ws.send(payload); } catch {}
    }
  }

  async finalizeRaidVictory() {
    const r = this._raid;
    if (!r || r.defeated) return;
    r.defeated = true;
    r.hp = 0;
    const secret = await this.getReceiptSecret();
    const players = Object.values(r.players);
    const ranked = players
      .map(p => ({
        ...p,
        dealt: r.damageByPlayer[p.playerId] || 0,
      }))
      .sort((a, b) => b.dealt - a.dealt);

    // Compute squad average share for squad-coop loot qualification
    const squadTotals = {};
    const squadCounts = {};
    for (const p of ranked) {
      if (!p.squadId) continue;
      squadTotals[p.squadId] = (squadTotals[p.squadId] || 0) + p.dealt;
      squadCounts[p.squadId] = (squadCounts[p.squadId] || 0) + 1;
    }

    const totalHp = Math.max(1, r.maxHp);
    const receipts = [];
    for (let i = 0; i < ranked.length; i++) {
      const p = ranked[i];
      const rank = i + 1;
      const squadAvgShare = p.squadId ? (squadTotals[p.squadId] / squadCounts[p.squadId]) / totalHp : 0;
      const activeSeconds = Math.max(p.activeSeconds || 0, Math.round((Date.now() - p.joinedAt) / 1000));
      const qualified = V3.qualifiesForRaidLoot({ totalHp, dealt: p.dealt, squadAvgShare, rank, activeSeconds });
      const share = +(p.dealt / totalHp).toFixed(5);
      const receiptId = `rcpt_${crypto.randomUUID().replace(/-/g, '').slice(0, 20)}`;
      const base = `${receiptId}|${r.roomInstanceId}|${r.bossId}|${p.playerId}|${p.dealt}|${share}|${qualified ? 1 : 0}`;
      const signature = await hmacSign(secret, base);
      receipts.push({
        receiptId,
        roomInstanceId: r.roomInstanceId,
        bossId: r.bossId,
        playerId: p.playerId,
        tag: p.tag,
        damage: p.dealt,
        share,
        rank,
        mvp: rank === 1,
        qualified,
        rarityBonus: rank === 1 ? 1.25 : (qualified ? 1.0 : 0),
        signature,
        issuedAt: Date.now(),
      });
    }
    r.receipts = receipts;
    await this.ctx.storage.put('raid_state', r);
    const hist = (await this.ctx.storage.get('raid_receipts')) || [];
    await this.ctx.storage.put('raid_receipts', [...hist.slice(-128), ...receipts]);
    console.log(JSON.stringify({ ev: 'raid-victory', bossId: r.bossId, maxHp: r.maxHp, players: ranked.length, qualified: receipts.filter(x => x.qualified).length }));
    this.broadcastRaidState('raid-victory');
  }

  handleRaidMessage(ws, a, msg, t) {
    if (!this._raid || this._raid.defeated) return;
    const r = this._raid;
    const p = r.players[a.playerId];
    if (!p) return;

    if (msg.action === 'hit') {
      // Anti-cheat sanity cap: max 30,000 raw dmg per single message packet
      const rawDmg = Math.max(0, Math.min(30000, Math.floor(Number(msg.dmg) || 0)));
      const rawStagger = Math.max(0, Math.min(600, Math.floor(Number(msg.stagger) || 0)));
      const isStaggered = t < r.staggeredUntil;
      const mult = isStaggered ? 1.65 : 1.0;
      const dmg = Math.round(rawDmg * mult);

      if (msg.part != null && Number.isInteger(msg.part) && r.parts[msg.part] && !r.parts[msg.part].broken) {
        const part = r.parts[msg.part];
        part.hp = Math.max(0, part.hp - dmg);
        if (part.hp === 0) {
          part.broken = true;
          r.stagger = r.staggerMax;
          r.lastCast = { kind: 'part-break', part: part.name, at: t };
        }
      }

      if (!isStaggered) {
        r.stagger = Math.min(r.staggerMax, r.stagger + rawStagger);
        if (r.stagger >= r.staggerMax) {
          r.stagger = 0;
          r.staggeredUntil = t + 6500;
          r.lastCast = { kind: 'stagger-break', at: t };
        }
      }

      const dealt = Math.min(r.hp, dmg);
      r.hp = Math.max(0, r.hp - dealt);
      r.damageByPlayer[a.playerId] = (r.damageByPlayer[a.playerId] || 0) + dealt;
      p.lastHitAt = t;
      p.activeSeconds = Math.max(p.activeSeconds || 0, Math.round((t - p.joinedAt) / 1000));

      const ratio = r.hp / r.maxHp;
      while (r.phaseIndex + 1 < r.phases.length && ratio <= r.phases[r.phaseIndex + 1]) {
        r.phaseIndex++;
        r.lastCast = { kind: 'phase-shift', phase: r.phaseIndex + 1, at: t };
      }

      if (r.hp <= 0) {
        this.ctx.waitUntil(this.finalizeRaidVictory());
        return;
      }
      this.broadcastRaidState();
      return;
    }

    if (msg.action === 'ping') {
      if (t - a.pingStamp < 600) return;
      ws.serializeAttachment({ ...a, pingStamp: t });
      const payload = JSON.stringify({ event: 'ping', id: a.id, tag: a.publicTag, kind: cleanText(msg.kind || 'gather', 20), x: Number(msg.x) || 0, y: Number(msg.y) || 0 });
      for (const peer of this.activePeers('raid')) {
        if (peer.ws.readyState === 1) try { peer.ws.send(payload); } catch {}
      }
    }
  }

  broadcastArenaState() {
    if (!this._arena) return;
    const ar = this._arena;
    const now = Date.now();
    const visionRadius = ar.mode === 'rift' ? 420 : 1200;
    const elapsedSec = Math.round((now - ar.startedAt) / 1000);

    for (const { ws, a } of this.activePeers('arena')) {
      const self = ar.fighters[a.playerId];
      if (!self || ws.readyState !== 1) continue;
      const enemies = [];
      for (const other of Object.values(ar.fighters)) {
        if (other.playerId === a.playerId || !other.alive) continue;
        const dist = Math.hypot(other.x - self.x, other.y - self.y);
        if (ar.mode === 'rift' && dist > visionRadius && now > other.revealedUntil) continue;
        enemies.push({
          id: ar.mode === 'rift' ? undefined : other.playerId,
          codename: other.codename,
          tag: ar.mode === 'rift' ? '' : other.tag,
          x: other.x,
          y: other.y,
          angle: other.angle,
          posture: other.posture,
          hp: other.hp,
          maxHp: other.maxHp,
          team: other.team,
        });
      }
      try {
        ws.send(JSON.stringify({
          event: 'arena-state',
          mode: ar.mode,
          elapsedSec,
          ringRadius: Math.max(220, ar.ringRadius - Math.floor(elapsedSec * (ar.mode === 'rift' ? 5 : 0))),
          shrines: ar.shrines,
          self,
          enemies,
        }));
      } catch {}
    }
  }

  handleArenaMessage(ws, a, msg, t) {
    if (!this._arena) return;
    const ar = this._arena;
    const self = ar.fighters[a.playerId];
    if (!self) return;

    if (msg.action === 'move') {
      self.x = Math.max(0, Math.min(2000, Math.round(Number(msg.x) || 0)));
      self.y = Math.max(0, Math.min(2000, Math.round(Number(msg.y) || 0)));
      self.angle = Number(msg.angle) || 0;
      self.posture = Number(msg.posture) || 0;
      this.broadcastArenaState();
      return;
    }

    if (msg.action === 'cc') {
      const targetId = cleanText(msg.target || '', 64);
      const baseDur = Math.max(0.1, Math.min(4.0, Number(msg.duration) || 1.0));
      const hist = (ar.ccHistory[targetId] || []).filter(ts => t - ts <= 8000);
      const duration = V3.applyCrowdControlDR(baseDur, hist.length);
      hist.push(t);
      ar.ccHistory[targetId] = hist;
      const targetPeer = this.activePeers('arena').find(p => p.a.playerId === targetId);
      if (targetPeer && targetPeer.ws.readyState === 1) {
        try { targetPeer.ws.send(JSON.stringify({ event: 'cc-applied', by: a.playerId, duration, count: hist.length })); } catch {}
      }
      return;
    }

    if (msg.action === 'heal') {
      const elapsedSec = Math.round((t - ar.startedAt) / 1000);
      const effective = V3.battleFatigueHealing(Math.max(0, Math.min(50, Number(msg.amount) || 0)), elapsedSec);
      self.hp = Math.min(self.maxHp, +(self.hp + effective).toFixed(1));
      this.broadcastArenaState();
      return;
    }

    if (msg.action === 'clash') {
      const res = V3.checkPetalParry(Number(msg.extendMs) || 999);
      try { ws.send(JSON.stringify({ event: 'parry', ...res })); } catch {}
      return;
    }

    if (msg.action === 'normalize') {
      const normalized = V3.normalizePvPLoadout(Array.isArray(msg.slots) ? msg.slots.slice(0, 10) : []);
      try { ws.send(JSON.stringify({ event: 'normalized', slots: normalized })); } catch {}
    }
  }

  handleSocialMessage(ws, a, msg, t) {
    if (msg.action === 'presence') {
      const updated = {
        ...a,
        zone: cleanText(msg.zone || a.zone, 24),
        shard: Math.max(1, Math.min(99, Math.floor(Number(msg.shard) || 1))),
        activity: cleanText(msg.activity || '探索中', 40),
        privacy: ['friends', 'squad', 'hidden'].includes(msg.privacy) ? msg.privacy : a.privacy,
        stamp: t,
      };
      ws.serializeAttachment(updated);
      if (updated.privacy === 'hidden') return;
      const payload = JSON.stringify({
        event: 'presence',
        playerId: updated.playerId,
        tag: updated.publicTag,
        name: updated.displayName,
        zone: updated.zone,
        shard: updated.shard,
        activity: updated.activity,
        updatedAt: t,
      });
      for (const peer of this.activePeers('social')) {
        if (peer.ws === ws || peer.ws.readyState !== 1) continue;
        try { peer.ws.send(payload); } catch {}
      }
      return;
    }

    if (msg.action === 'whisper') {
      if (t - a.chatStamp < 500) return;
      const to = cleanText(msg.to || '', 64);
      const text = cleanText(msg.text || '', 200);
      if (!to || !text) return;
      ws.serializeAttachment({ ...a, chatStamp: t });
      const target = this.activePeers('social').find(p => p.a.playerId === to);
      const payload = JSON.stringify({
        event: 'whisper',
        fromId: a.playerId,
        fromTag: a.publicTag,
        fromName: a.displayName,
        toId: to,
        text,
        at: t,
      });
      if (target && target.ws.readyState === 1) {
        try { target.ws.send(payload); } catch {}
      }
      try { ws.send(payload); } catch {}
      return;
    }

    if (msg.action === 'squad-invite') {
      const to = cleanText(msg.to || '', 64);
      const target = this.activePeers('social').find(p => p.a.playerId === to);
      if (target && target.ws.readyState === 1) {
        try {
          target.ws.send(JSON.stringify({
            event: 'squad-invite',
            fromId: a.playerId,
            fromTag: a.publicTag,
            fromName: a.displayName,
            squadId: cleanText(msg.squadId || a.squadId || crypto.randomUUID(), 48),
            zone: a.zone,
            shard: a.shard,
          }));
        } catch {}
      }
    }
  }

  worldMove(ws, a, x, t) {
    if (!x || !Number.isInteger(x.x) || !Number.isInteger(x.y) || Math.min(x.x, x.y) < 0 || Math.max(x.x, x.y) > 65535 || t - a.stamp < 100) return;
    const hi = x.hi === true && t - (a.wave || 0) > 2500;
    const others = [];
    for (const peer of this.sockets()) {
      const p = peer.deserializeAttachment();
      if (!p?.world || peer === ws || p.until <= t || peer.readyState !== 1) continue;
      const near = t - p.stamp < 5500 && Math.hypot(p.x - x.x, p.y - x.y) < 120;
      others.push({ peer, p, near });
    }
    const bloom = others.some(o => o.near) && t - (a.flower || 0) > 7000;
    const skin = Number.isInteger(x.skin) ? Math.max(0, Math.min(15, x.skin)) : (a.skin || 0);
    ws.serializeAttachment({ ...a, x: x.x, y: x.y, skin, stamp: t, wave: hi ? t : a.wave, flower: bloom ? t : a.flower });
    for (const { peer, p, near } of others) {
      peer.send(JSON.stringify({
        event: 'move', id: a.id, tag: a.publicTag, name: a.displayName,
        x: x.x, y: x.y, skin, hi, bloom: bloom && near,
      }));
      if ((!a.stamp || (bloom && near)) && t - p.stamp < 5500) {
        ws.send(JSON.stringify({
          event: 'move', id: p.id, tag: p.publicTag, name: p.displayName,
          x: p.x, y: p.y, skin: p.skin || 0, bloom: bloom && near,
        }));
      }
    }
  }

  webSocketMessage(ws, data) {
    const a = ws.deserializeAttachment();
    const t = Date.now();
    if (!a || a.until <= t) { try { ws.close(4001, 'Seat expired'); } catch {} return; }

    // Support compact 24-byte binary movement frames in world mode
    if (a.mode === 'world' && (data instanceof ArrayBuffer || ArrayBuffer.isView(data))) {
      const bytes = data instanceof ArrayBuffer ? new Uint8Array(data) : new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
      if (bytes.byteLength !== 24) { try { ws.close(1009, 'Bad binary frame'); } catch {} return; }
      const dec = V3.decodeWorldFrame(bytes);
      if (!dec) return;
      ws.serializeAttachment({ ...a, x: dec.x, y: dec.y, skin: dec.skin, stamp: t });
      for (const peer of this.activePeers('world')) {
        if (peer.ws === ws || peer.ws.readyState !== 1) continue;
        try { peer.ws.send(bytes); } catch {}
      }
      return;
    }

    const limit = a.mode === 'beacon' ? 160 : 1024;
    if (typeof data !== 'string' || data.length > limit) { try { ws.close(1009, 'Frame too large'); } catch {} return; }
    let x;
    try { x = JSON.parse(data); } catch { return; }
    if (!x || typeof x !== 'object') return;

    if (a.mode === 'world') {
      if (x.event === 'chat') {
        if (t - a.chatStamp < 500) return;
        const text = cleanText(x.text, 200);
        if (!text) return;
        ws.serializeAttachment({ ...a, chatStamp: t });
        const payload = JSON.stringify({ event: 'chat', id: a.id, tag: a.publicTag, name: a.displayName, text, at: t });
        for (const peer of this.activePeers('world')) {
          if (peer.ws.readyState === 1) try { peer.ws.send(payload); } catch {}
        }
        return;
      }
      if (x.event === 'ping') {
        if (t - a.pingStamp < 600) return;
        ws.serializeAttachment({ ...a, pingStamp: t });
        const payload = JSON.stringify({ event: 'ping', id: a.id, tag: a.publicTag, kind: cleanText(x.kind || 'gather', 20), x: Number(x.x) || 0, y: Number(x.y) || 0 });
        for (const peer of this.activePeers('world')) {
          if (peer.ws.readyState === 1) try { peer.ws.send(payload); } catch {}
        }
        return;
      }
      return this.worldMove(ws, a, x, t);
    }

    if (a.mode === 'raid') return this.handleRaidMessage(ws, a, x, t);
    if (a.mode === 'arena') return this.handleArenaMessage(ws, a, x, t);
    if (a.mode === 'social') return this.handleSocialMessage(ws, a, x, t);

    // Legacy 2-player beacon relay
    if (!x || x.v !== 1 || !Number.isSafeInteger(x.seq) || x.seq < 0 || x.seq <= a.seq || ![null, 'left', 'right'].includes(x.site) || t - a.stamp < 100) return;
    ws.serializeAttachment({ ...a, seq: x.seq, site: x.site, stamp: t });
    for (const peer of this.sockets()) {
      const info = peer.deserializeAttachment();
      if (peer === ws || !info || info.until <= t || peer.readyState !== 1) continue;
      peer.send(JSON.stringify({ v: 1, id: a.id, seq: x.seq, site: x.site }));
    }
  }

  webSocketClose(ws) {
    const t = ws.deserializeAttachment();
    ws.serializeAttachment(null);
    if (t) {
      if (t.mode === 'raid' && this._raid && this._raid.players[t.playerId]) {
        this._raid.players[t.playerId].connected = false;
        this._raid.players[t.playerId].disconnectedAt = Date.now();
        this.ctx.waitUntil(this.ctx.storage.put('raid_state', this._raid));
      }
      this.notify(t.id, t.mode);
    }
    try { ws.close(1000); } catch {}
  }

  webSocketError(ws) {
    this.webSocketClose(ws);
    try { ws.close(1011, 'Use solo or reconnect'); } catch {}
  }
}

// Accessible only through the Pages Durable Object binding.
export default { fetch() { return new Response('Not found', { status: 404 }); } };
