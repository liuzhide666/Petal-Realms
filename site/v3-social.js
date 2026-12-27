/* Petal Realms V3.0 — Multi-Channel XSS-Safe Chat, Friends/Guilds Controller & 8-Dir Tactical Ping Wheel */
((g) => {
  'use strict';

  const V3 = g.PetalV3;
  const CHANNEL_LABELS = { local: '本地', squad: '小队', guild: '花社', whisper: '私聊' };
  const QUICK_CHIPS = ['集合！', '小心范围技', '破韧输出！', '我来治疗', '谢谢花伴', '[[pos:garden:3400,2500]]'];

  class V3Social {
    constructor() {
      this.channel = 'local';
      this.scope = 'garden:1';
      this.collapsed = true;
      this.messages = [
        { id: 'sys_welcome', channel: 'local', sender_name: '花历向导', sender_tag: 'SYS', body: '欢迎来到 Petal Realms V3.0！按 Enter 发言，Alt 轮盘信号，O 打开好友与花社。', created_at: Math.floor(Date.now() / 1000) },
      ];
      this.profile = null;
      this.friends = [];
      this.incoming = [];
      this.outgoing = [];
      this.blocks = [];
      this.guild = null;
      this.guildDirectory = [];
      this.socialWs = null;
      this.toastFn = (msg) => g.PetalV3UI?.toast?.(msg);
      this.online = false;
    }

    async api(path, opts = {}) {
      const { headers: extraHeaders, body, ...rest } = opts;
      const res = await fetch('/api/' + path, {
        credentials: 'same-origin',
        ...rest,
        headers: { 'Content-Type': 'application/json', ...(extraHeaders || {}) },
        body: body !== undefined ? JSON.stringify(body) : undefined,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
      return data;
    }

    async refreshAll() {
      try {
        const sess = await this.api('session');
        if (!sess.account) { this.online = false; this.profile = null; return false; }
        this.online = true;
        const [pData, fData, gData] = await Promise.all([
          this.api('profile'),
          this.api('friends'),
          this.api('guilds'),
        ]);
        this.profile = pData.profile;
        this.friends = fData.friends || [];
        this.incoming = fData.incoming || [];
        this.outgoing = fData.outgoing || [];
        this.blocks = fData.blocks || [];
        this.guild = gData.guild || null;
        this.guildDirectory = gData.directory || [];
        this.connectSocialWs();
        return true;
      } catch {
        this.online = false;
        return false;
      }
    }

    connectSocialWs() {
      if (this.socialWs && this.socialWs.readyState <= 1) return;
      try {
        const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
        const ws = new WebSocket(`${proto}//${location.host}/api/social`, 'petal-social-v1');
        ws.addEventListener('message', (ev) => {
          let m; try { m = JSON.parse(ev.data); } catch { return; }
          if (m.event === 'presence') {
            const f = this.friends.find(x => x.playerId === m.playerId);
            if (f) { f.lastZone = m.zone; f.lastShard = m.shard; f.lastActivity = m.activity; f.online = true; }
          } else if (m.event === 'whisper') {
            const wText = String(m.text ?? '');
            this.pushMessage({ id: 'w_' + Date.now(), channel: 'whisper', sender_name: String(m.fromName ?? '花灵'), sender_tag: String(m.fromTag ?? ''), body: wText });
            this.toastFn?.(`私聊 · ${String(m.fromTag ?? '')}: ${wText.slice(0, 28)}`);
          } else if (m.event === 'squad-invite') {
            this.toastFn?.(`${String(m.fromTag ?? '')} 邀请你前往 ${String(m.zone ?? '')} ${Number(m.shard) || 1}线`);
          }
        });
        ws.addEventListener('close', () => { this.socialWs = null; });
        this.socialWs = ws;
      } catch {}
    }

    async sendChat(rawText) {
      const text = String(rawText || '').trim().slice(0, 200);
      if (!text) return;
      if (text.startsWith('/w ') || text.startsWith('/roll')) {
        if (text === '/roll') {
          const n = Math.floor(Math.random() * 100) + 1;
          this.pushMessage({ id: 'r_' + Date.now(), channel: this.channel, sender_name: '掷骰', sender_tag: 'SYS', body: `你掷出了 ${n} 点（1–100）` });
          return;
        }
      }
      if (this.online) {
        try {
          const res = await this.api('chat', { method: 'POST', body: { channel: this.channel, scope: this.scope, body: text } });
          this.pushMessage(res.message);
          return;
        } catch (err) {
          this.toastFn?.(err.message);
          return;
        }
      }
      // Offline / guest local preview echo
      this.pushMessage({
        id: 'loc_' + Date.now(),
        channel: this.channel,
        sender_name: '本地访客',
        sender_tag: 'GUEST',
        body: text,
      });
    }

    pushMessage(msg) {
      this.messages.push(msg);
      if (this.messages.length > 80) this.messages.shift();
      this.renderChat();
    }

    // Strict DOM creation — zero innerHTML from user input (100% XSS safe!)
    renderMessageEl(msg) {
      const row = document.createElement('div');
      row.className = 'v3-chat-msg';
      const tag = document.createElement('span');
      tag.className = 'tag';
      tag.textContent = `[${CHANNEL_LABELS[msg.channel] || msg.channel}] ${msg.sender_name}:`;
      row.appendChild(tag);

      const tokens = V3.tokenizeChat(msg.body || '');
      for (const tok of tokens) {
        if (tok.type === 'petal') {
          const sp = document.createElement('button');
          sp.type = 'button';
          sp.className = 'tok-petal';
          sp.textContent = `❀ ${tok.id} R${tok.rank}`;
          sp.addEventListener('click', () => this.toastFn?.(`花瓣预览：${tok.id}（阶位 R${tok.rank}）`));
          row.appendChild(sp);
        } else if (tok.type === 'pos') {
          const sp = document.createElement('button');
          sp.type = 'button';
          sp.className = 'tok-pos';
          sp.textContent = `⌖ ${tok.zone} (${tok.x},${tok.y})`;
          sp.addEventListener('click', () => this.toastFn?.(`已标记坐标：${tok.zone} (${tok.x}, ${tok.y})`));
          row.appendChild(sp);
        } else if (tok.type === 'mob') {
          const sp = document.createElement('span');
          sp.className = 'tok-pos';
          sp.textContent = `⚔ ${tok.id}`;
          row.appendChild(sp);
        } else if (tok.type === 'build') {
          const sp = document.createElement('span');
          sp.className = 'tok-petal';
          sp.textContent = `❖ 流派:${tok.code}`;
          row.appendChild(sp);
        } else {
          row.appendChild(document.createTextNode(tok.value ?? tok.text ?? ''));
        }
      }
      return row;
    }

    mountChat() {
      if (document.getElementById('v3Chat')) return;
      const box = document.createElement('section');
      box.id = 'v3Chat';
      box.className = this.collapsed ? 'collapsed' : '';
      box.setAttribute('aria-label', '频道聊天');

      const head = document.createElement('div');
      head.className = 'v3-chat-head';
      const toggle = document.createElement('button');
      toggle.type = 'button';
      toggle.textContent = '💬 聊天';
      toggle.addEventListener('click', () => {
        this.collapsed = !this.collapsed;
        box.classList.toggle('collapsed', this.collapsed);
      });
      head.appendChild(toggle);

      for (const ch of ['local', 'squad', 'guild', 'whisper']) {
        const b = document.createElement('button');
        b.type = 'button';
        b.textContent = CHANNEL_LABELS[ch];
        b.dataset.ch = ch;
        b.setAttribute('aria-pressed', String(this.channel === ch));
        b.addEventListener('click', () => {
          this.channel = ch;
          this.collapsed = false;
          box.classList.remove('collapsed');
          head.querySelectorAll('[data-ch]').forEach(el => el.setAttribute('aria-pressed', String(el.dataset.ch === ch)));
          this.renderChat();
        });
        head.appendChild(b);
      }

      const body = document.createElement('div');
      body.className = 'v3-chat-body';
      body.id = 'v3ChatBody';

      const form = document.createElement('form');
      form.className = 'v3-chat-form';
      const input = document.createElement('input');
      input.id = 'v3ChatInput';
      input.type = 'text';
      input.maxLength = 200;
      input.placeholder = '输入消息 / [[p:prism@7]] / /roll';
      let composing = false;
      input.addEventListener('compositionstart', () => { composing = true; });
      input.addEventListener('compositionend', () => { composing = false; });

      const send = document.createElement('button');
      send.type = 'submit';
      send.className = 'v3-btn';
      send.style.padding = '3px 9px';
      send.style.minHeight = '26px';
      send.textContent = '发送';

      form.addEventListener('submit', async (ev) => {
        ev.preventDefault();
        if (composing) return;
        const val = input.value;
        input.value = '';
        await this.sendChat(val);
      });
      form.appendChild(input);
      form.appendChild(send);

      // Quick chips strip
      const chips = document.createElement('div');
      chips.className = 'v3-chat-chips';
      for (const chipText of QUICK_CHIPS) {
        const cb = document.createElement('button');
        cb.type = 'button';
        cb.className = 'v3-chip';
        cb.style.cursor = 'pointer';
        cb.style.whiteSpace = 'nowrap';
        cb.textContent = chipText.startsWith('[[pos:') ? '⌖发坐标' : chipText;
        cb.addEventListener('click', () => this.sendChat(chipText));
        chips.appendChild(cb);
      }

      box.appendChild(head);
      box.appendChild(body);
      box.appendChild(form);
      box.appendChild(chips);
      document.body.appendChild(box);
      this.renderChat();
    }

    renderChat() {
      const body = document.getElementById('v3ChatBody');
      if (!body) return;
      body.textContent = '';
      const list = this.messages.filter(m => m.channel === this.channel || m.sender_tag === 'SYS').slice(-30);
      for (const msg of list) body.appendChild(this.renderMessageEl(msg));
      body.scrollTop = body.scrollHeight;
    }

    mountPingWheel() {
      if (document.getElementById('v3PingWheel')) return;
      const wheel = document.createElement('div');
      wheel.id = 'v3PingWheel';
      wheel.hidden = true;
      const items = V3.pingWheel || [];
      items.forEach((it, idx) => {
        const a = -Math.PI / 2 + (idx / items.length) * Math.PI * 2;
        const b = document.createElement('button');
        b.type = 'button';
        b.style.left = `${110 + Math.cos(a) * 76}px`;
        b.style.top = `${110 + Math.sin(a) * 76}px`;
        b.textContent = `${it.glyph} ${it.label}`;
        b.addEventListener('click', () => {
          wheel.hidden = true;
          g.PetalV3Fx?.playCue?.('ping');
          this.pushMessage({ id: 'pg_' + Date.now(), channel: this.channel, sender_name: '战术信号', sender_tag: 'PING', body: `${it.glyph} ${it.label}` });
          this.toastFn?.(`信号：${it.glyph} ${it.label}`);
        });
        wheel.appendChild(b);
      });
      wheel.addEventListener('click', (e) => { if (e.target === wheel) wheel.hidden = true; });
      document.body.appendChild(wheel);
    }

    showPingWheel(x, y) {
      const wheel = document.getElementById('v3PingWheel');
      if (!wheel) return;
      wheel.style.left = `${Math.max(120, Math.min(innerWidth - 120, x))}px`;
      wheel.style.top = `${Math.max(120, Math.min(innerHeight - 120, y))}px`;
      wheel.hidden = false;
    }

    toggleChatInput() {
      const box = document.getElementById('v3Chat');
      const input = document.getElementById('v3ChatInput');
      if (!box || !input) return;
      this.collapsed = false;
      box.classList.remove('collapsed');
      input.focus();
    }
  }

  g.PetalV3Social = new V3Social();
})(globalThis);
