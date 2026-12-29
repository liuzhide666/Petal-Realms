// Read and write use the same balance definition. Each order is one conditional
// INSERT including the revision test and the inventory constraints.
const balance = `
  WITH earnings AS (
    SELECT COUNT(*) AS credits,
      COALESCE(SUM(json_extract(rewards_json,'$.essence')),0) AS earned,
      COALESCE(SUM(json_extract(rewards_json,'$.oracleShards')),0) AS shards,
      COUNT(CASE WHEN boss_id='raid.tidalCrab' AND
        json_extract(rewards_json,'$.bossTrophy')='raid.tidalCrab' THEN 1 END) AS trophies
    FROM raid_receipts
    WHERE player_id=? AND claimed_at IS NOT NULL AND boss_id!='pvp'
  ), costs AS (
    SELECT COUNT(*) AS orders, COALESCE(SUM(essence),0) AS de,
      COALESCE(SUM(shards),0) AS ds, COALESCE(SUM(trophies),0) AS dt,
      COALESCE(SUM(shields),0) AS tideShield
    FROM raid_orders WHERE player_id=?
  )
  SELECT credits+orders AS revision, earned+de AS essence, shards+ds AS oracleShards,
    trophies+dt AS crabTrophies, tideShield FROM earnings CROSS JOIN costs`;

const recipe='tideShield.v1';
const prices={forge:[-240,-1,-1,1],anneal:[192,0,0,-1]};
export async function readMaterials(db,id,reply){
  const {revision,history,...available}=await db.prepare(`
    SELECT b.*,(SELECT json_group_array(json_object('id',order_id,'action',action,
      'recipe',recipe,'revision',prior_revision+1,'time',created_at,'essence',essence,
      'oracleShards',shards,'crabTrophies',trophies,'tideShield',shields))
      FROM (SELECT * FROM raid_orders WHERE player_id=? ORDER BY prior_revision DESC LIMIT 5)
    ) AS history FROM (${balance}) b`).bind(id,id,id).first();
  return reply({ok:true,accountId:id,revision,available,orders:JSON.parse(history),recipe,prices});
}

export async function placeOrder(db,id,body,reply,fail){
  const {orderId,expectedRevision,action}=body;
  if(typeof orderId!=='string'||!/^[a-zA-Z0-9_-]{16,64}$/.test(orderId)||
     !Number.isSafeInteger(expectedRevision)||expectedRevision<0||
     body.recipe!==recipe||typeof action!=='string'||!Object.hasOwn(prices,action)||
     Object.keys(body).length!==4)fail(400,'请使用当前配方重新确认。');
  const delta=prices[action];
  const write=await db.prepare(`
    INSERT INTO raid_orders(player_id,order_id,prior_revision,recipe,action,essence,shards,trophies,shields,created_at)
      SELECT ?,?,?,?,?,?,?,?,?,? FROM (${balance})
      WHERE revision=? AND essence+?>=0 AND oracleShards+?>=0 AND crabTrophies+?>=0
        AND tideShield+? BETWEEN 0 AND 1
      ON CONFLICT(player_id,order_id) DO NOTHING`)
    .bind(id,orderId,expectedRevision,recipe,action,...delta,Math.floor(Date.now()/1000),
      id,id,expectedRevision,...delta).run();
  const replayed=write.meta?.changes!==1;
  if(replayed){
    const match=await db.prepare(`SELECT 1 FROM raid_orders WHERE player_id=? AND order_id=?
      AND prior_revision=? AND recipe=? AND action=?`).bind(id,orderId,expectedRevision,recipe,action).first();
    if(!match)fail(409,'材料或持有状态有变化，请重新核对后确认。');
  }
  return reply({ok:true,replayed,orderId,recipe,action,revision:expectedRevision+1});
}
