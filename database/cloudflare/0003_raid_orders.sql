-- Each row records both the debit and the resulting item. Existing receipts
-- remain the credits. Neither source is writable through a v5 save.
CREATE TABLE IF NOT EXISTS raid_orders (
  player_id TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  order_id TEXT NOT NULL,
  prior_revision INTEGER NOT NULL CHECK (prior_revision>=0),
  recipe TEXT NOT NULL CHECK (recipe='tideShield.v1'),
  action TEXT NOT NULL CHECK (action IN ('forge','anneal')),
  essence INTEGER NOT NULL,
  shards INTEGER NOT NULL,
  trophies INTEGER NOT NULL,
  shields INTEGER NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (player_id,order_id),
  UNIQUE (player_id,prior_revision),
  CHECK ((action='forge' AND essence=-240 AND shards=-1 AND trophies=-1 AND shields=1)
    OR (action='anneal' AND essence=192 AND shards=0 AND trophies=0 AND shields=-1))
);
