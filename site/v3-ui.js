/* Petal Realms V3.0 — Unified Botanical UI Controller, Quick-Bar, 5-Hub Modal, Mana Bar & F3 Telemetry */
((g) => {
  'use strict';

  const V3 = g.PetalV3;
  const el = (tag, cls, text) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined) n.textContent = text;
    return n;
  };

  class V3UI {
    constructor() {
      this.activeHub = null;
      this.selectedCrisis = new Set();
      this.telemetryOn = false;
      this.frames = 0;
      this.lastFpsAt = performance.now();
      this.fps = 60;
      this.mana = 100;
      this.maxMana = 100;
      this.toastTimer = 0;
    }

    init() {
      this.injectManaMeter();
      this.mountQuickBar();
      this.mountModal();
      this.mountTelemetry();
      this.mountToast();
      g.PetalV3Social?.mountChat?.();
      g.PetalV3Social?.mountPingWheel?.();
      this.bindShortcuts();
      this.tickLoop();
    }

    injectManaMeter() {
      const card = document.querySelector('#top .player-card');
      if (!card || document.getElementById('manaMeter')) return;
      const m = el('div', 'meter mana-meter');
      m.id = 'manaMeter';
      m.setAttribute('role', 'progressbar');
      m.setAttribute('aria-label', '魔力');
      const fill = el('i');
      fill.id = 'manaFill';
      fill.style.width = '100%';
      m.appendChild(fill);
      const sub = el('div', 'player-sub v3-mana-sub');
      const mpText = el('span', '', '100 / 100 MP');
      mpText.id = 'manaText';
      const buildChip = el('span', '', `V${V3.version} 万花同辉`);
      buildChip.style.color = '#a6d8ff';
      sub.append(mpText, buildChip);
      card.append(m, sub);
    }

    mountQuickBar() {
      if (document.getElementById('v3QuickBar')) return;
      const bar = el('nav');
      bar.id = 'v3QuickBar';
      bar.setAttribute('aria-label', 'V3 玩法与社交入口');
      const items = [
        { id: 'raid', label: '团本', badge: '8' },
        { id: 'challenge', label: '高塔' },
        { id: 'pvp', label: '竞技' },
        { id: 'spells', label: '魔典', badge: '18' },
        { id: 'forge', label: '灵砧' },
        { id: 'social', label: '社交' },
        { id: 'style', label: '外观' },
      ];
      for (const it of items) {
        const b = el('button', '', it.label);
        b.type = 'button';
        b.dataset.v3Hub = it.id;
        b.setAttribute('aria-expanded', 'false');
        if (it.badge) b.appendChild(el('span', 'v3-badge', it.badge));
        b.addEventListener('click', () => this.open(it.id));
        bar.appendChild(b);
      }
      document.body.appendChild(bar);
    }

    centerTab() {
      const tabs=document.getElementById('v3ModalTabs');
      const active=tabs?.querySelector('[aria-selected="true"]');
      if(active&&tabs.clientWidth){
        const box=active.getBoundingClientRect();
        tabs.scrollLeft+=box.left-tabs.getBoundingClientRect().left+(box.width-tabs.clientWidth)/2;
      }
    }

    mountModal() {
      if (document.getElementById('v3ModalBackdrop')) return;
      const bd = el('div');
      bd.id = 'v3ModalBackdrop';
      g.addEventListener('resize',()=>{if(!bd.hidden)this.centerTab()});
      bd.hidden = true;
      bd.addEventListener('click', (e) => { if (e.target === bd) this.close(); });

      const modal = el('div');
      modal.id = 'v3Modal';
      modal.setAttribute('role', 'dialog');
      modal.setAttribute('aria-modal', 'true');

      const head = el('div', 'v3-modal-head');
      const hWrap = el('div');
      const eyebrow = el('small', '', `PETAL REALMS V${V3.version} · 万花同辉`);
      const h2 = el('h2', '', '远征中枢');
      h2.id = 'v3ModalTitle';
      hWrap.append(eyebrow, h2);
      const closeBtn = el('button', 'v3-close', '×');
      closeBtn.type = 'button';
      closeBtn.setAttribute('aria-label', '关闭');
      closeBtn.addEventListener('click', () => this.close());
      head.append(hWrap, closeBtn);

      const tabs = el('div', 'v3-tabs');
      tabs.id = 'v3ModalTabs';
      for (const [id, label] of [['raid', '百万血团本'], ['challenge', '试炼塔与赛季'], ['pvp', '公平竞技场'], ['spells', '魔典与反应'], ['forge', '灵砧与神谕'], ['social', '好友与花社'], ['style', '外观与雷达']]) {
        const t = el('button', '', label);
        t.type = 'button';
        t.dataset.hub = id;
        t.addEventListener('click', () => this.open(id));
        tabs.appendChild(t);
      }

      const body = el('div', 'v3-modal-body');
      body.id = 'v3ModalBody';
      modal.append(head, tabs, body);
      bd.appendChild(modal);
      document.body.appendChild(bd);
    }

    mountTelemetry() {
      if (document.getElementById('v3Telemetry')) return;
      const t = el('div');
      t.id = 'v3Telemetry';
      t.hidden = true;
      document.body.appendChild(t);
    }

    mountToast() {
      if (document.getElementById('v3Toast')) return;
      const t = el('div');
      t.id = 'v3Toast';
      t.hidden = true;
      document.body.appendChild(t);
    }

    toast(msg) {
      const t = document.getElementById('v3Toast');
      if (!t) return;
      t.textContent = msg;
      t.hidden = false;
      clearTimeout(this.toastTimer);
      this.toastTimer = setTimeout(() => { t.hidden = true; }, 2800);
    }

    bindShortcuts() {
      window.addEventListener('keydown', (e) => {
        const tag = (document.activeElement?.tagName || '').toLowerCase();
        const typing = tag === 'input' || tag === 'textarea' || document.activeElement?.isContentEditable;
        if (e.key === 'F3') {
          e.preventDefault();
          this.telemetryOn = !this.telemetryOn;
          const t = document.getElementById('v3Telemetry');
          if (t) t.hidden = !this.telemetryOn;
          return;
        }
        if (typing || e.isComposing || g.PetalV3Arena?.active || document.querySelector('#welcomeDialog[open],#panelLayer:not(.hidden)') || document.getElementById('gate')?.offsetParent) return;
        const k = e.key.toLowerCase();
        if (k === 'escape' && !document.getElementById('v3ModalBackdrop')?.hidden) {
          this.close();
        } else if (k === 'o' && !g.PetalV3Arena?.active) {
          this.open('social');
        } else if (k === 'n' && !g.PetalV3Arena?.active) {
          this.open('forge');
        } else if (k === 'enter' && !g.PetalV3Arena?.active && document.getElementById('v3ModalBackdrop')?.hidden) {
          g.PetalV3Social?.toggleChatInput?.();
        } else if (e.key === 'Alt') {
          e.preventDefault();
          g.PetalV3Social?.showPingWheel?.(innerWidth / 2, innerHeight / 2);
        }
      });
    }

    open(hub) {
      this.activeHub = hub;
      const bd = document.getElementById('v3ModalBackdrop');
      if (bd) bd.hidden = false;
      document.querySelectorAll('#v3QuickBar [data-v3-hub]').forEach(b => b.setAttribute('aria-expanded', String(b.dataset.v3Hub === hub)));
      document.querySelectorAll('#v3ModalTabs [data-hub]').forEach(b => b.setAttribute('aria-selected', String(b.dataset.hub === hub)));
      const titles = {
        raid: '百万血世界团本 · RAIDS',
        challenge: '百层试炼塔与赛季挑战 · SPIRE',
        pvp: '公平花瓣竞技场 · ARENA',
        spells: '奥术魔典与元素反应 · SPELLS',
        forge: '灵砧与潮鸣盾',
        social: '花灵好友与花社 · SOCIAL',
        style: '植物外观与六维雷达 · STUDIO',
      };
      const titleEl = document.getElementById('v3ModalTitle');
      if (titleEl) titleEl.textContent = titles[hub] || '远征中枢';
      this.centerTab();
      this.renderHub(hub);
    }

    close() {
      const bd = document.getElementById('v3ModalBackdrop');
      if (bd) bd.hidden = true;
      document.querySelectorAll('#v3QuickBar [data-v3-hub]').forEach(b => b.setAttribute('aria-expanded', 'false'));
      this.activeHub = null;
    }

    renderHub(hub) {
      const body = document.getElementById('v3ModalBody');
      if (!body) return;
      body.textContent = '';
      body.scrollTop = 0;

      if (hub === 'raid') this.renderRaidHub(body);
      else if (hub === 'challenge') this.renderChallengeHub(body);
      else if (hub === 'pvp') this.renderPvPHub(body);
      else if (hub === 'spells') this.renderSpellsHub(body);
      else if (hub === 'forge') this.renderForgeHub(body);
      else if (hub === 'social') this.renderSocialHub(body);
      else if (hub === 'style') this.renderStyleHub(body);
    }

    renderRaidHub(body) {
      const intro = el('div', 'v3-card');
      const row = el('div', 'v3-row');
      const roomInput = el('input', 'v3-input');
      roomInput.setAttribute('aria-label','讨伐分线码，留空使用公共线');
      roomInput.value = ''; roomInput.placeholder='留空自动加入公开讨伐';
      roomInput.style.width = '180px';
      const note = el('p', '', '登录后选择同一只巨兽即可相遇。补位保留首领剩余比例，贡献按各阶段累加。达到 1% 后，胜利可登记战果。断线保留席位 90 秒，漏领可查战果匣。演练不发奖励。');
      row.append(el('span', 'v3-chip danger', '基础 100–1000 万'), el('span', 'v3-chip ok', '20Hz 权威校验'), roomInput);
      const gear=el('label','v3-row');
      const shield=el('input');
      shield.type='checkbox';
      gear.append(shield,el('span','','携带潮鸣盾 · 联机需已铸成，演练可借用。本场装备以入场时为准。'));
      intro.append(note,row,gear);
      body.appendChild(intro);

      const grid = el('div', 'v3-grid');
      for (const boss of V3.raidBosses) {
        const card = el('div', 'v3-card');
        card.dataset.boss=boss.id;
        const h = el('h3', '', boss.name);
        h.appendChild(el('span', 'v3-chip danger', `${(boss.baseHp / 1e6).toFixed(1)}M HP`));
        card.append(h, el('p', '', boss.title));
        const partsRow = el('div', 'v3-row');
        for (const pt of boss.parts) partsRow.appendChild(el('span', 'v3-chip', pt));
        const btns = el('div', 'v3-row');
        const soloBtn = el('button', 'v3-btn', '演练讨伐');
        soloBtn.type = 'button';
        soloBtn.addEventListener('click', () => { this.close(); g.PetalV3Arena.startRaid(boss.id, { online: false,tideShield:shield.checked }); });
        const coopBtn = el('button', 'v3-btn ghost', '联机集结');
        coopBtn.type = 'button';
        coopBtn.addEventListener('click', () => {
          if(roomInput.value.trim()&&!/^[a-zA-Z0-9_-]{3,40}$/.test(roomInput.value.trim()))return this.toast('房间码需 3–40 位英文、数字、横线或下划线');
          this.close();
          g.PetalV3Arena.startRaid(boss.id, { online: true,tideShield:shield.checked, roomCode: roomInput.value.trim() || 'public1' });
        });
        const ledger = el('button', 'v3-btn ghost', '战果匣');
        ledger.type = 'button';
        const panel = el('section', 'v3-ledger');
        panel.hidden = true;
        panel.setAttribute('aria-live','polite');
        ledger.setAttribute('aria-expanded','false');
        ledger.onclick = () => {
          panel.hidden = !panel.hidden;
          ledger.setAttribute('aria-expanded',String(!panel.hidden));
          if(!panel.hidden)this.loadRaidLedger(panel,boss,roomInput.value.trim()||'public1');
        };
        btns.append(soloBtn, coopBtn, ledger);
        card.append(partsRow, btns, panel);
        grid.appendChild(card);
      }
      body.appendChild(grid);
    }

    async loadRaidLedger(panel,boss,roomCode,message='') {
      const marker=el('p','','正在核对战果…');
      panel.replaceChildren(marker);
      try {
        const params=new URLSearchParams({bossId:boss.id,roomCode});
        const {totals,recent,pending}=await g.PetalV3Social.api('raids/inbox?'+params);
        if(!panel.contains(marker))return;
        panel.replaceChildren(el('strong','','全首领累计登记'),
          el('p','',`精华 ${totals.essence} · 神谕碎片 ${totals.oracleShards}`),
          el('p','','独立战果记录，未计入探索背包。'));
        if(message)panel.append(el('p','',message));
        panel.append(el('strong','',roomCode==='public1'?'公共线补领':'分线补领 · '+roomCode));
        if(pending===null)panel.append(el('p','','暂时无法查询待领战果，请稍后重试。'));
        else if(!pending.length)panel.append(el('p','','这条分线暂无待领战果。'));
        else {
          const take=el('button','v3-btn',`补领本批 ${pending.length} 场`);
          take.type='button';
          take.onclick=async()=>{
            take.disabled=true;
            let done=0;
            for(const receipt of pending){
              try{
                await g.PetalV3Social.api('raids/claim',{method:'POST',body:receipt});
                done++;
              }catch{break}
            }
            if(panel.contains(take))this.loadRaidLedger(panel,boss,roomCode,
              done===pending.length?`已核对 ${done} 场战果`:`已确认 ${done} 场，未确认的战果可稍后重试`);
          };
          panel.append(take);
        }
        if(recent.length)panel.append(el('strong','','本首领最近登记 · 全分线'));
        for(const row of recent){
          const date=new Date(row.claimedAt*1000).toLocaleDateString('zh-CN');
          panel.append(el('p','',`${date} · 贡献 ${(row.share*100).toFixed(2)}% · 精华 +${row.rewards.essence}`));
        }
      }catch(err){
        if(panel.contains(marker))marker.textContent=err.message;
      }
    }

    renderChallengeHub(body) {
      const top = el('div', 'v3-grid-2');
      const spireCard = el('div', 'v3-card');
      spireCard.append(
        el('h3', '', '万花试炼塔（1–100 层）'),
        el('p', '', '每 3 层选一次赐福，每 5 层击败守卫后，登录角色可在本机续爬。续爬重置积分和赐福，游客与跳层练习不保存。'),
      );
      const sBtns = el('div', 'v3-row');
      const startBtn = el('button', 'v3-btn', '从第 1 层启程');
      startBtn.type = 'button';
      startBtn.addEventListener('click', () => { this.close(); g.PetalV3Arena.startSpire(1, [...this.selectedCrisis]); });
      const skipBtn = el('button', 'v3-btn ghost', '练习第 10 层');
      skipBtn.type = 'button';
      skipBtn.addEventListener('click', () => { this.close(); g.PetalV3Arena.startSpire(10, [...this.selectedCrisis], true); });
      sBtns.append(startBtn, skipBtn);
      const n=g.PetalV3Arena.checkpoint();
      if(n>1){
        const resume=el('button','v3-btn','本机续爬 · 第 '+n+' 层');
        resume.onclick=()=>{this.close();g.PetalV3Arena.startSpire(n,[...this.selectedCrisis])};
        sBtns.appendChild(resume);
      }
      spireCard.appendChild(sBtns);

      const scoreCard = el('div', 'v3-card');
      const scoreChip = el('span', 'v3-chip mana', `当前危机等级 ${V3.crisisScore([...this.selectedCrisis])}`);
      scoreChip.id = 'v3CrisisScore';
      const sh = el('h3', '', '每日种子与危机词缀');
      sh.appendChild(scoreChip);
      scoreCard.append(sh, el('p', '', `今日种子：${V3.dailySeed()}（全服同步词缀与地图）。勾选下方词缀叠加挑战积分。`));
      const lbBtn = el('button', 'v3-btn ghost', '查看全服榜首（未校验回放）');
      lbBtn.type = 'button';
      lbBtn.addEventListener('click', async () => {
        try {
          const data = await g.PetalV3Social.api('leaderboards?modeId=spire&seasonId=s3&scope=global');
          this.toast(data.rows.length ? `榜首：${data.rows[0].nickname} (${data.rows[0].score}分)` : '本赛季榜单待你率先登顶！');
        } catch (err) { this.toast(err.message); }
      });
      scoreCard.appendChild(lbBtn);
      top.append(spireCard, scoreCard);
      body.appendChild(top);

      const grid = el('div', 'v3-grid');
      for (const af of V3.crisisAffixes) {
        const card = el('div', 'v3-card');
        const h = el('h3', '', af.name);
        h.appendChild(el('span', 'v3-chip danger', `+${af.level} 级`));
        const btn = el('button', this.selectedCrisis.has(af.id) ? 'v3-btn' : 'v3-btn ghost', this.selectedCrisis.has(af.id) ? '已启用' : '启用词缀');
        btn.type = 'button';
        btn.addEventListener('click', () => {
          if (this.selectedCrisis.has(af.id)) this.selectedCrisis.delete(af.id);
          else this.selectedCrisis.add(af.id);
          this.renderHub('challenge');
        });
        card.append(h, el('p', '', af.desc), btn);
        grid.appendChild(card);
      }
      body.appendChild(grid);
    }

    renderPvPHub(body) {
      const modes = [
        { id: 'rift', name: '裂境大逃杀 · Rift Royale', desc: '全员零配装起步、毒圈收缩、战争迷雾视野裁剪、匿名代号防针对狙击。', tag: '迷雾逃杀' },
        { id: 'duel', name: '公平决斗 · Balanced Duel', desc: '统一归一化传说阶位（R4），启用 150ms 弹反拼刀、控制递减（第4次免疫）与 90s 疲劳衰减。', tag: '1v1 / 2v2' },
        { id: 'control', name: '花坛争夺 · Bloom Control', desc: '3v3 占领北/中/南三座花坛持续攒分，兼顾输出、护盾与牵制配合。', tag: '团队据点' },
      ];
      const grid = el('div', 'v3-grid');
      for (const m of modes) {
        const c = el('div', 'v3-card');
        const h = el('h3', '', m.name);
        h.appendChild(el('span', 'v3-chip mana', m.tag));
        const b = el('button', 'v3-btn', '本地陪练 · 进入竞技');
        b.type = 'button';
        b.addEventListener('click', () => { this.close(); g.PetalV3Arena.startPvP(m.id); });
        c.append(h, el('p', '', m.desc), b);
        grid.appendChild(c);
      }
      body.appendChild(grid);

      const rules = el('div', 'v3-card');
      rules.append(
        el('h3', '', '公平与反外挂守则'),
        el('p', '', '• 战争迷雾裁剪：裂境中超出视野且未显形的敌人绝不下发坐标。• 控制递减：8 秒内连续控制 100% → 50% → 25% → 免疫。• 90 秒战斗疲劳：逐步衰减治疗防止无限拖平。• 弹反窗口：外扩前 150ms 触发「铛！」清脆火花弹反。'),
      );
      body.appendChild(rules);
    }

    renderSpellsHub(body) {
      const reactCard = el('div', 'v3-card');
      reactCard.append(el('h3', '', '元素连锁反应矩阵'));
      const rr = el('div', 'v3-row');
      for (const txt of ['潮湿+雷击 → 感电扩散 ×1.45', '冰寒+重击 → 碎冰破甲 ×1.85', '剧毒+绽放 → 菌丝绽放 ×1.55', '灼烧+狂风 → 燎原烈风 ×1.60', '奥术+雷击 → 星雷过载 ×1.70']) {
        rr.appendChild(el('span', 'v3-chip mana', txt));
      }
      reactCard.appendChild(rr);
      body.appendChild(reactCard);

      const grid = el('div', 'v3-grid');
      for (const sp of V3.spells) {
        const c = el('div', 'v3-card');
        const h = el('h3', '', sp.name);
        h.appendChild(el('span', sp.ultimate ? 'v3-chip danger' : 'v3-chip mana', sp.ultimate ? `奥义 · ${sp.mana}MP` : `${sp.mana}MP · ${sp.cd}s`));
        const runes = el('div', 'v3-row');
        for (const r of sp.runes) runes.appendChild(el('span', 'v3-chip', r));
        c.append(h, el('p', '', sp.desc), runes);
        grid.appendChild(c);
      }
      body.appendChild(grid);
    }

    renderTideWorkshop(body) {
      const card=el('section','v3-card v3-tide');
      const account=el('div','v3-tide-account');
      account.setAttribute('aria-live','polite');
      const row=el('div','v3-row');
      const button=(label,fn,cls='ghost')=>{
        const b=el('button','v3-btn '+cls,label);
        b.type='button';b.onclick=fn;return b;
      };
      const trial=button('免费试盾',()=>{
        this.close();
        g.PetalV3Arena.startRaid('raid.tidalCrab',{tideShield:true});
      });
      const lookup=button('查看材料',()=>read(),'');
      const read=async(message='')=>{
        const waiting=el('p','','核对讨伐记录…');
        account.replaceChildren(waiting);
        lookup.disabled=true;
        try{
          const data=await g.PetalV3Social.api('raids/materials');
          if(!account.contains(waiting))return;
          const {available:m,revision,orders,recipe,prices}=data;
          const has=m.tideShield===1;
          const action=has?'anneal':'forge';
          const [e,s,t]=prices[action];
          const sufficient=has||(m.essence>=-e&&m.oracleShards>=-s&&m.crabTrophies>=-t);
          const cost=has?'退火销毁潮鸣盾，返还 '+e+' 精华。碎片与巨蟹印记不返还。':
            '铸成一面潮鸣盾，消耗 '+(-e)+' 精华、'+(-s)+' 神谕碎片和 '+(-t)+' 枚巨蟹印记。';
          account.replaceChildren(el('strong','',has?'已持有 · 讨伐时可勾选携带':'未铸成 · 每人限持一面'),
            el('p','',`可用精华 ${m.essence} · 神谕碎片 ${m.oracleShards} · 巨蟹印记 ${m.crabTrophies}`),
            el('p','',cost));
          if(message)account.prepend(el('p','v3-reply',message));
          const controls=el('div','v3-row');
          const start=button(has?'退火拆解':'铸造潮鸣盾',()=>{
            const orderId=crypto.randomUUID();
            const cancel=button('取消',()=>{controls.replaceChildren(start);start.focus()});
            const submit=button(has?'确认拆解':'确认铸造',async()=>{
              cancel.disabled=submit.disabled=lookup.disabled=true;
              const order={action,recipe,orderId,expectedRevision:revision};
              try{
                const posted=await g.PetalV3Social.api('raids/orders',{method:'POST',
                  headers:{'X-Petal-Account':data.accountId},body:order});
                if(!posted.ok||posted.orderId!==orderId)throw Error('未获得制作凭证');
                await read(has?'退火完成，已返还精华。':'潮鸣盾已入库，可在讨伐页携带。');
              }catch(error){
                await read('请核对最近记录后再操作。'+error.message);
              }
            },has?'danger':'');
            controls.replaceChildren(el('strong','',cost),submit,cancel);cancel.focus();
          },has?'ghost':'');
          start.disabled=!sufficient;
          controls.append(start);
          if(!sufficient)controls.append(button('前往巨蟹讨伐',()=>{
            this.open('raid');
            document.querySelector('[data-boss="raid.tidalCrab"]')?.scrollIntoView({block:'center'});
          }));
          if(has)controls.append(button('前往携带',()=>this.open('raid'),''));
          account.append(controls);
          if(orders.length){
            const list=el('details');
            list.append(el('summary','',`最近制作记录 · 账本第 ${revision} 版`));
            for(const entry of orders){
              const what=entry.action==='forge'?'铸造':'退火';
              list.append(el('p','',`第 ${entry.revision} 版 · ${what} · 精华 ${entry.essence} · 碎片 ${entry.oracleShards} · 印记 ${entry.crabTrophies} · 凭证 ${entry.id.slice(-8)}`));
            }
            account.append(list);
          }
        }catch(error){
          account.replaceChildren(el('p','',message+' '+error.message));
        }finally{lookup.disabled=false;}
      };
      row.append(trial,lookup);
      card.append(el('h3','','潮鸣盾 · 黑潮锻造台'),
        el('p','','联机击败巨蟹皇，登记个人战果可得印记。铸盾只用联机材料，保留探索背包里的花瓣。'),
        el('p','','收拢格挡时基础伤害从 16 降为 8，最多蓄三层。距首领 210 以内外扩，每层释放 9000 基础伤害。'),
        row,account);
      body.append(card);
    }

    renderForgeHub(body) {
      this.renderTideWorkshop(body);
      // Oracle Deterministic Exchange calculator
      const oracle = el('div', 'v3-card');
      const row = el('div', 'v3-row');
      const sel = el('select', 'v3-select');
      ['普通→优秀', '优秀→稀有', '稀有→史诗', '史诗→传说', '传说→神话', '神话→究极', '究极→超凡', '超凡→独一', '独一→永恒'].forEach((lbl, idx) => {
        const opt = el('option', '', lbl);
        opt.value = String(idx);
        sel.appendChild(opt);
      });
      const out = el('span', 'v3-chip ok', `神谕定额：${V3.oracleCost(0)} 枚（零方差必成）`);
      sel.addEventListener('change', () => { out.textContent = `神谕定额：${V3.oracleCost(Number(sel.value))} 枚（零方差必成）`; });
      row.append(sel, out);
      oracle.append(el('h3', '', '神谕确定性兑换 & 合成保底公示'), el('p', '', '下方十张配方供查阅。这里显示常规净耗向上取整的定额。请到合成页选中材料兑换，连败加成开启后按当前败次重算。'), row);
      body.appendChild(oracle);

      const grid = el('div', 'v3-grid');
      for (const rec of V3.assembleRecipes) {
        const c = el('div', 'v3-card');
        const h = el('h3', '', `${rec.glyph} ${rec.name}`);
        h.appendChild(el('span', 'v3-chip', '仅查阅'));
        const req = rec.inputs.map(([k, n]) => `${k}×${n}`).join(' + ');
        c.append(h, el('p', '', rec.desc), el('div', 'v3-chip', `配方：${req}`));
        grid.appendChild(c);
      }
      body.appendChild(grid);
    }

    async renderSocialHub(body) {
      const S = g.PetalV3Social;
      const loading = el('div', 'v3-card', '正在同步云端好友与花社状态…');
      body.appendChild(loading);
      await S.refreshAll();
      body.textContent = '';

      const selfCard = el('div', 'v3-card');
      if (!S.online) {
        selfCard.append(
          el('h3', '', '当前为本地访客模式'),
          el('p', '', '登录邮箱云账号后，可生成唯一公开标签（如 花灵#A2B3，永不泄露邮箱），实时查看好友所在地图与分线、一键同行、建立花社与跨线私聊。'),
        );
        body.appendChild(selfCard);
        return;
      }

      const tagChip = el('span', 'v3-chip ok', S.profile.publicTag);
      const sh = el('h3', '', `${S.profile.nickname}`);
      sh.appendChild(tagChip);
      const sRow = el('div', 'v3-row');
      const copyBtn = el('button', 'v3-btn ghost', '复制标签');
      copyBtn.type = 'button';
      copyBtn.addEventListener('click', () => { navigator.clipboard?.writeText(S.profile.publicTag).catch(() => {}); this.toast('已复制标签：' + S.profile.publicTag); });
      const polSel = el('select', 'v3-select');
      for (const [val, lbl] of [['friends', '好友可见位置'], ['squad', '仅小队可见'], ['hidden', '隐身模式']]) {
        const o = el('option', '', lbl); o.value = val; o.selected = S.profile.presencePolicy === val; polSel.appendChild(o);
      }
      polSel.addEventListener('change', async () => {
        await S.api('profile', { method: 'PUT', body: { presencePolicy: polSel.value } });
        this.toast('位置隐私已更新');
      });
      sRow.append(copyBtn, polSel);
      selfCard.append(sh, sRow);
      body.appendChild(selfCard);

      // Add friend form
      const addCard = el('div', 'v3-card');
      const aRow = el('div', 'v3-row');
      const tagIn = el('input', 'v3-input'); tagIn.placeholder = '输入好友标签（如 花灵#A2B3）';
      const addBtn = el('button', 'v3-btn', '发送请求');
      addBtn.type = 'button';
      addBtn.addEventListener('click', async () => {
        try { await S.api('friends/request', { method: 'POST', body: { publicTag: tagIn.value.trim() } }); this.toast('好友请求已发送'); tagIn.value = ''; }
        catch (err) { this.toast(err.message); }
      });
      aRow.append(tagIn, addBtn);
      addCard.append(el('h3', '', '添加好友'), aRow);
      body.appendChild(addCard);

      // Incoming requests
      if (S.incoming.length) {
        const incCard = el('div', 'v3-card');
        incCard.append(el('h3', '', `待处理请求 (${S.incoming.length})`));
        for (const r of S.incoming) {
          const rr = el('div', 'v3-row');
          rr.append(el('span', '', `${r.nickname} (${r.public_tag})`));
          const acc = el('button', 'v3-btn', '同意');
          acc.addEventListener('click', async () => { await S.api('friends/respond', { method: 'POST', body: { requestId: r.id, accept: true } }); this.renderHub('social'); });
          const dec = el('button', 'v3-btn ghost', '拒绝');
          dec.addEventListener('click', async () => { await S.api('friends/respond', { method: 'POST', body: { requestId: r.id, accept: false } }); this.renderHub('social'); });
          rr.append(acc, dec); incCard.appendChild(rr);
        }
        body.appendChild(incCard);
      }

      // Friends list with live locations
      const fCard = el('div', 'v3-card');
      fCard.append(el('h3', '', `我的好友 (${S.friends.length})`));
      if (!S.friends.length) fCard.append(el('p', '', '还没有好友，复制上方标签邀请花伴一起打百万血团本吧！'));
      for (const f of S.friends) {
        const fr = el('div', 'v3-row');
        const loc = f.lastZone ? `${f.lastZone} · ${f.lastShard}线 (${f.lastActivity})` : '已隐藏位置';
        fr.append(el('span', f.online ? 'v3-chip ok' : 'v3-chip', f.online ? '在线' : '离线'), el('strong', '', f.alias || f.nickname), el('span', 'v3-chip', f.publicTag), el('span', '', loc));
        fCard.appendChild(fr);
      }
      body.appendChild(fCard);

      // Guilds card
      const gCard = el('div', 'v3-card');
      if (S.guild) {
        gCard.append(el('h3', '', `[${S.guild.tag}] ${S.guild.name}`), el('p', '', S.guild.motd));
        gCard.append(el('span', 'v3-chip mana', `成员 ${S.guild.members.length} 人`));
      } else {
        const gRow = el('div', 'v3-row');
        const gTag = el('input', 'v3-input'); gTag.placeholder = '缩写 (ROSE)'; gTag.style.width = '110px';
        const gName = el('input', 'v3-input'); gName.placeholder = '花社名称';
        const gBtn = el('button', 'v3-btn', '创建花社');
        gBtn.addEventListener('click', async () => {
          try { await S.api('guilds', { method: 'POST', body: { action: 'create', tag: gTag.value, name: gName.value } }); this.renderHub('social'); }
          catch (err) { this.toast(err.message); }
        });
        gRow.append(gTag, gName, gBtn);
        gCard.append(el('h3', '', '创建或加入花社'), gRow);
      }
      body.appendChild(gCard);
    }

    renderStyleHub(body) {
      const top = el('div', 'v3-grid-2');
      const prevCard = el('div', 'v3-card');
      prevCard.append(el('h3', '', '植物外观实时预览'));
      const pv = document.createElement('canvas');
      pv.width = 280; pv.height = 170;
      pv.style.cssText = 'width:100%;max-width:280px;border-radius:8px;background:#102522;align-self:center;';
      prevCard.appendChild(pv);
      const drawPreview = () => {
        const ctx = pv.getContext('2d');
        ctx.clearRect(0, 0, pv.width, pv.height);
        g.PetalV3Models?.drawFlowerAvatar?.(ctx, 140, 88, 38, {
          skinId: g.PetalV3Arena.skinId, expression: g.PetalV3Arena.expression,
          time: performance.now() / 1000, manaRatio: 0.9, aura: true,
        });
      };
      drawPreview();

      const radarCard = el('div', 'v3-card');
      radarCard.append(el('h3', '', '构筑六维战力雷达'));
      const rc = document.createElement('canvas');
      rc.width = 300; rc.height = 200;
      rc.style.cssText = 'width:100%;max-width:300px;align-self:center;';
      g.PetalV3Models?.drawRadar?.(rc, { dps: 78, ehp: 64, mobility: 72, sustain: 68, control: 61, coop: 84 });
      radarCard.appendChild(rc);
      top.append(prevCard, radarCard);
      body.appendChild(top);

      // 8 Skins picker
      const skinCard = el('div', 'v3-card');
      skinCard.append(el('h3', '', '8 套植物主题外观'));
      const sr = el('div', 'v3-row');
      for (const s of V3.skins) {
        const b = el('button', g.PetalV3Arena.skinId === s.id ? 'v3-btn' : 'v3-btn ghost', s.name);
        b.addEventListener('click', () => { g.PetalV3Arena.skinId = s.id; this.renderHub('style'); });
        sr.appendChild(b);
      }
      skinCard.appendChild(sr);
      body.appendChild(skinCard);

      // 12 Expressions picker
      const expCard = el('div', 'v3-card');
      expCard.append(el('h3', '', '12 种动态表情'));
      const er = el('div', 'v3-row');
      for (const ex of V3.expressions) {
        const b = el('button', g.PetalV3Arena.expression === ex ? 'v3-btn' : 'v3-btn ghost', ex);
        b.addEventListener('click', () => { g.PetalV3Arena.expression = ex; this.renderHub('style'); });
        er.appendChild(b);
      }
      expCard.appendChild(er);
      body.appendChild(expCard);
    }

    tickLoop = () => {
      this.frames++;
      const now = performance.now();
      if (now - this.lastFpsAt >= 500) {
        this.fps = Math.round(this.frames * 1000 / (now - this.lastFpsAt));
        this.frames = 0;
        this.lastFpsAt = now;
        const gate = document.getElementById('gate');
        const welcome = document.getElementById('welcomeDialog');
        const gateVisible = !!(gate && gate.offsetParent !== null);
        const welcomeOpen = !!(welcome && welcome.hasAttribute('open'));
        document.body.classList.toggle('v3-hud-hidden', gateVisible || welcomeOpen);
        const t = document.getElementById('v3Telemetry');
        if (t && this.telemetryOn) {
          t.textContent = `FPS ${this.fps} | FX ${g.PetalV3Fx?.active || 0}/2048 | MODE ${g.PetalV3Arena?.active ? g.PetalV3Arena.mode : 'world'} | V${V3.version}`;
        }
      }
      requestAnimationFrame(this.tickLoop);
    };
  }

  g.PetalV3UI = new V3UI();
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => g.PetalV3UI.init());
  else g.PetalV3UI.init();
})(globalThis);
