import { readMaterials, placeOrder } from './_raid-materials.js';
import { createHash, createHmac, randomUUID, timingSafeEqual } from 'node:crypto';

const clean = (raw, maxLen = 40) => String(raw ?? '')
  .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
  .trim()
  .slice(0, maxLen);

const V3_ZONES = new Set(['garden', 'desert', 'ant', 'ocean', 'sewer', 'jungle', 'hel', 'factory', 'canopy', 'blacktide', 'eclipse', 'arctic']);
const POLICIES = new Set(['friends', 'squad', 'hidden']);
const CLIENT_CHANNELS = new Set(['local', 'squad', 'guild', 'whisper']);
const RESERVED_NAMES = new Set(['sys', 'system', 'admin', '花历向导', '战术信号', '官方', '系统']);
const sha256 = (v) => createHash('sha256').update(String(v)).digest('hex');

function sanitizeNickname(raw, fallback = '花灵') {
  const s = clean(raw, 20);
  if (!s || s.includes('@') || RESERVED_NAMES.has(s.toLowerCase())) return fallback;
  return s;
}

function defaultNickname(account) {
  const dn = clean(account.display_name || '', 24);
  // Never expose email or email local-part as a public nickname
  if (!dn || dn.includes('@') || RESERVED_NAMES.has(dn.toLowerCase())) return '花灵';
  return dn;
}

export async function ensureProfile(db, account, V3) {
  const existing = await db.prepare('SELECT * FROM player_profiles WHERE player_id=?').bind(account.id).first();
  if (existing) return existing;
  const nickname = defaultNickname(account);
  const nowSec = Math.floor(Date.now() / 1000);
  let suffix = V3.makePublicTagSuffix(account.id.replace(/-/g, ''));
  for (let attempt = 0; attempt < 8; attempt++) {
    const publicTag = `花灵#${suffix}`;
    const res = await db.prepare(
      `INSERT INTO player_profiles(player_id,public_tag,nickname,avatar_skin,title_badge,status_flair,presence_policy,allow_whispers,last_zone,last_shard,last_x,last_y,last_activity,last_seen_at,updated_at)
       VALUES(?,?,?,'daisy','初绽花伴','','friends',1,'garden',1,3400,2500,'idle',?,?)
       ON CONFLICT DO NOTHING`
    ).bind(account.id, publicTag, nickname, nowSec, nowSec).run();
    if (res.meta?.changes === 1) break;
    const check = await db.prepare('SELECT * FROM player_profiles WHERE player_id=?').bind(account.id).first();
    if (check) return check;
    suffix = V3.makePublicTagSuffix(randomUUID().replace(/-/g, ''));
  }
  const finalRow = await db.prepare('SELECT * FROM player_profiles WHERE player_id=?').bind(account.id).first();
  if (!finalRow) throw new Error('Profile allocation conflict');
  return finalRow;
}

export function formatProfile(row, { includeLocation = true, isSelf = false, sameSquad = false } = {}) {
  const nowSec = Math.floor(Date.now() / 1000);
  const online = (nowSec - (Number(row.last_seen_at) || 0)) <= 300;
  const policy = row.presence_policy || 'friends';
  const hidden = policy === 'hidden';
  const squadRestricted = policy === 'squad' && !sameSquad;
  const showLoc = isSelf || (includeLocation && !hidden && !squadRestricted);
  return {
    playerId: row.player_id,
    publicTag: row.public_tag,
    nickname: row.nickname,
    avatarSkin: row.avatar_skin,
    titleBadge: row.title_badge,
    statusFlair: row.status_flair,
    presencePolicy: policy,
    allowWhispers: !!row.allow_whispers,
    online: isSelf ? true : (includeLocation && hidden ? false : online),
    lastZone: showLoc ? row.last_zone : null,
    lastShard: showLoc ? row.last_shard : null,
    lastX: showLoc ? row.last_x : null,
    lastY: showLoc ? row.last_y : null,
    lastActivity: showLoc ? row.last_activity : (hidden ? 'hidden' : 'squad-only'),
    lastSeenAt: showLoc ? row.last_seen_at : 0,
  };
}

function sameHexSig(expectedHex, actualHex) {
  if (typeof expectedHex !== 'string' || typeof actualHex !== 'string') return false;
  if (!/^[a-f0-9]{64}$/i.test(actualHex) || !/^[a-f0-9]{64}$/i.test(expectedHex)) return false;
  return timingSafeEqual(Buffer.from(expectedHex.toLowerCase(), 'hex'), Buffer.from(actualHex.toLowerCase(), 'hex'));
}

async function authorizeChatScope(db, account, channel, scope, fail) {
  if (!CLIENT_CHANNELS.has(channel)) fail(403, '不支持的聊天频道。');
  if (channel === 'local') {
    if (!/^[a-z]+:[0-9]{1,2}$/.test(scope)) fail(400, '本地频道范围无效。');
    return;
  }
  if (channel === 'guild') {
    const mem = await db.prepare('SELECT guild_id FROM guild_members WHERE player_id=? AND guild_id=?').bind(account.id, scope).first();
    if (!mem) fail(403, '你不是该花社成员。');
    return;
  }
  if (channel === 'whisper') {
    const m = /^dm:([a-zA-Z0-9-]+):([a-zA-Z0-9-]+)$/.exec(scope);
    if (!m || m[1] >= m[2] || (account.id !== m[1] && account.id !== m[2])) fail(403, '无权访问他人私聊。');
    const peerId = account.id === m[1] ? m[2] : m[1];
    const blocked = await db.prepare('SELECT 1 FROM player_blocks WHERE (owner_id=? AND blocked_id=?) OR (owner_id=? AND blocked_id=?)')
      .bind(account.id, peerId, peerId, account.id).first();
    if (blocked) fail(403, '无法与该玩家私聊。');
    const peer = await db.prepare('SELECT allow_whispers FROM player_profiles WHERE player_id=?').bind(peerId).first();
    if (peer && !peer.allow_whispers) fail(403, '对方已关闭私聊接收。');
    return;
  }
  if (channel === 'squad') {
    if (!/^squad:[a-zA-Z0-9_-]{3,40}$/.test(scope)) fail(400, '小队频道范围无效。');
  }
}

