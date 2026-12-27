/* Petal Realms V3.0 — Zero-GC Ring-Buffer Particle Engine, Shake, Shockwaves & Stereo WebAudio Cues */
((g) => {
  'use strict';

  const TAU = Math.PI * 2;
  const CAP = 2048;

  class V3FxEngine {
    constructor() {
      // Pre-allocated typed ring buffer (zero GC churn!)
      this.x = new Float32Array(CAP);
      this.y = new Float32Array(CAP);
      this.vx = new Float32Array(CAP);
      this.vy = new Float32Array(CAP);
      this.life = new Float32Array(CAP);
      this.maxLife = new Float32Array(CAP);
      this.size = new Float32Array(CAP);
      this.colors = new Array(CAP).fill('#fff');
      this.head = 0;
      this.active = 0;
      this.ripples = [];
      this.floaters = [];
      this.shakeMag = 0;
      this.shakeX = 0;
      this.shakeY = 0;
      this.audioCtx = null;
      this.muted = false;
      this.reduced = (() => {
        try { return window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; }
      })();
    }

    burst(x, y, count = 12, color = '#f2ce8b', speed = 150, size = 4, life = 0.5) {
      if (this.reduced) count = Math.min(3, count);
      for (let i = 0; i < count; i++) {
        const idx = this.head;
        this.head = (this.head + 1) % CAP;
        const a = Math.random() * TAU;
        const sp = speed * (0.35 + Math.random() * 0.85);
        this.x[idx] = x; this.y[idx] = y;
        this.vx[idx] = Math.cos(a) * sp; this.vy[idx] = Math.sin(a) * sp;
        this.life[idx] = life * (0.7 + Math.random() * 0.6);
        this.maxLife[idx] = this.life[idx];
        this.size[idx] = size * (0.6 + Math.random() * 0.7);
        this.colors[idx] = color;
      }
    }

    ripple(x, y, maxR = 110, color = '#67e8f9', dur = 0.45) {
      if (this.ripples.length > 48) this.ripples.shift();
      this.ripples.push({ x, y, maxR, color, t: 0, dur });
    }

    shake(mag = 4) {
      if (this.reduced) return;
      this.shakeMag = Math.min(6, Math.max(this.shakeMag, mag));
    }

    floater(x, y, text, color = '#fff2d7', big = false) {
      if (this.floaters.length > 64) this.floaters.shift();
      this.floaters.push({ x, y, vy: -52, text: String(text), color, big, t: 0, dur: big ? 0.95 : 0.72 });
    }

    update(dt) {
      let alive = 0;
      for (let i = 0; i < CAP; i++) {
        if (this.life[i] <= 0) continue;
        this.life[i] -= dt;
        if (this.life[i] <= 0) continue;
        this.x[i] += this.vx[i] * dt;
        this.y[i] += this.vy[i] * dt;
        this.vx[i] *= 0.94;
        this.vy[i] *= 0.94;
        alive++;
      }
      this.active = alive;
      for (let i = this.ripples.length - 1; i >= 0; i--) {
        const r = this.ripples[i];
        r.t += dt;
        if (r.t >= r.dur) this.ripples.splice(i, 1);
      }
      for (let i = this.floaters.length - 1; i >= 0; i--) {
        const f = this.floaters[i];
        f.t += dt; f.y += f.vy * dt; f.vy *= 0.92;
        if (f.t >= f.dur) this.floaters.splice(i, 1);
      }
      if (this.shakeMag > 0.1) {
        this.shakeX = (Math.random() - 0.5) * 2 * this.shakeMag;
        this.shakeY = (Math.random() - 0.5) * 2 * this.shakeMag;
        this.shakeMag *= Math.pow(0.02, dt);
      } else {
        this.shakeMag = 0; this.shakeX = 0; this.shakeY = 0;
      }
    }

    render(ctx) {
      ctx.save();
      for (const r of this.ripples) {
        const p = r.t / r.dur;
        ctx.globalAlpha = (1 - p) * 0.7;
        ctx.strokeStyle = r.color;
        ctx.lineWidth = Math.max(1.5, 5 * (1 - p));
        ctx.beginPath(); ctx.arc(r.x, r.y, r.maxR * p, 0, TAU); ctx.stroke();
      }
      for (let i = 0; i < CAP; i++) {
        if (this.life[i] <= 0) continue;
        const a = Math.max(0, this.life[i] / this.maxLife[i]);
        ctx.globalAlpha = a;
        ctx.fillStyle = this.colors[i];
        ctx.beginPath(); ctx.arc(this.x[i], this.y[i], this.size[i] * a, 0, TAU); ctx.fill();
      }
      ctx.globalAlpha = 1;
      ctx.textAlign = 'center';
      for (const f of this.floaters) {
        const p = f.t / f.dur;
        ctx.globalAlpha = Math.max(0, 1 - p * p);
        ctx.font = f.big ? '800 18px sans-serif' : '700 13px sans-serif';
        ctx.strokeStyle = 'rgba(10,20,18,0.8)';
        ctx.lineWidth = 3;
        ctx.strokeText(f.text, f.x, f.y);
        ctx.fillStyle = f.color;
        ctx.fillText(f.text, f.x, f.y);
      }
      ctx.restore();
    }

    // Gentle synthesized WebAudio cues (gracefully no-op when muted or blocked)
    playCue(kind = 'hit', pan = 0) {
      if (this.muted) return;
      try {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        if (!this.audioCtx) this.audioCtx = new AC();
        if (this.audioCtx.state === 'suspended') this.audioCtx.resume().catch(() => {});
        const now = this.audioCtx.currentTime;
        const osc = this.audioCtx.createOscillator();
        const gain = this.audioCtx.createGain();
        const panner = this.audioCtx.createStereoPanner ? this.audioCtx.createStereoPanner() : null;
        if (panner) panner.pan.value = Math.max(-1, Math.min(1, pan));
        const presets = {
          hit: ['triangle', 220, 140, 0.08, 0.06],
          parry: ['sine', 880, 1320, 0.22, 0.09],
          stagger: ['sawtooth', 160, 72, 0.35, 0.08],
          spell: ['sine', 520, 780, 0.18, 0.07],
          manaFull: ['sine', 660, 990, 0.28, 0.06],
          ping: ['triangle', 740, 740, 0.12, 0.07],
          victory: ['sine', 523, 1046, 0.48, 0.1],
        };
        const [type, f0, f1, dur, vol] = presets[kind] || presets.hit;
        osc.type = type;
        osc.frequency.setValueAtTime(f0, now);
        osc.frequency.exponentialRampToValueAtTime(Math.max(40, f1), now + dur);
        gain.gain.setValueAtTime(vol, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
        osc.connect(gain);
        if (panner) { gain.connect(panner); panner.connect(this.audioCtx.destination); }
        else gain.connect(this.audioCtx.destination);
        osc.start(now);
        osc.stop(now + dur + 0.02);
      } catch {}
    }
  }

  g.PetalV3Fx = new V3FxEngine();
})(globalThis);
