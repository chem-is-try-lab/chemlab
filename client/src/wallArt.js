import * as T from 'three';

export const WALL_ART_ITEM_SET = new Set([
  'led_screen',
  'neon_molecule_art',
  'wall_blackboard',
  'wall_whiteboard',
  'wall_clock_classic',
  'wall_clock_modern',
  'wall_clock_digital',
  'wall_timetable',
  'wall_sconce_lamp',
  'wall_neon_light',
  'wall_banner',
  'wall_poster_safety',
  'wall_poster_periodic',
  'wall_art_molecular',
  'wall_frame_honor',
  'wall_poster_flame'
]);

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

function drawLedTvFrame(ctx, w, h, t, accent = '#22D3EE') {
  const sceneIdx = Math.floor(t / 4) % 4;
  const localT = t % 4;

  // Deep OLED background
  const bg = ctx.createLinearGradient(0, 0, w, h);
  bg.addColorStop(0, '#071324');
  bg.addColorStop(1, '#0F2537');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Subtle scanlines / grid
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.08)';
  ctx.lineWidth = 1;
  for (let x = 0; x < w; x += 32) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
    ctx.stroke();
  }
  for (let y = 0; y < h; y += 32) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }

  // Top live telemetry bar
  ctx.fillStyle = 'rgba(15, 118, 110, 0.45)';
  ctx.fillRect(0, 0, w, 46);
  ctx.fillStyle = '#34D399';
  ctx.beginPath();
  ctx.arc(24, 23, 6 + Math.sin(t * 5) * 1.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#F8FAFC';
  ctx.font = '800 18px sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('STAR CHEMLAB · LIVE', 40, 24);
  ctx.textAlign = 'right';
  ctx.fillStyle = accent;
  ctx.font = '700 15px monospace';
  const labels = ['3D MOLECULE', 'PERIODIC LAB', 'TITRATION pH', 'TELEMETRY'];
  ctx.fillText(labels[sceneIdx], w - 18, 24);

  if (sceneIdx === 0) {
    // Scene 0: Rotating Benzene + orbital rings
    const cx = w * 0.36;
    const cy = h * 0.56;
    const r = 74;
    ctx.save();
    ctx.translate(cx, cy);
    for (let k = 0; k < 2; k++) {
      ctx.save();
      ctx.rotate(t * (k === 0 ? 0.7 : -0.5) + k * 0.8);
      ctx.strokeStyle = k === 0 ? 'rgba(56, 189, 248, 0.55)' : 'rgba(251, 191, 36, 0.55)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 1.4, r * 0.55, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    ctx.rotate(t * 0.45);
    ctx.strokeStyle = '#38BDF8';
    ctx.lineWidth = 5;
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3;
      const px = Math.cos(a) * r;
      const py = Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.stroke();
    ctx.strokeStyle = '#FBBF24';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.55, 0, Math.PI * 2);
    ctx.stroke();
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3;
      ctx.fillStyle = i % 2 === 0 ? '#34D399' : '#F472B6';
      ctx.beginPath();
      ctx.arc(Math.cos(a) * r, Math.sin(a) * r, 9, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    ctx.textAlign = 'left';
    ctx.fillStyle = '#E2E8F0';
    ctx.font = '800 22px sans-serif';
    ctx.fillText('Benzene C₆H₆', w * 0.62, h * 0.40);
    ctx.fillStyle = '#34D399';
    ctx.font = '700 16px sans-serif';
    ctx.fillText('Delocalized π-ring', w * 0.62, h * 0.52);
    ctx.fillStyle = '#FBBF24';
    ctx.fillText('Bond Angle: 120°', w * 0.62, h * 0.64);
    ctx.fillStyle = '#94A3B8';
    ctx.fillText('Aromatic Stability', w * 0.62, h * 0.76);
  } else if (sceneIdx === 1) {
    // Scene 1: Color-coded Periodic Table highlight
    const cols = ['#EF4444', '#F59E0B', '#10B981', '#06B6D4', '#3B82F6', '#8B5CF6', '#EC4899'];
    const syms = [
      'H', 'Li', 'Be', 'B', 'C', 'N', 'O', 'F',
      'Na', 'Mg', 'Al', 'Si', 'P', 'S', 'Cl', 'Ar',
      'K', 'Ca', 'Fe', 'Cu', 'Zn', 'Br', 'Ag', 'Au'
    ];
    const padX = 24;
    const padY = 66;
    const cellW = (w - padX * 2) / 8;
    const cellH = (h - padY - 26) / 3;
    const activeIdx = Math.floor(t * 2.5) % syms.length;
    syms.forEach((sym, i) => {
      const c = i % 8;
      const r = Math.floor(i / 8);
      const x = padX + c * cellW + 3;
      const y = padY + r * cellH + 3;
      const isHot = i === activeIdx;
      ctx.fillStyle = isHot ? '#FDE047' : cols[(c + r) % cols.length];
      ctx.globalAlpha = isHot ? 1 : 0.82;
      roundRect(ctx, x, y, cellW - 6, cellH - 6, 8);
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.fillStyle = isHot ? '#0F172A' : '#FFFFFF';
      ctx.font = '800 20px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(sym, x + (cellW - 6) / 2, y + (cellH - 6) / 2 + 2);
    });
  } else if (sceneIdx === 2) {
    // Scene 2: Animated Titration Curve
    ctx.strokeStyle = '#64748B';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(64, 72);
    ctx.lineTo(64, h - 44);
    ctx.lineTo(w - 30, h - 44);
    ctx.stroke();

    ctx.fillStyle = '#94A3B8';
    ctx.font = '700 15px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('pH 14', 12, 84);
    ctx.fillText('pH 7', 16, h * 0.54);
    ctx.fillText('pH 1', 16, h - 48);

    const prog = Math.min(1, localT / 2.6);
    ctx.strokeStyle = '#34D399';
    ctx.lineWidth = 6;
    ctx.beginPath();
    const steps = 60;
    for (let i = 0; i <= steps * prog; i++) {
      const u = i / steps;
      const px = 64 + u * (w - 110);
      const sig = 1 / (1 + Math.exp(-(u - 0.5) * 18));
      const py = (h - 54) - sig * (h - 140);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();

    ctx.fillStyle = '#FBBF24';
    ctx.font = '800 18px sans-serif';
    ctx.fillText('Equivalence Point: pH 7.00', 100, 96);
  } else {
    // Scene 3: STAR CHEMLAB Telemetry Dashboard
    const cards = [
      { label: 'ACTIVE REACTION', val: 'Esterification', col: '#34D399' },
      { label: 'TEMP PROBE', val: `${(78 + Math.sin(t * 2) * 1.4).toFixed(1)} °C`, col: '#FBBF24' },
      { label: 'YIELD ESTIMATE', val: '94.2%', col: '#38BDF8' },
      { label: 'SAFETY STATUS', val: 'OPTIMAL', col: '#A78BFA' }
    ];
    cards.forEach((cd, i) => {
      const x = 24 + (i % 2) * ((w - 60) / 2 + 12);
      const y = 68 + Math.floor(i / 2) * ((h - 92) / 2 + 8);
      const cw = (w - 60) / 2;
      const ch = (h - 92) / 2 - 8;
      ctx.fillStyle = 'rgba(255,255,255,0.08)';
      roundRect(ctx, x, y, cw, ch, 12);
      ctx.fill();
      ctx.strokeStyle = cd.col;
      ctx.lineWidth = 2.5;
      ctx.stroke();
      ctx.textAlign = 'left';
      ctx.fillStyle = '#94A3B8';
      ctx.font = '700 13px sans-serif';
      ctx.fillText(cd.label, x + 16, y + 30);
      ctx.fillStyle = cd.col;
      ctx.font = '800 24px sans-serif';
      ctx.fillText(cd.val, x + 16, y + 72);
    });
  }
}

function drawClockFace(ctx, w, h, kind, accent = '#0F766E') {
  const now = new Date();
  const sec = now.getSeconds() + now.getMilliseconds() / 1000;
  const min = now.getMinutes() + sec / 60;
  const hr = (now.getHours() % 12) + min / 60;

  ctx.clearRect(0, 0, w, h);
  if (kind === 'wall_clock_digital') {
    ctx.fillStyle = '#0F172A';
    roundRect(ctx, 8, 8, w - 16, h - 16, 22);
    ctx.fill();
    ctx.strokeStyle = accent;
    ctx.lineWidth = 6;
    ctx.stroke();

    const hh = String(now.getHours()).padStart(2, '0');
    const mm = String(now.getMinutes()).padStart(2, '0');
    const ss = String(now.getSeconds()).padStart(2, '0');
    ctx.fillStyle = '#38BDF8';
    ctx.font = '900 72px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`${hh}:${mm}`, w * 0.5, h * 0.44);
    ctx.fillStyle = '#34D399';
    ctx.font = '800 28px monospace';
    ctx.fillText(`:${ss} · LAB TIME`, w * 0.5, h * 0.74);
    return;
  }

  const cx = w * 0.5;
  const cy = h * 0.5;
  const r = Math.min(w, h) * 0.43;

  ctx.fillStyle = kind === 'wall_clock_modern' ? '#F0FDFA' : '#FFFDF5';
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = kind === 'wall_clock_modern' ? '#0D9488' : '#B45309';
  ctx.lineWidth = 10;
  ctx.stroke();

  // Hour ticks
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI) / 6 - Math.PI / 2;
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = i % 3 === 0 ? 5 : 2.5;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * r * 0.80, cy + Math.sin(a) * r * 0.80);
    ctx.lineTo(cx + Math.cos(a) * r * 0.92, cy + Math.sin(a) * r * 0.92);
    ctx.stroke();
  }

  // Hands
  const drawHand = (ang, len, lw, col) => {
    ctx.strokeStyle = col;
    ctx.lineWidth = lw;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(ang - Math.PI / 2) * len, cy + Math.sin(ang - Math.PI / 2) * len);
    ctx.stroke();
  };
  drawHand((hr * Math.PI) / 6, r * 0.52, 8, '#0F172A');
  drawHand((min * Math.PI) / 30, r * 0.72, 5.5, '#0F766E');
  drawHand((sec * Math.PI) / 30, r * 0.80, 2.5, '#EF4444');
  ctx.fillStyle = '#D97706';
  ctx.beginPath();
  ctx.arc(cx, cy, 7, 0, Math.PI * 2);
  ctx.fill();
}

