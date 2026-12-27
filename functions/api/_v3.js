import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';

const clean = (raw, maxLen = 40) => String(raw ?? '')
  .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
  .trim()
  .slice(0, maxLen);

const V3_ZONES = new Set(['garden', 'desert', 'ant', 'ocean', 'sewer', 'jungle', 'hel', 'factory', 'canopy', 'blacktide', 'eclipse', 'arctic']);
const POLICIES = new Set(['friends', 'squad', 'hidden']);
const CHANNELS = new Set(['local', 'squad', 'guild', 'whisper', 'system']);

function defaultNickname(account) {
  const dn = clean(account.display_name || '', 24);
  if (dn && !dn.includes('@')) return dn;
  const local = dn.split('@')[0] || '花灵';
  return clean(local, 16) || '花灵';
}

export async function ensureProfile(db, account, V3) {
  const existing = await db.prepare('SELECT * FROM player_profiles WHERE player_id=?').bind(account.id).first();
  if (existing) return existing;
  const nickname = defaultNickname(account);
  const nowSec = Math.floor(Date.now() / 1000);
  let suffix = V3.makePublicTagSuffix(account.id.replace(/-/g, ''));
  for (let attempt = 0; attempt < 5; attempt++) {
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
  return db.prepare('SELECT * FROM player_profiles WHERE player_id=?').bind(account.id).first();
}

export function formatProfile(row, { includeLocation = true, isSelf = false } = {}) {
  const nowSec = Math.floor(Date.now() / 1000);
  const online = (nowSec - (Number(row.last_seen_at) || 0)) <= 300;
  const hidden = row.presence_policy === 'hidden';
  const showLoc = isSelf || (includeLocation && !hidden);
  return {
    playerId: row.player_id,
    publicTag: row.public_tag,
    nickname: row.nickname,
    avatarSkin: row.avatar_skin,
    titleBadge: row.title_badge,
    statusFlair: row.status_flair,
    presencePolicy: row.presence_policy,
    allowWhispers: !!row.allow_whispers,
    online: isSelf ? true : (includeLocation && hidden ? false : online),
    lastZone: showLoc ? row.last_zone : null,
    lastShard: showLoc ? row.last_shard : null,
    lastX: showLoc ? row.last_x : null,
    lastY: showLoc ? row.last_y : null,
    lastActivity: showLoc ? row.last_activity : 'hidden',
    lastSeenAt: showLoc ? row.last_seen_at : 0,
  };
}

function sameHexSig(expectedHex, actualHex) {
  if (typeof expectedHex !== 'string' || typeof actualHex !== 'string') return false;
  if (!/^[a-f0-9]{64}$/i.test(actualHex) || !/^[a-f0-9]{64}$/i.test(expectedHex)) return false;
  return timingSafeEqual(Buffer.from(expectedHex.toLowerCase(), 'hex'), Buffer.from(actualHex.toLowerCase(), 'hex'));
}

export async function handleV3Route({ path, method, url, request, env, db, account, bodyOf, limit, reply, fail, V3 }) {
  const tSec = Math.floor(Date.now() / 1000);

  // Public WebSocket upgrades (social, raid, arena) handled before auth-only JSON gate
  if (method === 'GET' && path === 'social') {
    if (!env.BEACONS || request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') fail(426, '需要实时连接');
    if (request.headers.get('Origin') !== url.origin || request.headers.get('Sec-WebSocket-Protocol') !== 'petal-social-v1') fail(403, '来源不匹配');
    if (!account) fail(401, '请登录后开启好友在线推送');
    const profile = await ensureProfile(db, account, V3);
    const id = env.BEACONS.idFromName(`social:${url.hostname}`);
    return env.BEACONS.get(id).fetch(new Request(url.origin + '/social', {
      headers: {
        Upgrade: 'websocket',
        'Sec-WebSocket-Protocol': 'petal-social-v1',
        'x-room-actor': createHmac('sha256', 'social-actor').update(account.id).digest('hex').slice(0, 32),
        'x-player-id': account.id,
        'x-public-tag': encodeURIComponent(profile.public_tag),
        'x-display-name': encodeURIComponent(profile.nickname),
      },
    }));
  }

  const raidMatch = method === 'GET' && /^raid\/([a-zA-Z0-9._-]+)\/([a-zA-Z0-9_-]{3,40})$/.exec(path);
  if (raidMatch) {
    if (!env.BEACONS || request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') fail(426, '需要实时连接');
    if (request.headers.get('Origin') !== url.origin || request.headers.get('Sec-WebSocket-Protocol') !== 'petal-raid-v1') fail(403, '来源不匹配');
    if (!account) fail(401, '请登录后加入多人团本');
    const [, bossId, roomCode] = raidMatch;
    if (!V3.raidBosses.some(b => b.id === bossId)) fail(400, '未知首领');
    const profile = await ensureProfile(db, account, V3);
    const scope = `${url.hostname}:raid:${bossId}:${roomCode}`;
    const id = env.BEACONS.idFromName(scope);
    const squadId = clean(url.searchParams.get('squad') || '', 40);
    return env.BEACONS.get(id).fetch(new Request(`${url.origin}/raid/${roomCode}`, {
      headers: {
        Upgrade: 'websocket',
        'Sec-WebSocket-Protocol': 'petal-raid-v1',
        'x-room-actor': createHmac('sha256', 'raid-actor').update(scope + ':' + account.id).digest('hex').slice(0, 32),
        'x-player-id': account.id,
        'x-public-tag': encodeURIComponent(profile.public_tag),
        'x-display-name': encodeURIComponent(profile.nickname),
        'x-raid-boss': bossId,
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
        'x-room-actor': createHmac('sha256', 'arena-actor').update(scope + ':' + account.id).digest('hex').slice(0, 32),
        'x-player-id': account.id,
        'x-public-tag': encodeURIComponent(profile.public_tag),
        'x-display-name': encodeURIComponent(profile.nickname),
        'x-arena-mode': mode,
      },
    }));
  }

  // Only match V3 REST endpoints handled directly inside handleV3Route below
  const isV3 =
    path === 'profile' ||
    path === 'friends' ||
    path.startsWith('friends/') ||
    path === 'blocks' ||
    path === 'guilds' ||
    path === 'leaderboards' ||
    path === 'pvp/ratings';
  if (!isV3) return null;

  // Read-only public endpoints (global leaderboard & PvP ladder)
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
        nickname: r.nickname || '花灵',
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
    const self = account ? (await db.prepare('SELECT * FROM pvp_ratings WHERE player_id=?').bind(account.id).first()) : null;
    return reply({
      seasonId,
      self: self ? { rating: Math.round(self.rating), rd: Math.round(self.rd), wins: self.wins, losses: self.losses, streak: self.streak } : null,
      rows: rows.map((r, i) => ({
        rank: i + 1,
        nickname: r.nickname || '花灵',
        publicTag: r.public_tag || '花灵#0000',
        avatarSkin: r.avatar_skin || 'daisy',
        rating: Math.round(r.rating),
        wins: r.wins,
        losses: r.losses,
        streak: r.streak,
      })),
    });
  }

  // All remaining V3 routes require login
  if (!account) fail(401, '请先登录邮箱云账号。');
  const myProfile = await ensureProfile(db, account, V3);

  // PROFILE
  if (path === 'profile' && method === 'GET') {
    return reply({ profile: formatProfile(myProfile, { isSelf: true }) });
  }
  if (path === 'profile' && method === 'PUT') {
    await limit(db, 'prof:' + account.id, 60, 60);
    const body = await bodyOf(request);
    const nickname = body.nickname !== undefined ? (clean(body.nickname, 20) || myProfile.nickname) : myProfile.nickname;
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
      const prof = formatProfile(r, { includeLocation: true });
      return {
        ...prof,
        alias: amA ? r.alias_a : r.alias_b,
        starred: !!(amA ? r.starred_a : r.starred_b),
        affinityXp: r.affinity_xp,
      };
    }).sort((a, b) => (b.starred ? 1 : 0) - (a.starred ? 1 : 0) || (b.online ? 1 : 0) - (a.online ? 1 : 0));

    return reply({ self: formatProfile(myProfile, { includeLocation: false }), friends, incoming, outgoing, blocks });
  }

  if (method !== 'POST') fail(405, '请求方法不支持。');
  const body = await bodyOf(request);

  if (path === 'friends/request') {
    await limit(db, 'freq:' + account.id, 20, 60);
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
    const id = 'fr_' + randomUUID().slice(0, 16);
    await db.prepare(
      `INSERT INTO friend_requests(id,from_player_id,to_player_id,note,status,created_at) VALUES(?,?,?,?,'pending',?)
       ON CONFLICT(from_player_id,to_player_id) DO UPDATE SET note=excluded.note, status='pending', created_at=excluded.created_at`
    ).bind(id, account.id, target.player_id, note, tSec).run();
    return reply({ ok: true, id }, 201);
  }

  if (path === 'friends/respond') {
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
    const friendId = clean(body.friendId || '', 64);
    const [ua, ub] = [account.id, friendId].sort();
    await db.prepare('DELETE FROM friendships WHERE user_a=? AND user_b=?').bind(ua, ub).run();
    return reply({ ok: true });
  }

  if (path === 'friends/note') {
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
      const guildId = clean(body.guildId || '', 40);
      const g = await db.prepare('SELECT * FROM guilds WHERE id=?').bind(guildId).first();
      if (!g) fail(404, '花社不存在。');
      await db.prepare('INSERT INTO guild_members(guild_id,player_id,role,joined_at) VALUES(?,?,\'member\',?) ON CONFLICT(player_id) DO UPDATE SET guild_id=excluded.guild_id, role=\'member\', joined_at=excluded.joined_at')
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
      await db.prepare('DELETE FROM guild_members WHERE player_id=?').bind(account.id).run();
      return reply({ ok: true });
    }
    fail(400, '未知花社操作。');
  }

  // Note: GET guilds is below the method!==POST gate? Let's handle GET guilds cleanly before POST guard!
  return null;
}

