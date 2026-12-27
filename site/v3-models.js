/* Petal Realms V3.0 — Procedural High-Detail Vector Models, Raid Boss Rigs, Skins & Combat Radar */
((g) => {
  'use strict';

  const TAU = Math.PI * 2;
  const RARITY_STYLES = [
    { name: '普通', color: '#9ee88d', edge: '#2f6a34', sheen: false },
    { name: '稀有', color: '#f3e57c', edge: '#8a6d16', sheen: false },
    { name: '罕见', color: '#6ec4ff', edge: '#1e4e8c', sheen: false },
    { name: '史诗', color: '#b789ff', edge: '#4a2a85', sheen: true },
    { name: '传说', color: '#ff7d6b', edge: '#8a231b', sheen: true },
    { name: '神话', color: '#58f0e4', edge: '#10615f', sheen: true },
    { name: '至臻', color: '#ff6ba6', edge: '#851646', sheen: true },
    { name: '超凡', color: '#78ffb5', edge: '#115e38', sheen: true },
    { name: '星蚀', color: '#c084fc', edge: '#3b0764', sheen: true },
    { name: '源初', color: '#fef08a', edge: '#713f12', sheen: true },
  ];

  // Layered botanical flower avatar with skin palette, 12 expressions, wind sway & mana orb
  function drawFlowerAvatar(ctx, x, y, r, { skinId = 'daisy', expression = 'idle', time = 0, manaRatio = 0, hpRatio = 1, posture = 0, aura = false } = {}) {
    const V3 = g.PetalV3;
    const skin = (V3?.skins || []).find(s => s.id === skinId) || { petalA: '#f6d28b', petalB: '#ffe9b8', core: '#fff5b5', edge: '#7a5a3a', count: 7 };
    ctx.save();
    ctx.translate(x, y);

    // Subtle ground contact shadow
    ctx.fillStyle = 'rgba(8,20,18,0.28)';
    ctx.beginPath();
    ctx.ellipse(0, r * 0.72, r * 0.88, r * 0.34, 0, 0, TAU);
    ctx.fill();

    // Optional mana / posture aura ring
    if (aura || manaRatio > 0.08) {
      const glowR = r * (1.28 + Math.sin(time * 3.6) * 0.06);
      ctx.strokeStyle = posture === 1 ? 'rgba(251,146,60,0.65)' : (posture === 2 ? 'rgba(110,231,183,0.6)' : skin.petalB);
      ctx.globalAlpha = Math.min(0.65, 0.22 + manaRatio * 0.42);
      ctx.lineWidth = Math.max(2, r * 0.12);
      ctx.beginPath();
      ctx.arc(0, 0, glowR, 0, TAU);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    // Back petal layer (wind-swayed alternating dual-tone botanical petals)
    const count = skin.count || 7;
    const sway = Math.sin(time * 2.4) * 0.06;
    for (let i = 0; i < count; i++) {
      const ang = (i / count) * TAU + sway + time * (posture === 1 ? 0.55 : 0.2);
      ctx.save();
      ctx.rotate(ang);
      ctx.fillStyle = i % 2 === 0 ? skin.petalA : skin.petalB;
      ctx.strokeStyle = skin.edge;
      ctx.lineWidth = Math.max(1.2, r * 0.06);
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.15);
      ctx.quadraticCurveTo(r * 0.44, -r * 0.72, 0, -r * 1.12);
      ctx.quadraticCurveTo(-r * 0.44, -r * 0.72, 0, -r * 0.15);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // Core disc with sunlit radial shading
    const grad = ctx.createRadialGradient(-r * 0.18, -r * 0.18, r * 0.05, 0, 0, r * 0.62);
    grad.addColorStop(0, '#fffdf2');
    grad.addColorStop(0.45, skin.core);
    grad.addColorStop(1, skin.edge);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.6, 0, TAU);
    ctx.fill();
    ctx.lineWidth = Math.max(1.5, r * 0.07);
    ctx.strokeStyle = hpRatio < 0.3 ? '#ef4444' : skin.edge;
    ctx.stroke();

    // Dynamic expressions (all 12 V3.expressions keys)
    const eyeY = -r * 0.08;
    const eyeX = r * 0.2;
    ctx.fillStyle = '#182b25';
    ctx.strokeStyle = '#182b25';
    ctx.lineWidth = Math.max(1.4, r * 0.065);
    ctx.lineCap = 'round';
    if (expression === 'attack' || expression === 'focused' || posture === 1) {
      ctx.beginPath(); ctx.moveTo(-eyeX - r * 0.08, eyeY - r * 0.08); ctx.lineTo(-eyeX + r * 0.08, eyeY + r * 0.03); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(eyeX + r * 0.08, eyeY - r * 0.08); ctx.lineTo(eyeX - r * 0.08, eyeY + r * 0.03); ctx.stroke();
      ctx.beginPath(); ctx.arc(0, r * 0.24, r * 0.14, Math.PI * 1.15, Math.PI * 1.85); ctx.stroke();
    } else if (expression === 'happy' || expression === 'bloom') {
      for (const sx of [-1, 1]) {
        ctx.beginPath(); ctx.arc(sx * eyeX, eyeY, r * 0.09, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke();
      }
      ctx.beginPath(); ctx.arc(0, r * 0.12, r * 0.16, 0.2, Math.PI - 0.2); ctx.stroke();
    } else if (expression === 'stunned' || expression === 'hurt' || expression === 'poisoned') {
      for (const sx of [-1, 1]) {
        const cx = sx * eyeX;
        ctx.beginPath(); ctx.moveTo(cx - r * 0.07, eyeY - r * 0.07); ctx.lineTo(cx + r * 0.07, eyeY + r * 0.07); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(cx + r * 0.07, eyeY - r * 0.07); ctx.lineTo(cx - r * 0.07, eyeY + r * 0.07); ctx.stroke();
      }
      ctx.beginPath(); ctx.arc(0, r * 0.26, r * 0.08, 0, TAU); ctx.stroke();
    } else if (expression === 'defend' || expression === 'smirk') {
      for (const sx of [-1, 1]) {
        ctx.beginPath(); ctx.moveTo(sx * eyeX - r * 0.09, eyeY); ctx.lineTo(sx * eyeX + r * 0.09, eyeY); ctx.stroke();
      }
      ctx.beginPath();
      if (expression === 'smirk') ctx.arc(r * 0.04, r * 0.13, r * 0.12, 0.1, Math.PI * 0.72);
      else ctx.moveTo(-r * 0.08, r * 0.18), ctx.lineTo(r * 0.08, r * 0.18);
      ctx.stroke();
    } else if (expression === 'manaFull' || expression === 'dash') {
      ctx.fillStyle = expression === 'manaFull' ? '#c084fc' : '#67e8f9';
      for (const sx of [-1, 1]) {
        ctx.beginPath(); ctx.arc(sx * eyeX, eyeY, r * 0.1, 0, TAU); ctx.fill();
      }
      ctx.beginPath(); ctx.arc(0, r * 0.14, r * 0.12, 0.15, Math.PI - 0.15); ctx.stroke();
    } else {
      for (const sx of [-1, 1]) {
        ctx.beginPath(); ctx.arc(sx * eyeX, eyeY, r * 0.08, 0, TAU); ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath(); ctx.arc(sx * eyeX - r * 0.025, eyeY - r * 0.025, r * 0.03, 0, TAU); ctx.fill();
        ctx.fillStyle = '#182b25';
      }
      ctx.beginPath(); ctx.arc(0, r * 0.12, r * 0.14, 0.25, Math.PI - 0.25); ctx.stroke();
    }

    // Orbiting mana wisp when mana >= 25%
    if (manaRatio >= 0.25) {
      const mx = Math.cos(time * 2.8) * r * 1.18;
      const my = Math.sin(time * 2.8) * r * 1.18;
      ctx.fillStyle = manaRatio >= 1 ? '#e879f9' : '#60a5fa';
      ctx.beginPath(); ctx.arc(mx, my, Math.max(3, r * 0.16), 0, TAU); ctx.fill();
    }
    ctx.restore();
  }

  // High-detail procedural rigs for all 8 Million-HP World Raid Bosses
  function drawRaidBossRig(ctx, x, y, radius, { bossId = 'raid.sunlitBeetle', time = 0, hpRatio = 1, staggered = false, parts = [], color = '#f59e0b' } = {}) {
    ctx.save();
    ctx.translate(x, y);
    const breath = 1 + Math.sin(time * (staggered ? 1.5 : 3.1)) * 0.035;
    if (staggered) ctx.rotate(Math.sin(time * 18) * 0.04);
    ctx.scale(breath, 2 - breath);

    // Ground shadow
    ctx.fillStyle = 'rgba(0,0,0,0.34)';
    ctx.beginPath(); ctx.ellipse(0, radius * 0.65, radius * 1.05, radius * 0.42, 0, 0, TAU); ctx.fill();

    // Articulated limbs (6 tripod legs for insectoids, tentacles for sea/hive, thrusters for titan)
    const isMech = bossId.includes('clockwork');
    const isDragon = bossId.includes('eclipseDragon');
    const isWorm = bossId.includes('sandWorm');
    const isCrab = bossId.includes('tidalCrab');
    const limbCount = isWorm ? 0 : (isDragon ? 4 : 6);
    ctx.strokeStyle = isMech ? '#475569' : '#1e293b';
    ctx.lineWidth = Math.max(4, radius * 0.14);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (let i = 0; i < limbCount; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const row = Math.floor(i / 2);
      const phase = time * 4 + row * 1.4 + (side > 0 ? Math.PI : 0);
      const swing = Math.sin(phase) * radius * 0.18;
      const sx = side * radius * 0.55;
      const sy = (row - 1) * radius * 0.34;
      const kx = side * (radius * 1.02 + swing * 0.35);
      const ky = sy + swing * 0.5 - radius * 0.1;
      const fx = side * radius * 1.28;
      const fy = sy + swing + radius * 0.16;
      ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(kx, ky); ctx.lineTo(fx, fy); ctx.stroke();
    }

    // Translucent veined wings for Beetle / Scarab / Dragon
    if (bossId.includes('Beetle') || bossId.includes('Scarab') || isDragon) {
      const flap = Math.sin(time * (isDragon ? 5.2 : 8)) * 0.22;
      for (const side of [-1, 1]) {
        const broken = parts[side < 0 ? 0 : 1]?.broken;
        if (broken) continue;
        ctx.save();
        ctx.rotate(side * (0.62 + flap));
        ctx.fillStyle = isDragon ? 'rgba(192,132,252,0.42)' : 'rgba(253,224,71,0.34)';
        ctx.strokeStyle = isDragon ? '#e9d5ff' : '#fef08a';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.ellipse(side * radius * 0.72, -radius * 0.12, radius * 0.92, radius * 0.36, side * 0.25, 0, TAU);
        ctx.fill(); ctx.stroke();
        ctx.restore();
      }
    }

    // Rotating outer clockwork ring for Titan or Eclipse Dragon
    if (isMech || isDragon) {
      ctx.save();
      ctx.rotate(time * (isMech ? 1.1 : -0.9));
      ctx.strokeStyle = isMech ? '#cbd5e1' : '#c084fc';
      ctx.lineWidth = 4;
      const teeth = 12;
      for (let i = 0; i < teeth; i++) {
        const a = (i / teeth) * TAU;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * radius * 0.88, Math.sin(a) * radius * 0.88);
        ctx.lineTo(Math.cos(a) * radius * 1.16, Math.sin(a) * radius * 1.16);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Huge pincers for Crab
    if (isCrab) {
      for (const side of [-1, 1]) {
        const broken = parts[side < 0 ? 0 : 1]?.broken;
        if (broken) continue;
        ctx.save();
        ctx.translate(side * radius * 0.92, radius * 0.38);
        ctx.rotate(side * (-0.35 + Math.sin(time * 3) * 0.12));
        ctx.fillStyle = '#0ea5e9';
        ctx.strokeStyle = '#082f49';
        ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(0, 0, radius * 0.42, 0.3, TAU - 0.3); ctx.lineTo(0, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.restore();
      }
    }

    // Sandworm segmented coils
    if (isWorm) {
      for (let s = 4; s >= 1; s--) {
        const sx = Math.sin(time * 2.1 + s * 0.9) * radius * 0.25;
        const sy = s * radius * 0.36;
        ctx.fillStyle = s % 2 ? '#d97706' : '#b45309';
        ctx.strokeStyle = '#451a03';
        ctx.lineWidth = 2.5;
        ctx.beginPath(); ctx.arc(sx, sy, radius * (0.95 - s * 0.12), 0, TAU); ctx.fill(); ctx.stroke();
      }
    }

    // Main carapace body
    const bg = ctx.createRadialGradient(-radius * 0.28, -radius * 0.28, radius * 0.1, 0, 0, radius);
    bg.addColorStop(0, '#fff7ed');
    bg.addColorStop(0.32, color);
    bg.addColorStop(1, '#182625');
    ctx.fillStyle = bg;
    ctx.strokeStyle = staggered ? '#67e8f9' : '#0f1c1a';
    ctx.lineWidth = staggered ? 4.5 : 3;
    ctx.beginPath(); ctx.arc(0, 0, radius * 0.86, 0, TAU); ctx.fill(); ctx.stroke();

    // Damage cracks when <60% or <30% HP
    if (hpRatio < 0.6) {
      ctx.strokeStyle = hpRatio < 0.3 ? 'rgba(255,90,60,0.9)' : 'rgba(255,235,180,0.75)';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(-radius * 0.3, -radius * 0.25);
      ctx.lineTo(0, -radius * 0.05);
      ctx.lineTo(radius * 0.28, radius * 0.3);
      if (hpRatio < 0.3) {
        ctx.moveTo(0, -radius * 0.05);
        ctx.lineTo(-radius * 0.42, radius * 0.22);
      }
      ctx.stroke();
    }

    // Dorsal crown horn & curved mandibles for imposing raid silhouette
    ctx.strokeStyle = staggered ? '#67e8f9' : '#fef08a';
    ctx.lineWidth = Math.max(3, radius * 0.08);
    ctx.lineCap = 'round';
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(side * radius * 0.28, -radius * 0.72);
      ctx.quadraticCurveTo(side * radius * 0.56, -radius * 1.18, side * radius * 0.18, -radius * 1.24);
      ctx.stroke();
      ctx.fillStyle = '#fef3c7';
      ctx.beginPath();
      ctx.moveTo(side * radius * 0.26, radius * 0.68);
      ctx.quadraticCurveTo(side * radius * 0.48, radius * 1.04, side * radius * 0.08, radius * 1.08);
      ctx.quadraticCurveTo(side * radius * 0.16, radius * 0.84, side * radius * 0.1, radius * 0.72);
      ctx.closePath();
      ctx.fill();
    }
    // Pulsing core rune emblem
    ctx.save();
    ctx.globalAlpha = 0.5 + Math.sin(time * 4.5) * 0.28;
    ctx.strokeStyle = '#fff8dc';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(0, radius * 0.22, radius * 0.22, 0, TAU); ctx.stroke();
    ctx.restore();

    // Boss eyes
    for (const side of [-1, 1]) {
      ctx.fillStyle = staggered ? '#bae6fd' : '#fef08a';
      ctx.beginPath(); ctx.ellipse(side * radius * 0.28, -radius * 0.14, radius * 0.12, radius * 0.15, side * 0.2, 0, TAU); ctx.fill();
      ctx.fillStyle = '#111827';
      ctx.beginPath(); ctx.arc(side * radius * 0.28, -radius * 0.12, radius * 0.05, 0, TAU); ctx.fill();
    }
    ctx.restore();
  }

  // 6-Axis Combat Radar Canvas Drawer
  function drawRadar(canvas, stats) {
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const w = canvas.width, h = canvas.height;
    const cx = w / 2, cy = h / 2, maxR = Math.min(w, h) * 0.34;
    ctx.clearRect(0, 0, w, h);
    const axes = [
      { key: 'dps', label: '输出' },
      { key: 'ehp', label: '生存' },
      { key: 'mobility', label: '机动' },
      { key: 'sustain', label: '续航' },
      { key: 'control', label: '控场' },
      { key: 'coop', label: '协战' },
    ];
    // Grid rings
    for (let ring = 1; ring <= 4; ring++) {
      const rr = maxR * (ring / 4);
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = -Math.PI / 2 + (i / 6) * TAU;
        const px = cx + Math.cos(a) * rr, py = cy + Math.sin(a) * rr;
        if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.strokeStyle = 'rgba(207,183,129,0.22)';
      ctx.lineWidth = 1;
      ctx.stroke();
    }
    // Axes + labels
    ctx.font = '600 11px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    axes.forEach((ax, i) => {
      const a = -Math.PI / 2 + (i / 6) * TAU;
      ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(a) * maxR, cy + Math.sin(a) * maxR);
      ctx.strokeStyle = 'rgba(207,183,129,0.22)'; ctx.stroke();
      ctx.fillStyle = '#f2e6c8';
      ctx.fillText(`${ax.label} ${Math.round(stats[ax.key] || 0)}`, cx + Math.cos(a) * (maxR + 24), cy + Math.sin(a) * (maxR + 18));
    });
    // Data polygon
    ctx.beginPath();
    axes.forEach((ax, i) => {
      const v = Math.max(0.08, Math.min(1, (stats[ax.key] || 0) / 100));
      const a = -Math.PI / 2 + (i / 6) * TAU;
      const px = cx + Math.cos(a) * maxR * v, py = cy + Math.sin(a) * maxR * v;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    });
    ctx.closePath();
    ctx.fillStyle = 'rgba(123,226,165,0.28)';
    ctx.strokeStyle = '#7be2a5';
    ctx.lineWidth = 2;
    ctx.fill(); ctx.stroke();
  }

  g.PetalV3Models = Object.freeze({ RARITY_STYLES, drawFlowerAvatar, drawRaidBossRig, drawRadar });
})(globalThis);
