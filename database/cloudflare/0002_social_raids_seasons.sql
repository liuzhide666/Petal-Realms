-- Petal Realms V3.0 additive D1 migration: social graph, location privacy, guilds, chat, raid receipts, seasons & PvP ratings.
-- Safe and idempotent: never modifies or drops existing v1 tables (players, sessions, saves, legacy_links, rate_limits).

CREATE TABLE IF NOT EXISTS player_profiles (
  player_id TEXT PRIMARY KEY REFERENCES players(id) ON DELETE CASCADE,
  public_tag TEXT NOT NULL UNIQUE,
  nickname TEXT NOT NULL,
  avatar_skin TEXT NOT NULL DEFAULT 'daisy',
  title_badge TEXT NOT NULL DEFAULT '初绽花伴',
  status_flair TEXT NOT NULL DEFAULT '',
  presence_policy TEXT NOT NULL DEFAULT 'friends' CHECK(presence_policy IN ('friends','squad','hidden')),
  allow_whispers INTEGER NOT NULL DEFAULT 1 CHECK(allow_whispers IN (0,1)),
  last_zone TEXT NOT NULL DEFAULT 'garden',
  last_shard INTEGER NOT NULL DEFAULT 1,
  last_x INTEGER NOT NULL DEFAULT 3400,
  last_y INTEGER NOT NULL DEFAULT 2500,
  last_activity TEXT NOT NULL DEFAULT 'idle',
  last_seen_at INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS profiles_tag_idx ON player_profiles(public_tag);
CREATE INDEX IF NOT EXISTS profiles_seen_idx ON player_profiles(last_seen_at);

CREATE TABLE IF NOT EXISTS friend_requests (
  id TEXT PRIMARY KEY,
  from_player_id TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  to_player_id TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  note TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','accepted','declined')),
  created_at INTEGER NOT NULL,
  UNIQUE(from_player_id, to_player_id)
);
CREATE INDEX IF NOT EXISTS friend_req_to_idx ON friend_requests(to_player_id, status);

CREATE TABLE IF NOT EXISTS friendships (
  user_a TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  user_b TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  alias_a TEXT NOT NULL DEFAULT '',
  alias_b TEXT NOT NULL DEFAULT '',
  starred_a INTEGER NOT NULL DEFAULT 0,
  starred_b INTEGER NOT NULL DEFAULT 0,
  affinity_xp INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (user_a, user_b),
  CHECK (user_a < user_b)
);

CREATE TABLE IF NOT EXISTS player_blocks (
  owner_id TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  blocked_id TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (owner_id, blocked_id)
);

CREATE TABLE IF NOT EXISTS guilds (
  id TEXT PRIMARY KEY,
  tag TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  leader_id TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  motd TEXT NOT NULL DEFAULT '欢迎加入花社，共同绽放！',
  tree_xp INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS guild_members (
  guild_id TEXT NOT NULL REFERENCES guilds(id) ON DELETE CASCADE,
  player_id TEXT PRIMARY KEY REFERENCES players(id) ON DELETE CASCADE,
  role TEXT NOT NULL DEFAULT 'member' CHECK(role IN ('leader','officer','member')),
  joined_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS guild_members_guild_idx ON guild_members(guild_id);

CREATE TABLE IF NOT EXISTS chat_messages (
  id TEXT PRIMARY KEY,
  channel TEXT NOT NULL CHECK(channel IN ('local','squad','guild','whisper','system')),
  scope TEXT NOT NULL,
  sender_id TEXT NOT NULL,
  sender_name TEXT NOT NULL,
  sender_tag TEXT NOT NULL,
  body TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS chat_scope_time_idx ON chat_messages(channel, scope, created_at DESC);

CREATE TABLE IF NOT EXISTS raid_receipts (
  receipt_id TEXT PRIMARY KEY,
  boss_id TEXT NOT NULL,
  room_id TEXT NOT NULL,
  player_id TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  damage_dealt INTEGER NOT NULL CHECK(damage_dealt >= 0),
  total_hp INTEGER NOT NULL CHECK(total_hp >= 1),
  team_share REAL NOT NULL CHECK(team_share >= 0),
  rewards_json TEXT NOT NULL CHECK(json_valid(rewards_json)),
  signature TEXT NOT NULL,
  issued_at INTEGER NOT NULL,
  claimed_at INTEGER
);
CREATE INDEX IF NOT EXISTS raid_receipts_player_idx ON raid_receipts(player_id, issued_at DESC);

CREATE TABLE IF NOT EXISTS challenge_leaderboards (
  id TEXT PRIMARY KEY,
  season_id TEXT NOT NULL,
  mode_id TEXT NOT NULL,
  seed INTEGER NOT NULL,
  player_id TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  score INTEGER NOT NULL,
  duration_ms INTEGER NOT NULL,
  crisis_level INTEGER NOT NULL DEFAULT 0,
  build_digest TEXT NOT NULL,
  replay_hash TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS challenge_board_idx ON challenge_leaderboards(season_id, mode_id, score DESC, duration_ms ASC);

CREATE TABLE IF NOT EXISTS pvp_ratings (
  player_id TEXT PRIMARY KEY REFERENCES players(id) ON DELETE CASCADE,
  season_id TEXT NOT NULL,
  rating REAL NOT NULL DEFAULT 1500,
  rd REAL NOT NULL DEFAULT 350,
  wins INTEGER NOT NULL DEFAULT 0,
  losses INTEGER NOT NULL DEFAULT 0,
  streak INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS pvp_ratings_idx ON pvp_ratings(season_id, rating DESC);