export async function handleV3GetOnly({ path, url, db, account, reply, ensureProfileFn, V3 }) {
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
            nickname: m.nickname || '花灵',
            publicTag: m.public_tag || '花灵#0000',
            avatarSkin: m.avatar_skin || 'daisy',
            lastZone: m.presence_policy === 'hidden' ? null : m.last_zone,
            lastShard: m.presence_policy === 'hidden' ? null : m.last_shard,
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
    const channel = CHANNELS.has(url.searchParams.get('channel')) ? url.searchParams.get('channel') : 'local';
    const scope = clean(url.searchParams.get('scope') || 'garden:1', 64);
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
  void ensureProfileFn; void V3;
  return null;
}

export async function handleV3PostExtra({ path, env, db, account, body, limit, reply, fail, V3 }) {
  const tSec = Math.floor(Date.now() / 1000);
  const myProfile = await ensureProfile(db, account, V3);

  if (path === 'chat') {
    await limit(db, 'chat:' + account.id, 12, 10);
    const channel = CHANNELS.has(body.channel) ? body.channel : 'local';
    const scope = clean(body.scope || 'garden:1', 64);
    const text = clean(body.body || '', 200);
    if (!text) fail(400, '消息不能为空。');
    const id = 'cm_' + randomUUID().slice(0, 16);
    await db.prepare(
      'INSERT INTO chat_messages(id,channel,scope,sender_id,sender_name,sender_tag,body,created_at) VALUES(?,?,?,?,?,?,?,?)'
    ).bind(id, channel, scope, account.id, myProfile.nickname, myProfile.public_tag, text, tSec).run();
    return reply({ message: { id, channel, scope, sender_id: account.id, sender_name: myProfile.nickname, sender_tag: myProfile.public_tag, body: text, created_at: tSec } }, 201);
  }

  if (path === 'raids/claim') {
    await limit(db, 'rclaim:' + account.id, 20, 60);
    const receiptId = clean(body.receiptId || '', 48);
    const roomInstanceId = clean(body.roomInstanceId || '', 64);
    const bossId = clean(body.bossId || '', 48);
    const damage = Math.max(0, Math.floor(Number(body.damage) || 0));
    const totalHp = Math.max(1, Math.floor(Number(body.totalHp) || 1));
    const share = Math.max(0, Number(body.share) || 0);
    const qualified = body.qualified === true;
    const signature = clean(body.signature || '', 80);

    if (!receiptId || !bossId || !signature) fail(400, '缺少讨伐凭据。');
    if (!qualified) fail(403, '输出或协同贡献未达到战利品门槛。');

    const already = await db.prepare('SELECT claimed_at FROM raid_receipts WHERE receipt_id=?').bind(receiptId).first();
    if (already && already.claimed_at != null) fail(409, '该讨伐战利品已领取。');

    let verified = false;
    if (env.RECEIPT_SECRET && env.RECEIPT_SECRET.length >= 16) {
      const base = `${receiptId}|${roomInstanceId}|${bossId}|${account.id}|${damage}|${share}|${qualified ? 1 : 0}`;
      const expected = createHmac('sha256', env.RECEIPT_SECRET).update(base).digest('hex');
      verified = sameHexSig(expected, signature);
    } else if (env.BEACONS && body.roomCode) {
      const scope = `${body.host || 'petal-realms.pages.dev'}:raid:${bossId}:${clean(body.roomCode, 40)}`;
      const res = await env.BEACONS.get(env.BEACONS.idFromName(scope)).fetch(new Request('https://internal/raid/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ receiptId, playerId: account.id, signature }),
      }));
      verified = res.ok;
    }
    if (!verified) fail(403, '讨伐凭据签名校验失败。');

    const rewards = {
      essence: Math.max(120, Math.round(share * 1200 + 240)),
      oracleShards: share >= 0.08 ? 3 : (share >= 0.03 ? 2 : 1),
      bossTrophy: bossId,
      rareRoll: share >= 0.12 ? 'mythic+' : 'legendary+',
    };
    const ins = await db.prepare(
      `INSERT INTO raid_receipts(receipt_id,boss_id,room_id,player_id,damage_dealt,total_hp,team_share,rewards_json,signature,issued_at,claimed_at)
       VALUES(?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(receipt_id) DO NOTHING`
    ).bind(receiptId, bossId, roomInstanceId, account.id, damage, totalHp, share, JSON.stringify(rewards), signature, tSec, tSec).run();
    if (ins.meta?.changes !== 1) fail(409, '该讨伐战利品已领取。');
    return reply({ ok: true, receiptId, rewards });
  }

  if (path === 'challenges/submit') {
    await limit(db, 'csub:' + account.id, 30, 60);
    const modeId = clean(body.modeId || 'spire', 32);
    const seasonId = clean(body.seasonId || 's3', 24);
    const seed = Math.floor(Number(body.seed) || 0);
    const score = Math.max(0, Math.min(10000000, Math.floor(Number(body.score) || 0)));
    const durationMs = Math.max(1000, Math.min(86400000, Math.floor(Number(body.durationMs) || 1000)));
    const crisisLevel = Math.max(0, Math.min(40, Math.floor(Number(body.crisisLevel) || 0)));
    const buildDigest = clean(body.buildDigest || '', 64);
    const replayHash = clean(body.replayHash || '', 64);
    const id = 'ch_' + randomUUID().slice(0, 16);
    await db.prepare(
      'INSERT INTO challenge_leaderboards(id,season_id,mode_id,seed,player_id,score,duration_ms,crisis_level,build_digest,replay_hash,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)'
    ).bind(id, seasonId, modeId, seed, account.id, score, durationMs, crisisLevel, buildDigest, replayHash, tSec).run();
    return reply({ ok: true, id }, 201);
  }

  if (path === 'pvp/record') {
    await limit(db, 'pvprec:' + account.id, 30, 60);
    const won = body.won === true;
    const seasonId = clean(body.seasonId || 's3', 24);
    const cur = await db.prepare('SELECT * FROM pvp_ratings WHERE player_id=?').bind(account.id).first();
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
