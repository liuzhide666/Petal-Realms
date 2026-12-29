/* Petal Realms V3.0 — Isomorphic deterministic core for browser, Workers & Durable Objects.
 * Zero DOM dependencies, zero unseeded randomness, strict conservation and fairness contracts.
 */
((g) => {
  'use strict';

  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  // Deterministic PRNG (Mulberry32)
  function mulberry32(seed) {
    let a = seed | 0;
    return () => {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // A failure returns 1–4 of the five committed petals. Net loss is uniform on 1..4. A success always costs five.
  function oracleCost(rank, failures=0, assisted=false, base=rank===7?1:.64/2**rank) {
    if(!Number.isInteger(rank)||rank<0||rank>8||!Number.isFinite(base)||base<.0025||base>1)
      throw new RangeError('Invalid craft tier or base rate');
    if(!assisted)return Math.ceil(5+2.5*(1-base)/base);
    let expected=5;
    for(let k=Math.ceil((1/base-1)/.08);k>=Math.max(0,Math.floor(failures));--k){
      const p=pityChance(base,k);
      expected=5*p+(1-p)*(2.5+expected);
    }
    return Math.ceil(expected);
  }
  function pityChance(baseChance, failedAttempts, alpha = 0.08) {
    const base = clamp(Number(baseChance) || 0, 0, 1);
    const k = Math.max(0, Math.floor(Number(failedAttempts) || 0));
    return Math.min(1, base + base * alpha * k);
  }

  // Exact five-attempt distribution with refunds, output capacity and streak resets.
  function pityBatch(base, failures, stock, space) {
    const outputMass = Array(6).fill(0);
    let states = new Map([[stock+','+failures+',0',1]]);
    for(let attempt=0;attempt<=5;attempt++){
      const next=new Map();
      function add(n,k,w,mass){
        if(!mass)return;
        const key=n+','+k+','+w;
        next.set(key,(next.get(key)||0)+mass);
      }
      for(const [key,mass] of states){
        const [n,k,w]=key.split(',').map(Number);
        if(n<5||w>=space||attempt===5){outputMass[w]+=mass;continue}
        const p=pityChance(base,k);
        add(n-5,0,w+1,mass*p);
        for(let loss=1;loss<=4;loss++)add(n-loss,k+1,w,mass*(1-p)/4);
      }
      states=next;
    }
    return {outputMass,success:clamp(1-outputMass[0],0,1),
      outputs:outputMass.reduce((sum,mass,w)=>sum+w*mass,0)};
  }

  // 28 V3 mechanism, topology, magic & assembled petals (orthogonal speed/armor/mana fields)
  const petals = Object.freeze({
    fission: Object.freeze({ name: '分裂棱镜', glyph: '⋈', color: '#8ef5d4', hp: 20, dmg: 4, cd: 2.8, size: 15, role: 'topology', desc: '使紧邻右侧非黑名单花瓣分裂为 2–3 枚子瓣（耐久×0.55，伤害×0.62）。' }),
    mimic: Object.freeze({ name: '幻影拟态', glyph: '◫', color: '#c8b6ff', hp: 24, dmg: 6, cd: 2.6, size: 16, role: 'topology', desc: '复制紧邻左侧花瓣的种类与机制，等效品质取两者较小值。' }),
    compass: Object.freeze({ name: '寻风罗盘', glyph: '⌖', color: '#f7d88a', hp: 32, dmg: 8, cd: 2.4, size: 16, role: 'topology', desc: '使攻击态公转中心向当前移动方向前移，提升迎击命中率。' }),
    yinyang: Object.freeze({ name: '潮汐双鱼', glyph: '☯', color: '#dce6ef', hp: 38, dmg: 12, cd: 2.2, size: 17, role: 'topology', desc: '切换逆向公转；偶数列开启内外双层反向同心轨道。' }),
    ring: Object.freeze({ name: '时之花环', glyph: '◎', color: '#ffd97d', hp: 26, dmg: 5, cd: 2.5, size: 15, role: 'support', reloadCut: 0.18, desc: '按乘法因子 (1-r) 缩减全槽破损花瓣装填时间（总上限 55%）。' }),
    yggdrasil: Object.freeze({ name: '世界树枝', glyph: '⸙', color: '#9df7b8', hp: 36, dmg: 6, cd: 12.0, size: 17, role: 'support', desc: '联机飞向阵亡队友倒计时复苏；单人触发致命伤锁血（冷却 180s）。' }),
    salt: Object.freeze({ name: '苦盐结晶', glyph: '⬡', color: '#f1f5f9', hp: 44, dmg: 10, cd: 2.7, size: 17, role: 'defense', reflect: 0.72, desc: '本体受击时反弹税前伤害至攻击源；残血首领设有反伤上限。' }),
    cotton: Object.freeze({ name: '云绒球', glyph: '☁', color: '#f8fafc', hp: 58, dmg: 4, cd: 3.1, size: 18, role: 'defense', absorb: 0.60, desc: '完整在轨时吸收 60% 本体直接伤害并转移至自身耐久。' }),
    sponge: Object.freeze({ name: '深海海绵', glyph: '▦', color: '#ffd194', hp: 52, dmg: 6, cd: 2.9, size: 18, role: 'defense', staggerSec: 3.5, desc: '将瞬间重击转化为 3.5 秒平滑结算的缓冲池。' }),
    lotus: Object.freeze({ name: '净水莲华', glyph: '❀', color: '#d8f3dc', hp: 42, dmg: 7, cd: 2.5, size: 17, role: 'defense', cleanse: true, desc: '持续吞噬中毒、腐蚀与灼烧 DoT 并转化为自身耐久损耗。' }),
    sawblade: Object.freeze({ name: '荆棘圆锯', glyph: '✺', color: '#cbd5e1', hp: 96, dmg: 26, cd: 3.9, size: 20, role: 'offense', armor: 18, desc: '超高耐久与自带护甲，对静止目标及破韧首领造成 1.85 倍切割伤害。' }),
    corn: Object.freeze({ name: '爆裂金穗', glyph: '❖', color: '#facc15', hp: 34, dmg: 21, cd: 3.0, size: 16, role: 'offense', desc: '命中大型敌人后粘附 2.2s 引爆，期间每次受击叠加 12% 爆伤。' }),
    boomerang: Object.freeze({ name: '月刃回旋', glyph: '☾', color: '#a5f3fc', hp: 28, dmg: 19, cd: 2.8, size: 16, role: 'offense', desc: '外扩沿切线飞出后折返，回程对背身目标附加暴击。' }),
    peaCluster: Object.freeze({ name: '翠玉连珠', glyph: '∴', color: '#86efac', hp: 18, dmg: 9, cd: 2.4, size: 15, role: 'ranged', subPetals: 4, bounces: 4, desc: '四连发射豆弹，撞击岩石与墙壁最多几何反弹 4 次。' }),
    hammer: Object.freeze({ name: '玄岩重锤', glyph: '⛨', color: '#94a3b8', hp: 82, dmg: 28, cd: 3.8, size: 21, role: 'offense', armor: 24, stagger: 2.4, desc: '公转略慢但削韧极强，击退冲锋怪撞墙可致眩晕 0.9s。' }),
    radium: Object.freeze({ name: '辉光铀芯', glyph: '☢', color: '#a3e635', hp: 26, dmg: 14, cd: 3.0, size: 16, role: 'offense', aura: 210, desc: '持续张开辐射腐蚀场无视护甲，需配合恢复类花瓣。' }),
    laser: Object.freeze({ name: '聚焦激光', glyph: '⟁', color: '#f472b6', hp: 30, dmg: 24, cd: 3.2, size: 16, role: 'ranged', desc: '蓄能 0.9s 射出穿透光束，连续锁定同一首领伤害递增。' }),
    battery: Object.freeze({ name: '雷暴电容', glyph: '⚡', color: '#fde047', hp: 40, dmg: 16, cd: 3.0, size: 17, role: 'support', desc: '承受电击/奥术伤害充能，满 5 层释放 EMP 瘫痪机械与护盾节点。' }),
    wax: Object.freeze({ name: '琥珀蜂蜡', glyph: '⬠', color: '#fbbf24', hp: 64, dmg: 6, cd: 2.6, size: 19, role: 'defense', blockMult: 3.5, desc: '宽扁障壁，对敌方导弹与投射物具备 3.5 倍格挡耐久。' }),
    ankh: Object.freeze({ name: '沙金安卡', glyph: '☥', color: '#f5d08a', hp: 28, dmg: 6, cd: 90.0, size: 16, role: 'mobility', desc: '埋设锚点，25s 内遭重创可回溯至锚点位置保命。' }),
    manaOrb: Object.freeze({ name: '魔力球核', glyph: '◉', color: '#60a5fa', hp: 32, dmg: 8, cd: 2.4, size: 16, role: 'magic', manaGen: 9, manaMax: 100, desc: '解锁蓝条魔力槽并允许怪物掉落魔力系花瓣。' }),
    magicLeaf: Object.freeze({ name: '魔力绿叶', glyph: '❧', color: '#38bdf8', hp: 36, dmg: 7, cd: 2.0, size: 17, role: 'magic', manaGen: 14, desc: '从环境持续汲取魔力，全区间稳态回蓝。' }),
    magicCactus: Object.freeze({ name: '魔力仙人掌', glyph: '✹', color: '#818cf8', hp: 56, dmg: 10, cd: 3.2, size: 19, role: 'magic', manaMax: 85, desc: '大幅提高魔力上限与满魔溢出护盾率。' }),
    magicScythe: Object.freeze({ name: '星穹魔镰', glyph: '⟋', color: '#c084fc', hp: 46, dmg: 38, cd: 3.5, size: 21, role: 'magic', manaFullCast: true, desc: '仅在 100% 满魔时凝聚，倾泻全部魔力化作高额奥术斩击。' }),
    magicClaw: Object.freeze({ name: '魔晶利爪', glyph: '⚸', color: '#93c5fd', hp: 42, dmg: 18, cd: 2.6, size: 17, role: 'magic', manaScale: true, desc: '伤害乘区随当前魔力比例动态浮动（空蓝 1.0x → 满蓝 3.4x）。' }),
    magicCotton: Object.freeze({ name: '魔绒护盾', glyph: '◍', color: '#a5b4fc', hp: 48, dmg: 5, cd: 2.8, size: 18, role: 'magic', manaAbsorb: 0.55, desc: '按 0.45 MP/伤害 消耗魔力抵消 55% 本体伤害。' }),
    magicStarfish: Object.freeze({ name: '潮汐魔星', glyph: '✶', color: '#22d3ee', hp: 40, dmg: 8, cd: 2.7, size: 18, role: 'magic', lowManaGen: 28, desc: '魔力低于 50% 时极速回蓝（28/s），半程以上自动休眠。' }),
    manaBubble: Object.freeze({ name: '魔力气泡', glyph: '◌', color: '#67e8f9', hp: 25, dmg: 9, cd: 1.7, size: 18, role: 'magic', manaCost: 12, desc: '耗蓝直接朝当前移动方向瞬时推进，无视位置限制。' })
  });

  // 10 cross-species Assemble recipes (灵砧异构锻造)
  const assembleRecipes = Object.freeze([
    Object.freeze({ id: 'asm.nuclearMissile', name: '聚变重导', output: 'nuclearMissile', outName: '聚变重导', glyph: '☢', color: '#bef264', inputs: [['missile', 1], ['radium', 1]], desc: '高追猎导弹引爆辐射腐蚀范围。' }),
    Object.freeze({ id: 'asm.teslaCoil', name: '磁暴线圈', output: 'teslaCoil', outName: '磁暴线圈', glyph: 'ϟ', color: '#7dd3fc', inputs: [['gear', 3], ['lightning', 2]], desc: '重甲高韧带周期性全向感电放电。' }),
    Object.freeze({ id: 'asm.crystalAegis', name: '凛晶星盾', output: 'crystalAegis', outName: '凛晶星盾', glyph: '◈', color: '#a5f3fc', inputs: [['shell', 2], ['frost', 2]], desc: '坚固护壳受击反弹寒气减速波。' }),
    Object.freeze({ id: 'asm.lifeBloom', name: '长生花冠', output: 'lifeBloom', outName: '长生花冠', glyph: '❀', color: '#f9a8d4', inputs: [['rose', 2], ['nectar', 2]], desc: '持续+急救双轨联动治疗核心。' }),
    Object.freeze({ id: 'asm.venomFang', name: '淬毒尖牙', output: 'venomFang', outName: '淬毒尖牙', glyph: '⌁', color: '#86efac', inputs: [['stinger', 2], ['poison', 2]], desc: '高破甲吸血并叠加可传染剧毒。' }),
    Object.freeze({ id: 'asm.refractionLens', name: '折光棱镜', output: 'refractionLens', outName: '折光棱镜', glyph: '◇', color: '#e9d5ff', inputs: [['glass', 2], ['prism', 2]], desc: '永不破碎并折射暴击光束。' }),
    Object.freeze({ id: 'asm.chronoRing', name: '时之花环', output: 'ring', outName: '时之花环', glyph: '◎', color: '#fde68a', inputs: [['gear', 2], ['wing', 2], ['starpetal', 1]], desc: '乘算缩短全槽破损花瓣装填时间。' }),
    Object.freeze({ id: 'asm.abyssScythe', name: '星穹魔镰', output: 'magicScythe', outName: '星穹魔镰', glyph: '⟋', color: '#c084fc', inputs: [['manaOrb', 1], ['fang', 2], ['claw', 2]], desc: '满魔倾泻斩出巨型奥术镰波。' }),
    Object.freeze({ id: 'asm.stormBaton', name: '蜂群导引杖', output: 'stormBaton', outName: '蜂群导引杖', glyph: '☤', color: '#fca5a5', inputs: [['antenna', 3], ['battery', 1]], desc: '统御召唤物并附加链式感电。' }),
    Object.freeze({ id: 'asm.solarAnkh', name: '沙金安卡', output: 'ankh', outName: '沙金安卡', glyph: '☥', color: '#f5d08a', inputs: [['sand', 3], ['lotus', 1], ['nectar', 1]], desc: '埋下锚点回溯生命与站位。' })
  ]);

  // Orthogonal 6-axis speed decoupling (no cross-contamination!)
  function computeSpeedAxes({ baseMove = 252, windScales = 0, feathers = 0, soil = 0, faster = 0, rings = [], hasted = false } = {}) {
    const moveBonus = Math.min(0.09, Math.max(0, windScales) * 0.03) + Math.min(0.18, Math.max(0, feathers) * 0.06);
    const soilPenalty = Math.min(0.30, Math.max(0, soil) * 0.06);
    const moveSpeed = Math.max(120, Math.round(baseMove * (1 + moveBonus) * (1 - soilPenalty)));
    const dashSpeed = Math.round(baseMove * 2.65);
    const orbitRate = +(1 + Math.min(1.6, Math.max(0, faster) * 0.25)).toFixed(4);
    const extendRate = +(1 + Math.min(0.5, Math.max(0, faster) * 0.08)).toFixed(4);
    const projectileSpeed = 500;
    let reloadFactor = 1;
    for (const r of rings) reloadFactor *= clamp(1 - clamp(Number(r) || 0, 0, 0.35), 0.5, 1);
    if (hasted) reloadFactor *= 0.88;
    reloadFactor = Math.max(0.45, reloadFactor);
    return Object.freeze({ moveSpeed, dashSpeed, orbitRate, extendRate, projectileSpeed, reloadFactor });
  }

  // Slot adjacency topology evaluator (Fission / Mimic / Compass / YinYang / Symmetry)
  const FISSION_BLACKLIST = new Set(['fission', 'mimic', 'yggdrasil', 'ankh', 'ring']);
  function evaluateTopology(slots = []) {
    const n = slots.length;
    const splitTargets = {};
    const mimicMap = {};
    let compassActive = false;
    let yinyangCount = 0;
    for (let i = 0; i < n; i++) {
      const s = slots[i];
      if (!s) continue;
      if (s.t === 'fission' && n > 1) {
        const right = (i + 1) % n;
        if (slots[right] && !FISSION_BLACKLIST.has(slots[right].t)) splitTargets[right] = true;
      } else if (s.t === 'mimic' && n > 1) {
        const left = (i - 1 + n) % n;
        if (slots[left] && slots[left].t !== 'mimic') mimicMap[i] = left;
      } else if (s.t === 'compass') compassActive = true;
      else if (s.t === 'yinyang') yinyangCount++;
    }
    let symmetric = n >= 6 && n % 2 === 0;
    for (let i = 0; symmetric && i < n / 2; i++) {
      if (slots[i]?.t !== slots[i + n / 2]?.t) symmetric = false;
    }
    return Object.freeze({ splitTargets, mimicMap, compassActive, orbitLayers: (yinyangCount >= 2 || (yinyangCount === 1 && n % 2 === 0)) ? 2 : 1, reverseOrbit: yinyangCount % 2 === 1, symmetric });
  }

  // 18-Spell Spellbook (5 classic upgraded + 10 new active + 3 Ultimates)
  const spells = Object.freeze([
    { id: 'storm', name: '花瓣风暴', key: 'z', cd: 14, mana: 18, element: 'shock', ultimate: false, desc: '环形风暴眩晕并打断前摇。', runes: ['雷庭扩距', '旋风聚怪', '双连小暴'] },
    { id: 'volley', name: '螺旋散射', key: 'v', cd: 12, mana: 14, element: 'physical', ultimate: false, desc: '高速发射螺旋弹幕压制敌群。', runes: ['追星制导', '棱光分裂', '穿甲重矢'] },
    { id: 'barrier', name: '守护屏障', key: 'f', cd: 20, mana: 20, element: 'earth', ultimate: false, desc: '展开高减伤蜂巢能量护盾。', runes: ['珠盾延展', '反震棱壳', '团队共振'] },
    { id: 'heal', name: '生长治愈', key: 'e', cd: 25, mana: 24, element: 'bloom', ultimate: false, desc: '立刻恢复大量生命值。', runes: ['甘露涌泉', '清露解毒', '护花溢盾'] },
    { id: 'overdrive', name: '花瓣超载', key: 'g', cd: 28, mana: 30, element: 'burn', ultimate: false, desc: '短暂大幅增强接触伤害与攻速。', runes: ['月牙延长', '燃焰尾迹', '嗜血狂潮'] },
    { id: 'vortex', name: '引力花漩', key: '1', cd: 16, mana: 26, element: 'arcane', ultimate: false, desc: '投射奇点牵引聚拢周围怪物。', runes: ['深渊加压', '易伤星环', '滞留余波'] },
    { id: 'permafrost', name: '霜环冰封', key: '2', cd: 15, mana: 24, element: 'chill', ultimate: false, desc: '爆发冰晶冻结已减速目标。', runes: ['绝寒碎甲', '双环扩散', '冰刺反击'] },
    { id: 'mirrorWall', name: '折光镜墙', key: '3', cd: 18, mana: 22, element: 'arcane', ultimate: false, desc: '减缓敌弹并令友方投射物一分为二。', runes: ['弧形广盾', '镜面反照', '暴击折射'] },
    { id: 'contagion', name: '孢子瘟疫', key: '4', cd: 17, mana: 22, element: 'poison', ultimate: false, desc: '中毒目标阵亡时传染邻近敌人。', runes: ['烈毒侵蚀', '菌网减速', '尸爆孢囊'] },
    { id: 'blink', name: '雷霆闪现', key: '5', cd: 11, mana: 20, element: 'shock', ultimate: false, desc: '瞬移跃迁并留下感电残影电弧。', runes: ['远跃残影', '落点雷暴', '归位折返'] },
    { id: 'solarRay', name: '烈阳聚焦', key: '6', cd: 19, mana: 28, element: 'burn', ultimate: false, desc: '持续引导金色光束叠加破甲。', runes: ['三叉日冕', '融甲灼烧', '棱镜增幅'] },
    { id: 'bastion', name: '荆棘铁幕', key: '7', cd: 22, mana: 26, element: 'heavy', ultimate: false, desc: '主坦姿态，分担队友伤害并强反伤。', runes: ['嘲讽锁头', '玄铁减伤', '反刺震波'] },
    { id: 'sanctuary', name: '春风甘霖', key: '8', cd: 24, mana: 32, element: 'bloom', ultimate: false, desc: '铺开治愈回蓝花阵，全队共享。', runes: ['双倍修瓣', '晨露回蓝', '疾风花径'] },
    { id: 'stasis', name: '时缓力场', key: '9', cd: 26, mana: 34, element: 'wet', ultimate: false, desc: '令场内敌怪与高速导弹减速 50%。', runes: ['凝固结界', '友方加速', '延缓裂伤'] },
    { id: 'gale', name: '狂风推浪', key: '0', cd: 13, mana: 18, element: 'gale', ultimate: false, desc: '吹散毒雾弹幕并强力击退贴脸怪。', runes: ['顺风滑翔', '风暴卷焰', '清场疾风'] },
    { id: 'nirvana', name: '万花齐放', key: 'u', cd: 60, mana: 55, element: 'physical', ultimate: true, desc: '【奥义】瞬间满装填所有花瓣，公转+40%并释放落樱剑气。', runes: ['落英缤纷', '永续回充', '极光残影'] },
    { id: 'aegis', name: '世界树界', key: 'i', cd: 75, mana: 60, element: 'bloom', ultimate: true, desc: '【奥义】全队 4 秒锁血不低于 10%，结束迸发治愈波。', runes: ['生机回响', '净魂圣光', '护佑延展'] },
    { id: 'singularity', name: '星蚀坍缩', key: 'o', cd: 80, mana: 70, element: 'arcane', ultimate: true, desc: '【奥义】吟唱召唤星蚀黑洞牵引撕裂并终结爆发。', runes: ['双子奇点', '破甲引力', '星辉余烬'] }
  ].map(s => Object.freeze({ ...s, runes: Object.freeze(s.runes) })));

  // Elemental Reactions matrix
  const REACTIONS = Object.freeze({
    'wet+shock': Object.freeze({ id: 'electroCharge', name: '感电扩散', mult: 1.45, color: '#60a5fa', desc: '向周围 180 范围跃迁连锁电弧。' }),
    'chill+heavy': Object.freeze({ id: 'shatter', name: '碎冰破甲', mult: 1.85, color: '#67e8f9', desc: '击碎冻结造成巨额物理破甲暴击。' }),
    'poison+bloom': Object.freeze({ id: 'contagionBurst', name: '菌丝绽放', mult: 1.55, color: '#86efac', desc: '提前结算剩余毒伤并扩散孢子云。' }),
    'burn+gale': Object.freeze({ id: 'wildfire', name: '燎原烈风', mult: 1.60, color: '#fb923c', desc: '火势随风扩散扩大灼烧半径 60%。' }),
    'arcane+shock': Object.freeze({ id: 'overload', name: '星雷过载', mult: 1.70, color: '#c084fc', desc: '双倍削减首领白条韧性。' })
  });
  function resolveElementalReaction(a, b) {
    if (!a || !b || a === b) return null;
    const key1 = a + '+' + b, key2 = b + '+' + a;
    return REACTIONS[key1] || REACTIONS[key2] || null;
  }

  function magicClawMultiplier(manaRatio) {
    const m = clamp(Number(manaRatio) || 0, 0, 1);
    return +(1 + 2.4 * m * m).toFixed(4);
  }
  function canTriggerMagicScythe(mana, maxMana) {
    return maxMana > 0 && mana >= maxMana;
  }

  // 8 Million-HP World Raid Bosses (1,000,000 HP – 10,000,000+ HP, elastic scaling)
  const raidBosses = Object.freeze([
    { id: 'raid.sunlitBeetle', name: '日冕古树甲皇', zone: 'garden', baseHp: 1_200_000, staggerMax: 2400, enrageSec: 480, color: '#f59e0b', phases: [1, 0.72, 0.45, 0.20], parts: ['左日冕翅', '右日冕翅', '背部晶核'], title: '花园巨兽 · 反伤甲壳与四象限日冕射线' },
    { id: 'raid.tidalCrab', name: '沧溟裂潮巨蟹皇', zone: 'blacktide', baseHp: 2_400_000, staggerMax: 3200, enrageSec: 480, color: '#38bdf8', phases: [1, 0.75, 0.45, 0.20], parts: ['裂潮左鳌', '断流右鳌', '潮汐背壳'], title: '黑潮巨兽 · 双鳌部位破坏与南北潮汐墙' },
    { id: 'raid.sandWorm', name: '赤砂吞世沙虫', zone: 'desert', baseHp: 3_000_000, staggerMax: 3500, enrageSec: 480, color: '#fbbf24', phases: [1, 0.70, 0.42, 0.18], parts: ['颚牙前环', '晶化胃壁', '沙尾锚节'], title: '沙漠巨兽 · 流沙吞噬与胃囊体内破防' },
    { id: 'raid.pharaohScarab', name: '黄金法老圣甲虫', zone: 'desert', baseHp: 2_800_000, staggerMax: 3400, enrageSec: 480, color: '#eab308', phases: [1, 0.75, 0.45, 0.20], parts: ['方尖碑护印', '圣金鞘翅'], title: '迷宫巨兽 · 四碑无敌盾与木乃伊护卫' },
    { id: 'raid.overmind', name: '翡翠母巢主脑', zone: 'ant', baseHp: 3_600_000, staggerMax: 3800, enrageSec: 510, color: '#4ade80', phases: [1, 0.72, 0.44, 0.20], parts: ['左神经触', '右神经触', '心灵核心'], title: '母巢巨兽 · 心灵槽位封锁与生命共享' },
    { id: 'raid.plagueAnemone', name: '瘟疫深沟九头海葵', zone: 'sewer', baseHp: 2_200_000, staggerMax: 2900, enrageSec: 480, color: '#a3e635', phases: [1, 0.75, 0.45, 0.20], parts: ['蓄潮左闸', '泄洪右闸', '毒囊母冠'], title: '深沟巨兽 · 水位涨落与泄洪阀破再生' },
    { id: 'raid.clockworkTitan', name: '零号发条泰坦', zone: 'factory', baseHp: 4_500_000, staggerMax: 4200, enrageSec: 540, color: '#94a3b8', phases: [1, 0.74, 0.46, 0.20], parts: ['追踪导弹舱', '过载激光炮', '发条主炉'], title: '工厂巨兽 · 铁砧掩体与 EMP 过热瘫痪' },
    { id: 'raid.eclipseDragon', name: '炼狱星蚀魔龙花', zone: 'eclipse', baseHp: 10_000_000, staggerMax: 6000, enrageSec: 600, color: '#c084fc', phases: [1, 0.78, 0.52, 0.25], parts: ['阳蕊之翼', '阴蕊之翼', '星蚀逆核'], title: '终局团本 · 双色极性连线与九宫格星陨' }
  ].map(b => Object.freeze({ ...b, phases: Object.freeze(b.phases), parts: Object.freeze(b.parts) })));

  function raidScaledHp(baseHp, playerCount) {
    const n = Math.max(1, Math.min(16, Math.floor(Number(playerCount) || 1)));
    return Math.round(baseHp * (1 + 0.68 * Math.pow(n - 1, 0.88)));
  }
  function qualifiesForRaidLoot({ totalHp, dealt, squadAvgShare = 0, rank = 1, activeSeconds = 30 }) {
    if (!(totalHp > 0) || rank < 1 || rank > 25) return false;
    const share = Math.max(0, Number(dealt) || 0) / totalHp;
    if (share >= 0.01) return true;
    return squadAvgShare >= 0.01 && activeSeconds >= 10;
  }

  // 100-Floor Verdant Spire + Roguelite Dew Blessings + Crisis Affixes
  const spire = Object.freeze({ maxFloors: 100, checkpointEvery: 10, eliteEvery: 5 });
  const dewBlessings = Object.freeze([
    { id: 'dew.ricochet', name: '晶壁回响', desc: '投射物额外几何弹射 +2 次。' },
    { id: 'dew.frostDash', name: '踏雪留霜', desc: '闪避原地生成冻结霜环。' },
    { id: 'dew.manaThrift', name: '灵脉节流', desc: '主动魔法耗蓝 -30%，生命上限 -12%。' },
    { id: 'dew.cleave', name: '贯通锐锋', desc: '花瓣对低血目标过量伤害穿透。' },
    { id: 'dew.haste', name: '春风催瓣', desc: '全槽装填速度额外 +18%。' },
    { id: 'dew.giantSlayer', name: '伐巨誓约', desc: '对精英与守层首领伤害 +28%。' },
    { id: 'dew.vamp', name: '露华汲生', desc: '每次元素反应恢复最大生命 4%。' },
    { id: 'dew.shieldStart', name: '晨曦初盾', desc: '进入每层自动获得 25% 护盾。' },
    { id: 'dew.orbitWide', name: '星轨外扩', desc: '公转半径 +14%，轨道角速 +15%。' },
    { id: 'dew.critBloom', name: '棱彩绽放', desc: '暴击率 +15%，暴击伤害 +0.35x。' },
    { id: 'dew.thorns', name: '荆棘回礼', desc: '受击反伤提升 +45%。' },
    { id: 'dew.ultCharge', name: '瞬华蓄能', desc: '终极奥义冷却缩短 25%。' }
  ].map(x => Object.freeze(x)));

  const crisisAffixes = Object.freeze([
    { id: 'vengeance', name: '血债血偿', level: 2, desc: '怪物阵亡强化最近同伴体型与攻速。' },
    { id: 'volcanic', name: '火山喷涌', level: 3, desc: '远端周期预埋 1.8s 岩浆喷泉。' },
    { id: 'blizzardEye', name: '暴风雪眼', level: 2, desc: '离开游走风眼外持续叠寒霜减速。' },
    { id: 'shieldTether', name: '护盾共生', level: 3, desc: '精英需先击破供能护卫才可破壳。' },
    { id: 'mirrorWalls', name: '弹幕折射', level: 2, desc: '墙壁反弹敌我远程投射物一次。' },
    { id: 'glassCannon', name: '脆弱锋芒', level: 4, desc: '敌我全部伤害同步 +80%。' },
    { id: 'slotRoulette', name: '槽位过热', level: 3, desc: '每 15s 随机休眠 1 个花瓣槽 4s。' },
    { id: 'expandingMiasma', name: '腐败黑潮', level: 3, desc: '精英阵亡留下持久腐蚀黑水圈。' },
    { id: 'noHeal', name: '枯竭荒漠', level: 4, desc: '自然与主动治疗效能减半。' },
    { id: 'ironCarapace', name: '玄铁甲壳', level: 2, desc: '敌方护甲与魔抗 +40%。' },
    { id: 'speedSurge', name: '疾驰狂潮', level: 2, desc: '敌方移速与前摇频率 +22%。' },
    { id: 'shortTimer', name: '紧迫沙漏', level: 2, desc: '挑战时限缩短 20%。' }
  ].map(x => Object.freeze(x)));

  function crisisScore(ids = []) {
    const set = new Set(ids);
    return crisisAffixes.reduce((sum, a) => sum + (set.has(a.id) ? a.level : 0), 0);
  }
  function dailySeed(dateStr) {
    let h = 2166136261 >>> 0;
    const s = String(dateStr || new Date().toISOString().slice(0, 10));
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619) >>> 0;
    }
    return h;
  }
  // Flowr-inspired Wave Energy Budget generator
  const WAVE_POOL = Object.freeze([
    { t: 'ant', cost: 2 }, { t: 'bee', cost: 3 }, { t: 'beetle', cost: 4 },
    { t: 'wasp', cost: 5 }, { t: 'spider', cost: 5 }, { t: 'crab', cost: 7 },
    { t: 'mantis', cost: 8 }, { t: 'scorpion', cost: 9 }, { t: 'mechaSpider', cost: 13 }
  ]);
  function generateWaveBudget(wave, seed = 1) {
    const w = Math.max(1, Math.floor(Number(wave) || 1));
    const energy = Math.round(18 + w * 9 + Math.pow(w, 1.35) * 2.2);
    const rng = mulberry32(seed + w * 7919);
    const spawns = [];
    let left = energy;
    const bossWave = w % 5 === 0;
    if (bossWave) {
      spawns.push({ t: 'guardian', elite: true, boss: true, cost: Math.max(12, Math.floor(energy * 0.35)) });
      left -= Math.floor(energy * 0.35);
    }
    while (left >= 2 && spawns.length < 36) {
      const candidates = WAVE_POOL.filter(c => c.cost <= left && c.cost <= 4 + w);
      const pick = candidates[Math.floor(rng() * candidates.length)] || WAVE_POOL[0];
      spawns.push({ t: pick.t, elite: w >= 6 && rng() < Math.min(0.28, w * 0.015), boss: false, cost: pick.cost });
      left -= pick.cost;
    }
    return Object.freeze({ wave: w, energy, bossWave, spawns: Object.freeze(spawns) });
  }

  // Fair PvP rules
  function applyCrowdControlDR(durationSec, recentCount) {
    const d = Math.max(0, Number(durationSec) || 0);
    const c = Math.max(0, Math.floor(Number(recentCount) || 0));
    if (c === 0) return d;
    if (c === 1) return d * 0.5;
    if (c === 2) return d * 0.25;
    return 0;
  }
  function battleFatigueHealing(amount, elapsedSec) {
    if (elapsedSec <= 90) return amount;
    const factor = Math.max(0.15, 1 - (elapsedSec - 90) * 0.015);
    return Math.max(0, +(amount * factor).toFixed(2));
  }
  function normalizePvPLoadout(slots = [], capRank = 4) {
    return slots.map(s => ({ t: s.t, r: Math.min(capRank, Math.max(0, Math.floor(Number(s.r) || 0))) }));
  }
  function checkPetalParry(extendAgeMs) {
    const parried = Number(extendAgeMs) >= 0 && Number(extendAgeMs) <= 150;
    return Object.freeze({ parried, durabilityFactor: parried ? 0.5 : 1.0, phaseKick: parried ? 0.65 : 0 });
  }

  // Social: Public tag suffix (safe alphabet, hides email forever)
  const TAG_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  function makePublicTagSuffix(seedHex) {
    const s = String(seedHex || '00000000');
    let out = '';
    for (let i = 0; i < 4; i++) {
      const byte = parseInt(s.slice(i * 2, i * 2 + 2), 16) || (i * 7 + 3);
      out += TAG_ALPHABET[byte % TAG_ALPHABET.length];
    }
    return out;
  }

  // 8-Direction Tactical Ping Wheel
  const pingWheel = Object.freeze([
    { id: 'assist', label: '集火目标', glyph: '⌖', color: '#f87171', angle: -Math.PI / 2 },
    { id: 'coming', label: '正在赶来', glyph: '➤', color: '#38bdf8', angle: -Math.PI / 4 },
    { id: 'beacon', label: '踩住信标', glyph: '◈', color: '#facc15', angle: 0 },
    { id: 'loot', label: '发现稀有', glyph: '✦', color: '#c084fc', angle: Math.PI / 4 },
    { id: 'retreat', label: '危险快撤', glyph: '!', color: '#fb923c', angle: Math.PI / 2 },
    { id: 'wait', label: '等待冷却', glyph: '⧗', color: '#cbd5e1', angle: 3 * Math.PI / 4 },
    { id: 'heal', label: '请求救援', glyph: '+', color: '#4ade80', angle: Math.PI },
    { id: 'gg', label: '干得漂亮', glyph: '✿', color: '#f9a8d4', angle: -3 * Math.PI / 4 }
  ].map(p => Object.freeze(p)));

  // XSS-safe Smart Chat Tag Tokenizer
  const TAG_RE = /\[\[(p|m|pos|build):([a-zA-Z0-9_@:,.-]{1,64})\]\]/g;
  function tokenizeChat(raw) {
    const text = String(raw || '').slice(0, 280);
    const out = [];
    let last = 0, m;
    TAG_RE.lastIndex = 0;
    while ((m = TAG_RE.exec(text)) !== null) {
      if (m.index > last) out.push({ type: 'text', value: text.slice(last, m.index) });
      const [, kind, arg] = m;
      if (kind === 'p') {
        const pm = /^([a-zA-Z]+)@([0-9])$/.exec(arg);
        if (pm) out.push({ type: 'petal', id: pm[1], rank: Number(pm[2]) });
        else out.push({ type: 'text', value: m[0] });
      } else if (kind === 'pos') {
        const pos = /^([a-z]+):(\d{1,5}),(\d{1,5})$/.exec(arg);
        if (pos) out.push({ type: 'pos', zone: pos[1], x: Number(pos[2]), y: Number(pos[3]) });
        else out.push({ type: 'text', value: m[0] });
      } else if (kind === 'm') {
        out.push({ type: 'mob', id: arg });
      } else if (kind === 'build') {
        out.push({ type: 'build', code: arg });
      }
      last = m.index + m[0].length;
    }
    if (last < text.length) out.push({ type: 'text', value: text.slice(last) });
    return out;
  }

  // Binary 24-byte WebSocket Frame Codec (World/Raid/Arena high-frequency sync)
  function encodeWorldFrame({ slot = 0, x = 0, y = 0, angle = 0, posture = 0, skin = 0, flags = 0, hpPct = 100, manaPct = 100, vx = 0, vy = 0 }) {
    const buf = new ArrayBuffer(24);
    const dv = new DataView(buf);
    dv.setUint8(0, 0x30); // magic v3
    dv.setUint8(1, slot & 0xff);
    dv.setUint16(2, clamp(Math.round(x), 0, 65535), true);
    dv.setUint16(4, clamp(Math.round(y), 0, 65535), true);
    const normAng = ((angle % TAU) + TAU) % TAU;
    dv.setUint16(6, Math.round(normAng / TAU * 65535), true);
    dv.setUint8(8, posture & 0x0f);
    dv.setUint8(9, skin & 0xff);
    dv.setUint8(10, flags & 0xff);
    dv.setUint8(11, clamp(Math.round(hpPct), 0, 100));
    dv.setUint8(12, clamp(Math.round(manaPct), 0, 100));
    dv.setInt16(14, clamp(Math.round(vx), -2000, 2000), true);
    dv.setInt16(16, clamp(Math.round(vy), -2000, 2000), true);
    dv.setUint32(20, 0, true);
    return buf;
  }
  function decodeWorldFrame(buf) {
    let dv;
    if (buf instanceof DataView) dv = buf;
    else if (ArrayBuffer.isView(buf)) dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
    else if (buf && typeof buf.byteLength === 'number') dv = new DataView(buf);
    else return null;
    if (dv.byteLength !== 24 || dv.getUint8(0) !== 0x30) return null;
    return {
      slot: dv.getUint8(1),
      x: dv.getUint16(2, true),
      y: dv.getUint16(4, true),
      angle: dv.getUint16(6, true) / 65535 * TAU,
      posture: dv.getUint8(8),
      skin: dv.getUint8(9),
      flags: dv.getUint8(10),
      hpPct: dv.getUint8(11),
      manaPct: dv.getUint8(12),
      vx: dv.getInt16(14, true),
      vy: dv.getInt16(16, true)
    };
  }

  // O(n) Uniform Spatial Hash Grid (replaces O(n^2) crowd collision loops)
  function createSpatialHash(cellSize = 150) {
    const buckets = new Map();
    const keyOf = (ix, iy) => ix + ',' + iy;
    function clear() { buckets.clear(); }
    function insert(entity) {
      const r = Math.max(0, entity.r || 0);
      const x0 = Math.floor((entity.x - r) / cellSize), x1 = Math.floor((entity.x + r) / cellSize);
      const y0 = Math.floor((entity.y - r) / cellSize), y1 = Math.floor((entity.y + r) / cellSize);
      for (let iy = y0; iy <= y1; iy++) {
        for (let ix = x0; ix <= x1; ix++) {
          const k = keyOf(ix, iy);
          let arr = buckets.get(k);
          if (!arr) { arr = []; buckets.set(k, arr); }
          arr.push(entity);
        }
      }
    }
    function query(x, y, radius) {
      const seen = new Set();
      const out = [];
      const x0 = Math.floor((x - radius) / cellSize), x1 = Math.floor((x + radius) / cellSize);
      const y0 = Math.floor((y - radius) / cellSize), y1 = Math.floor((y + radius) / cellSize);
      for (let iy = y0; iy <= y1; iy++) {
        for (let ix = x0; ix <= x1; ix++) {
          const arr = buckets.get(keyOf(ix, iy));
          if (!arr) continue;
          for (const e of arr) {
            if (!seen.has(e)) { seen.add(e); out.push(e); }
          }
        }
      }
      return out;
    }
    return { clear, insert, query, get bucketCount() { return buckets.size; } };
  }

  // Botanical Skins (8 free aesthetic species), 12 Expressions, 6-Axis Radar
  const skins = Object.freeze([
    { id: 'daisy', name: '晨露雏菊', petalA: '#f6d28b', petalB: '#ffe9b8', core: '#fff5b5', edge: '#7a5a3a', count: 7 },
    { id: 'porcelain', name: '青花瓷莲', petalA: '#e8f1f5', petalB: '#b9d6e8', core: '#fff4cf', edge: '#2b4c6f', count: 8 },
    { id: 'camellia', name: '绯红山茶', petalA: '#f48c98', petalB: '#ffbec5', core: '#ffe69a', edge: '#6d2f3c', count: 6 },
    { id: 'epiphyllum', name: '暗夜昙花', petalA: '#d4c5f9', petalB: '#f3eeff', core: '#c7f9ff', edge: '#3d335c', count: 9 },
    { id: 'sunflower', name: '向日金冕', petalA: '#f5b73b', petalB: '#ffe07a', core: '#7a4b2b', edge: '#5a361f', count: 10 },
    { id: 'frostOrchid', name: '极光冰兰', petalA: '#9ce0ee', petalB: '#dff9ff', core: '#e9d5ff', edge: '#285266', count: 6 },
    { id: 'clockwork', name: '发条金花', petalA: '#cbd5e1', petalB: '#f1e3b8', core: '#7dd3fc', edge: '#334155', count: 8 },
    { id: 'eclipseViolet', name: '星蚀紫罗', petalA: '#a78bfa', petalB: '#f0abfc', core: '#fde68a', edge: '#2e1065', count: 7 }
  ].map(s => Object.freeze(s)));

  const expressions = Object.freeze([
    'idle', 'attack', 'defend', 'dash', 'manaFull', 'hurt',
    'stunned', 'poisoned', 'bloom', 'happy', 'smirk', 'focused'
  ]);
  const radarAxes = Object.freeze(['burst', 'survival', 'control', 'kiting', 'clutch', 'support']);

  // New Arctic biome descriptor (Zone #12)
  const arcticZone = Object.freeze({
    id: 'arctic', name: '凛冬极渊', en: 'ARCTIC', anchor: 'ocean',
    hpMult: 2.0, flavor: '极地双倍厚血、冰面惯性滑行与丰饶材料批量掉落',
    bg: '#4b6d82', accent: '#c9f3ff', wall: '#203b4f'
  });

  g.PetalV3 = Object.freeze({
    version: '3.0.4',
    petals,
    assembleRecipes,
    oracleCost,
    pityChance,
    pityBatch,
    computeSpeedAxes,
    evaluateTopology,
    spells,
    REACTIONS,
    resolveElementalReaction,
    magicClawMultiplier,
    canTriggerMagicScythe,
    raidBosses,
    raidScaledHp,
    qualifiesForRaidLoot,
    spire,
    dewBlessings,
    crisisAffixes,
    crisisScore,
    dailySeed,
    generateWaveBudget,
    applyCrowdControlDR,
    battleFatigueHealing,
    normalizePvPLoadout,
    checkPetalParry,
    makePublicTagSuffix,
    pingWheel,
    tokenizeChat,
    encodeWorldFrame,
    decodeWorldFrame,
    createSpatialHash,
    skins,
    expressions,
    radarAxes,
    arcticZone,
    mulberry32
  });
})(globalThis);