export async function handleV3Route({ path, method, url, request, env, db, account, bodyOf, limit, reply, fail, V3 }) {
  const tSec = Math.floor(Date.now() / 1000);

  // WebSocket upgrades (social, raid, arena)
  if (method === 'GET' && path === 'social') {
    if (!env.BEACONS || request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') fail(426, '需要实时连接');
    if (request.headers.get('Origin') !== url.origin || request.headers.get('Sec-WebSocket-Protocol') !== 'petal-social-v1') fail(403, '来源不匹配');
    if (!account) fail(401, '请登录后开启好友在线推送');
    const profile = await ensureProfile(db, account, V3);
    const id = env.BEACONS.idFromName(`social:${url.hostname}`);
    const friends = (await db.prepare(
      'SELECT CASE WHEN user_a=? THEN user_b ELSE user_a END AS fid FROM friendships WHERE user_a=? OR user_b=?'
    ).bind(account.id, account.id, account.id).all()).results || [];
    const friendIds = friends.map(f => f.fid).slice(0, 100).join(',');
    const blocks = (await db.prepare('SELECT blocked_id FROM player_blocks WHERE owner_id=?').bind(account.id).all()).results || [];
    const blockIds = blocks.map(b => b.blocked_id).slice(0, 100).join(',');
    return env.BEACONS.get(id).fetch(new Request(url.origin + '/social', {
      headers: {
        Upgrade: 'websocket',
        'Sec-WebSocket-Protocol': 'petal-social-v1',
        'x-room-actor': sha256(`social:${url.hostname}:${account.id}`).slice(0, 32),
        'x-player-id': account.id,
        'x-public-tag': encodeURIComponent(profile.public_tag),
        'x-display-name': encodeURIComponent(profile.nickname),
        'x-presence-policy': profile.presence_policy,
        'x-allow-whispers': profile.allow_whispers ? '1' : '0',
        'x-friend-ids': friendIds,
        'x-block-ids': blockIds,
      },
    }));
  }

  if(method==='GET' && path==='raids/materials'){
    if(!account)fail(401,'请先登录查看材料。');
    await limit(db,'rmat:'+account.id,60,60);
    return readMaterials(db,account.id,reply);
  }
  if(method==='GET' && path==='raids/inbox'){
    if(!account)fail(401,'请先登录查看战果。');
    await limit(db,'rinbox:'+account.id,30,60);
    const bossId=url.searchParams.get('bossId');
    const roomCode=url.searchParams.get('roomCode')||'public1';
    if(!V3.raidBosses.some(b=>b.id===bossId)||!/^[a-zA-Z0-9_-]{3,40}$/.test(roomCode))
      fail(400,'请选择有效的首领与分线。');
    // Posted receipts are the immutable earnings ledger, never a client save field.
    const totals=await db.prepare(`SELECT
      COALESCE(SUM(json_extract(rewards_json,'$.essence')),0) AS essence,
      COALESCE(SUM(json_extract(rewards_json,'$.oracleShards')),0) AS oracleShards
      FROM raid_receipts WHERE player_id=? AND boss_id!='pvp' AND claimed_at IS NOT NULL`).bind(account.id).first();
    const {results}=await db.prepare(`SELECT boss_id,team_share,damage_dealt,claimed_at,rewards_json
      FROM raid_receipts WHERE player_id=? AND boss_id=? AND claimed_at IS NOT NULL
      ORDER BY claimed_at DESC,receipt_id DESC LIMIT 5`).bind(account.id,bossId).all();
    const recent=results.map(row=>({damage:row.damage_dealt,share:row.team_share,
      claimedAt:row.claimed_at,rewards:JSON.parse(row.rewards_json)}));
    let pending=null;
    if(env.RAIDS){
      try{
        const scope=env.RAIDS.idFromName(`${url.hostname}:raid:${bossId}:${roomCode}`);
        const response=await env.RAIDS.get(scope).fetch(new Request('https://internal/raid/pending',{
          method:'POST',body:JSON.stringify({playerId:account.id})
        }));
        if(response.ok){
          const {receipts}=await response.json();
          pending=receipts.filter(r=>r.playerId===account.id&&r.bossId===bossId)
            .map(({playerId,...r})=>({...r,roomCode}));
        }
      }catch{ /* the ledger remains readable during room maintenance */ }
    }
    return reply({ok:true,totals,recent,pending});
  }

  const raidMatch = method === 'GET' && /^raid\/([a-zA-Z0-9._-]+)\/([a-zA-Z0-9_-]{3,40})$/.exec(path);
  if (raidMatch) {
    if (!env.RAIDS || request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') fail(426, '需要实时连接');
    if (request.headers.get('Origin') !== url.origin || request.headers.get('Sec-WebSocket-Protocol') !== 'petal-raid-v1') fail(403, '来源不匹配');
    if (!account) fail(401, '请登录后加入多人团本');
    const [, bossId, roomCode] = raidMatch;
    const resume=url.searchParams.get('resume');
    if(resume!==null&&!/^[a-f0-9-]{36}$/.test(resume))fail(400,'场次标记无效。');
    if (!V3.raidBosses.some(b => b.id === bossId)) fail(400, '未知首领');
    const profile = await ensureProfile(db, account, V3);
    const equipped=url.searchParams.get('shield')==='tide'&&!resume;
    if(equipped){
      const own=await db.prepare('SELECT SUM(shields) AS n FROM raid_orders WHERE player_id=?').bind(account.id).first();
      if(own?.n!==1)fail(409,'请先铸成潮鸣盾，或取消携带。');
    }
    const scope = `${url.hostname}:raid:${bossId}:${roomCode}`;
    const id = env.RAIDS.idFromName(scope);
    const squadId = clean(url.searchParams.get('squad') || '', 40);
    return env.RAIDS.get(id).fetch(new Request(`${url.origin}/raid/${roomCode}`, {
      headers: {
        Upgrade: 'websocket',
        'Sec-WebSocket-Protocol': 'petal-raid-v1',
        'x-room-actor': sha256(`raid:${scope}:${account.id}`).slice(0, 32),
        'x-player-id': account.id,
        'x-public-tag': encodeURIComponent(profile.public_tag),
        'x-display-name': encodeURIComponent(profile.nickname),
        'x-raid-boss': bossId,
        ...(equipped?{'x-tide-shield':'1'}:{}),
        ...(resume?{'x-raid-resume':resume}:{}),
        ...(squadId ? { 'x-squad-id': squadId } : {}),
      },
    }));
  }

  const arenaMatch = method === 'GET' && /^arena\/(rift|duel|control)\/([a-zA-Z0-9_-]{3,40})$/.exec(path);
  if (arenaMatch) {
    if (!env.BEACONS || request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') fail(426, '需要实时连接');
    if (request.headers.get('Origin') !== url.origin || request.headers.get('Sec-WebSocket-Protocol') !== 'petal-arena-v1') fail(403, '来源不匹配');
    if (!account) fail(401, '请登录后进入竞技场');
    const [, mode, roomCode] = arenaMatch;
    const profile = await ensureProfile(db, account, V3);
    const scope = `${url.hostname}:arena:${mode}:${roomCode}`;
    const id = env.BEACONS.idFromName(scope);
    return env.BEACONS.get(id).fetch(new Request(`${url.origin}/arena/${mode}`, {
      headers: {
        Upgrade: 'websocket',
        'Sec-WebSocket-Protocol': 'petal-arena-v1',
        'x-room-actor': sha256(`arena:${scope}:${account.id}`).slice(0, 32),
        'x-player-id': account.id,
        'x-public-tag': encodeURIComponent(profile.public_tag),
        'x-display-name': encodeURIComponent(profile.nickname),
        'x-arena-mode': mode,
      },
    }));
  }

  const isV3 =
    path === 'profile' ||
    path === 'friends' ||
    path.startsWith('friends/') ||
    path === 'blocks' ||
    path === 'guilds' ||
    path === 'leaderboards' ||
    path === 'pvp/ratings';
  if (!isV3) return null;

  if (method === 'GET' && path === 'leaderboards') {
    const modeId = clean(url.searchParams.get('modeId') || 'spire', 32);
    const seasonId = clean(url.searchParams.get('seasonId') || 's3', 24);
    const scope = clean(url.searchParams.get('scope') || 'global', 16);
    const lim = Math.max(1, Math.min(50, Math.floor(Number(url.searchParams.get('limit')) || 25)));

    let sql = `SELECT c.id, c.mode_id, c.season_id, c.seed, c.player_id, c.score, c.duration_ms, c.crisis_level, c.build_digest, c.created_at,
                      p.nickname, p.public_tag, p.avatar_skin
               FROM challenge_leaderboards c
               LEFT JOIN player_profiles p ON p.player_id = c.player_id
               WHERE c.mode_id = ? AND c.season_id = ?`;
    const args = [modeId, seasonId];
    if (scope === 'friends') {
      if (!account) fail(401, '请登录后查看好友榜');
      sql += ` AND (c.player_id = ? OR c.player_id IN (
                 SELECT CASE WHEN user_a = ? THEN user_b ELSE user_a END FROM friendships WHERE user_a = ? OR user_b = ?
               ))`;
      args.push(account.id, account.id, account.id, account.id);
    } else if (scope === 'guild') {
      if (!account) fail(401, '请登录后查看花社榜');
      sql += ` AND c.player_id IN (SELECT player_id FROM guild_members WHERE guild_id = (SELECT guild_id FROM guild_members WHERE player_id = ?))`;
      args.push(account.id);
    }
    sql += ' ORDER BY c.score DESC, c.duration_ms ASC LIMIT ?';
    args.push(lim);
    const rows = (await db.prepare(sql).bind(...args).all()).results || [];
    return reply({
      modeId, seasonId, scope,
      rows: rows.map((r, i) => ({
        rank: i + 1,
        playerId: r.player_id,
        nickname: sanitizeNickname(r.nickname),
        publicTag: r.public_tag || '花灵#0000',
        avatarSkin: r.avatar_skin || 'daisy',
        score: r.score,
        durationMs: r.duration_ms,
        crisisLevel: r.crisis_level,
        buildDigest: r.build_digest,
        createdAt: r.created_at,
      })),
    });
  }

  if (method === 'GET' && path === 'pvp/ratings') {
    const seasonId = clean(url.searchParams.get('seasonId') || 's3', 24);
    const rows = (await db.prepare(
      `SELECT r.player_id, r.rating, r.rd, r.wins, r.losses, r.streak, p.nickname, p.public_tag, p.avatar_skin
       FROM pvp_ratings r LEFT JOIN player_profiles p ON p.player_id = r.player_id
       WHERE r.season_id = ? ORDER BY r.rating DESC LIMIT 50`
    ).bind(seasonId).all()).results || [];
    const self = account ? (await db.prepare('SELECT * FROM pvp_ratings WHERE player_id=? AND season_id=?').bind(account.id, seasonId).first()) : null;
    return reply({
      seasonId,
      self: self ? { rating: Math.round(self.rating), rd: Math.round(self.rd), wins: self.wins, losses: self.losses, streak: self.streak } : null,
      rows: rows.map((r, i) => ({
        rank: i + 1,
        nickname: sanitizeNickname(r.nickname),
        publicTag: r.public_tag || '花灵#0000',
        avatarSkin: r.avatar_skin || 'daisy',
        rating: Math.round(r.rating),
        wins: r.wins,
        losses: r.losses,
        streak: r.streak,
      })),
    });
  }

  if (!account) fail(401, '请先登录邮箱云账号。');

  // PROFILE
  if (path === 'profile' && method === 'GET') {
    await limit(db, 'profget:' + account.id, 60, 60);
    const myProfile = await ensureProfile(db, account, V3);
    return reply({ profile: formatProfile(myProfile, { isSelf: true }) });
  }
  if (path === 'profile' && method === 'PUT') {
    await limit(db, 'prof:' + account.id, 60, 60);
    const myProfile = await ensureProfile(db, account, V3);
    const body = await bodyOf(request);
    const nickname = body.nickname !== undefined ? sanitizeNickname(body.nickname, myProfile.nickname) : myProfile.nickname;
    const avatarSkin = body.avatarSkin !== undefined && V3.skins.some(s => s.id === body.avatarSkin) ? body.avatarSkin : myProfile.avatar_skin;
    const titleBadge = body.titleBadge !== undefined ? clean(body.titleBadge, 16) : myProfile.title_badge;
    const statusFlair = body.statusFlair !== undefined ? clean(body.statusFlair, 40) : myProfile.status_flair;
    const presencePolicy = POLICIES.has(body.presencePolicy) ? body.presencePolicy : myProfile.presence_policy;
    const allowWhispers = body.allowWhispers === undefined ? myProfile.allow_whispers : (body.allowWhispers ? 1 : 0);
    const lastZone = V3_ZONES.has(body.lastZone) ? body.lastZone : myProfile.last_zone;
    const lastShard = body.lastShard !== undefined ? Math.max(1, Math.min(99, Math.floor(Number(body.lastShard) || 1))) : myProfile.last_shard;
    const lastX = body.lastX !== undefined ? Math.max(0, Math.min(65535, Math.round(Number(body.lastX) || 0))) : myProfile.last_x;
    const lastY = body.lastY !== undefined ? Math.max(0, Math.min(65535, Math.round(Number(body.lastY) || 0))) : myProfile.last_y;
    const lastActivity = body.lastActivity !== undefined ? clean(body.lastActivity, 40) : myProfile.last_activity;
    await db.prepare(
      `UPDATE player_profiles SET nickname=?,avatar_skin=?,title_badge=?,status_flair=?,presence_policy=?,allow_whispers=?,
       last_zone=?,last_shard=?,last_x=?,last_y=?,last_activity=?,last_seen_at=?,updated_at=? WHERE player_id=?`
    ).bind(nickname, avatarSkin, titleBadge, statusFlair, presencePolicy, allowWhispers, lastZone, lastShard, lastX, lastY, lastActivity, tSec, tSec, account.id).run();
    const updated = await db.prepare('SELECT * FROM player_profiles WHERE player_id=?').bind(account.id).first();
    return reply({ profile: formatProfile(updated, { isSelf: true }) });
  }

  // FRIENDS
  if (path === 'friends' && method === 'GET') {
    await limit(db, 'fget:' + account.id, 60, 60);
    const myProfile = await ensureProfile(db, account, V3);
    const fRows = (await db.prepare(
      `SELECT f.user_a, f.user_b, f.alias_a, f.alias_b, f.starred_a, f.starred_b, f.affinity_xp, f.created_at, p.*
       FROM friendships f JOIN player_profiles p ON p.player_id = CASE WHEN f.user_a = ? THEN f.user_b ELSE f.user_a END
       WHERE f.user_a = ? OR f.user_b = ?`
    ).bind(account.id, account.id, account.id).all()).results || [];
    const incoming = (await db.prepare(
      `SELECT r.id, r.note, r.created_at, p.player_id, p.nickname, p.public_tag, p.avatar_skin
       FROM friend_requests r JOIN player_profiles p ON p.player_id = r.from_player_id
       WHERE r.to_player_id = ? AND r.status = 'pending' ORDER BY r.created_at DESC LIMIT 30`
    ).bind(account.id).all()).results || [];
    const outgoing = (await db.prepare(
      `SELECT r.id, r.note, r.created_at, p.player_id, p.nickname, p.public_tag, p.avatar_skin
       FROM friend_requests r JOIN player_profiles p ON p.player_id = r.to_player_id
       WHERE r.from_player_id = ? AND r.status = 'pending' ORDER BY r.created_at DESC LIMIT 30`
    ).bind(account.id).all()).results || [];
    const blocks = (await db.prepare(
      `SELECT b.blocked_id, p.nickname, p.public_tag FROM player_blocks b LEFT JOIN player_profiles p ON p.player_id = b.blocked_id WHERE b.owner_id = ?`
    ).bind(account.id).all()).results || [];

    const friends = fRows.map(r => {
      const amA = r.user_a === account.id;
      const prof = formatProfile(r, { includeLocation: true, sameSquad: false });
      return {
        ...prof,
        alias: amA ? r.alias_a : r.alias_b,
        starred: !!(amA ? r.starred_a : r.starred_b),
        affinityXp: r.affinity_xp,
      };
    }).sort((a, b) => (b.starred ? 1 : 0) - (a.starred ? 1 : 0) || (b.online ? 1 : 0) - (a.online ? 1 : 0));

    return reply({ self: formatProfile(myProfile, { isSelf: true }), friends, incoming, outgoing, blocks });
  }

  if (method !== 'POST') fail(405, '请求方法不支持。');
  const body = await bodyOf(request);

  if (path === 'friends/request') {
    await limit(db, 'freq:' + account.id, 20, 60);
    await ensureProfile(db, account, V3);
    const tag = clean(body.publicTag || '', 32);
    const note = clean(body.note || '', 48);
    if (!tag) fail(400, '请输入好友标签（如 花灵#A2B3）。');
    const target = await db.prepare('SELECT player_id FROM player_profiles WHERE public_tag = ?').bind(tag).first();
    if (!target) fail(404, '未找到该花灵标签。');
    if (target.player_id === account.id) fail(400, '不能添加自己为好友。');
    const blocked = await db.prepare('SELECT 1 FROM player_blocks WHERE (owner_id=? AND blocked_id=?) OR (owner_id=? AND blocked_id=?)')
      .bind(account.id, target.player_id, target.player_id, account.id).first();
    if (blocked) fail(403, '无法向该玩家发送好友请求。');
    const [ua, ub] = [account.id, target.player_id].sort();
    const already = await db.prepare('SELECT 1 FROM friendships WHERE user_a=? AND user_b=?').bind(ua, ub).first();
    if (already) fail(409, '你们已经是好友了。');
    const existingReq = await db.prepare('SELECT status FROM friend_requests WHERE from_player_id=? AND to_player_id=?').bind(account.id, target.player_id).first();
    if (existingReq?.status === 'declined') fail(403, '对方已拒绝此请求，请勿重复发送。');
    const id = 'fr_' + randomUUID().slice(0, 16);
    await db.prepare(
      `INSERT INTO friend_requests(id,from_player_id,to_player_id,note,status,created_at) VALUES(?,?,?,?,'pending',?)
       ON CONFLICT(from_player_id,to_player_id) DO UPDATE SET note=excluded.note, created_at=excluded.created_at WHERE status='pending'`
    ).bind(id, account.id, target.player_id, note, tSec).run();
    return reply({ ok: true, id }, 201);
  }

  if (path === 'friends/respond') {
    await limit(db, 'fresp:' + account.id, 30, 60);
    const reqId = clean(body.requestId || '', 40);
    const accept = body.accept === true;
    const row = await db.prepare('SELECT * FROM friend_requests WHERE id=? AND to_player_id=? AND status=\'pending\'').bind(reqId, account.id).first();
    if (!row) fail(404, '好友请求不存在或已处理。');
    if (accept) {
      const [ua, ub] = [row.from_player_id, row.to_player_id].sort();
      await db.batch([
        db.prepare('UPDATE friend_requests SET status=\'accepted\' WHERE id=?').bind(reqId),
        db.prepare('INSERT INTO friendships(user_a,user_b,created_at) VALUES(?,?,?) ON CONFLICT DO NOTHING').bind(ua, ub, tSec),
      ]);
    } else {
      await db.prepare('UPDATE friend_requests SET status=\'declined\' WHERE id=?').bind(reqId).run();
    }
    return reply({ ok: true, accepted: accept });
  }

  if (path === 'friends/remove') {
    await limit(db, 'frm:' + account.id, 30, 60);
    const friendId = clean(body.friendId || '', 64);
    const [ua, ub] = [account.id, friendId].sort();
    await db.prepare('DELETE FROM friendships WHERE user_a=? AND user_b=?').bind(ua, ub).run();
    return reply({ ok: true });
  }

  if (path === 'friends/note') {
    await limit(db, 'fnote:' + account.id, 40, 60);
    const friendId = clean(body.friendId || '', 64);
    const alias = clean(body.alias || '', 16);
    const starred = body.starred ? 1 : 0;
    const [ua, ub] = [account.id, friendId].sort();
    const amA = ua === account.id;
    await db.prepare(amA ? 'UPDATE friendships SET alias_a=?, starred_a=? WHERE user_a=? AND user_b=?' : 'UPDATE friendships SET alias_b=?, starred_b=? WHERE user_a=? AND user_b=?')
      .bind(alias, starred, ua, ub).run();
    return reply({ ok: true });
  }

  if (path === 'blocks') {
    await limit(db, 'blk:' + account.id, 30, 60);
    const targetId = clean(body.targetId || '', 64);
    if (!targetId || targetId === account.id) fail(400, '目标无效。');
    if (body.block === false) {
      await db.prepare('DELETE FROM player_blocks WHERE owner_id=? AND blocked_id=?').bind(account.id, targetId).run();
      return reply({ ok: true, blocked: false });
    }
    await db.prepare('INSERT INTO player_blocks(owner_id,blocked_id,created_at) VALUES(?,?,?) ON CONFLICT DO NOTHING').bind(account.id, targetId, tSec).run();
    return reply({ ok: true, blocked: true });
  }

  // GUILDS
  if (path === 'guilds' && method === 'POST') {
    await limit(db, 'gact:' + account.id, 15, 60);
    const myProfile = await ensureProfile(db, account, V3);
    const action = clean(body.action || '', 16);
    if (action === 'create') {
      await limit(db, 'gcreate:' + account.id, 5, 3600);
      const tag = clean(body.tag || '', 6).toUpperCase().replace(/[^A-Z0-9]/g, '');
      const name = clean(body.name || '', 20);
      if (tag.length < 2 || name.length < 2) fail(400, '花社缩写需 2–6 位字母数字，名称至少 2 字。');
      const existingMem = await db.prepare('SELECT guild_id FROM guild_members WHERE player_id=?').bind(account.id).first();
      if (existingMem) fail(409, '请先退出当前花社。');
      const id = 'g_' + randomUUID().slice(0, 12);
      try {
        await db.batch([
          db.prepare('INSERT INTO guilds(id,tag,name,leader_id,motd,tree_xp,created_at) VALUES(?,?,?,?,?,0,?)').bind(id, tag, name, account.id, clean(body.motd || '欢迎加入花社，共同绽放！', 80), tSec),
          db.prepare('INSERT INTO guild_members(guild_id,player_id,role,joined_at) VALUES(?,?,\'leader\',?)').bind(id, account.id, tSec),
        ]);
      } catch {
        fail(409, '花社缩写已被占用。');
      }
      return reply({ guild: { id, tag, name, members: [{ playerId: account.id, nickname: myProfile.nickname, publicTag: myProfile.public_tag, role: 'leader' }] } }, 201);
    }
    if (action === 'join') {
      const existingMem = await db.prepare('SELECT guild_id, role FROM guild_members WHERE player_id=?').bind(account.id).first();
      if (existingMem) fail(409, '请先退出当前花社后再加入新花社。');
      const guildId = clean(body.guildId || '', 40);
      const g = await db.prepare('SELECT * FROM guilds WHERE id=?').bind(guildId).first();
      if (!g) fail(404, '花社不存在。');
      const cnt = await db.prepare('SELECT COUNT(*) AS n FROM guild_members WHERE guild_id=?').bind(guildId).first();
      if ((cnt?.n || 0) >= 80) fail(409, '该花社人数已满（上限 80 人）。');
      await db.prepare('INSERT INTO guild_members(guild_id,player_id,role,joined_at) VALUES(?,?,\'member\',?) ON CONFLICT DO NOTHING')
        .bind(guildId, account.id, tSec).run();
      return reply({ ok: true, guildId });
    }
    if (action === 'motd') {
      const mem = await db.prepare('SELECT guild_id, role FROM guild_members WHERE player_id=?').bind(account.id).first();
      if (!mem || !['leader', 'officer'].includes(mem.role)) fail(403, '需要社长或干事权限。');
      await db.prepare('UPDATE guilds SET motd=? WHERE id=?').bind(clean(body.motd || '', 80), mem.guild_id).run();
      return reply({ ok: true });
    }
    if (action === 'leave') {
      const mem = await db.prepare('SELECT guild_id, role FROM guild_members WHERE player_id=?').bind(account.id).first();
      if (!mem) return reply({ ok: true });
      const cnt = await db.prepare('SELECT COUNT(*) AS n FROM guild_members WHERE guild_id=?').bind(mem.guild_id).first();
      if (mem.role === 'leader' && (cnt?.n || 0) > 1) {
        fail(409, '社长退出前需先解散或仅剩社长本人。');
      }
      if ((cnt?.n || 0) <= 1) {
        await db.batch([
          db.prepare('DELETE FROM guild_members WHERE player_id=?').bind(account.id),
          db.prepare('DELETE FROM guilds WHERE id=?').bind(mem.guild_id),
        ]);
      } else {
        await db.prepare('DELETE FROM guild_members WHERE player_id=?').bind(account.id).run();
      }
      return reply({ ok: true });
    }
    fail(400, '未知花社操作。');
  }

  return null;
}

export async function handleV3GetOnly({ path, url, db, account, reply, fail }) {
  if (path === 'guilds') {
    const myMem = account ? await db.prepare('SELECT guild_id, role FROM guild_members WHERE player_id=?').bind(account.id).first() : null;
    let guild = null;
    if (myMem) {
      const g = await db.prepare('SELECT * FROM guilds WHERE id=?').bind(myMem.guild_id).first();
      if (g) {
        const members = (await db.prepare(
          `SELECT m.player_id, m.role, m.joined_at, p.nickname, p.public_tag, p.avatar_skin, p.last_zone, p.last_shard, p.presence_policy, p.last_seen_at
           FROM guild_members m LEFT JOIN player_profiles p ON p.player_id = m.player_id WHERE m.guild_id = ? LIMIT 80`
        ).bind(g.id).all()).results || [];
        guild = {
          id: g.id, tag: g.tag, name: g.name, motd: g.motd, treeXp: g.tree_xp, myRole: myMem.role,
          members: members.map(m => ({
            playerId: m.player_id,
            role: m.role,
            nickname: sanitizeNickname(m.nickname),
            publicTag: m.public_tag || '花灵#0000',
            avatarSkin: m.avatar_skin || 'daisy',
            lastZone: m.presence_policy === 'friends' ? m.last_zone : null,
            lastShard: m.presence_policy === 'friends' ? m.last_shard : null,
          })),
        };
      }
    }
    const directory = (await db.prepare(
      `SELECT g.id, g.tag, g.name, g.motd, g.tree_xp, COUNT(m.player_id) AS member_count
       FROM guilds g LEFT JOIN guild_members m ON m.guild_id = g.id GROUP BY g.id ORDER BY g.tree_xp DESC, member_count DESC LIMIT 20`
    ).all()).results || [];
    return reply({ guild, directory });
  }

  if (path === 'chat') {
    const channel = clean(url.searchParams.get('channel') || 'local', 16);
    const scope = clean(url.searchParams.get('scope') || 'garden:1', 64);
    await authorizeChatScope(db, account, channel, scope, fail);
    const lim = Math.max(1, Math.min(60, Math.floor(Number(url.searchParams.get('limit')) || 40)));
    const rows = (await db.prepare(
      `SELECT id, channel, scope, sender_id, sender_name, sender_tag, body, created_at
       FROM chat_messages
       WHERE channel = ? AND scope = ?
       AND sender_id NOT IN (SELECT blocked_id FROM player_blocks WHERE owner_id = ?)
       ORDER BY created_at DESC LIMIT ?`
    ).bind(channel, scope, account.id, lim).all()).results || [];
    return reply({ channel, scope, messages: rows.reverse() });
  }
  return null;
}

export async function handleV3PostExtra({ path, url, env, db, account, body, limit, reply, fail, V3 }) {
  const tSec = Math.floor(Date.now() / 1000);

  if (path === 'chat') {
    await limit(db, 'chat:' + account.id, 12, 10);
    const channel = clean(body.channel || 'local', 16);
    const scope = clean(body.scope || 'garden:1', 64);
    await authorizeChatScope(db, account, channel, scope, fail);
    const myProfile = await ensureProfile(db, account, V3);
    const text = clean(body.body || '', 200);
    if (!text) fail(400, '消息不能为空。');
    const id = 'cm_' + randomUUID().slice(0, 16);
    await db.prepare(
      'INSERT INTO chat_messages(id,channel,scope,sender_id,sender_name,sender_tag,body,created_at) VALUES(?,?,?,?,?,?,?,?)'
    ).bind(id, channel, scope, account.id, myProfile.nickname, myProfile.public_tag, text, tSec).run();
    return reply({ message: { id, channel, scope, sender_id: account.id, sender_name: myProfile.nickname, sender_tag: myProfile.public_tag, body: text, created_at: tSec } }, 201);
  }

  if(path==='raids/orders'){
    await limit(db,'rorder:'+account.id,30,60);
    return placeOrder(db,account.id,body,reply,fail);
  }
  if (path === 'raids/claim') {
    await limit(db, 'rclaim:' + account.id, 20, 60);
    const receiptId = clean(body.receiptId || '', 48);
    const roomInstanceId = clean(body.roomInstanceId || '', 64);
    const bossId = clean(body.bossId || '', 48);
    const damage = Math.max(0, Math.floor(Number(body.damage) || 0));
    const totalHp = Math.max(1, Math.floor(Number(body.totalHp) || 1));
    const share = Number(body.share);
    const qualified = body.qualified === true;
    const signature = clean(body.signature || '', 80);

    if (!receiptId || !bossId || !signature) fail(400, '缺少讨伐凭据。');
    if (!Number.isFinite(share) || share < 0 || share > 1 || damage > totalHp) fail(400, '讨伐贡献数值无效。');
    if (!qualified) fail(403, '输出或协同贡献未达到战利品门槛。');

    let room=null;
    let verified = false;
    let authDamage = damage, authTotalHp = totalHp, authShare = share, authBossId = bossId, authRoomId = roomInstanceId;
    if (env.RECEIPT_SECRET && env.RECEIPT_SECRET.length >= 16) {
      const base = `${receiptId}|${roomInstanceId}|${bossId}|${account.id}|${damage}|${totalHp}|${share}|${qualified ? 1 : 0}`;
      const expected = createHmac('sha256', env.RECEIPT_SECRET).update(base).digest('hex');
      verified = sameHexSig(expected, signature);
    }
    if (!verified && env.RAIDS && body.roomCode) {
      const roomCode = clean(body.roomCode, 40);
      if (!/^[a-zA-Z0-9_-]{3,40}$/.test(roomCode)) fail(400, '房间码无效。');
      const scope = `${url.hostname}:raid:${bossId}:${roomCode}`;
      room=env.RAIDS.get(env.RAIDS.idFromName(scope));
      const res = await room.fetch(new Request('https://internal/raid/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ receiptId, playerId: account.id, signature }),
      }));
      if (res.ok) {
        const data = await res.json().catch(() => null);
        const r = data?.receipt;
        if (r && r.qualified && r.receiptId===receiptId && r.bossId === bossId && r.playerId === account.id) {
          // Unversioned receipts use the original raid.v1 payout.
          if(r.rules!=null&&r.rules!=='raid.v1')fail(409,'此战果需使用对应版本核对。');
          verified = true;
          authDamage = Math.max(0, Math.floor(Number(r.damage) || 0));
          authTotalHp = Math.max(1, Math.floor(Number(r.totalHp) || 1));
          authShare = Math.max(0, Math.min(1, Number(r.share) || 0));
          authBossId = r.bossId;
          authRoomId = r.roomInstanceId;
        }
      }
    }
    if (!verified) fail(403, '讨伐凭据签名校验失败。');

    if(authShare<.01)fail(403,'未达到战利品门槛。');
    const rewards = {
      rules:'raid.v1',
      essence: Math.max(120, Math.round(authShare * 1200 + 240)),
      oracleShards: authShare >= 0.08 ? 3 : (authShare >= 0.03 ? 2 : 1),
      bossTrophy: authBossId,
      rareRoll: authShare >= 0.12 ? 'mythic+' : 'legendary+',
    };
    const ins = await db.prepare(
      `INSERT INTO raid_receipts(receipt_id,boss_id,room_id,player_id,damage_dealt,total_hp,team_share,rewards_json,signature,issued_at,claimed_at)
       VALUES(?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(receipt_id) DO NOTHING`
    ).bind(receiptId, authBossId, authRoomId, account.id, authDamage, authTotalHp, authShare, JSON.stringify(rewards), signature, tSec, tSec).run();
    const replayed=ins.meta?.changes!==1;
    let posted=rewards;
    if(replayed){
      const old=await db.prepare(`SELECT rewards_json FROM raid_receipts
        WHERE receipt_id=? AND player_id=? AND boss_id=? AND room_id=? AND signature=? AND claimed_at IS NOT NULL`)
        .bind(receiptId,account.id,authBossId,authRoomId,signature).first();
      if(!old)fail(409,'战果记录冲突，请稍后复核。');
      posted=JSON.parse(old.rewards_json);
    }
    if(room){
      // A failed acknowledgement leaves the receipt available for safe re-delivery.
      try{await room.fetch(new Request('https://internal/raid/ack',{
        method:'POST',body:JSON.stringify({playerId:account.id,receiptId})
      }));}catch{}
    }
    return reply({ok:true,receiptId,replayed,rewards:posted});
  }

  if (path === 'challenges/submit') {
    await limit(db, 'csub:' + account.id, 10, 60);
    await ensureProfile(db, account, V3);
    const modeId = clean(body.modeId || 'spire', 32);
    const seasonId = clean(body.seasonId || 's3', 24);
    const seed = Math.floor(Number(body.seed) || 0);
    const score = Math.max(0, Math.min(500000, Math.floor(Number(body.score) || 0)));
    const durationMs = Math.max(10000, Math.min(86400000, Math.floor(Number(body.durationMs) || 10000)));
    const crisisLevel = Math.max(0, Math.min(40, Math.floor(Number(body.crisisLevel) || 0)));
    const buildDigest = clean(body.buildDigest || '', 64);
    const replayHash = clean(body.replayHash || 'client-preview', 64);
    const id = 'ch_' + randomUUID().slice(0, 16);
    await db.prepare(
      'INSERT INTO challenge_leaderboards(id,season_id,mode_id,seed,player_id,score,duration_ms,crisis_level,build_digest,replay_hash,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)'
    ).bind(id, seasonId, modeId, seed, account.id, score, durationMs, crisisLevel, buildDigest, replayHash, tSec).run();
    return reply({ ok: true, id, verified: false }, 201);
  }

  if (path === 'pvp/record') {
    // Reject unverified client-claimed ranked wins when RECEIPT_SECRET is set
    await limit(db, 'pvprec:' + account.id, 15, 60);
    const seasonId = clean(body.seasonId || 's3', 24);
    if (!env.RECEIPT_SECRET || !body.matchReceipt || !body.signature) {
      fail(403, '排位分仅接受服务端签发的对局回执。');
    }
    const base = `${clean(body.matchReceipt, 64)}|${account.id}|${body.won === true ? 1 : 0}|${seasonId}`;
    const expected = createHmac('sha256', env.RECEIPT_SECRET).update(base).digest('hex');
    const sig = clean(body.signature, 80);
    if (!sameHexSig(expected, sig)) fail(403, '对局回执签名无效。');
    const won = body.won === true;
    const replayKey = `pvp_${clean(body.matchReceipt, 44)}_${account.id.slice(0, 8)}`;
    const lock = await db.prepare(
      `INSERT INTO raid_receipts(receipt_id,boss_id,room_id,player_id,damage_dealt,total_hp,team_share,rewards_json,signature,issued_at,claimed_at)
       VALUES(?,?,?,?,0,1,0,?,?,?,?) ON CONFLICT(receipt_id) DO NOTHING`
    ).bind(replayKey, 'pvp', seasonId, account.id, JSON.stringify({ won, seasonId }), sig, tSec, tSec).run();
    if (lock.meta?.changes !== 1) fail(409, '该对局回执已结算。');
    const cur = await db.prepare('SELECT * FROM pvp_ratings WHERE player_id=? AND season_id=?').bind(account.id, seasonId).first();
    const rating = cur ? cur.rating : 1500;
    const rd = cur ? Math.max(60, cur.rd * 0.96) : 320;
    const delta = won ? 24 : -18;
    const nextRating = Math.max(800, Math.min(3500, rating + delta));
    const wins = (cur?.wins || 0) + (won ? 1 : 0);
    const losses = (cur?.losses || 0) + (won ? 0 : 1);
    const streak = won ? (cur?.streak || 0) + 1 : 0;
    await db.prepare(
      `INSERT INTO pvp_ratings(player_id,season_id,rating,rd,wins,losses,streak,updated_at) VALUES(?,?,?,?,?,?,?,?)
       ON CONFLICT(player_id) DO UPDATE SET season_id=excluded.season_id, rating=excluded.rating, rd=excluded.rd,
       wins=excluded.wins, losses=excluded.losses, streak=excluded.streak, updated_at=excluded.updated_at`
    ).bind(account.id, seasonId, nextRating, rd, wins, losses, streak, tSec).run();
    return reply({ ok: true, rating: Math.round(nextRating), wins, losses, streak });
  }

  return null;
}