function drawStaticWallArtwork(ctx, w, h, itemId, accent = '#0F766E', primary = '#1E293B') {
  ctx.clearRect(0, 0, w, h);

  if (itemId === 'wall_poster_safety') {
    ctx.fillStyle = '#FFFDF7';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#0F766E';
    ctx.fillRect(0, 0, w, 78);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '900 28px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('LAB SAFETY RULES', w / 2, 48);

    const rules = [
      ['1. Wear Safety Goggles', '#0284C7'],
      ['2. Lab Coat & Gloves On', '#059669'],
      ['3. No Food or Drinks', '#D97706'],
      ['4. Wash Hands & Glassware', '#7C3AED'],
      ['5. Report Spills Immediately', '#DC2626']
    ];
    rules.forEach(([txt, col], idx) => {
      const y = 104 + idx * 74;
      ctx.fillStyle = col;
      roundRect(ctx, 24, y, w - 48, 56, 12);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(54, y + 28, 16, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = col;
      ctx.font = '900 18px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(String(idx + 1), 54, y + 34);
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '800 20px sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(txt.slice(3), 84, y + 35);
    });
    return;
  }

  if (itemId === 'wall_banner') {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, accent || '#0F766E');
    g.addColorStop(1, '#0F172A');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);

    // Diagonal heraldic sash
    ctx.fillStyle = 'rgba(251, 191, 36, 0.25)';
    ctx.beginPath();
    ctx.moveTo(0, h * 0.25);
    ctx.lineTo(w, h * 0.08);
    ctx.lineTo(w, h * 0.26);
    ctx.lineTo(0, h * 0.43);
    ctx.closePath();
    ctx.fill();

    // Gold border
    ctx.strokeStyle = '#FBBF24';
    ctx.lineWidth = 12;
    ctx.strokeRect(14, 14, w - 28, h - 28);

    // Crest circle + flask
    ctx.fillStyle = '#FFFBEB';
    ctx.beginPath();
    ctx.arc(w / 2, h * 0.38, 72, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#F59E0B';
    ctx.lineWidth = 6;
    ctx.stroke();

    ctx.fillStyle = '#0D9488';
    ctx.beginPath();
    ctx.moveTo(w / 2 - 14, h * 0.30);
    ctx.lineTo(w / 2 + 14, h * 0.30);
    ctx.lineTo(w / 2 + 36, h * 0.45);
    ctx.lineTo(w / 2 - 36, h * 0.45);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#FDE047';
    ctx.font = '900 32px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('STAR CHEMLAB', w / 2, h * 0.66);
    ctx.fillStyle = '#E2E8F0';
    ctx.font = '700 20px sans-serif';
    ctx.fillText('EXCELLENCE IN CHEMISTRY', w / 2, h * 0.76);
    return;
  }

  if (itemId === 'wall_blackboard') {
    ctx.fillStyle = '#14382B';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#8B5A2B';
    ctx.lineWidth = 16;
    ctx.strokeRect(8, 8, w - 16, h - 16);

    ctx.textAlign = 'left';
    ctx.fillStyle = '#FDE68A';
    ctx.font = '800 24px sans-serif';
    ctx.fillText('HKDSE Chemistry · Today', 34, 58);

    ctx.fillStyle = '#FFFFFF';
    ctx.font = '700 22px monospace';
    ctx.fillText('HCl(aq) + NaOH(aq) -> NaCl + H2O', 34, 118);
    ctx.fillStyle = '#6EE7B7';
    ctx.fillText('ΔH = -57.3 kJ mol⁻¹', 34, 162);
    ctx.fillStyle = '#93C5FD';
    ctx.fillText('PV = nRT   |   pH = -log[H⁺]', 34, 212);

    // Chalk flask sketch
    ctx.strokeStyle = '#F9A8D4';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(w - 110, 120);
    ctx.lineTo(w - 86, 120);
    ctx.lineTo(w - 64, 220);
    ctx.lineTo(w - 132, 220);
    ctx.closePath();
    ctx.stroke();
    return;
  }

  if (itemId === 'wall_whiteboard') {
    ctx.fillStyle = '#F8FAFC';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#94A3B8';
    ctx.lineWidth = 12;
    ctx.strokeRect(6, 6, w - 12, h - 12);

    ctx.textAlign = 'left';
    ctx.fillStyle = '#0F172A';
    ctx.font = '800 24px sans-serif';
    ctx.fillText('Organic Synthesis Pathway', 32, 54);

    // Reaction boxes
    ctx.fillStyle = '#DBEAFE';
    roundRect(ctx, 32, 92, 130, 54, 10);
    ctx.fill();
    ctx.fillStyle = '#1D4ED8';
    ctx.font = '800 20px sans-serif';
    ctx.fillText('Alkene', 62, 126);

    ctx.fillStyle = '#0F172A';
    ctx.fillText('──▶', 174, 126);

    ctx.fillStyle = '#D1FAE5';
    roundRect(ctx, 226, 92, 140, 54, 10);
    ctx.fill();
    ctx.fillStyle = '#047857';
    ctx.fillText('Alcohol', 256, 126);

    ctx.fillStyle = '#0F172A';
    ctx.fillText('──▶', 376, 126);

    ctx.fillStyle = '#FEF3C7';
    roundRect(ctx, 422, 92, 120, 54, 10);
    ctx.fill();
    ctx.fillStyle = '#B45309';
    ctx.fillText('Ester', 456, 126);

    // pH rainbow strip
    const phCols = ['#EF4444', '#F97316', '#FACC15', '#22C55E', '#06B6D4', '#3B82F6', '#7C3AED'];
    phCols.forEach((c, i) => {
      ctx.fillStyle = c;
      ctx.fillRect(32 + i * 64, 200, 62, 26);
    });
    ctx.fillStyle = '#475569';
    ctx.font = '700 16px sans-serif';
    ctx.fillText('pH 1 ────────── 7 ────────── 14', 34, 254);

    // Magnets
    ['#EF4444', '#3B82F6', '#10B981'].forEach((mc, i) => {
      ctx.fillStyle = mc;
      ctx.beginPath();
      ctx.arc(w - 50 - i * 38, 44, 12, 0, Math.PI * 2);
      ctx.fill();
    });
    return;
  }

  if (itemId === 'wall_timetable') {
    ctx.fillStyle = '#FFFDF7';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#1D4ED8';
    ctx.fillRect(0, 0, w, 62);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '900 24px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('CHEMISTRY TIMETABLE', w / 2, 40);

    const days = ['MON', 'TUE', 'WED', 'THU', 'FRI'];
    const topics = ['Titration', 'Redox', 'Organic', 'Metals', 'Rates'];
    const cols = ['#DBEAFE', '#D1FAE5', '#FEF3C7', '#FCE7F3', '#EDE9FE'];
    const textCols = ['#1E40AF', '#065F46', '#92400E', '#9D174D', '#5B21B6'];
    days.forEach((d, i) => {
      const x = 18 + i * ((w - 36) / 5);
      const cw = (w - 36) / 5 - 6;
      ctx.fillStyle = '#334155';
      ctx.font = '800 16px sans-serif';
      ctx.fillText(d, x + cw / 2, 92);

      ctx.fillStyle = cols[i];
      roundRect(ctx, x, 110, cw, h - 134, 10);
      ctx.fill();
      ctx.fillStyle = textCols[i];
      ctx.font = '800 16px sans-serif';
      ctx.fillText(topics[i], x + cw / 2, 180);
      ctx.font = '700 14px sans-serif';
      ctx.fillText(`Lab ${i + 1}`, x + cw / 2, 224);
    });
    return;
  }

  if (itemId === 'neon_molecule_art' || itemId === 'wall_neon_light') {
    ctx.fillStyle = '#090D16';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = accent || '#22D3EE';
    ctx.lineWidth = 6;
    ctx.strokeRect(10, 10, w - 20, h - 20);

    const cx = w / 2;
    const cy = h / 2;
    const r = Math.min(w, h) * 0.28;
    ctx.shadowColor = '#22D3EE';
    ctx.shadowBlur = 18;
    ctx.strokeStyle = '#38BDF8';
    ctx.lineWidth = 8;
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3;
      const px = cx + Math.cos(a) * r;
      const py = cy + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.stroke();

    ctx.strokeStyle = '#F472B6';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.56, 0, Math.PI * 2);
    ctx.stroke();
    ctx.shadowBlur = 0;
    return;
  }

  if (itemId === 'wall_sconce_lamp') {
    const g = ctx.createRadialGradient(w / 2, h / 2, 10, w / 2, h / 2, w * 0.5);
    g.addColorStop(0, '#FEF08A');
    g.addColorStop(0.5, '#F59E0B');
    g.addColorStop(1, '#78350F');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    return;
  }

  // 4 NEW WALL ART ITEMS
  if (itemId === 'wall_poster_periodic') {
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#0F172A';
    ctx.fillRect(0, 0, w, 64);
    ctx.fillStyle = '#FBBF24';
    ctx.font = '900 24px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('PERIODIC TABLE OF ELEMENTS', w / 2, 40);

    const palette = ['#EF4444', '#F97316', '#EAB308', '#22C55E', '#06B6D4', '#3B82F6', '#8B5CF6', '#EC4899'];
    const syms = ['H', 'He', 'Li', 'Be', 'B', 'C', 'N', 'O', 'F', 'Ne', 'Na', 'Mg', 'Al', 'Si', 'P', 'S', 'Cl', 'Ar', 'K', 'Ca', 'Fe', 'Cu', 'Zn', 'Ag'];
    const cols = 6;
    const rows = 4;
    const cw = (w - 40) / cols;
    const ch = (h - 90) / rows;
    syms.forEach((s, idx) => {
      const x = 20 + (idx % cols) * cw + 3;
      const y = 76 + Math.floor(idx / cols) * ch + 3;
      ctx.fillStyle = palette[(idx % cols + Math.floor(idx / cols)) % palette.length];
      roundRect(ctx, x, y, cw - 6, ch - 6, 8);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '900 22px sans-serif';
      ctx.fillText(s, x + (cw - 6) / 2, y + (ch - 6) / 2 + 8);
    });
    return;
  }

  if (itemId === 'wall_art_molecular') {
    const g = ctx.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, '#1E1B4B');
    g.addColorStop(1, '#0F766E');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#F8FAFC';
    ctx.lineWidth = 10;
    ctx.strokeRect(18, 18, w - 36, h - 36);

    const nodes = [
      [w * 0.30, h * 0.42, '#38BDF8', 22],
      [w * 0.50, h * 0.30, '#F472B6', 26],
      [w * 0.70, h * 0.42, '#FBBF24', 22],
      [w * 0.64, h * 0.66, '#34D399', 24],
      [w * 0.36, h * 0.66, '#A78BFA', 24]
    ];
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 8;
    ctx.beginPath();
    nodes.forEach(([nx, ny], i) => {
      if (i === 0) ctx.moveTo(nx, ny);
      else ctx.lineTo(nx, ny);
    });
    ctx.closePath();
    ctx.stroke();

    for (const [nx, ny, col, r] of nodes) {
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.arc(nx, ny, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 3;
      ctx.stroke();
    }
    ctx.fillStyle = '#F8FAFC';
    ctx.font = '800 22px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('MOLECULAR GEOMETRY', w / 2, h - 42);
    return;
  }

  if (itemId === 'wall_frame_honor') {
    ctx.fillStyle = '#FFFBEB';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#D97706';
    ctx.lineWidth = 18;
    ctx.strokeRect(12, 12, w - 24, h - 24);
    ctx.strokeStyle = '#FBBF24';
    ctx.lineWidth = 4;
    ctx.strokeRect(28, 28, w - 56, h - 56);

    ctx.fillStyle = '#92400E';
    ctx.font = '900 28px serif';
    ctx.textAlign = 'center';
    ctx.fillText('HONOUR AWARD', w / 2, 100);
    ctx.fillStyle = '#0F766E';
    ctx.font = '800 20px sans-serif';
    ctx.fillText('STAR CHEMLAB SCHOLAR', w / 2, 152);
    ctx.fillStyle = '#64748B';
    ctx.font = '600 16px sans-serif';
    ctx.fillText('Excellence in Experimental Science', w / 2, 198);

    // Gold medal seal
    ctx.fillStyle = '#F59E0B';
    ctx.beginPath();
    ctx.arc(w / 2, 290, 44, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#FEF08A';
    ctx.lineWidth = 5;
    ctx.stroke();
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '900 26px sans-serif';
    ctx.fillText('A+', w / 2, 300);
    return;
  }

  if (itemId === 'wall_poster_flame') {
    ctx.fillStyle = '#0F172A';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#F8FAFC';
    ctx.font = '900 24px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('FLAME TEST SPECTRUM', w / 2, 46);

    const flames = [
      ['Li⁺', 'Crimson', '#EF4444'],
      ['Na⁺', 'Golden', '#FACC15'],
      ['K⁺', 'Lilac', '#C084FC'],
      ['Ca²⁺', 'Brick Red', '#FB923C'],
      ['Cu²⁺', 'Bluish Green', '#10B981']
    ];
    flames.forEach(([ion, cname, col], i) => {
      const y = 78 + i * 78;
      ctx.fillStyle = 'rgba(255,255,255,0.08)';
      roundRect(ctx, 22, y, w - 44, 62, 12);
      ctx.fill();

      // Glowing flame teardrop
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.arc(64, y + 36, 18, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(48, y + 32);
      ctx.lineTo(64, y + 8);
      ctx.lineTo(80, y + 32);
      ctx.closePath();
      ctx.fill();

      ctx.textAlign = 'left';
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '900 22px sans-serif';
      ctx.fillText(ion, 104, y + 38);
      ctx.fillStyle = col;
      ctx.font = '800 18px sans-serif';
      ctx.fillText(cname, 188, y + 38);
    });
  }
}

export function attachWallItemArt(meshGroup, itemId, variantId, variantOverrides = null) {
  if (!meshGroup || !WALL_ART_ITEM_SET.has(itemId)) return;

  // Remove any previous overlay
  const old = meshGroup.getObjectByName('WallArtOverlay');
  if (old) old.parent?.remove(old);

  const box = new T.Box3().setFromObject(meshGroup);
  if (box.isEmpty()) return;
  const size = box.getSize(new T.Vector3());
  const center = box.getCenter(new T.Vector3());

  const isPortrait =
    itemId === 'wall_poster_safety' ||
    itemId === 'wall_banner' ||
    itemId === 'wall_poster_flame';
  const cw = isPortrait ? 384 : 512;
  const ch = isPortrait ? 512 : 384;

  const canvas = document.createElement('canvas');
  canvas.width = cw;
  canvas.height = ch;
  const ctx = canvas.getContext('2d');
  const accent = variantOverrides?.mat_accent?.color || '#0F766E';
  const primary = variantOverrides?.mat_primary?.color || '#1E293B';

  if (itemId === 'led_screen') {
    drawLedTvFrame(ctx, cw, ch, 0, accent);
  } else if (itemId.startsWith('wall_clock_')) {
    drawClockFace(ctx, cw, ch, itemId, accent);
  } else {
    drawStaticWallArtwork(ctx, cw, ch, itemId, accent, primary);
  }

  const tex = new T.CanvasTexture(canvas);
  tex.colorSpace = T.SRGBColorSpace;
  tex.needsUpdate = true;

  const isClock = itemId.startsWith('wall_clock_');
  const planeW = Math.max(0.24, size.x * (isClock ? 0.78 : 0.86));
  const planeH = Math.max(0.24, size.y * (isClock ? 0.78 : 0.84));
  const geo = new T.PlaneGeometry(planeW, planeH);
  const isEmissive = itemId === 'led_screen' || itemId === 'neon_molecule_art' || itemId === 'wall_neon_light' || itemId === 'wall_clock_digital';
  const mat = new T.MeshStandardMaterial({
    map: tex,
    emissive: isEmissive ? new T.Color('#ffffff') : new T.Color('#000000'),
    emissiveMap: isEmissive ? tex : null,
    emissiveIntensity: isEmissive ? 0.55 : 0,
    roughness: itemId === 'led_screen' || itemId === 'wall_whiteboard' ? 0.18 : 0.55,
    metalness: 0.04,
    transparent: isClock
  });

  const plane = new T.Mesh(geo, mat);
  plane.name = 'WallArtOverlay';
  plane.position.set(center.x, center.y, box.max.z + 0.008);

  if (itemId === 'led_screen' || isClock) {
    plane.userData.wallArtAnim = {
      itemId,
      canvas,
      ctx,
      tex,
      accent,
      elapsed: 0,
      accum: 0,
      interval: itemId === 'led_screen' ? 0.10 : 1.0
    };
  }

  meshGroup.add(plane);
}

export function updateWallArtAnimations(root, dt) {
  if (!root || !dt) return;
  root.traverse((obj) => {
    const anim = obj.userData?.wallArtAnim;
    if (!anim) return;
    if (obj.userData.powerOn === false) {
      if (!anim.isOffDrawn) {
        anim.ctx.fillStyle = '#0B1120';
        anim.ctx.fillRect(0, 0, anim.canvas.width, anim.canvas.height);
        anim.ctx.fillStyle = '#475569';
        anim.ctx.font = '700 22px sans-serif';
        anim.ctx.textAlign = 'center';
        anim.ctx.fillText('STANDBY · OFF', anim.canvas.width / 2, anim.canvas.height / 2);
        anim.tex.needsUpdate = true;
        anim.isOffDrawn = true;
      }
      return;
    }
    anim.isOffDrawn = false;
    anim.elapsed += dt;
    anim.accum += dt;
    if (anim.accum < anim.interval) return;
    anim.accum = 0;
    if (anim.itemId === 'led_screen') {
      drawLedTvFrame(anim.ctx, anim.canvas.width, anim.canvas.height, anim.elapsed, anim.accent);
    } else if (anim.itemId.startsWith('wall_clock_')) {
      drawClockFace(anim.ctx, anim.canvas.width, anim.canvas.height, anim.itemId, anim.accent);
    }
    anim.tex.needsUpdate = true;
  });
}
