/* Petal Realms V3.0 — Playable Interactive Arena Engine:
 *   1) Million-HP Raid Bosses (1M–10M HP, parts, stagger bar, telegraphs, AI allies or Online DO sync)
 *   2) 100-Floor Verdant Spire (3-choice Dew Blessings, checkpoints, elite bosses)
 *   3) Wave Energy Endless Siege / Daily Crisis Cup (12 Affixes)
 *   4) Fair PvP Arena (Rift Royale shrinking ring, Balanced Duel w/ Parry/CC-DR/Fatigue, Bloom Control)
 */
((g) => {
  'use strict';

  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  class V3Arena {
    constructor() {
      this.active = false;
      this.mode = 'raid';
      this.raf = 0;
      this.lastTs = 0;
      this.time = 0;
      this.ws = null;
      this.state = null;
      this.keys = new Set();
      this.pointer = { x: 0, y: 0, down: false, right: false };
      this.skinId = 'daisy';
      this.expression = 'idle';
      this.selectedSpells = ['storm', 'permafrost', 'barrier', 'heal'];
      this.selectedUlt = 'nirvana';
    }

    ensureDOM() {
      if (document.getElementById('v3ArenaOverlay')) return;
      const overlay = document.createElement('div');
      overlay.id = 'v3ArenaOverlay';
      overlay.hidden = true;

      const canvas = document.createElement('canvas');
      canvas.id = 'v3ArenaCanvas';
      overlay.appendChild(canvas);

      const hud = document.createElement('div');
      hud.id = 'v3RaidHud';
      hud.hidden = true;
      overlay.appendChild(hud);

      const actions = document.createElement('div');
      actions.className = 'v3-arena-actions';
      const leave = document.createElement('button');
      leave.type = 'button';
      leave.className = 'v3-btn ghost';
      leave.textContent = '退出返回';
      leave.addEventListener('click', () => this.stop());
      actions.appendChild(leave);
      overlay.appendChild(actions);

      const bottom = document.createElement('div');
      bottom.className = 'v3-arena-bottom';
      bottom.id = 'v3ArenaBottom';
      overlay.appendChild(bottom);

      document.body.appendChild(overlay);

      window.addEventListener('keydown', (e) => {
        if (!this.active || e.isComposing) return;
        const tag = (document.activeElement?.tagName || '').toLowerCase();
        if (tag === 'input' || tag === 'textarea' || document.activeElement?.isContentEditable) return;
        const k = e.key.toLowerCase();
        if([' ','arrowup','arrowdown','arrowleft','arrowright'].includes(k))e.preventDefault();
        this.keys.add(k);
        if (k === 'escape') this.stop();
        if (k === 'q') this.castSpell(0);
        if (k === 'e') this.castSpell(1);
        if (k === 'r') this.castSpell(2);
        if (k === 'f') this.castSpell(3);
        if (k === 'u') this.castSpell(4);
      });
      window.addEventListener('keyup', (e) => this.keys.delete(e.key.toLowerCase()));
      canvas.style.touchAction='none';
      const touch = e => {
        if(e.pointerType!=='touch'||!this.active)return;
        const dx=e.clientX-(this.state.online?innerWidth/2:this.state.player.x),dy=e.clientY-(this.state.online?innerHeight/2:this.state.player.y);
        const len=Math.max(36,Math.hypot(dx,dy));
        this.touchMove={x:dx/len,y:dy/len};
      };
      canvas.addEventListener('pointerdown',touch);
      canvas.addEventListener('pointermove',touch);
      for(const event of ['pointercancel','pointerup','blur'])window.addEventListener(event,()=>{
        this.touchMove=null; this.pointer.down=false;this.pointer.right=false;
        if(event==='blur')this.keys.clear();
      });
      canvas.addEventListener('pointermove', (e) => {
        this.pointer.x = e.clientX;
        this.pointer.y = e.clientY;
      });
      canvas.addEventListener('pointerdown', (e) => {
        if (e.button === 2) this.pointer.right = true;
        else this.pointer.down = true;
        if (this.state) this.state.player.extendStart = performance.now();
      });
      window.addEventListener('pointerup', (e) => {
        if (e.button === 2) this.pointer.right = false;
        else this.pointer.down = false;
      });
      canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    }

    buildSpellBar() {
      const bar = document.getElementById('v3ArenaBottom');
      if (!bar) return;
      bar.textContent = '';
      const V3 = g.PetalV3;
      const list = [...this.selectedSpells, this.selectedUlt];
      const hotkeys = ['Q', 'E', 'R', 'F', 'U'];
      list.forEach((id, idx) => {
        const sp = V3.spells.find(s => s.id === id) || V3.spells[idx];
        if (!sp) return;
        const b = document.createElement('button');
        b.type = 'button';
        b.className = sp.ultimate ? 'v3-btn' : 'v3-btn ghost';
        b.dataset.spellIdx = String(idx);
        b.textContent = `[${hotkeys[idx]}] ${sp.name}`;
        b.title = `${sp.desc}（魔力 ${sp.mana} / 冷却 ${sp.cd}s）`;
        b.addEventListener('click', () => this.castSpell(idx));
        bar.appendChild(b);
      });
      const hint = document.createElement('span');
      hint.className = 'v3-chip mana';
      hint.id = 'v3ArenaTip';
      hint.textContent = 'WASD 移动 · 按住左键外扩攻击 · 右键/Shift 收拢格挡';
      bar.appendChild(hint);
    }

    startRaid(bossId, { online = false,tideShield=false, roomCode = 'public1' } = {}) {
      this.ensureDOM();
      const V3 = g.PetalV3;
      const spec = V3.raidBosses.find(b => b.id === bossId) || V3.raidBosses[0];
      const allyCount = online ? 0 : 3;
      const scaledHp = V3.raidScaledHp(spec.baseHp, online ? 1 : 4);
      const partHp = Math.round(scaledHp * 0.22);
      const w = innerWidth, h = innerHeight;

      this.mode = 'raid';
      this.state = {
        boss: {
          id: spec.id, name: spec.name, title: spec.title, color: spec.color,
          x: w * 0.5, y: h * 0.42, r: 58,
          hp: scaledHp, maxHp: scaledHp,
          stagger: 0, staggerMax: spec.staggerMax, staggeredUntil: 0,
          phaseIndex: 0, phases: [...spec.phases],
          parts: spec.parts.map((name, idx) => ({ idx, name, hp: partHp, maxHp: partHp, broken: false })),
          castTimer: 2.2, telegraph: null, element: null,
        },
        player: {
          x: w * 0.5, y: h * 0.72, r: 22, hp: 220, maxHp: 220, shield: 0,
          mana: 100, maxMana: 100, angle: 0, orbitR: 62, posture: 0,
          damageDealt: 0, extendStart: 0, hitCd: 0, invuln: 0,
        },
        allies: Array.from({ length: allyCount }, (_, i) => ({
          name: ['青瓷', '冰兰', '金冕'][i],
          skinId: ['porcelain', 'frostOrchid', 'sunflower'][i],
          angle: (i / allyCount) * TAU,
          x: w * 0.5 + Math.cos(i * 2.1) * 180,
          y: h * 0.5 + Math.sin(i * 2.1) * 160,
          hp: 180, maxHp: 180, dmg: 0,
        })),
        cooldowns: [0, 0, 0, 0, 0],
        hazards: [],
        ended: false,
        victory: false,
        receipt: null,
        online,
        roomCode,
      };

      this.state.player.tideShield=tideShield;
      this.state.player.tideCharges=0;
      if (online) this.connectRaidWs(spec.id, roomCode);
      this.openOverlay();
    }

    connectRaidWs(bossId, roomCode) {
      const st = this.state;
      st.network = '正在连接';
      const ws = this.ws = new WebSocket(`${location.protocol === 'https:' ? 'wss:' : 'ws:'}//${location.host}/api/raid/${bossId}/${roomCode}${st.epoch?'?resume='+encodeURIComponent(st.epoch):st.player.tideShield?'?shield=tide':''}`, 'petal-raid-v1');
      const current = () => this.active && this.ws === ws && st === this.state && !st.ended;
      let seq = 0;
      st.send = (spell) => {
        if (!current() || ws.readyState !== 1) return;
        const held = (a,b) => Number(this.keys.has(a) || this.keys.has(b));
        let x = held('d','arrowright') - held('a','arrowleft');
        let y = held('s','arrowdown') - held('w','arrowup');
        if (this.touchMove) ({x,y}=this.touchMove);
        const stance = this.pointer.down || this.keys.has(' ') ? 1 : this.pointer.right || this.keys.has('shift') ? 2 : 0;
        ws.send(JSON.stringify({seq: ++seq,x,y,stance,spell}));
      };
      ws.addEventListener('open', () => {
        if (!current()) return ws.close();
        st.send();
        this.inputTimer = setInterval(() => st.send(), 75);
      });
      ws.addEventListener('message', ev => {
        if (!current()) return;
        let m; try { m = JSON.parse(ev.data); } catch { return; }
        if(m.event==='raid-wipe'){st.ended=true;st.victory=false;st.player.hp=0;clearInterval(this.inputTimer);return}
        if (!m.me || !['raid-state','raid-victory'].includes(m.event)) return;
        st.connected = true;
        st.retrySince = 0;
        st.epoch=m.epoch;
        st.network = '联机 · ' + m.peers.length + ' 人';
        const b = st.boss, p = st.player;
        Object.assign(b, {x:innerWidth/2,y:innerHeight/2,hp:m.hp,maxHp:m.maxHp,stagger:m.stagger,
          staggerMax:m.staggerMax,staggeredUntil:performance.now()+(m.brokenUntil-m.tick)*50,phaseIndex:m.phaseIndex,parts:m.parts});
        const project = q => ({...q,x:q.x+b.x,y:q.y+b.y});
        const delta=m.me.damage-p.damageDealt;
        Object.assign(p,project(m.me),{damageDealt:m.me.damage});
        if(delta>0) g.PetalV3Fx?.floater?.(b.x,b.y-60,delta,'#fde68a');
        st.cooldowns=[...this.selectedSpells,this.selectedUlt].map(id=>Math.max(0,((p.cd[id]||0)-m.tick)/20));
        st.allies=m.peers.filter(q=>q.slot!==p.slot).map(project);
        st.hazards=m.hazards.map(q=>({...project(q),t:27+m.tick-q.at,dur:27,color:b.color}));
        if(m.event==='raid-victory'){
          st.ended=st.victory=true;
          clearInterval(this.inputTimer);
          g.PetalV3Fx?.playCue?.('victory');
          st.claim='个人贡献不足 1%';
          if(m.receipt){
            st.claim='正在登记战果…';
            g.PetalV3Social.api('raids/claim',{method:'POST',body:{...m.receipt,roomCode}}).then(({rewards})=>{
              st.claim='已登记 · 精华 '+rewards.essence+' · 神谕碎片 '+rewards.oracleShards+'（独立账本）';
            }).catch(()=>{st.claim='登记未确认，请返回战果匣核对'});
          }
        }
      });
      ws.addEventListener('close', ev => {
        if (!current()) return;
        if(ev.code===4003){
          this.stop();
          g.PetalV3UI?.toast?.('原场次已结束或席位已释放，请到战果匣核对结果。');
          return;
        }
        clearInterval(this.inputTimer);
        st.network = '连接中断';
        if (!st.connected && !st.retrySince) {
          this.stop();
          g.PetalV3UI?.toast?.('连接失败，请确认已登录、席位可用，或选择演练');
          return;
        }
        st.connected=false;
        st.retrySince ||= Date.now();
        const elapsed = Date.now()-st.retrySince;
        if(elapsed>=90000){
          this.stop();
          g.PetalV3UI?.toast?.('席位保护已结束，可在原分线的战果匣核对结果。');
          return;
        }
        st.network = '重连中 · '+Math.ceil((90000-elapsed)/1000)+'秒';
        this.retry=setTimeout(()=>{
          if(!current())return;
          if(Date.now()-st.retrySince>=90000){
            this.stop();
            g.PetalV3UI?.toast?.('请在战果匣核对离线战果。');
          }else this.connectRaidWs(bossId,roomCode);
        },Math.min(5000,1200+elapsed/8));
      });
    }

    checkpoint() {
      const key=g.PetalRealmsInfo?.spireKey?.();
      if(!key)return 1;
      try {
        const n=Number(localStorage.getItem(key));
        return Number.isInteger(n)&&n<=96&&n>1&&n%5===1?n:1;
      } catch {return 1}
    }

    rest(floor) {
      const st=this.state;
      const key=g.PetalRealmsInfo?.spireKey?.();
      if(key&&!st.practice&&floor%5===0&&st.floor>this.checkpoint()){
        try {localStorage.setItem(key,String(st.floor))}
        catch {g.PetalV3UI.toast('本机无法保存检查点，请勿关闭游戏')}
      }
      if(floor%3!==0)return;
      const choices=[
        ['晨曦初盾','每层补充生命上限 25% 的护盾','shield'],
        ['星轨外扩','轨道半径 +14%，转速 +15%','orbit'],
        ['伐巨誓约','对守层首领伤害 +28%','slayer'],
        ['灵脉节流','耗蓝减少 30%，生命上限降低 12%','thrift'],
        ['瞬华蓄能','奥义冷却缩短 25%','ultimate'],
        ['露华汲生','每次元素反应回复 4% 生命','vamp']
      ];
      const d=document.createElement('div');
      d.id='spireChoice';d.className='v3-card';d.setAttribute('role','group');
      d.textContent='第 '+floor+' 层已过 · 选一份本局赐福';
      for(let i=0;i<3;i++){
        const [title,desc,id]=choices[(st.seed+floor/3+i*2)%choices.length];
        const button=document.createElement('button');
        button.type='button';button.className='v3-btn ghost';button.textContent=title+' · '+desc;
        button.onclick=()=>{
          if(st.choice!==d)return;
          st.blessings.push(id);
          const p=st.player;
          if(id==='thrift'){p.maxHp=Math.max(60,Math.round(p.maxHp*.88));p.hp=Math.min(p.hp,p.maxHp)}
          if(id==='shield')p.shield=Math.min(p.maxHp,p.shield+p.maxHp*.25);
          st.choice=null;d.remove();this.keys.clear();
        };
        d.appendChild(button);
      }
      st.choice=d;document.getElementById('v3ArenaOverlay').appendChild(d);
      d.querySelector('button').focus();
    }

    startSpire(floor = 1, crisisIds = [], practice = false) {
      this.ensureDOM();
      const V3 = g.PetalV3;
      const w = innerWidth, h = innerHeight;
      const seed = V3.dailySeed();
      const wave = V3.generateWaveBudget(floor, seed);
      const crisisLv = V3.crisisScore(crisisIds);
      this.mode = 'spire';
      this.state = {
        floor, practice,
        seed,
        crisisIds,
        crisisLv,
        score: 0,
        blessings: [],
        choice: null,
        ended: false,
        victory: false,
        waveTimer: 0,
        player: { x: w * 0.5, y: h * 0.72, r: 22, hp: 200, maxHp: 200, shield: 0, mana: 100, maxMana: 100, angle: 0, orbitR: 60, posture: 0, hitCd: 0, invuln: 0 },
        enemies: wave.spawns.map((sp, i) => ({
          id: i, type: sp.t, boss: !!sp.boss,
          x: w * (0.2 + ((i * 37) % 60) / 100),
          y: h * (0.2 + ((i * 19) % 35) / 100),
          r: sp.boss ? 42 : 20,
          hp: (sp.boss ? 2600 : 280) * (1 + floor * 0.14 + crisisLv * 0.08),
          maxHp: (sp.boss ? 2600 : 280) * (1 + floor * 0.14 + crisisLv * 0.08),
          color: sp.boss ? '#f59e0b' : '#86efac',
          element: null, freezeUntil: 0,
        })),
        cooldowns: [0, 0, 0, 0, 0],
        hazards: [],
      };
      this.openOverlay();
    }

    startPvP(pvpMode = 'duel') {
      this.ensureDOM();
      const w = innerWidth, h = innerHeight;
      this.mode = 'pvp';
      const botCount = pvpMode === 'rift' ? 4 : (pvpMode === 'control' ? 3 : 1);
      this.state = {
        pvpMode,
        elapsed: 0,
        ringR: Math.min(w, h) * (pvpMode === 'rift' ? 0.52 : 0.45),
        ended: false,
        victory: false,
        player: { x: w * 0.35, y: h * 0.62, r: 22, hp: 180, maxHp: 180, shield: 0, mana: 100, maxMana: 100, angle: 0, orbitR: 62, posture: 0, ccCount: 0, ccReset: 0, extendStart: 0 },
        bots: Array.from({ length: botCount }, (_, i) => ({
          name: pvpMode === 'rift' ? `无名花${i + 1}` : ['苍兰剑士', '赤焰射手', '霜华守卫', '墨羽刺客'][i % 4],
          skinId: ['epiphyllum', 'camellia', 'frostOrchid', 'eclipseViolet'][i % 4],
          x: w * 0.62 + (i - 1) * 75, y: h * 0.35 + (i % 2) * 80,
          r: 22, hp: 165, maxHp: 165, angle: 0, orbitR: 60, posture: 1, cd: 1.5, alive: true,
        })),
        cooldowns: [0, 0, 0, 0, 0],
        parryCount: 0,
      };
      this.openOverlay();
    }

    openOverlay() {
      const ov = document.getElementById('v3ArenaOverlay');
      if (ov) ov.hidden = false;
      const hud = document.getElementById('v3RaidHud');
      if (hud) hud.hidden = false;
      this.buildSpellBar();
      this.active = true;
      this.lastTs = performance.now();
      this.loop(this.lastTs);
    }

    stop() {
      clearInterval(this.inputTimer); clearTimeout(this.retry); this.touchMove=null;
      this.state?.choice?.remove();
      this.active = false;
      cancelAnimationFrame(this.raf);
      if (this.ws) { try { this.ws.close(); } catch {} this.ws = null; }
      const ov = document.getElementById('v3ArenaOverlay');
      if (ov) ov.hidden = true;
      const hud = document.getElementById('v3RaidHud');
      if (hud) hud.hidden = true;
      this.keys.clear();
      this.pointer.down = false;
      this.pointer.right = false;
    }

    castSpell(idx) {
      if (!this.state || this.state.ended || this.state.choice) return;
      const V3 = g.PetalV3;
      const Fx = g.PetalV3Fx;
      const list = [...this.selectedSpells, this.selectedUlt];
      const sp = V3.spells.find(s => s.id === list[idx]);
      if (!sp || this.state.cooldowns[idx] > 0) return;
      const p = this.state.player;
      const boon=id=>this.state.blessings?.filter(x=>x===id).length||0;
      const cost=Math.ceil(sp.mana*Math.max(.3,.7**boon('thrift')));
      if (p.mana < cost) { Fx?.floater?.(p.x, p.y - 34, '魔力不足', '#93c5fd'); return; }
      if (this.state.online) {
        this.state.send?.(sp.id);
        return;
      }
      p.mana -= cost;
      this.state.cooldowns[idx] = sp.cd*(sp.ultimate?Math.max(.35,.75**boon('ultimate')):1);
      Fx?.playCue?.('spell');
      Fx?.ripple?.(p.x, p.y, sp.ultimate ? 260 : 150, sp.ultimate ? '#e879f9' : '#67e8f9', 0.55);

      if (sp.element === 'bloom' || sp.id === 'heal') {
        const rawHeal = (sp.ultimate ? 90 : 58)*(this.state.crisisIds?.includes('noHeal')?.5:1);
        const heal = this.mode === 'pvp' ? V3.battleFatigueHealing(rawHeal, this.state.elapsed || 0) : rawHeal;
        p.hp = Math.min(p.maxHp, p.hp + heal);
        Fx?.floater?.(p.x, p.y - 30, `+${Math.round(heal)} HP`, '#86efac', true);
      }
      if (sp.id === 'barrier' || sp.id === 'bastion') {
        p.shield += 80;
        Fx?.floater?.(p.x, p.y - 30, '+80 护盾', '#fde68a', true);
      }
      // Damage & elemental reaction against Raid boss / Spire mobs / PvP bots
      const dmg = sp.ultimate ? 42000 : 14000;
      if (this.mode === 'raid') {
        const b = this.state.boss;
        const rx = V3.resolveElementalReaction(b.element, sp.element);
        b.element = sp.element;
        const total = Math.round(dmg * (rx ? rx.mult : 1));
        this.applyRaidHit(total, sp.ultimate ? 480 : 220, 0);
        if (rx) {
          Fx?.floater?.(b.x, b.y - 76, `${rx.name} ×${rx.mult}!`, rx.color, true);
          Fx?.shake?.(5);
        }
      } else if (this.mode === 'spire') {
        for (const e of this.state.enemies) {
          if (Math.hypot(e.x - p.x, e.y - p.y) < (sp.ultimate ? 460 : 260)) {
            const rx = V3.resolveElementalReaction(e.element, sp.element);
            e.element = sp.element;
            const d = (sp.ultimate ? 780 : 340) * (rx ? rx.mult : 1);
            if(rx&&boon('vamp'))p.hp=Math.min(p.maxHp,p.hp+p.maxHp*.04*boon('vamp')*(this.state.crisisIds.includes('noHeal')?.5:1));
            e.hp -= d*this.spireMultiplier(e);
            Fx?.floater?.(e.x, e.y - 24, rx ? `${rx.name}!` : Math.round(d), rx ? rx.color : '#fde68a');
          }
        }
      } else if (this.mode === 'pvp') {
        for (const bot of this.state.bots) {
          if (!bot.alive) continue;
          if (Math.hypot(bot.x - p.x, bot.y - p.y) < (sp.ultimate ? 360 : 240)) {
            const d = sp.ultimate ? 48 : 26;
            bot.hp -= d;
            Fx?.floater?.(bot.x, bot.y - 26, `-${d}`, '#fca5a5', sp.ultimate);
          }
        }
      }
    }

    applyRaidHit(rawDmg, stagger = 40, partIdx = null) {
      const b = this.state.boss;
      const p = this.state.player;
      const Fx = g.PetalV3Fx;
      if (this.state.online) return;
      const isStag = performance.now() < b.staggeredUntil;
      const dmg = Math.round(rawDmg * (isStag ? 1.65 : 1));
      b.hp = Math.max(0, b.hp - dmg);
      p.damageDealt += dmg;
      if (partIdx != null && b.parts[partIdx] && !b.parts[partIdx].broken) {
        b.parts[partIdx].hp = Math.max(0, b.parts[partIdx].hp - dmg);
        if (b.parts[partIdx].hp === 0) {
          b.parts[partIdx].broken = true;
          b.stagger = b.staggerMax;
          Fx?.floater?.(b.x, b.y - 88, `部位破坏：${b.parts[partIdx].name}!`, '#fde047', true);
          Fx?.shake?.(6);
        }
      }
      if (!isStag) {
        b.stagger += stagger;
        if (b.stagger >= b.staggerMax) {
          b.stagger = 0;
          b.staggeredUntil = performance.now() + 6500;
          Fx?.playCue?.('stagger');
          Fx?.ripple?.(b.x, b.y, 220, '#67e8f9', 0.65);
          Fx?.floater?.(b.x, b.y - 68, '破韧倒地！全伤 ×1.65', '#67e8f9', true);
        }
      }
      const ratio = b.hp / b.maxHp;
      while (b.phaseIndex + 1 < b.phases.length && ratio <= b.phases[b.phaseIndex + 1]) {
        b.phaseIndex++;
        Fx?.floater?.(b.x, b.y - 96, `阶段 ${b.phaseIndex + 1}！`, '#fb923c', true);
        Fx?.shake?.(5);
      }
      if (b.hp <= 0 && !this.state.ended) {
        this.state.ended = true;
        this.state.victory = true;
        Fx?.playCue?.('victory');
        Fx?.burst?.(b.x, b.y, 60, '#fde047', 260, 6, 0.9);
      }
    }

    loop = (ts) => {
      if (!this.active) return;
      const dt = Math.min(0.05, Math.max(0.001, (ts - this.lastTs) / 1000));
      this.lastTs = ts;
      this.time += dt;
      this.update(dt, ts);
      this.render();
      this.updateHud();
      this.raf = requestAnimationFrame(this.loop);
    };

    spireMultiplier(enemy) {
      const st=this.state;
      return (st.crisisIds.includes('glassCannon')?1.8:1)*(enemy.boss?1+.28*st.blessings.filter(x=>x==='slayer').length:1);
    }

    update(dt, now) {
      const st = this.state;
      if (!st) return;
      const canvas = document.getElementById('v3ArenaCanvas');
      if (!canvas) return;
      const w = innerWidth, h = innerHeight;
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }

      const Fx = g.PetalV3Fx;
      Fx?.update?.(dt);
      const p = st.player;

      if (st.online || st.choice || st.ended) return;
      // Movement (WASD / Arrows)
      let mx = 0, my = 0;
      if (this.keys.has('w') || this.keys.has('arrowup')) my -= 1;
      if (this.keys.has('s') || this.keys.has('arrowdown')) my += 1;
      if (this.keys.has('a') || this.keys.has('arrowleft')) mx -= 1;
      if (this.keys.has('d') || this.keys.has('arrowright')) mx += 1;
      if(this.touchMove){mx=this.touchMove.x;my=this.touchMove.y}
      if (mx || my) {
        const len = Math.hypot(mx, my);
        p.x = clamp(p.x + (mx / len) * 290 * dt, 36, w - 36);
        p.y = clamp(p.y + (my / len) * 290 * dt, 90, h - 75);
      }

      const attacking = this.pointer.down || this.keys.has(' ');
      const defending = this.pointer.right || this.keys.has('shift');
      p.posture = attacking ? 1 : (defending ? 2 : 0);
      const orbit=Math.min(3,st.blessings?.filter(id=>id==='orbit').length||0);
      const targetOrbit = (attacking ? 116 : (defending ? 36 : 64))*(1+.14*orbit);
      p.orbitR += (targetOrbit - p.orbitR) * Math.min(1, dt * 10);
      p.angle += dt * (attacking ? 4.4 : 2.8)*(1+.15*orbit);
      p.mana = Math.min(p.maxMana, p.mana + dt * 12);
      st.cooldowns = st.cooldowns.map(c => Math.max(0, c - dt));
      if (p.invuln > 0) p.invuln -= dt;

      if (st.ended) return;

      const petalCount = 8;
      if (this.mode === 'raid') {
        const b = st.boss;
        if(p.tideShield&&p.tideCharges&&attacking&&Math.hypot(p.x-b.x,p.y-b.y)<=210){
          this.applyRaidHit(9000*p.tideCharges,110*p.tideCharges,null);
          p.tideCharges=0;
          Fx?.ripple?.(p.x,p.y,210,'#86dafa',0.35);
        }
        // Orbit petal hits against boss
        for (let i = 0; i < petalCount; i++) {
          const a = p.angle + (i / petalCount) * TAU;
          const px = p.x + Math.cos(a) * p.orbitR;
          const py = p.y + Math.sin(a) * p.orbitR;
          if (Math.hypot(px - b.x, py - b.y) < b.r + 16 && p.hitCd <= 0) {
            const baseDmg = 3400 + Math.floor(Math.random() * 1400);
            const clawMult = g.PetalV3.magicClawMultiplier(p.mana / p.maxMana);
            this.applyRaidHit(baseDmg * clawMult, 28, i % b.parts.length);
            Fx?.burst?.(px, py, 4, b.color, 110, 3.5, 0.32);
            Fx?.floater?.(px, py - 10, Math.round(baseDmg * clawMult), '#fde68a');
            p.hitCd = 0.14;
          }
        }
        if (p.hitCd > 0) p.hitCd -= dt;

        // AI squad allies
        for (const al of st.allies) {
          al.angle += dt * (0.65 + (al.name.charCodeAt(0) % 3) * 0.12);
          al.x = b.x + Math.cos(al.angle) * 195;
          al.y = b.y + Math.sin(al.angle) * 145;
          if (Math.random() < dt * 2.5) {
            const ad = 4600;
            this.applyRaidHit(ad, 18, null);
            al.dmg += ad;
            Fx?.burst?.(b.x + (Math.random() - 0.5) * 40, b.y + (Math.random() - 0.5) * 40, 2, '#a8f0c3', 80, 2.5, 0.25);
          }
        }

        // Boss telegraph attacks
        if (now > b.staggeredUntil) {
          b.castTimer -= dt;
          if (b.castTimer <= 0) {
            b.castTimer = Math.max(1.8, 3.8 - b.phaseIndex * 0.45);
            const tx = clamp(p.x + (Math.random() - 0.5) * 60, 80, w - 80);
            const ty = clamp(p.y + (Math.random() - 0.5) * 60, 120, h - 100);
            st.hazards.push({ x: tx, y: ty, r: 92 + b.phaseIndex * 14, t: 0, dur: 1.35, color: b.color });
          }
        }
        for (let i = st.hazards.length - 1; i >= 0; i--) {
          const hz = st.hazards[i];
          hz.t += dt;
          if (hz.t >= hz.dur) {
            Fx?.ripple?.(hz.x, hz.y, hz.r * 1.2, hz.color, 0.4);
            Fx?.shake?.(4);
            if (Math.hypot(p.x - hz.x, p.y - hz.y) < hz.r && p.invuln <= 0) {
              const guard=p.tideShield&&p.posture===2;
              if(guard)p.tideCharges=Math.min(3,p.tideCharges+1);
              const hit = guard?8:p.posture===2?16:36;
              if (p.shield > 0) { const abs = Math.min(p.shield, hit); p.shield -= abs; p.hp -= (hit - abs); }
              else p.hp -= hit;
              p.invuln = 0.5;
              Fx?.floater?.(p.x, p.y - 28, `-${hit}`, '#ff8a80', true);
            }
            st.hazards.splice(i, 1);
          }
        }
        if (p.hp <= 0) { st.ended = true; st.victory = false; }
      } else if (this.mode === 'spire') {
        for (let i = st.enemies.length - 1; i >= 0; i--) {
          const e = st.enemies[i];
          const ang = Math.atan2(p.y - e.y, p.x - e.x);
          const spd = (e.boss ? 58 : 88)*(st.crisisIds.includes('speedSurge')?1.22:1)*(e.rage||1);
          e.x += Math.cos(ang) * spd * dt;
          e.y += Math.sin(ang) * spd * dt;
          for (let j = 0; j < petalCount; j++) {
            const a = p.angle + (j / petalCount) * TAU;
            const px = p.x + Math.cos(a) * p.orbitR;
            const py = p.y + Math.sin(a) * p.orbitR;
            if (Math.hypot(px - e.x, py - e.y) < e.r + 14) {
              e.hp -= 460 * dt * 6 * this.spireMultiplier(e);
              Fx?.burst?.(px, py, 1, e.color, 80, 2.5, 0.2);
            }
          }
          if (Math.hypot(p.x - e.x, p.y - e.y) < e.r + p.r && p.invuln <= 0) {
            const hit=(defending?8:18)*(st.crisisIds.includes('glassCannon')?1.8:1);
            const absorbed=Math.min(p.shield,hit);
            p.shield-=absorbed;p.hp-=hit-absorbed;
            p.invuln = 0.4;
            Fx?.floater?.(p.x, p.y - 24, '-'+Math.round(hit-absorbed), '#ff8a80');
          }
          if (e.hp <= 0) {
            Fx?.burst?.(e.x, e.y, 16, e.color, 150, 4, 0.45);
            st.score += e.boss ? 500 : 100;
            st.enemies.splice(i, 1);
            if(st.crisisIds.includes('vengeance')){
              const distance=q=>Math.hypot(q.x-e.x,q.y-e.y);
              const ally=st.enemies.filter(q=>q.hp>0).sort((a,b)=>distance(a)-distance(b))[0];
              if(ally){ally.rage=Math.min(1.6,(ally.rage||1)+.12);ally.r=(ally.boss?42:20)*ally.rage}
            }
          }
        }
        if(p.hp<=0){st.ended=true;st.victory=false;return}
        if (st.enemies.length === 0) {
          if (st.floor >= 100) { st.ended = true; st.victory = true; Fx?.playCue?.('victory'); }
          else {
            const nextFloor = st.floor + 1;
            const wave = g.PetalV3.generateWaveBudget(nextFloor, st.seed);
            st.floor = nextFloor;
            p.hp = Math.min(p.maxHp, p.hp + (st.crisisIds.includes('noHeal')?12.5:25));
            p.shield=Math.max(p.shield,Math.min(1,st.blessings.filter(x=>x==='shield').length*.25)*p.maxHp);
            this.rest(nextFloor-1);
            st.enemies = wave.spawns.map((sp, i) => ({
              id: i, type: sp.t, boss: !!sp.boss,
              x: w * (0.18 + ((i * 41) % 64) / 100), y: h * (0.18 + ((i * 23) % 36) / 100),
              r: sp.boss ? 42 : 20,
              hp: (sp.boss ? 2600 : 280) * (1 + nextFloor * 0.14 + st.crisisLv * 0.08),
              maxHp: (sp.boss ? 2600 : 280) * (1 + nextFloor * 0.14 + st.crisisLv * 0.08),
              color: sp.boss ? '#f59e0b' : '#86efac', element: null,
            }));
            Fx?.floater?.(w * 0.5, h * 0.35, `第 ${nextFloor} 层！`, '#fde047', true);
          }
        }
        if (p.hp <= 0) { st.ended = true; st.victory = false; }
      } else if (this.mode === 'pvp') {
        st.elapsed += dt;
        if (st.pvpMode === 'rift') st.ringR = Math.max(120, st.ringR - dt * 6);
        const cx = w * 0.5, cy = h * 0.5;
        if (Math.hypot(p.x - cx, p.y - cy) > st.ringR) p.hp -= 12 * dt;
        for (const bot of st.bots) {
          if (!bot.alive) continue;
          const dist = Math.hypot(p.x - bot.x, p.y - bot.y);
          const ang = Math.atan2(p.y - bot.y, p.x - bot.x);
          const move = dist > 115 ? 1 : (dist < 75 ? -0.6 : 0);
          bot.x = clamp(bot.x + Math.cos(ang) * move * 120 * dt, 40, w - 40);
          bot.y = clamp(bot.y + Math.sin(ang) * move * 120 * dt, 90, h - 80);
          bot.angle += dt * 3.8;
          // Petal clash parry check!
          for (let j = 0; j < 6; j++) {
            const a = p.angle + (j / 6) * TAU;
            const px = p.x + Math.cos(a) * p.orbitR;
            const py = p.y + Math.sin(a) * p.orbitR;
            if (Math.hypot(px - bot.x, py - bot.y) < bot.r + 14) {
              const par = g.PetalV3.checkPetalParry(performance.now() - (p.extendStart || 0));
              if (par.parried && Math.random() < dt * 2) {
                st.parryCount++;
                Fx?.playCue?.('parry');
                Fx?.floater?.(px, py - 18, '铛! 弹反', '#fef08a', true);
              }
              bot.hp -= 38 * dt * 4;
            }
          }
          if (dist < bot.r + p.r + 36 && Math.random() < dt * 1.4) {
            p.hp -= defending ? 5 : 11;
          }
          if (bot.hp <= 0) { bot.alive = false; Fx?.burst?.(bot.x, bot.y, 24, '#c084fc', 180, 5, 0.55); }
        }
        if (st.bots.every(b => !b.alive)) { st.ended = true; st.victory = true; Fx?.playCue?.('victory'); }
        if (p.hp <= 0) { st.ended = true; st.victory = false; }
      }
    }

    render() {
      const canvas = document.getElementById('v3ArenaCanvas');
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      const w = canvas.width, h = canvas.height;
      const st = this.state;
      const Fx = g.PetalV3Fx;
      const M = g.PetalV3Models;

      ctx.save();
      ctx.translate(Fx?.shakeX || 0, Fx?.shakeY || 0);

      // Rich botanical backdrop gradient per mode
      const bg = ctx.createRadialGradient(w * 0.5, h * 0.45, 60, w * 0.5, h * 0.5, Math.max(w, h) * 0.72);
      if (this.mode === 'raid') { bg.addColorStop(0, '#1e3e37'); bg.addColorStop(1, '#0c1b1c'); }
      else if (this.mode === 'spire') { bg.addColorStop(0, '#234232'); bg.addColorStop(1, '#0c1a16'); }
      else { bg.addColorStop(0, '#283649'); bg.addColorStop(1, '#0e1621'); }
      ctx.fillStyle = bg;
      ctx.fillRect(-10, -10, w + 20, h + 20);

      if(st.online){
        const scale=Math.min(1,w/680,Math.max(0.25,(h-124)/680));
        ctx.translate(w/2,h/2);ctx.scale(scale,scale);ctx.translate(-w/2,-h/2);
        ctx.beginPath();ctx.arc(w/2,h/2,300,0,TAU);
        ctx.strokeStyle='#c6bd89';ctx.stroke();
      }
      // Subtle botanical floor grid
      ctx.strokeStyle = 'rgba(207,183,129,0.08)';
      ctx.lineWidth = 1;
      const step = 64;
      for (let x = 0; x < w; x += step) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke(); }
      for (let y = 0; y < h; y += step) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }

      if (this.mode === 'raid') {
        const b = st.boss;
        // Hazards
        for (const hz of st.hazards) {
          const p = hz.t / hz.dur;
          ctx.fillStyle = 'rgba(239,68,68,0.16)';
          ctx.beginPath(); ctx.arc(hz.x, hz.y, hz.r, 0, TAU); ctx.fill();
          ctx.strokeStyle = '#ef4444';
          ctx.lineWidth = 2.5;
          ctx.beginPath(); ctx.arc(hz.x, hz.y, hz.r * p, 0, TAU); ctx.stroke();
        }
        // Allies
        for (const al of st.allies) {
          M?.drawFlowerAvatar?.(ctx, al.x, al.y, 17, { skinId: al.skinId, time: this.time, posture: 1, hpRatio: 1 });
          ctx.fillStyle = '#e5f5e0'; ctx.font = '600 11px sans-serif'; ctx.textAlign = 'center';
          ctx.fillText(st.online ? al.name + " · " + al.hp + "HP" : al.name, al.x, al.y - 26);
        }
        // Boss rig
        if (b.hp > 0) {
          M?.drawRaidBossRig?.(ctx, b.x, b.y, b.r, {
            bossId: b.id, time: this.time, hpRatio: b.hp / b.maxHp,
            staggered: performance.now() < b.staggeredUntil, parts: b.parts, color: b.color,
          });
        }
      } else if (this.mode === 'spire') {
        for (const e of st.enemies) {
          ctx.fillStyle = e.color;
          ctx.strokeStyle = '#0f231e';
          ctx.lineWidth = 2.5;
          ctx.beginPath(); ctx.arc(e.x, e.y, e.r, 0, TAU); ctx.fill(); ctx.stroke();
          ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(e.x - e.r, e.y - e.r - 10, e.r * 2, 4);
          ctx.fillStyle = '#ef4444'; ctx.fillRect(e.x - e.r, e.y - e.r - 10, e.r * 2 * Math.max(0, e.hp / e.maxHp), 4);
        }
      } else if (this.mode === 'pvp') {
        ctx.strokeStyle = 'rgba(192,132,252,0.75)';
        ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(w * 0.5, h * 0.5, st.ringR, 0, TAU); ctx.stroke();
        for (const bot of st.bots) {
          if (!bot.alive) continue;
          M?.drawFlowerAvatar?.(ctx, bot.x, bot.y, bot.r, { skinId: bot.skinId, time: this.time, posture: 1, hpRatio: bot.hp / bot.maxHp });
          ctx.fillStyle = '#fde68a'; ctx.font = '600 11px sans-serif'; ctx.textAlign = 'center';
          ctx.fillText(`${bot.name} ${Math.max(0, Math.round(bot.hp))}HP`, bot.x, bot.y - 30);
        }
      }

      // Player flower + orbiting petals
      const p = st.player;
      for (let i = 0; i < 8; i++) {
        const a = p.angle + (i / 8) * TAU;
        const px = p.x + Math.cos(a) * p.orbitR;
        const py = p.y + Math.sin(a) * p.orbitR;
        ctx.fillStyle = i % 2 === 0 ? '#fef08a' : '#7be2a5';
        ctx.strokeStyle = '#19312a';
        ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.arc(px, py, 9, 0, TAU); ctx.fill(); ctx.stroke();
      }
      M?.drawFlowerAvatar?.(ctx, p.x, p.y, p.r, {
        skinId: this.skinId, expression: this.expression, time: this.time,
        manaRatio: p.mana / p.maxMana, hpRatio: p.hp / p.maxHp, posture: p.posture, aura: true,
      });

      if(p.tideShield){
        ctx.save();
        ctx.translate(p.x,p.y);
        ctx.lineCap='round';
        for(let i=0;i<3;i++){
          const start=(i-1)*.49+Math.PI/2-.18;
          ctx.beginPath();ctx.arc(0,0,34,start,start+.36);
          ctx.lineWidth=7;ctx.strokeStyle='#123d4b';ctx.stroke();
          ctx.lineWidth=4;ctx.strokeStyle=i<p.tideCharges?'#d4ffff':'#4b8caa';ctx.stroke();
        }
        if(p.posture===2){
          ctx.beginPath();ctx.arc(0,0,44,0,TAU);
          ctx.lineWidth=2;ctx.strokeStyle='#ade6ee';ctx.stroke();
        }
        ctx.restore();
      }
      Fx?.render?.(ctx);

      if (st.online) ctx.setTransform(1,0,0,1,0,0);
      if (st.ended) {
        ctx.fillStyle = 'rgba(8,22,20,0.68)';
        ctx.fillRect(0, 0, w, h);
        ctx.textAlign = 'center';
        ctx.fillStyle = st.victory ? '#fde047' : '#ff8a80';
        ctx.font = '800 38px serif';
        ctx.fillText(st.victory ? '讨伐凯旋 · VICTORY' : '暂退重整 · DEFEATED', w / 2, h / 2 - 20);
        ctx.fillStyle = '#fff2d7';
        ctx.font = '600 16px sans-serif';
        if (this.mode === 'raid') {
          if(st.claim)ctx.fillText(st.claim,w/2,h/2+56,w-16);
          ctx.fillText(`你的总输出：${p.damageDealt.toLocaleString()}（贡献 ${((p.share ?? p.damageDealt / st.boss.maxHp) * 100).toFixed(2)}%）`, w / 2, h / 2 + 24,w-16);
        } else if (this.mode === 'spire') {
          ctx.fillText(`抵达第 ${st.floor} 层 · 挑战积分 ${st.score}`, w / 2, h / 2 + 24);
        } else {
          ctx.fillText(`弹反 ${st.parryCount} 次 · 耗时 ${Math.round(st.elapsed)}s`, w / 2, h / 2 + 24);
        }
      }
      ctx.restore();
    }

    updateHud() {
      const hud = document.getElementById('v3RaidHud');
      if (!hud || !this.state) return;
      const st = this.state;
      const p = st.player;
      if (this.lastHud===st && performance.now()-this.hudStamp<100)return;
      this.lastHud=st;this.hudStamp=performance.now();
      hud.textContent = '';

      const title = document.createElement('div');
      title.style.cssText = 'display:flex;justify-content:space-between;align-items:center;gap:8px;font-size:13px;font-weight:700;margin-bottom:5px;';
      const left = document.createElement('span');
      const right = document.createElement('span');
      right.className = 'v3-chip';

      if (this.mode === 'raid') {
        const b = st.boss;
        left.textContent = (st.online ? st.network+' · ' : '演练 · ')+`${b.name} · 阶段 ${b.phaseIndex + 1}/${b.phases.length}`;
        right.textContent = `${b.hp.toLocaleString()} / ${b.maxHp.toLocaleString()} HP`;
        title.append(left, right);
        const bar = document.createElement('div'); bar.className = 'v3-boss-bar';
        const fill = document.createElement('i'); fill.style.width = `${Math.max(0, b.hp / b.maxHp * 100)}%`;
        bar.appendChild(fill);
        const stag = document.createElement('div'); stag.className = 'v3-stagger-bar';
        const sf = document.createElement('i'); sf.style.width = `${Math.min(100, b.stagger / b.staggerMax * 100)}%`;
        stag.appendChild(sf);
        const sub = document.createElement('div');
        sub.style.cssText = 'display:flex;flex-wrap:wrap;gap:6px;margin-top:5px;font-size:11px;align-items:center;';
        const my = document.createElement('span');
        my.textContent = `你的输出 ${p.damageDealt.toLocaleString()} | 生命 ${Math.max(0, Math.round(p.hp))}/${p.maxHp} | 魔力 ${Math.round(p.mana)}/${p.maxMana}`;
        sub.appendChild(my);
        for (const pt of b.parts) {
          const pc = document.createElement('span');
          pc.className = pt.broken ? 'v3-chip danger' : 'v3-chip ok';
          pc.textContent = pt.broken ? `${pt.name}已破` : `${pt.name} ${Math.round(pt.hp / pt.maxHp * 100)}%`;
          sub.appendChild(pc);
        }
        hud.append(title, bar, stag, sub);
      } else if (this.mode === 'spire') {
        left.textContent = `万花试炼塔 · 第 ${st.floor} / 100 层`;
        right.textContent = `剩余敌人 ${st.enemies.length} | 积分 ${st.score}`;
        title.append(left, right);
        const sub = document.createElement('div');
        sub.style.fontSize = '11px';
        sub.textContent = `生命 ${Math.max(0, Math.round(p.hp))}/${p.maxHp} · 魔力 ${Math.round(p.mana)}/${p.maxMana} · 危机等级 ${st.crisisLv}`;
        hud.append(title, sub);
      } else {
        left.textContent = `公平竞技 · ${st.pvpMode.toUpperCase()}`;
        right.textContent = `对手 ${st.bots.filter(b => b.alive).length} | 弹反 ${st.parryCount}`;
        title.append(left, right);
        const sub = document.createElement('div');
        sub.style.fontSize = '11px';
        sub.textContent = `生命 ${Math.max(0, Math.round(p.hp))}/${p.maxHp} · 魔力 ${Math.round(p.mana)}/${p.maxMana} · 耗时 ${Math.round(st.elapsed)}s`;
        hud.append(title, sub);
      }
    }
  }

  g.PetalV3Arena = new V3Arena();
})(globalThis);
