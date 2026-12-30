// Groma: la interfaz de la app. Corre igual en el navegador (con música de ejemplo)
// y dentro de la app de escritorio, donde lee tus carpetas de verdad.
{
  'use strict';
  const $ = id => document.getElementById(id);
  const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const DPR = Math.min(3, window.devicePixelRatio || 1);
  /* =========================================================
     Groma: la app. El contenido se dibuja en un lienzo y el
     shader le pone encima Pocket Glass: lentes que jalan la luz.
     ========================================================= */
  const appEl = $('app'), glc = $('gl');
  const SDPR = Math.min(1.75, window.devicePixelRatio || 1);
  const scene = document.createElement('canvas'), sg = scene.getContext('2d');
  const blurA = document.createElement('canvas'), blurB = document.createElement('canvas');
  // Mica: la escena reducida dos veces y vuelta a agrandar queda muy difuminada, sin costo en el shader
  function makeBlur() { const w = Math.max(8, Math.round(W / 10)), h = Math.max(8, Math.round(H / 10)); blurA.width = w; blurA.height = h; blurB.width = Math.max(4, w >> 1); blurB.height = Math.max(4, h >> 1); const a = blurA.getContext('2d'), b = blurB.getContext('2d'); a.imageSmoothingQuality = 'high'; b.imageSmoothingQuality = 'high'; b.drawImage(scene, 0, 0, blurB.width, blurB.height); a.drawImage(blurB, 0, 0, w, h); }
  const ON = '#f4f4f6', DIM = 'rgba(244,244,246,0.62)', FAINT = 'rgba(244,244,246,0.38)';
  let W = 0, H = 0, L = {}, hits = [];

  /* ---------- utilidades ---------- */
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const rgba = (hex, a) => { const n = parseInt(hex.slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`; };
  const hash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
  const ROMAN = n => { const m = [[10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']]; let r = ''; for (const [v, s] of m) while (n >= v) { r += s; n -= v; } return r; };
  const fmt = s => (s > 0 && isFinite(s)) ? `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}` : '';
  function rr(g, x, y, w, h, r) { g.beginPath(); g.roundRect(x, y, w, h, r); }
  function fit(g, t, max) { if (g.measureText(t).width <= max) return t; while (t.length > 1 && g.measureText(t + '…').width > max) t = t.slice(0, -1); return t + '…'; }
  function spaced(g, t, x, y, sp, max) {
    if ('letterSpacing' in g) { g.letterSpacing = sp + 'px'; g.fillText(max ? fit(g, t, max) : t, x, y); g.letterSpacing = '0px'; return; }
    let cx = x; for (const ch of t) { g.fillText(ch, cx, y); cx += g.measureText(ch).width + sp; if (max && cx > x + max) break; }
  }
  function wrap(g, t, x, y, maxW, lh, maxLines) {
    const words = t.split(' '); let line = '', n = 0;
    for (const w of words) { const test = line ? line + ' ' + w : w; if (g.measureText(test).width > maxW && line) { g.fillText(line, x, y + n * lh); line = w; n++; if (n >= maxLines) return n; } else line = test; }
    if (line) { g.fillText(line, x, y + n * lh); n++; } return n;
  }
  const grainTile = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'); const d = g.createImageData(128, 128); for (let i = 0; i < d.data.length; i += 4) { const v = Math.random() * 255; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 255; } g.putImageData(d, 0, 0); return c; })();

  /* ---------- portadas de ejemplo: composiciones de disco, no plantillas ---------- */
  function glowAt(g, x, y, r, col, a) { const q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, rgba(col, a)); q.addColorStop(1, rgba(col, 0)); g.fillStyle = q; g.fillRect(0, 0, g.canvas.width, g.canvas.height); }
  function makeCover(al, px = 360) {
    const c = document.createElement('canvas'); c.width = c.height = px; const g = c.getContext('2d');
    const [p0, p1, p2] = al.pal, u = px / 100;
    g.fillStyle = p0; g.fillRect(0, 0, px, px);
    g.textBaseline = 'alphabetic';
    if (al.k === 'sun' || al.k === 'sun2') {
      const sky = g.createLinearGradient(0, 0, 0, px * 0.62); sky.addColorStop(0, p0); sky.addColorStop(1, rgba(p1, 0.85));
      g.fillStyle = sky; g.fillRect(0, 0, px, px * 0.62);
      glowAt(g, 50 * u, 46 * u, 42 * u, p2, 0.55);
      g.save(); g.beginPath(); g.rect(0, 0, px, 62 * u); g.clip();
      g.fillStyle = al.k === 'sun' ? p2 : p1; g.beginPath(); g.arc(50 * u, al.k === 'sun' ? 46 * u : 62 * u, (al.k === 'sun' ? 17 : 26) * u, 0, Math.PI * 2); g.fill();
      if (al.k === 'sun2') { g.fillStyle = p0; for (let i = 0; i < 5; i++) g.fillRect(0, (44 + i * 4) * u, px, (0.8 + i * 0.5) * u); }
      g.restore();
      const sea = g.createLinearGradient(0, 62 * u, 0, px); sea.addColorStop(0, rgba(p1, 0.55)); sea.addColorStop(1, p0);
      g.fillStyle = sea; g.fillRect(0, 62 * u, px, 38 * u);
      g.fillStyle = rgba(p2, 0.7); for (let i = 0; i < 9; i++) { const w = (30 - i * 2.6) * u; g.globalAlpha = 0.75 - i * 0.07; g.fillRect(50 * u - w / 2, (64 + i * 3.6) * u, w, 1.1 * u); } g.globalAlpha = 1;
      if (al.k === 'sun') { g.fillStyle = rgba('#ffffff', 0.92); g.font = `italic 400 ${9 * u}px 'DM Serif Display', Georgia, serif`; g.fillText(al.t, 7 * u, 93 * u); g.font = `600 ${3.6 * u}px Inter, sans-serif`; spaced(g, al.a.toUpperCase(), 7 * u, 10 * u, 0.8 * u); }
      else { g.fillStyle = p2; g.font = `400 ${12 * u}px 'Archivo Black', Impact, sans-serif`; g.fillText(al.t.toUpperCase(), 6 * u, 20 * u, 88 * u); g.font = `600 ${3.4 * u}px Inter, sans-serif`; g.fillStyle = rgba('#ffffff', 0.85); g.fillText(al.a, 6 * u, 27 * u); }
    } else if (al.k === 'portrait') {
      glowAt(g, 30 * u, 20 * u, 70 * u, p1, 0.6); glowAt(g, 80 * u, 90 * u, 60 * u, p2, 0.35);
      g.save(); g.shadowColor = p2; g.shadowBlur = 6 * u;
      g.fillStyle = p0; g.beginPath(); g.arc(52 * u, 46 * u, 15 * u, 0, Math.PI * 2); g.fill();
      g.beginPath(); g.moveTo(18 * u, 100 * u); g.bezierCurveTo(22 * u, 72 * u, 36 * u, 64 * u, 52 * u, 64 * u); g.bezierCurveTo(68 * u, 64 * u, 82 * u, 72 * u, 86 * u, 100 * u); g.fill(); g.restore();
      g.fillStyle = rgba('#ffffff', 0.92); g.font = `400 ${14 * u}px 'DM Serif Display', Georgia, serif`; g.textAlign = 'center'; g.fillText(al.t, 50 * u, 22 * u); g.textAlign = 'left';
    } else if (al.k === 'orbit') {
      glowAt(g, 70 * u, 30 * u, 70 * u, p1, 0.45);
      g.strokeStyle = rgba(p2, 0.35); g.lineWidth = 0.35 * u; for (let i = 1; i < 9; i++) { g.beginPath(); g.ellipse(46 * u, 54 * u, i * 6 * u, i * 2.4 * u, -0.25, 0, Math.PI * 2); g.stroke(); }
      const pl = g.createRadialGradient(40 * u, 46 * u, 1 * u, 46 * u, 54 * u, 14 * u); pl.addColorStop(0, p2); pl.addColorStop(1, p1);
      g.fillStyle = pl; g.beginPath(); g.arc(46 * u, 54 * u, 13 * u, 0, Math.PI * 2); g.fill();
      g.fillStyle = p2; g.beginPath(); g.arc(78 * u, 44 * u, 2.2 * u, 0, Math.PI * 2); g.fill();
      g.fillStyle = rgba('#ffffff', 0.9); g.font = `500 ${5 * u}px 'Space Grotesk', Inter, sans-serif`; g.fillText(al.t.toLowerCase(), 7 * u, 92 * u); g.fillStyle = rgba('#ffffff', 0.6); g.fillText(al.a.toLowerCase(), 7 * u, 12 * u);
    } else if (al.k === 'grid') {
      const q = (x, y, r, a0, col) => { g.fillStyle = col; g.beginPath(); g.moveTo(x, y); g.arc(x, y, r, a0, a0 + Math.PI / 2); g.closePath(); g.fill(); };
      g.fillStyle = p1; g.fillRect(0, 0, 50 * u, 50 * u); q(50 * u, 50 * u, 50 * u, Math.PI, p2);
      q(50 * u, 50 * u, 50 * u, 0, p1); g.fillStyle = p2; g.beginPath(); g.arc(75 * u, 25 * u, 12 * u, 0, Math.PI * 2); g.fill();
      q(0, 100 * u, 30 * u, -Math.PI / 2, p2);
      g.fillStyle = p0; g.font = `400 ${8.5 * u}px 'Archivo Black', Impact, sans-serif`; g.fillText(al.t.toUpperCase(), 54 * u, 93 * u, 42 * u);
    } else if (al.k === 'type') {
      glowAt(g, 50 * u, 60 * u, 80 * u, p1, 0.4);
      const gd = g.createLinearGradient(0, 10 * u, 0, 110 * u); gd.addColorStop(0, p2); gd.addColorStop(1, p1);
      g.fillStyle = gd; g.font = `400 ${118 * u}px 'DM Serif Display', Georgia, serif`; g.fillText(al.t[0], 10 * u, 104 * u);
      g.fillStyle = rgba('#ffffff', 0.9); g.font = `600 ${3.6 * u}px Inter, sans-serif`; spaced(g, `${al.a.toUpperCase()}  ${al.t.toUpperCase()}`, 7 * u, 10 * u, 0.9 * u);
    } else if (al.k === 'type2') {
      g.fillStyle = p1; g.fillRect(0, 0, px, px); glowAt(g, 80 * u, 20 * u, 50 * u, p2, 0.9);
      g.fillStyle = p0; g.font = `400 ${22 * u}px 'Archivo Black', Impact, sans-serif`;
      al.t.toUpperCase().split(' ').forEach((w, i) => g.fillText(w, 6 * u, (40 + i * 22) * u, 90 * u));
      g.fillStyle = p2; g.font = `600 ${3.6 * u}px Inter, sans-serif`; g.fillText(al.a, 7 * u, 94 * u);
    } else if (al.k === 'lines') {
      const sky = g.createLinearGradient(0, 0, 0, 50 * u); sky.addColorStop(0, p0); sky.addColorStop(1, rgba(p1, 0.5)); g.fillStyle = sky; g.fillRect(0, 0, px, 50 * u);
      g.fillStyle = rgba(p0, 1); g.fillRect(0, 50 * u, px, 50 * u);
      g.strokeStyle = p2; g.lineWidth = 0.9 * u;
      [[38, -40], [62, 140]].forEach(([vx, bx]) => { g.beginPath(); g.moveTo(50 * u, 50 * u); g.lineTo(bx * u, 100 * u); g.stroke(); });
      for (let i = 0; i < 10; i++) { const t = Math.pow(i / 10, 2), y = 50 + t * 50, hw = t * 90; g.globalAlpha = 0.25 + t * 0.6; g.fillStyle = p1; g.fillRect((50 - hw) * u, y * u, hw * 2 * u, (0.4 + t * 1.6) * u); } g.globalAlpha = 1;
      g.fillStyle = rgba('#ffffff', 0.9); g.font = `500 ${5.6 * u}px 'Space Grotesk', Inter, sans-serif`; g.fillText(al.t, 7 * u, 14 * u); g.fillStyle = rgba('#ffffff', 0.6); g.font = `500 ${3.6 * u}px 'Space Grotesk', Inter, sans-serif`; g.fillText(al.a, 7 * u, 20 * u);
    }
    // grano y viñeta, como una funda impresa
    g.save(); g.globalAlpha = 0.07; g.globalCompositeOperation = 'overlay'; g.fillStyle = g.createPattern(grainTile, 'repeat'); g.fillRect(0, 0, px, px); g.restore();
    const vg = g.createRadialGradient(50 * u, 50 * u, 30 * u, 50 * u, 50 * u, 75 * u); vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.35)'); g.fillStyle = vg; g.fillRect(0, 0, px, px);
    return c;
  }
  // foto del artista: en la app sale de Wikimedia Commons por el enlace de MusicBrainz; aquí, un retrato de ejemplo
  const HERO = { c: document.createElement('canvas') }, ARTC = new Map();
  function artistArt(name, soft) {
    const ck = name + (soft ? '|s' : ''); if (ARTC.has(ck)) return ARTC.get(ck);
    const al = LIB.albums.find(a => a.a === name) || LIB.albums[0], P = al.pal3 || [[0.3, 0.3, 0.35], [0.5, 0.4, 0.3], [0.2, 0.3, 0.5]];
    const c = (k, m = 1) => `rgb(${P[k].map(v => clamp(v * m, 0, 1) * 255 | 0).join(',')})`;
    // retrato de ejemplo: silueta con luz de borde, en los colores del artista
    const s0 = document.createElement('canvas'); s0.width = s0.height = 96; const a = s0.getContext('2d'), side = hash(name) % 2 ? 1 : -1, hx = 48 + side * 6;
    const bg = a.createLinearGradient(0, 0, 96, 96); bg.addColorStop(0, c(2, 0.9)); bg.addColorStop(1, c(1, 0.42)); a.fillStyle = bg; a.fillRect(0, 0, 96, 96);
    const glow = a.createRadialGradient(hx + side * 22, 24, 0, hx + side * 22, 24, 60); glow.addColorStop(0, c(1, 1.3)); glow.addColorStop(1, 'rgba(0,0,0,0)'); a.globalAlpha = 0.55; a.fillStyle = glow; a.fillRect(0, 0, 96, 96); a.globalAlpha = 1;
    const fig = new Path2D(); fig.ellipse(hx, 40, 13, 16, 0, 0, 7); fig.moveTo(hx - 34, 100); fig.bezierCurveTo(hx - 30, 66, hx - 14, 62, hx, 62); fig.bezierCurveTo(hx + 14, 62, hx + 30, 66, hx + 34, 100); fig.closePath(); fig.rect(hx - 5, 50, 10, 14);
    const rim = a.createLinearGradient(hx + side * 30, 0, hx - side * 10, 0); rim.addColorStop(0, c(1, 1.35)); rim.addColorStop(0.32, 'rgba(10,10,14,0.92)'); rim.addColorStop(1, 'rgba(6,6,9,0.96)');
    a.fillStyle = rim; a.fill(fig);
    const out = document.createElement('canvas'); out.width = out.height = 200; const o = out.getContext('2d'); o.imageSmoothingQuality = 'high';
    if ('filter' in o) { o.filter = soft ? 'blur(3px)' : 'blur(9px)'; o.drawImage(s0, soft ? -8 : -20, soft ? -8 : -20, soft ? 216 : 240, soft ? 216 : 240); o.filter = 'none'; } else o.drawImage(s0, 0, 0, 200, 200);
    ARTC.set(ck, out); return out;
  }
  // letras de un mix apiladas como si hubieran caído: se calcula una vez por nombre y tamaño
  const LCACHE = new Map();
  function lettersOf(name, cell) {
    const key = name + '|' + Math.round(cell); if (LCACHE.has(key)) return LCACHE.get(key);
    const m = document.createElement('canvas').getContext('2d'); let rs = hash(name) || 7; const rnd = () => (rs = (rs * 16807) % 2147483647) / 2147483647;
    const chars = [...name.toUpperCase()].filter(c => c !== ' ');
    m.font = '800 100px Unbounded, Inter, sans-serif'; const tot = chars.reduce((t, ch) => t + Math.max(50, m.measureText(ch).width), 0);
    const fs = Math.round(clamp(cell * 1.3 * 100 / tot, cell * 0.14, cell * 0.25));
    m.font = `800 ${fs}px Unbounded, Inter, sans-serif`;
    const pad = 12, ground = cell - pad, cols = [], list = [];
    let xc = pad, prev = null;
    chars.forEach((ch, i) => {
      const w = Math.max(fs * 0.5, m.measureText(ch).width), h = fs * 0.78;
      // casi todas quedan ladeadas; alguna cae acostada
      let r = (rnd() - 0.5) * 0.75; if (rnd() < 0.16) r = (rnd() < 0.5 ? -1 : 1) * (1.25 + rnd() * 0.3);
      const bw = Math.abs(w * Math.cos(r)) + Math.abs(h * Math.sin(r)), bh = Math.abs(w * Math.sin(r)) + Math.abs(h * Math.cos(r));
      let cx = xc + bw / 2;
      if (prev && rnd() < 0.12) cx = prev.x + (rnd() - 0.5) * bw * 0.5;         // se subió encima de la anterior
      if (cx + bw / 2 > cell - pad) { xc = pad + rnd() * 10; cx = xc + bw / 2; } // ya no cabe: cae sobre la pila desde la izquierda
      let base = ground; cols.forEach(c => { if (Math.abs(c.x - cx) < (c.w + bw) * 0.4) base = Math.min(base, c.top + c.h * 0.22); });
      if (base - bh < cell * 0.4) base = ground - bh * 0.15;
      const cy = base - bh / 2, q = { ch, x: cx, y: cy, r }; cols.push({ x: cx, w: bw, top: base - bh, h: bh }); list.push(q); prev = q;
      xc = Math.max(xc, cx + bw / 2 - bw * 0.06);
    });
    const out = { fs, list }; LCACHE.set(key, out); return out;
  }
  function blurOf(img) {
    const s = document.createElement('canvas'); s.width = s.height = 24; s.getContext('2d').drawImage(img, 0, 0, 24, 24);
    const c = document.createElement('canvas'); c.width = c.height = 160; const g = c.getContext('2d'); g.imageSmoothingQuality = 'high';
    if ('filter' in g) { g.filter = 'blur(10px)'; g.drawImage(s, -20, -20, 200, 200); g.filter = 'none'; } else g.drawImage(s, 0, 0, 160, 160);
    return c;
  }
  function avgColor(img) { const c = document.createElement('canvas'); c.width = c.height = 6; const g = c.getContext('2d'); g.drawImage(img, 0, 0, 6, 6); const d = g.getImageData(0, 0, 6, 6).data; let r = 0, gg = 0, b = 0; for (let i = 0; i < d.length; i += 4) { r += d[i]; gg += d[i + 1]; b += d[i + 2]; } const n = d.length / 4; return [r / n, gg / n, b / n]; }
  function discOf(al, px = 360) {
    const c = document.createElement('canvas'); c.width = c.height = px; const g = c.getContext('2d'), r = px / 2;
    g.fillStyle = '#0b0b0e'; g.beginPath(); g.arc(r, r, r * 0.99, 0, Math.PI * 2); g.fill();
    for (let i = 0; i < 34; i++) { g.strokeStyle = `rgba(255,255,255,${0.035 + (i % 3) * 0.012})`; g.lineWidth = 1; g.beginPath(); g.arc(r, r, r * (0.4 + i * 0.017), 0, Math.PI * 2); g.stroke(); }
    const sh = g.createConicGradient(0.6, r, r); sh.addColorStop(0, 'rgba(255,255,255,0)'); sh.addColorStop(0.08, 'rgba(255,255,255,0.10)'); sh.addColorStop(0.16, 'rgba(255,255,255,0)'); sh.addColorStop(0.58, 'rgba(255,255,255,0)'); sh.addColorStop(0.66, 'rgba(255,255,255,0.08)'); sh.addColorStop(0.74, 'rgba(255,255,255,0)');
    g.fillStyle = sh; g.beginPath(); g.arc(r, r, r * 0.98, 0, Math.PI * 2); g.fill();
    g.save(); g.beginPath(); g.arc(r, r, r * 0.34, 0, Math.PI * 2); g.clip(); g.drawImage(al.cover, r - r * 0.34, r - r * 0.34, r * 0.68, r * 0.68); g.restore();
    g.fillStyle = '#070709'; g.beginPath(); g.arc(r, r, r * 0.025, 0, Math.PI * 2); g.fill();
    return c;
  }

  /* ---------- biblioteca ---------- */
  const SAMPLE = [
    { t: 'Plomada', a: 'Mara Vell', y: 2024, g: 'Indie', k: 'sun', pal: ['#1b0e0b', '#c8583a', '#f7c47c'], tr: ['Manto nocturno', 'Plomada', 'Cuatro pesos', 'Agrimensores', 'La vertical'] },
    { t: 'Órbita baja', a: 'Los Satélites', y: 2023, g: 'Electrónica', k: 'grid', pal: ['#0b1d1a', '#1fbf8f', '#d8f26a'], tr: ['Órbita baja', 'Telemetría', 'Apogeo', 'Ruido blanco', 'Señal'] },
    { t: 'Aurea', a: 'Noa Ferrer', y: 2022, g: 'Jazz', k: 'type', pal: ['#1a1408', '#a8801c', '#f4e3b2'], tr: ['Aurea', 'Contrabajo', 'Luz de sala', 'Tres de la mañana'] },
    { t: 'Nadir', a: 'Mara Vell', y: 2021, g: 'Indie', k: 'portrait', pal: ['#0a101e', '#3a5bd9', '#a9bdff'], tr: ['Nadir', 'Bajo cero', 'Hilo de luz', 'Peso muerto'] },
    { t: 'Tierra baja', a: 'Ciudad Lenta', y: 2020, g: 'Rock en español', k: 'sun2', pal: ['#140a07', '#b8432a', '#ffb35c'], tr: ['Tierra baja', 'Autopista', 'Ceniza', 'Polvo y cal'] },
    { t: 'Cuarto menguante', a: 'Mara Vell', y: 2019, g: 'Indie', k: 'orbit', pal: ['#160a14', '#c2417a', '#f6b3cd'], tr: ['Cuarto menguante', 'Marea', 'Lo que queda'] },
    { t: 'Costa de sal', a: 'Banda Malecón', y: 2018, g: 'Salsa', k: 'type2', pal: ['#0a1a2a', '#2fa3d6', '#ffd166'], tr: ['Costa de sal', 'Malecón', 'Sabor a viernes', 'Cielo abierto'] },
    { t: 'Vía recta', a: 'Mara Vell', y: 2017, g: 'Indie', k: 'lines', pal: ['#0d100d', '#6aa84f', '#eaf5cf'], tr: ['Vía recta', 'Plano', 'Norte', 'Sin curvas'] }
  ];
  let LIB = { albums: [], tracks: [], sample: true };
  function toHsl([r, g, b]) { const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2; if (mx === mn) return [0, 0, l]; const d = mx - mn, s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn); let h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; return [h * 60, s, l]; }
  function fromHsl(h, s, l) { h = ((h % 360) + 360) % 360 / 360; const f = n => { const k = (n + h * 12) % 12, a = s * Math.min(l, 1 - l); return l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)); }; return [f(0), f(8), f(4)]; }
  const css = c => `rgb(${c.map(v => clamp(v, 0, 1) * 255 | 0).join(',')})`;
  // tres colores con carácter de la portada, para la gravedad de color del cristal
  function palOf(img) {
    const c = document.createElement('canvas'); c.width = c.height = 16; const g = c.getContext('2d'); g.drawImage(img, 0, 0, 16, 16);
    const d = g.getImageData(0, 0, 16, 16).data, bins = Array.from({ length: 12 }, () => ({ w: 0, r: 0, g: 0, b: 0 }));
    for (let i = 0; i < d.length; i += 4) {
      const r = d[i] / 255, gg = d[i + 1] / 255, b = d[i + 2] / 255, mx = Math.max(r, gg, b), mn = Math.min(r, gg, b), l = (mx + mn) / 2, sat = mx - mn;
      if (mx === mn) continue;
      let h = mx === r ? (gg - b) / sat : mx === gg ? 2 + (b - r) / sat : 4 + (r - gg) / sat; h = ((h * 60) + 360) % 360;
      const w = sat * (1 - Math.abs(l - 0.55) * 1.4), k = bins[Math.floor(h / 30) % 12];
      if (w <= 0) continue; k.w += w; k.r += r * w; k.g += gg * w; k.b += b * w;
    }
    const top = bins.filter(b => b.w > 0).sort((a, b) => b.w - a.w).slice(0, 3).map(b => [b.r / b.w, b.g / b.w, b.b / b.w]);
    const base = top[0] || [0.8, 0.8, 0.86];
    const [h, sat, l] = toHsl(base), S = Math.max(0.45, sat), Lg = clamp(l, 0.5, 0.68);
    // el color del disco, uno vecino y su complementario: así el cristal combina con la portada
    return [fromHsl(h - 32, S, Lg + 0.05), fromHsl(h, S, Lg), fromHsl(h + 180, S * 0.9, Lg + 0.04)];
  }
  function finishAlbum(al) { al.blur = blurOf(al.cover); al.disc = null; const [r, g, b] = avgColor(al.cover); al.rgb = [r, g, b]; al.pal3 = palOf(al.cover); }
  function buildSample() {
    const albums = [], tracks = [];
    SAMPLE.forEach((s, ai) => {
      const al = { t: s.t, a: s.a, y: s.y, g: s.g, fmt: 'Vinilo 12″', tracks: [] };
      al.cover = makeCover(s); finishAlbum(al);
      s.tr.forEach(t => { al.tracks.push(tracks.length); tracks.push({ t, a: s.a, al: ai, g: s.g, d: 150 + hash(t) % 150, key: s.t + '|' + t }); });
      albums.push(al);
    });
    LIB = { albums, tracks, sample: true };
  }
  buildSample();

  /* ---------- estado ---------- */
  const A = { view: 'lib', phone: false, scroll: { lib: 0, artist: 0, album: 0, now: 0, mix: 0 }, target: { lib: 0, artist: 0, album: 0, now: 0, mix: 0 }, mixId: 'mix', vel: 0, max: 0,
    drawer: false, drawerT: 0, groma: false, playing: false, cur: 0, t: 0, glow: 0, albumId: 0, artist: 'Mara Vell', vinyl: false, vinylT: 0, spin: 0, spinW: 0,
    hover: null, dirty: true, queue: [], recent: [], hole: { x: 0, y: 0, s: 0, v: 0, t: 0 }, holeHold: null, warp: { x: 0, y: 0, a: 0, v: 0 }, gromaT: 0, enter: 0, enterV: 0, panel: false, panelT: 0, hold: 0, mixEdit: {}, mixFall: [], wallRGB: [60, 30, 20], wallTo: [60, 30, 20], pal0: null, pal1: null };
  let PL = [];
  function defaultPL() {
    const k = i => LIB.tracks[i] && LIB.tracks[i].key;
    return [{ name: 'Favoritas', tracks: [0, 6, 10].map(k).filter(Boolean) }, { name: 'Domingo lento', tracks: [11, 12, 21].map(k).filter(Boolean) }];
  }
  let PC = {};
  function seedCounts() { PC = {}; if (LIB.sample) LIB.tracks.forEach(t => { const h = hash(t.key); PC[t.key] = h % 5 === 0 ? 0 : h % 41; }); try { const s = LIB.sample && JSON.parse(localStorage.getItem('groma-pc') || 'null'); if (s) Object.assign(PC, s); } catch (e) {} }
  const saveCounts = () => { if (!LIB.sample) return; try { localStorage.setItem('groma-pc', JSON.stringify(PC)); } catch (e) {} };
  seedCounts();
  try { const s = JSON.parse(localStorage.getItem('groma-pl') || 'null'); PL = Array.isArray(s) && s.length ? s : defaultPL(); } catch (e) { PL = defaultPL(); }
  const savePL = () => { if (!LIB.sample) return; try { localStorage.setItem('groma-pl', JSON.stringify(PL)); } catch (e) {} };
  const trackByKey = k => LIB.tracks.findIndex(t => t.key === k);

  /* ---------- reproducción: archivos reales cuando los hay ---------- */
  // dos reproductores: mientras uno suena, el otro ya tiene cargada la siguiente canción
  const decks = [new Audio(), new Audio()]; let audio = decks[0]; let audioURL = null; let fading = null;
  decks.forEach(d => { d.preload = 'auto'; d.addEventListener('ended', () => { if (d === audio && !fading) next(true); }); d.addEventListener('loadedmetadata', () => { if (d !== audio) return; const tr = LIB.tracks[A.cur]; if (tr) { tr.d = d.duration; A.dirty = true; } }); d.addEventListener('timeupdate', () => { if (d === audio) maybeFade(); }); });
  const vol0 = () => (A.vol == null ? 1 : A.vol);
  // qué canción viene después, sin moverse todavía; next() la usa para que lo cargado coincida
  function peekNext() {
    const cur = LIB.tracks[A.cur]; if (!cur) return -1;
    if (A.peek && A.peek.from === A.cur && A.peek.groma === !!A.groma) return A.peek.i;
    let i;
    if (A.groma) { const pool = LIB.tracks.map((t, k) => k).filter(k => LIB.tracks[k].g === cur.g && !A.recent.includes(k)); i = pool.length ? pool[(Math.random() * pool.length) | 0] : (A.cur + 1) % LIB.tracks.length; }
    else { const q = A.queue.length ? A.queue : LIB.tracks.map((t, k) => k); const k = q.indexOf(A.cur); i = q[(k + 1) % q.length]; }
    A.peek = { from: A.cur, i, groma: !!A.groma }; return i;
  }
  function preloadNext() {
    const i = peekNext(), tr = LIB.tracks[i]; if (!tr || !tr.url) return;
    const other = decks[audio === decks[0] ? 1 : 0];
    if (other.dataset.src !== tr.url && !(fading && fading.from === other)) { other.src = tr.url; other.dataset.src = tr.url; other.load(); }
  }
  // el fundido cruzado: la que termina baja mientras la siguiente sube, durante los segundos de Ajustes
  function maybeFade() {
    if (!S.xfade || fading || !A.playing || !audio.duration || !(S.fade > 0)) return;
    if (audio.duration - audio.currentTime > Math.min(S.fade, audio.duration / 3)) return;
    const from = audio, dur = Math.min(S.fade, audio.duration - audio.currentTime) * 1000;
    fading = { from, t0: performance.now(), dur, v: vol0() };
    next(true);
    const to = audio; to.volume = 0;
    const tick = () => { if (!fading || fading.from !== from) return; const u = Math.min(1, (performance.now() - fading.t0) / fading.dur), e = u * u * (3 - 2 * u); from.volume = fading.v * (1 - e); to.volume = vol0() * e; if (u < 1) requestAnimationFrame(tick); else { from.pause(); from.volume = vol0(); fading = null; preloadNext(); } };
    requestAnimationFrame(tick);
  }
  const tr0 = i => LIB.tracks[i];
  function setTrack(i, autoplay, queue) {
    if (!LIB.tracks[i]) return;
    if (queue) A.queue = queue;
    A.cur = i; A.t = 0; A.glow = 1;
    if (autoplay) { PC[tr0(i).key] = (PC[tr0(i).key] || 0) + 1; saveCounts(); }
    A.recent.push(i); if (A.recent.length > 12) A.recent.shift();
    const tr = LIB.tracks[i], al = LIB.albums[tr.al];
    $('pTitle').textContent = tr.t;
    subLine();
    const pa = $('pArt'); pa.width = pa.height = Math.round(56 * SDPR); pa.getContext('2d').drawImage(al.cover, 0, 0, pa.width, pa.height);
    A.wallTo = al.rgb; A.pal0 = al.pal3; appEl.style.setProperty('--c2', css(al.pal3[1])); appEl.style.setProperty('--c3', css(al.pal3[2]));
    if (tr.url) {
      if (audioURL) { URL.revokeObjectURL(audioURL); audioURL = null; }
      // si la siguiente ya estaba cargada en el otro reproductor, se cambia a él y suena al instante
      const other = decks[audio === decks[0] ? 1 : 0];
      if (fading && fading.from === audio) { audio = other; if (other.dataset.src !== tr.url) { other.src = tr.url; other.dataset.src = tr.url; } other.currentTime = 0; }
      else {
        if (fading) { fading.from.pause(); fading.from.volume = vol0(); fading = null; }
        if (other.dataset.src === tr.url) { audio.pause(); audio = other; audio.currentTime = 0; }
        else if (audio.dataset.src !== tr.url) { audio.src = tr.url; audio.dataset.src = tr.url; } else audio.currentTime = 0;
        audio.volume = vol0();
      }
      A.peek = null; setTimeout(preloadNext, 400);
    }
    else if (tr.file) { if (audioURL) URL.revokeObjectURL(audioURL); audioURL = URL.createObjectURL(tr.file); audio.src = audioURL; }
    if (autoplay) setPlaying(true);
    A.dirty = true;
  }
  function subLine() {
    const tr = LIB.tracks[A.cur]; if (!tr) return; const s = $('pSub');
    s.textContent = `${tr.a}, ${LIB.albums[tr.al].t}`;
  }
  function setPlaying(v) {
    A.playing = v;
    $('playIcon').innerHTML = v ? '<path d="M6 5h4v14H6zm8 0h4v14h-4z"/>' : '<path d="M8 5v14l11-7z"/>';
    $('play').setAttribute('aria-label', v ? 'Pausar' : 'Reproducir');
    const tr = LIB.tracks[A.cur];
    if (tr && tr.file) { if (v) audio.play().catch(() => { toast('El navegador no dejó reproducir este archivo.'); A.playing = false; }); else audio.pause(); }
    A.spinW += v ? 0 : -0.0001;
  }
  function next(auto) {
    if (A.peek && A.peek.from === A.cur && A.peek.groma === !!A.groma && LIB.tracks[A.peek.i]) { const i = A.peek.i; A.peek = null; setTrack(i, auto || A.playing); return; }
    const cur = LIB.tracks[A.cur];
    if (A.groma && cur) {
      const pool = LIB.tracks.map((t, i) => i).filter(i => LIB.tracks[i].g === cur.g && !A.recent.includes(i));
      const pick = pool.length ? pool[hash(String(Date.now())) % pool.length] : LIB.tracks.findIndex(t => t.g === cur.g);
      setTrack(pick >= 0 ? pick : (A.cur + 1) % LIB.tracks.length, auto || A.playing); return;
    }
    const q = A.queue.length ? A.queue : LIB.tracks.map((t, i) => i);
    const k = q.indexOf(A.cur); setTrack(q[(k + 1) % q.length], auto || A.playing);
  }
  function prev() { const q = A.queue.length ? A.queue : LIB.tracks.map((t, i) => i); const k = q.indexOf(A.cur); setTrack(q[(k - 1 + q.length) % q.length], A.playing); }
  $('play').addEventListener('click', () => setPlaying(!A.playing));
  $('next').addEventListener('click', () => next(false));
  $('prev').addEventListener('click', prev);
  $('prog').addEventListener('click', e => { const r = e.currentTarget.getBoundingClientRect(), f = clamp((e.clientX - r.left) / r.width, 0, 1); const tr = LIB.tracks[A.cur]; if (tr.file && audio.duration) audio.currentTime = f * audio.duration; else A.t = f; });
  appEl.querySelectorAll('[data-toggle]').forEach(b => b.addEventListener('click', () => b.setAttribute('aria-pressed', String(b.getAttribute('aria-pressed') !== 'true'))));
  function setGroma(v) {
    A.groma = v; appEl.querySelectorAll('.groma').forEach(b => b.setAttribute('aria-pressed', String(v))); subLine(); A.dirty = true;
    const tr = LIB.tracks[A.cur]; toast(v ? `Groma sigue con ${tr ? tr.g : 'el mismo género'}` : 'Groma apagado');
  }
  appEl.querySelectorAll('.groma').forEach(b => b.addEventListener('click', () => { if (b.closest('.side')) openMix('groma'); else setGroma(!A.groma); }));
  $('pVinyl').addEventListener('click', () => { A.albumId = LIB.tracks[A.cur].al; setView('album'); A.vinyl = true; });
  // la portada se encoge y entra en la cápsula del reproductor
  function collapseNow() {
    if (A.view !== 'now') return;
    const f = A.nowCoverRect, a = appEl.getBoundingClientRect(), r = $('pArtBtn').getBoundingClientRect();
    setView(A.prevView && A.prevView !== 'now' ? A.prevView : 'lib');
    const pr = $('pArtBtn').getBoundingClientRect(), to = pr.width ? { x: pr.left - a.left, y: pr.top - a.top, s: pr.width } : { x: L.player.x + 12, y: L.player.y + 10, s: 44 };
    if (f && !S.reduce) A.morph = { from: f, to, al: f.al, t: 0 };
  }
  function drawMorph(g) {
    const M = A.morph; if (!M) return;
    const e = 1 - Math.pow(1 - clamp(M.t, 0, 1), 3), lerp = (a, b) => a + (b - a) * e;
    const x = lerp(M.from.x, M.to.x), y = lerp(M.from.y, M.to.y), s = lerp(M.from.s, M.to.s), r = lerp(18, 10);
    g.save(); g.globalAlpha = 1 - Math.max(0, (M.t - 0.75) * 4); g.shadowColor = 'rgba(0,0,0,0.5)'; g.shadowBlur = 40 * (1 - e); g.shadowOffsetY = 20 * (1 - e);
    rr(g, x, y, s, s, r); g.fillStyle = '#000'; g.fill(); g.shadowColor = 'transparent'; g.clip(); g.drawImage(M.al.cover, x, y, s, s); g.restore();
  }
  const openNow = () => { if (A.view !== 'now' && !A.nowTabSet) A.nowTab = S.nowTab; A.nowTabSet = false; A.prevView = A.view === 'now' ? A.prevView : A.view; setView('now'); };
  $('pMax').addEventListener('click', openNow); $('pArtBtn').addEventListener('click', openNow);
  appEl.querySelectorAll('.extra [aria-label="Letra"]').forEach(b => { b.removeAttribute('data-toggle'); b.addEventListener('click', () => { A.nowTab = 'Letra'; A.nowTabSet = true; openNow(); }); });
  $('nowClose').addEventListener('click', () => setView(A.prevView || 'lib'));
  document.addEventListener('keydown', e => { if (e.key === 'Escape') { if (!$('setwin').hidden) closeSettings(); else if (!$('ctx').hidden) hideCtx(); else if (!$('dlg').hidden) $('dlg').hidden = true; else if (A.view === 'now') setView(A.prevView || 'lib'); else if (A.panel) setPanel(false); } });

  let toastT = 0; function toast(m) { const t = $('toast'); t.textContent = m; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), 2200); }

  /* ---------- vistas y dispositivo ---------- */
  function kick() { A.enter = -26; A.enterV = 0; }
  function setView(v, x, y) {
    if (v !== A.view || x != null) kick();
    A.view = v;
    if (v === 'now') { $('player').style.visibility = 'hidden'; } else $('player').style.visibility = '';
    if (v === 'artist') A.artist = (LIB.tracks[A.cur] || LIB.tracks[0]).a;
    if (v === 'album' && !LIB.albums[A.albumId]) A.albumId = 0;
    document.querySelectorAll('#viewSeg button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === v)));
    appEl.querySelectorAll('.ib[data-v], .nav[data-v]').forEach(b => b.toggleAttribute('aria-current', b.dataset.v === v));
    appEl.querySelectorAll('.side [data-mix]').forEach(b => b.toggleAttribute('aria-current', v === 'mix' && b.dataset.mix === A.mixId));
    appEl.querySelectorAll('.side .nav.groma').forEach(b => b.toggleAttribute('aria-current', v === 'mix' && A.mixId === 'groma'));
    appEl.querySelectorAll('[data-v][aria-current], .side [aria-current]').forEach(b => b.setAttribute('aria-current', 'page'));
    A.dirty = true;
  }
  $('viewSeg').addEventListener('click', e => { const b = e.target.closest('[data-v]'); if (b) setView(b.dataset.v); });
  appEl.querySelectorAll('.ib[data-v]').forEach(b => b.addEventListener('click', () => setView(b.dataset.v)));
  $('devSeg').addEventListener('click', e => {
    const b = e.target.closest('[data-d]'); if (!b) return;
    A.phone = b.dataset.d === 'phone'; appEl.classList.toggle('phone', A.phone);
    document.querySelectorAll('#devSeg button').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
    layout();
  });
  // en el teléfono la barra izquierda entra como hoja; en la computadora siempre está
  function setDrawer(v) { A.drawer = v; appEl.querySelectorAll('.pltab').forEach(b => b.setAttribute('aria-pressed', String(v))); if (v) $('side').hidden = false; A.dirty = true; }
  appEl.querySelectorAll('.pltab').forEach(b => b.addEventListener('click', () => setDrawer(!A.drawer)));
  appEl.querySelectorAll('.side .nav[data-v]').forEach(b => b.addEventListener('click', () => { setView(b.dataset.v); if (A.phone) setDrawer(false); }));
  const MIX_NAMES = ['Marea baja', 'Sal y ceniza', 'Horizonte', 'Sin estrenar', 'Al azar', 'Noches largas', 'Bajo cero'];
  function mixes() {
    const all = LIB.tracks.map((t, i) => i), cnt = i => PC[LIB.tracks[i].key] || 0;
    const byG = {}; all.forEach(i => { const g = LIB.tracks[i].g; byG[g] = (byG[g] || 0) + cnt(i) + 0.01; });
    const gs = Object.keys(byG).sort((a, b) => byG[b] - byG[a]);
    const shuffled = l => l.map(i => [hash(LIB.tracks[i].key + ':' + (A.seed || 1)), i]).sort((a, b) => a[0] - b[0]).map(x => x[1]);
    const mostPlayedAlbum = l => { const c = {}; l.forEach(i => { const a = LIB.tracks[i].al; c[a] = (c[a] || 0) + cnt(i) + 0.01; }); return +Object.keys(c).sort((a, b) => c[b] - c[a])[0] || 0; };
    const later = all.filter(i => !cnt(i));
    const base = [
      { id: 'mix', basis: gs.slice(0, 2).join(' y '), list: all.filter(i => gs.slice(0, 2).includes(LIB.tracks[i].g)).sort((a, b) => cnt(b) - cnt(a)).slice(0, 30) },
      ...gs.slice(0, 2).map(g => ({ id: 'g:' + g, basis: g, list: all.filter(i => LIB.tracks[i].g === g) })),
      { id: 'later', basis: 'Sin escuchar todavía', list: later },
      { id: 'random', basis: 'De toda tu biblioteca', list: all }
    ];
    const used = new Set();
    return base.map((m, n) => {
      const e = A.mixEdit[m.id] || {};
      let list = m.list, basis = m.basis;
      if (e.artist) { list = all.filter(i => LIB.tracks[i].a === e.artist); basis = e.artist; }
      if (e.genre) { list = all.filter(i => LIB.tracks[i].g === e.genre); basis = e.genre; }
      return { id: m.id, name: e.name || MIX_NAMES[n % MIX_NAMES.length], al: e.al != null ? e.al : (() => { let a = mostPlayedAlbum(list); if (used.has(LIB.albums[a].a)) { const alt = [...new Set(list.map(i => LIB.tracks[i].al))].find(x => !used.has(LIB.albums[x].a)); if (alt != null) a = alt; } used.add(LIB.albums[a].a); return a; })(), sub: `${basis}, ${list.length} canciones`, list: m.id === 'mix' || m.id === 'random' || m.id.startsWith('g:') ? shuffled(list) : list };
    });
  }
  function playMix(id) { const m = mixes().find(x => x.id === id); if (!m || !m.list.length) { toast('Todavía no hay canciones para esto.'); return; } A.seed = (A.seed || 1) + 1; playList(m.list, false); toast(`Sonando: ${m.name}`); }
  function openMix(id) { A.mixId = id; A.target.mix = A.scroll.mix = 0; setView('mix'); if (A.phone) setDrawer(false); }
  appEl.querySelectorAll('[data-mix]').forEach(b => b.addEventListener('click', () => openMix(b.dataset.mix)));
  let holdT0 = 0;
  function holdStart(x, y, done) { A.hole.x = x; A.hole.y = y; A.holeHold = { t0: performance.now(), done }; }
  function holdCancel() { A.holeHold = null; A.hole.t = 0; }
  function stepHole(dt) {
    const H0 = A.holeHold;
    if (H0) { const u = clamp((performance.now() - H0.t0) / 820, 0, 1); A.hole.t = u * u * (3 - 2 * u); if (u >= 1) { A.holeHold = null; A.hole.t = 0; A.hole.v -= 6; H0.done(); } }
    const kh = 260, ch = 2 * Math.sqrt(kh) * 0.62; A.hole.v += (kh * (A.hole.t - A.hole.s) - ch * A.hole.v) * dt; A.hole.s += A.hole.v * dt;
    if (Math.abs(A.hole.s) < 0.002 && Math.abs(A.hole.v) < 0.002 && !A.holeHold) { A.hole.s = 0; A.hole.v = 0; }
    // lo de la barra también cae hacia el agujero
    const ar = appEl.getBoundingClientRect(), on = Math.abs(A.hole.s) > 0.004;
    appEl.querySelectorAll('.side .nav, .side .pl, .side .sh, .navp .ib').forEach(el => {
      if (!on) { if (el.style.transform) el.style.transform = ''; return; }
      const r = el.getBoundingClientRect(), cx = r.left - ar.left + r.width / 2, cy = r.top - ar.top + r.height / 2, dx = A.hole.x - cx, dy = A.hole.y - cy, d = Math.hypot(dx, dy) / 170, f = A.hole.s * Math.exp(-d * d * 1.3);
      el.style.transform = `translate(${(dx * f * 0.35).toFixed(2)}px, ${(dy * f * 0.35).toFixed(2)}px) scale(${(1 - f * 0.22).toFixed(3)})`;
    });
    if (on) A.dirty = true;
  }
  $('plAdd').addEventListener('click', e => { e.stopPropagation(); setPanel(!A.panel); });
  $('plHead').addEventListener('pointerdown', e => { if (e.target.closest('#plAdd')) return; const r = $('plHead').getBoundingClientRect(), a = appEl.getBoundingClientRect(); holdStart(r.left - a.left + 44, r.top - a.top + r.height / 2, () => setPanel(true)); });
  ['pointerup', 'pointerleave', 'pointercancel'].forEach(t => $('plHead').addEventListener(t, () => { if (A.holeHold) { holdCancel(); toast('Mantén presionado para abrir el panel'); } }));
  $('plHead').addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setPanel(!A.panel); } });
  $('plClose').addEventListener('click', () => setPanel(false));
  function setPanel(v) { A.panel = v; if (v) { $('plpanel').hidden = false; renderPanel(); if (A.phone) setDrawer(false); } A.dirty = true; }
  function panelRect() { return A.phone ? { x: 10, y: 54, w: W - 20, h: H - 54 - 160, r: 28 } : { x: L.side.w + 14, y: 14, w: Math.min(360, W - L.side.w - 28), h: H - 28 - 96, r: 26 }; }
  function placePanel() {
    const b = panelRect(), t = clamp(A.panelT, 0, 1.1), el = $('plpanel'), hd = $('plHead').getBoundingClientRect(), ar = appEl.getBoundingClientRect();
    Object.assign(el.style, { left: b.x + 'px', top: b.y + 'px', width: b.w + 'px', height: b.h + 'px' });
    // el panel nace desde el nombre Playlists de la barra
    const ox = A.hole.x - b.x, oy = A.hole.y - b.y, sc = 0.05 + 0.95 * t;
    el.style.transform = `translate(${ox * (1 - t)}px, ${oy * (1 - t)}px) scale(${sc})`; el.style.opacity = String(clamp(t * 1.6, 0, 1));
    A.panelBox = { x: b.x + ox * (1 - t), y: b.y + oy * (1 - t), w: b.w * sc, h: b.h * sc, r: b.r * sc };
  }
  function renderPanel() {
    const box = $('plp'); box.textContent = '';
    PL.forEach((pl, i) => {
      const wrap = document.createElement('div'); wrap.className = 'plb';
      const head = document.createElement('button'); head.className = 'pl'; head.dataset.i = i;
      const c = document.createElement('canvas'); mosaic(c, pl);
      const t = document.createElement('div'); const nb = document.createElement('b'); nb.textContent = pl.name; const ns = document.createElement('span');
      const keys = pl.tracks.filter(k => trackByKey(k) >= 0); ns.textContent = keys.length ? `${keys.length} ${keys.length === 1 ? 'canción' : 'canciones'}` : 'Suelta portadas aquí';
      t.append(nb, ns); head.append(c, t);
      head.addEventListener('click', () => { wrap.classList.toggle('open'); rows.hidden = !wrap.classList.contains('open'); });
      const rows = document.createElement('div'); rows.className = 'rows'; rows.hidden = i !== 0; if (i === 0) wrap.classList.add('open');
      keys.slice(0, 40).forEach(k => {
        const ti = trackByKey(k), tr = LIB.tracks[ti], r = document.createElement('div'); r.className = 'plrow';
        const cc = document.createElement('canvas'); cc.width = cc.height = Math.round(24 * SDPR); cc.getContext('2d').drawImage(LIB.albums[tr.al].cover, 0, 0, cc.width, cc.height);
        const sp = document.createElement('span'); sp.textContent = `${tr.t}, ${tr.a}`; r.append(cc, sp);
        r.addEventListener('pointerdown', e => rowDragStart(e, ti, i));
        r.addEventListener('dblclick', () => setTrack(ti, true, keys.map(trackByKey)));
        rows.appendChild(r);
      });
      wrap.append(head, rows); box.appendChild(wrap);
    });
  }
  let rowPress = null;
  function rowDragStart(e, ti, pi) { e.preventDefault(); const a = appEl.getBoundingClientRect(); rowPress = { ti, pi, x0: e.clientX, y0: e.clientY, a }; }
  window.addEventListener('pointermove', e => {
    if (!rowPress) return;
    const p = { x: e.clientX - rowPress.a.left, y: e.clientY - rowPress.a.top };
    if (!drag && Math.hypot(e.clientX - rowPress.x0, e.clientY - rowPress.y0) > 6) startDrag({ k: 'track', i: rowPress.ti, src: { pl: rowPress.pi } }, p.x, p.y);
    if (drag && drag.active) moveDrag(e, p);
  });
  window.addEventListener('pointerup', () => { if (rowPress && drag && drag.active) endDrag(); rowPress = null; });

  function layout() {
    const r = appEl.getBoundingClientRect(); W = Math.max(300, r.width); H = Math.max(400, r.height);
    const sw = W < 760 ? 76 : 240;
    L = A.phone ? {
      nav: { x: 14, y: H - 76, w: W - 28, h: 60, r: 30 },
      player: { x: 14, y: H - 146, w: W - 28, h: 62, r: 31 },
      side: { x: 0, y: 0, w: Math.min(290, W - 70), h: H, r: 0 },
      cx: 18, cw: W - 36, top: 60, bottom: 170
    } : {
      side: { x: 0, y: 0, w: sw, h: H, r: 0 },
      player: { x: sw + 16, y: H - 92, w: W - sw - 32, h: 76, r: 38 },
      cx: sw + 32, cw: W - sw - 64, top: 40, bottom: 120
    };
    $('side').classList.toggle('compact', !A.phone && sw < 100);
    if (!A.phone) { $('side').hidden = false; $('side').style.transform = ''; } else if (!A.drawer) $('side').hidden = true;
    const put = (el, b) => { if (!b) return; Object.assign(el.style, { left: b.x + 'px', top: b.y + 'px', width: b.w + 'px', height: b.h + 'px' }); };
    put($('side'), L.side); put($('navp'), L.nav); put($('player'), L.player);
    glc.width = scene.width = Math.round(W * SDPR); glc.height = scene.height = Math.round(H * SDPR);
    if (gl) gl.viewport(0, 0, glc.width, glc.height);
    A.dirty = true;
  }

  /* ---------- botones de Pocket Glass dentro del contenido ---------- */
  const PILLS = [0, 1, 2, 3].map(i => ({ el: $('pill' + i), on: false, x: 0, y: 0, w: 0, h: 0, act: null, hov: 0, hovT: 0, pull: 0, pv: 0 }));
  const PLAY_SVG = '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>';
  const GROMA_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" style="width:17px;height:17px"><path d="M7 6.5h10a4.5 4.5 0 0 1 0 9c-1.7 0-2.9 3-5 3s-3.3-3-5-3a4.5 4.5 0 0 1 0-9z"/><circle cx="12" cy="12.6" r="2.6" fill="currentColor" stroke="none"/></svg>';
  function setPill(i, html, x, y, w, h, act, pressed) {
    const p = PILLS[i]; p.on = true; p.x = x; p.y = y; p.w = w; p.h = h; p.act = act;
    if (p.html !== html) { p.el.innerHTML = html; p.html = html; }
    p.el.setAttribute('aria-pressed', String(!!pressed));
  }
  function pillWidth(label, icon) { sg.font = '600 14px Inter, sans-serif'; return Math.ceil(sg.measureText(label).width) + (icon ? 54 : 40); }
  // coloca varias píldoras en fila y baja a otra fila si no caben; devuelve la altura usada
  function pillRow(x0, y0, maxW, items) {
    let x = x0, y = y0;
    items.forEach((it, i) => { const w = pillWidth(it.label, it.icon); if (x > x0 && x + w > x0 + maxW) { x = x0; y += 56; } setPill(i, (it.icon === 'groma' ? GROMA_SVG : it.icon ? PLAY_SVG : '') + it.label, x, y, w, 46, it.act, it.pressed); x += w + 10; });
    return y - y0 + 46;
  }
  PILLS.forEach(p => {
    // la gravedad jala solo cuando lo tocas: un tirón que se suelta solo
    p.el.addEventListener('click', () => { if (!S.reduce) { p.pv += 16; A.dirty = true; } p.act && p.act(); });
    p.el.addEventListener('pointerenter', () => p.hovT = 1); p.el.addEventListener('pointerleave', () => p.hovT = 0);
  });
  function placePills() {
    const limit = A.view === 'now' ? H : L.player.y - 6;
    // nada de la página asoma por encima del panel de playlists ni de la barra lateral
    const covers = [];
    if (A.panelT > 0.02 && A.panelBox) covers.push(A.panelBox);
    if (A.phone && A.drawerT > 0.02) covers.push(L.side); else if (!A.phone && L.side) covers.push({ x: 0, y: 0, w: L.side.x + L.side.w, h: H });
    const under = p => covers.some(c => p.x < c.x + c.w && p.x + p.w > c.x && p.y < c.y + c.h && p.y + p.h > c.y);
    PILLS.forEach(p => {
      const vis = p.on && p.y > 8 && p.y + p.h < limit && !under(p);
      p.el.hidden = !vis; p.vis = vis;
      if (vis) Object.assign(p.el.style, { left: p.x + 'px', top: p.y + 'px', width: p.w + 'px', height: p.h + 'px' });
    });
  }
  function playList(list, shuffle) { if (!list.length) return; const q = shuffle ? list.slice().sort((a, b) => hash(a + ':' + Date.now()) % 3 - 1) : list; setTrack(q[0], true, q); }

  /* ---------- dibujo del contenido ---------- */
  function drawCover(g, al, x, y, s, r, lift) {
    if (y > H || y + s < -40) return;
    g.save();
    rr(g, x, y, s, s, r); g.fillStyle = '#000'; g.fill();
    g.clip(); g.drawImage(al.cover, x, y, s, s);
    g.restore();
    if (lift) { rr(g, x + 0.75, y + 0.75, s - 1.5, s - 1.5, r); g.strokeStyle = 'rgba(255,255,255,0.4)'; g.lineWidth = 1.5; g.stroke(); }
  }
  function label(g, t, y) { g.fillStyle = ON; g.font = '600 15px Inter, sans-serif'; g.fillText(t, L.cx, y); }
  function albumCaption(g, al, x, y, w) {
    g.fillStyle = ON; g.font = '700 13px Unbounded, Inter, sans-serif'; g.fillText(fit(g, al.t, w), x, y);
    g.fillStyle = DIM; g.font = '400 12px Inter, sans-serif'; g.fillText(fit(g, al.y ? `${al.a}, ${al.y}` : al.a, w), x, y + 17);
  }
  // filas de canciones: estrella para favoritas a la izquierda y los datos que importan a la derecha
  const KEYS = ['Do mayor', 'La menor', 'Sol mayor', 'Mi menor', 'Re mayor', 'Si menor', 'Fa mayor', 'Re menor'];
  const bpmOf = tr => tr.bpm || (LIB.sample ? 72 + hash(tr.key + 'bpm') % 84 : null);
  const keyOf = tr => tr.tkey || (LIB.sample ? KEYS[hash(tr.key + 'k') % KEYS.length] : null);
  const STAR = 'M12 4.2l2.3 4.9 5.3.6-3.9 3.6 1 5.3L12 16l-4.7 2.6 1-5.3-3.9-3.6 5.3-.6z';
  function eqBars(g, x, y) { const t = performance.now() / 1000; for (let k = 0; k < 3; k++) { const h = A.playing ? 5 + 7 * (0.5 + 0.5 * Math.sin(t * (5.2 + k * 1.7) + k * 2)) : 4 + k * 2; rr(g, x + k * 5, y - h, 3, h, 1.5); g.fillStyle = ON; g.fill(); } if (A.playing) A.dirty = true; }
  function trackRows(g, list, y, mode) {
    const album = mode === 'album', numbered = mode === true || album, rh = 52, wide = L.cw > 620;
    // columnas de la derecha, según el espacio
    const cols = album ? [['BPM', 58, tr => bpmOf(tr) ? String(bpmOf(tr)) : ''], ['Tono', 86, tr => keyOf(tr) || ''], ['Veces', 54, tr => String(PC[tr.key] || 0)], ['', 52, tr => fmt(tr.d)]]
      : [['Género', 120, tr => tr.g], ['Año', 52, tr => String(LIB.albums[tr.al].y || '')], ['Veces', 54, tr => String(PC[tr.key] || 0)], ['', 52, tr => fmt(tr.d)]];
    const show = wide ? cols : cols.slice(-1), colW = show.reduce((a, c) => a + c[1], 0);
    let x0 = L.cx + (numbered ? 34 : 0) + 30;
    if (album || wide) {
      g.fillStyle = FAINT; g.font = '500 11px Inter, sans-serif';
      if (numbered) g.fillText('#', L.cx + 4, y + 12); g.fillText('Título', x0, y + 12);
      let cx2 = L.cx + L.cw; g.textAlign = 'right'; show.slice().reverse().forEach(c => { g.fillText(c[0], cx2, y + 12); cx2 -= c[1]; }); g.textAlign = 'left';
      g.fillStyle = 'rgba(255,255,255,0.07)'; g.fillRect(L.cx, y + 20, L.cw, 1); y += 26;
    }
    list.forEach((ti, n) => {
      const ry = y + n * rh; if (ry > H || ry + rh < 0) return;
      const tr = LIB.tracks[ti], al = LIB.albums[tr.al], key = 't' + ti + ':' + n;
      const hov = A.hover === key || A.hover === 'st' + key, playing = ti === A.cur, fav = !!(FAV && FAV[tr.key]);
      if (hov || playing) { rr(g, L.cx - 10, ry + 2, L.cw + 20, rh - 4, 12); g.fillStyle = playing ? 'rgba(255,255,255,0.07)' : 'rgba(255,255,255,0.045)'; g.fill(); }
      let x = L.cx;
      // número, o las barritas de lo que suena
      if (numbered) { if (playing) eqBars(g, x + 4, ry + 32); else { g.fillStyle = FAINT; g.font = '700 13px Cinzel, Georgia, serif'; g.fillText(list.length < 40 ? ROMAN(n + 1) : String(n + 1), x + 2, ry + 31); } x += 34; }
      // estrella para favoritas
      g.save(); g.translate(x - 2, ry + 15.5); g.scale(0.85, 0.85); const sp = new Path2D(STAR);
      if (fav) { g.fillStyle = ON; g.fill(sp); } else { g.strokeStyle = hov ? DIM : 'rgba(244,244,246,0.32)'; g.lineWidth = 1.7; g.lineJoin = 'round'; g.stroke(sp); }
      g.restore();
      if (!numbered && playing) eqBars(g, x - 26, ry + 32);
      const starHit = ({ k: 'nowBtn', key: 'st' + key, label: fav ? 'Quitar de favoritas' : 'Añadir a favoritas', x: x - 4, y: ry + 10, w: 26, h: 30, act: () => { FAV = FAV || {}; if (FAV[tr.key]) delete FAV[tr.key]; else FAV[tr.key] = 1; saveFav(); A.dirty = true; } });
      x += 30;
      const tw = L.cw - (x - L.cx) - colW - 12;
      g.fillStyle = ON; g.font = '600 14px Inter, sans-serif'; g.fillText(fit(g, tr.t, tw), x, ry + (album && tr.a === al.a ? 31 : 24));
      if (!(album && tr.a === al.a)) { g.fillStyle = DIM; g.font = '400 12px Inter, sans-serif'; g.fillText(fit(g, album ? tr.a : `${tr.a}, ${al.t}`, tw), x, ry + 41); }
      let cx2 = L.cx + L.cw; g.font = '400 12px Inter, sans-serif'; g.fillStyle = DIM; g.textAlign = 'right';
      show.slice().reverse().forEach(c => { g.fillText(fit(g, c[2](tr), c[1] - 10), cx2, ry + 31); cx2 -= c[1]; }); g.textAlign = 'left';
      hits.push({ k: 'track', i: ti, list, key, x: L.cx - 10, y: ry, w: L.cw + 20, h: rh }); hits.push(starHit);
    });
    return list.length * rh + ((album || wide) ? 26 : 0);
  }
  function albumGrid(g, ids, y, minCell) {
    const gap = 18, cols = Math.max(2, Math.floor((L.cw + gap) / (minCell + gap))), cell = (L.cw - gap * (cols - 1)) / cols, rowH = cell + 50;
    ids.forEach((ai, n) => {
      const col = n % cols, row = Math.floor(n / cols), x = L.cx + col * (cell + gap), cy = y + row * rowH, key = 'a' + ai + ':' + n;
      const al = LIB.albums[ai];
      drawCover(g, al, x, cy, cell, 12, A.hover === key);
      albumCaption(g, al, x, cy + cell + 20, cell);
      hits.push({ k: 'album', i: ai, key, x, y: cy, w: cell, h: cell + 36 });
    });
    return Math.ceil(ids.length / cols) * rowH;
  }

  function sectionHead(g, t, y, note) {
    g.fillStyle = ON; g.font = '700 18px Inter, sans-serif'; g.fillText(t, L.cx, y);
    if (note) { g.fillStyle = FAINT; g.font = '400 12px Inter, sans-serif'; g.textAlign = 'right'; g.fillText(note, L.cx + L.cw, y); g.textAlign = 'left'; }
  }
  function mosaicArt(g, list, x, y, s, r) {
    const als = [...new Set(list.map(i => LIB.tracks[i].al))].slice(0, 4);
    g.save(); rr(g, x, y, s, s, r); g.clip(); g.fillStyle = '#16161c'; g.fillRect(x, y, s, s);
    if (als.length < 4) { if (als[0] != null) g.drawImage(LIB.albums[als[0]].cover, x, y, s, s); }
    else als.forEach((ai, n) => g.drawImage(LIB.albums[ai].cover, x + (n % 2) * s / 2, y + Math.floor(n / 2) * s / 2, s / 2, s / 2));
    const al = LIB.albums[als[0] || 0], [cr, cg, cb] = al.rgb;
    const wash = g.createLinearGradient(0, y + s * 0.35, 0, y + s);
    wash.addColorStop(0, `rgba(${cr | 0},${cg | 0},${cb | 0},0)`); wash.addColorStop(1, `rgba(${(cr * 0.45) | 0},${(cg * 0.45) | 0},${(cb * 0.45) | 0},0.96)`);
    g.fillStyle = wash; g.fillRect(x, y, s, s); g.restore();
  }
  function drawHome(g, y0) {
    let y = y0;
    const hour = new Date().getHours(), hello = hour < 12 ? 'Buenos días' : hour < 19 ? 'Buenas tardes' : 'Buenas noches';
    g.fillStyle = ON; g.font = '700 30px Unbounded, Inter, sans-serif'; g.fillText(hello, L.cx, y + 30);
    g.fillStyle = DIM; g.font = '400 13px Inter, sans-serif';
    g.fillText(`${LIB.tracks.length} canciones y ${LIB.albums.length} álbumes${LIB.sample ? ' de ejemplo' : ' de tu carpeta'}`, L.cx, y + 56);
    y += 80;
    // sigue escuchando
    const tr = LIB.tracks[A.cur], al = LIB.albums[tr.al]; let hh = A.phone ? 300 : 232;
    // sin tarjeta: el artista en grande y difuminado, que se pierde en el fondo por los bordes
    {
      const bx = Math.max(A.phone ? 0 : (L.side.x + L.side.w), L.cx - 140), bw = W - bx, by = y - 90, bh = hh + 170;
      const off = HERO.c, ow = Math.max(8, Math.round(bw / 3)), oh = Math.max(8, Math.round(bh / 3));
      if (off.width !== ow || off.height !== oh) { off.width = ow; off.height = oh; }
      const og = off.getContext('2d'); og.globalCompositeOperation = 'source-over'; og.clearRect(0, 0, ow, oh);
      const art = artistArt(tr.a), as = Math.max(ow, oh) * 1.15; og.drawImage(art, (ow - as) * 0.55, (oh - as) / 2, as, as);
      og.fillStyle = 'rgba(7,7,9,0.32)'; og.fillRect(0, 0, ow, oh);
      if (A.gromaT > 0.01) {
        const P = al.pal3, k = A.gromaT, up = og.createLinearGradient(0, oh, 0, 0);
        const rgbA = (c, a) => `rgba(${c.map(v => clamp(v, 0, 1) * 255 | 0).join(',')},${a})`;
        up.addColorStop(0.15, rgbA(P[1], 0.95 * k)); up.addColorStop(0.5, rgbA(P[0], 0.5 * k)); up.addColorStop(1, rgbA(P[2], 0));
        og.fillStyle = up; og.fillRect(0, 0, ow, oh);
      }
      og.globalCompositeOperation = 'destination-in';
      const v = og.createLinearGradient(0, 0, 0, oh); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(0.32, 'rgba(0,0,0,1)'); v.addColorStop(0.7, 'rgba(0,0,0,1)'); v.addColorStop(1, 'rgba(0,0,0,0)'); og.fillStyle = v; og.fillRect(0, 0, ow, oh);
      const hz = og.createLinearGradient(0, 0, ow, 0); hz.addColorStop(0, 'rgba(0,0,0,0)'); hz.addColorStop(0.18, 'rgba(0,0,0,1)'); hz.addColorStop(0.85, 'rgba(0,0,0,1)'); hz.addColorStop(1, 'rgba(0,0,0,0.4)'); og.fillStyle = hz; og.fillRect(0, 0, ow, oh);
      og.globalCompositeOperation = 'source-over';
      g.save(); g.imageSmoothingQuality = 'high'; g.drawImage(off, bx, by, bw, bh); g.restore();
    }
    const cs = A.phone ? 104 : 168, cx = L.cx, side = !A.phone && L.cw > 700, qw = Math.min(250, Math.round(L.cw * 0.3));
    drawCover(g, al, cx, y + 12, cs, 14);
    hits.push({ k: 'album', i: tr.al, key: 'hero', x: cx, y: y + 12, w: cs, h: cs });
    const tx = cx + cs + (A.phone ? 18 : 30), tw = (side ? L.cw - qw - 40 : L.cw) - (tx - L.cx);
    g.fillStyle = DIM; g.font = '600 12px Inter, sans-serif'; g.fillText('Sigue escuchando', tx, y + 30);
    g.fillStyle = ON; g.font = `700 ${A.phone ? 21 : 27}px Unbounded, Inter, sans-serif`; g.fillText(fit(g, tr.t, tw), tx, y + (A.phone ? 60 : 66));
    g.fillStyle = DIM; g.font = '400 14px Inter, sans-serif'; g.fillText(fit(g, `${tr.a}, ${al.t}`, tw), tx, y + (A.phone ? 84 : 92));
    // un dato de la canción, armado con MusicBrainz o el resumen de Wikipedia cuando existe
    const fx = A.phone ? L.cx : tx, fw = A.phone ? L.cw : Math.min(tw, 460), fy = A.phone ? y + cs + 34 : y + 126;
    g.fillStyle = 'rgba(244,244,246,0.82)'; g.font = '400 13px Inter, sans-serif';
    const fl = wrap(g, songFact(A.cur), fx, fy, fw, 19, 2);
    g.fillStyle = FAINT; g.font = '400 11px Inter, sans-serif'; g.fillText(LIB.sample ? 'Dato de MusicBrainz' : 'Dato de tu archivo y MusicBrainz', fx, fy + fl * 19 + 2);
    const py = fy + fl * 19 + (A.phone ? 30 : 34), px0 = A.phone ? L.cx : tx; hh = Math.max(hh, py + 50 - y);
    pillRow(px0, py, (side ? L.cw - qw - 40 : L.cw) - (px0 - L.cx), [
      { label: A.playing ? 'Pausar' : 'Reproducir', icon: !A.playing, act: () => setPlaying(!A.playing) },
      { label: 'Groma', icon: 'groma', act: () => setGroma(!A.groma), pressed: A.groma }
    ]);
    // lo que sigue, a la derecha, para que la sección no quede sola
    if (side) {
      const qx = L.cx + L.cw - qw, q = A.queue.length ? A.queue : LIB.tracks.map((x, n) => n), k = q.indexOf(A.cur), up = [];
      if (A.groma) { const pool = LIB.tracks.map((x, n) => n).filter(n => n !== A.cur && LIB.tracks[n].g === tr.g); for (let n = 0; n < Math.min(3, pool.length); n++) up.push(pool[(hash(tr.key) + n) % pool.length]); }
      else for (let n = 1; n <= 3 && n < q.length; n++) up.push(q[(k + n) % q.length]);
      g.fillStyle = DIM; g.font = '600 12px Inter, sans-serif'; g.fillText(A.groma ? 'Después, con Groma' : 'Después', qx, y + 30);
      up.forEach((ti, n) => { const it = LIB.tracks[ti], a = LIB.albums[it.al], ry = y + 44 + n * 52, key = 'hq' + n; if (A.hover === key) { rr(g, qx - 8, ry - 4, qw + 16, 50, 10); g.fillStyle = 'rgba(255,255,255,0.06)'; g.fill(); } drawCover(g, a, qx, ry, 42, 8); g.fillStyle = ON; g.font = '600 13px Inter, sans-serif'; g.fillText(fit(g, it.t, qw - 56), qx + 54, ry + 18); g.fillStyle = DIM; g.font = '400 12px Inter, sans-serif'; g.fillText(fit(g, it.a, qw - 56), qx + 54, ry + 35); hits.push({ k: 'track', i: ti, list: q, key, x: qx, y: ry - 4, w: qw, h: 50 }); });
    }
    y += hh + 46;
    // mixes calculados por la app
    sectionHead(g, 'Tus mixes', y, 'Clic derecho para cambiarlos'); y += 16;
    const ms = mixes().filter(m => m.list.length), gap = 18, cols = A.phone ? 2 : Math.min(5, Math.max(2, Math.floor((L.cw + gap) / (170 + gap))));
    const cell = (L.cw - gap * (cols - 1)) / cols;
    ms.slice(0, A.phone ? 4 : cols).forEach((m, n) => {
      const x = L.cx + (n % cols) * (cell + gap), my = y + Math.floor(n / cols) * (cell + 22);
      const f = A.mixFall[n] || (A.mixFall[n] = { oy: 0, v: 0 });
      if (my < H && my + cell > 0) {
        const al = LIB.albums[m.al] || LIB.albums[0], P = al.pal3, dark = c => `rgb(${c.map(v => v * 255 * 0.32 | 0).join(',')})`;
        g.save(); rr(g, x, my, cell, cell, 18); g.clip();
        // la foto del artista llena la tarjeta, apenas difuminada
        g.fillStyle = dark(P[1]); g.fillRect(x, my, cell, cell);
        g.save(); g.drawImage(artistArt((m.artistName) || al.a, true), x - cell * 0.04, my - cell * 0.04, cell * 1.08, cell * 1.08); g.restore();
        const sh = g.createLinearGradient(x, my, x, my + cell); sh.addColorStop(0, 'rgba(0,0,0,0.28)'); sh.addColorStop(0.45, 'rgba(0,0,0,0)'); sh.addColorStop(1, 'rgba(0,0,0,0.38)'); g.fillStyle = sh; g.fillRect(x, my, cell, cell);
        g.fillStyle = 'rgba(255,255,255,0.86)'; g.font = '500 12px Inter, sans-serif'; g.fillText(fit(g, m.sub, cell - 28), x + 14, my + 24);
        // el nombre: letras sueltas caídas al fondo, que saltan con el scroll y vuelven a caer
        // el nombre se lee de corrido, pero su línea cede en el centro, como el logotipo; el scroll la hunde un poco más
        f.sag = f.sag || { x: 0, v: 0 };
        let fs = Math.round(clamp(cell * 0.105, 14, 21)); g.font = `800 ${fs}px Unbounded, Inter, sans-serif`;
        const maxW = cell - 32, words = m.name.split(' '), lines = [];
        let cur2 = ''; words.forEach(w => { const t2 = cur2 ? cur2 + ' ' + w : w; if (cur2 && g.measureText(t2).width > maxW) { lines.push(cur2); cur2 = w; } else cur2 = t2; }); if (cur2) lines.push(cur2);
        while (lines.some(l => g.measureText(l).width > maxW) && fs > 12) { fs--; g.font = `800 ${fs}px Unbounded, Inter, sans-serif`; }
        const lh = fs * 1.12, base = my + cell - 18 - (lines.length - 1) * lh;
        g.fillStyle = '#fff'; g.textAlign = 'center'; g.shadowColor = 'rgba(0,0,0,0.35)'; g.shadowBlur = 8; g.shadowOffsetY = 2;
        lines.forEach((l, li) => {
          const chars = [...l], ws = chars.map(ch => g.measureText(ch).width), tot = ws.reduce((a2, b2) => a2 + b2, 0), depth = fs * 0.28 + f.sag.x;
          let xc = x + 16;
          chars.forEach((ch, k) => { const cxl = xc + ws[k] / 2, u = (cxl - x - 16) / Math.max(1, tot) * 2 - 1, yy = base + li * lh + depth * (1 - u * u) - depth * 0.6, slope = -2 * u * depth / Math.max(1, tot / 2);
            g.save(); g.translate(cxl, yy); g.rotate(Math.atan(slope) * 0.85); g.fillText(ch, 0, 0); g.restore(); xc += ws[k]; });
        });
        g.shadowColor = 'transparent'; g.textAlign = 'left';
        if (A.hover === 'm' + n) { rr(g, x + 0.75, my + 0.75, cell - 1.5, cell - 1.5, 18); g.strokeStyle = 'rgba(255,255,255,0.35)'; g.lineWidth = 1.5; g.stroke(); }
        g.restore();
      }
      hits.push({ k: 'mix', i: m.id, key: 'm' + n, x, y: my, w: cell, h: cell });
    });
    y += Math.ceil(Math.min(ms.length, A.phone ? 4 : cols) / cols) * (cell + 22) + 16;
    // lo más escuchado, en dos columnas
    sectionHead(g, 'Lo más escuchado', y); y += 12;
    const top = LIB.tracks.map((t, i) => i).filter(i => PC[LIB.tracks[i].key] > 0).sort((a, b) => PC[LIB.tracks[b].key] - PC[LIB.tracks[a].key]).slice(0, A.phone ? 4 : 6);
    if (!top.length) { g.fillStyle = DIM; g.font = '400 13px Inter, sans-serif'; g.fillText('Aparece cuando escuches algunas canciones.', L.cx, y + 24); y += 44; }
    else {
      const c2 = A.phone ? 1 : 2, colW = (L.cw - (c2 - 1) * 24) / c2, rh = 58;
      top.forEach((ti, n) => {
        const x = L.cx + (n % c2) * (colW + 24), ry = y + Math.floor(n / c2) * rh, t = LIB.tracks[ti], a = LIB.albums[t.al], key = 'top' + n;
        if (ry > H || ry + rh < 0) return;
        if (A.hover === key || ti === A.cur) { rr(g, x - 8, ry + 2, colW + 16, rh - 4, 14); g.fillStyle = 'rgba(255,255,255,0.06)'; g.fill(); }
        g.fillStyle = FAINT; g.font = '700 13px Cinzel, Georgia, serif'; g.fillText(ROMAN(n + 1), x, ry + 34);
        drawCover(g, a, x + 34, ry + 8, 42, 9);
        const tw = colW - 34 - 54 - 70;
        g.fillStyle = ON; g.font = '600 14px Inter, sans-serif'; g.fillText(fit(g, t.t, tw), x + 88, ry + 26);
        g.fillStyle = DIM; g.font = '400 12px Inter, sans-serif'; g.fillText(fit(g, t.a, tw), x + 88, ry + 44);
        g.textAlign = 'right'; g.fillText(`${PC[t.key]} veces`, x + colW, ry + 34); g.textAlign = 'left';
        hits.push({ k: 'track', i: ti, list: top, key, x: x - 8, y: ry, w: colW + 16, h: rh });
      });
      y += Math.ceil(top.length / c2) * rh + 18;
    }
    // álbumes
    sectionHead(g, 'Tus álbumes', y); y += 16;
    y += albumGrid(g, LIB.albums.map((a, i) => i), y, A.phone ? 140 : 160) + 10;
    const unheard = LIB.albums.map((a, i) => i).filter(i => LIB.albums[i].tracks.every(t => !PC[LIB.tracks[t].key]));
    if (unheard.length) { sectionHead(g, 'Por escuchar', y, 'Álbumes que todavía no pones'); y += 16; y += albumGrid(g, unheard, y, A.phone ? 140 : 160) + 10; }
    // unas pocas recomendadas, de lo que más te gusta pero que casi no pones
    const recs = recommended(6);
    if (recs.length) { y += 18; sectionHead(g, 'Te puede gustar', y, 'De los géneros que más escuchas'); y += 10; y += trackRows(g, recs, y, false) + 22; }
    // tu biblioteca, como lista
    sectionHead(g, 'Tu biblioteca', y); y += 12;
    y += libRows(g, y) + 30;
    return y - y0;
  }
  function songFact(ti) {
    const tr = LIB.tracks[ti], al = LIB.albums[tr.al], n = al.tracks.indexOf(ti) + 1, tot = al.tracks.length, pc = PC[tr.key] || 0;
    const rank = al.tracks.slice().sort((a, b) => (PC[LIB.tracks[b].key] || 0) - (PC[LIB.tracks[a].key] || 0)).indexOf(ti);
    const where = `Es la canción ${n} de ${tot} de ${al.t}${al.y ? `, que salió en ${al.y}` : ''}.`;
    const you = !pc ? 'Todavía no la escuchas entera.' : rank === 0 ? `Es la que más pones del disco: ${pc} veces.` : `La escuchaste ${pc} veces.`;
    return `${where} ${you}`;
  }
  function recommended(n) {
    const cnt = i => PC[LIB.tracks[i].key] || 0, byG = {};
    LIB.tracks.forEach((t, i) => { byG[t.g] = (byG[t.g] || 0) + cnt(i); });
    return LIB.tracks.map((t, i) => i).filter(i => cnt(i) < 6 && i !== A.cur).sort((a, b) => (byG[LIB.tracks[b].g] - byG[LIB.tracks[a].g]) || (hash(LIB.tracks[a].key + 'r') - hash(LIB.tracks[b].key + 'r'))).slice(0, n);
  }
  const folderOf = t => t.dir || (LIB.sample ? `Música/${t.a}` : 'Tu carpeta');
  function favs() { return LIB.tracks.map((t, i) => i).filter(i => FAV[LIB.tracks[i].key]); }
  let FAV = {}; try { FAV = JSON.parse(localStorage.getItem('groma-fav') || 'null') || null; } catch (e) { FAV = null; }
  const saveFav = () => { try { localStorage.setItem('groma-fav', JSON.stringify(FAV)); } catch (e) {} };
  const LIBICON = {
    fav: 'M12 19.5s-7-4.3-7-9.4A3.9 3.9 0 0 1 12 8a3.9 3.9 0 0 1 7 2.1c0 5.1-7 9.4-7 9.4z',
    all: 'M9 17.5V6l10-2v11.5M9 17.5a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0zM19 15.5a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0z',
    albums: 'M4.5 4.5h15v15h-15zM12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7z',
    artists: 'M12 12a3.6 3.6 0 1 0 0-7.2 3.6 3.6 0 0 0 0 7.2zM5 20c.8-3.6 3.6-5.6 7-5.6s6.2 2 7 5.6',
    genres: 'M4 12h3l2-6 3 12 3-9 2 3h3',
    folders: 'M3.8 7.2a1.7 1.7 0 0 1 1.7-1.7h4l1.8 2h7.2a1.7 1.7 0 0 1 1.7 1.7v8.1a1.7 1.7 0 0 1-1.7 1.7H5.5a1.7 1.7 0 0 1-1.7-1.7z'
  };
  function libRows(g, y) {
    if (!FAV) { FAV = {}; LIB.tracks.map((t, i) => i).sort((a, b) => (PC[LIB.tracks[b].key] || 0) - (PC[LIB.tracks[a].key] || 0)).slice(0, 4).forEach(i => FAV[LIB.tracks[i].key] = 1); }
    const rows = [
      ['fav', 'Favoritas', favs().length], ['all', 'Canciones', LIB.tracks.length], ['albums', 'Álbumes', LIB.albums.length],
      ['artists', 'Artistas', new Set(LIB.tracks.map(t => t.a)).size], ['genres', 'Géneros', new Set(LIB.tracks.map(t => t.g)).size], ['folders', 'Carpetas', new Set(LIB.tracks.map(folderOf)).size]
    ];
    const cols = A.phone ? 1 : 2, gap = 24, cw = (L.cw - gap * (cols - 1)) / cols, rh = 56;
    rows.forEach(([id, name, n], k) => {
      const x = L.cx + (k % cols) * (cw + gap), ry = y + Math.floor(k / cols) * rh, key = 'lib:' + id;
      if (A.hover === key) { rr(g, x - 8, ry + 2, cw + 16, rh - 4, 12); g.fillStyle = 'rgba(255,255,255,0.05)'; g.fill(); }
      g.save(); g.translate(x, ry + 16); g.strokeStyle = ON; g.lineWidth = 1.8; g.lineJoin = g.lineCap = 'round'; g.stroke(new Path2D(LIBICON[id])); g.restore();
      g.fillStyle = ON; g.font = '600 15px Inter, sans-serif'; g.fillText(name, x + 40, ry + 33);
      g.fillStyle = DIM; g.font = '400 13px Inter, sans-serif'; g.textAlign = 'right'; g.fillText(String(n), x + cw - 22, ry + 33); g.textAlign = 'left';
      g.strokeStyle = FAINT; g.lineWidth = 1.6; g.beginPath(); g.moveTo(x + cw - 9, ry + 23); g.lineTo(x + cw - 4, ry + 28); g.lineTo(x + cw - 9, ry + 33); g.stroke();
      g.fillStyle = 'rgba(255,255,255,0.07)'; g.fillRect(x + 40, ry + rh - 1, cw - 40, 1);
      hits.push({ k: 'libRow', i: id, key, x, y: ry, w: cw, h: rh });
    });
    return Math.ceil(rows.length / cols) * rh;
  }
  function drawArtist(g, y0) {
    const name = A.artist, albs = LIB.albums.map((a, i) => i).filter(i => LIB.albums[i].a === name);
    const trs = LIB.tracks.map((t, i) => i).filter(i => LIB.tracks[i].a === name);
    const al = LIB.albums[albs[0] || 0], bh = A.phone ? 330 : 300, by = y0 - L.top;
    g.save(); g.imageSmoothingQuality = 'high'; g.globalAlpha = 0.9; const bs = Math.max(W * 1.2, bh * 1.7); g.drawImage(artistArt(name), (W - bs) / 2, by - bs * 0.38, bs, bs); g.restore();
    const fade = g.createLinearGradient(0, by, 0, by + bh); fade.addColorStop(0, 'rgba(7,7,9,0.05)'); fade.addColorStop(0.65, 'rgba(7,7,9,0.6)'); fade.addColorStop(1, 'rgba(7,7,9,1)');
    g.fillStyle = fade; g.fillRect(0, by, W, bh); g.fillStyle = '#070709'; g.fillRect(0, by + bh - 1, W, H);
    let y = y0 + (A.phone ? 70 : 56);
    const fs = Math.min(A.phone ? 44 : 60, L.cw / Math.max(5, name.length * 0.72));
    g.fillStyle = ON; g.font = `800 ${fs}px Unbounded, Inter, sans-serif`; g.fillText(fit(g, name, L.cw), L.cx, y + fs * 0.8);
    hits.push({ k: 'artistName', i: name, x: L.cx, y, w: Math.min(L.cw, g.measureText(name).width), h: fs });
    y += fs + 14;
    const genres = [...new Set(trs.map(i => LIB.tracks[i].g))].join(', ');
    g.fillStyle = DIM; g.font = '400 14px Inter, sans-serif';
    const bio = LIB.sample ? `${name} es un artista de ejemplo de ${genres}. En la app, este resumen sale de Wikipedia por el enlace de MusicBrainz, con un enlace para leer más.`
      : `En tu carpeta: ${trs.length} canciones y ${albs.length} álbumes de ${genres}. La biografía llegaría de Wikipedia por el enlace de MusicBrainz.`;
    const lines = wrap(g, bio, L.cx, y + 4, Math.min(L.cw, 560), 21, 3);
    y += lines * 21 + 16;
    y += pillRow(L.cx, y, L.cw, [
      { label: 'Reproducir', icon: 1, act: () => playList(trs, false) },
      { label: 'Aleatorio', act: () => playList(trs, true) },
      { label: 'Groma', icon: 'groma', act: () => { if (!trs.includes(A.cur)) setTrack(trs[0], true, trs); setGroma(!A.groma); }, pressed: A.groma }
    ]) + 22;
    g.fillStyle = FAINT; g.font = '400 11px Inter, sans-serif'; g.fillText('Texto de Wikipedia, licencia CC BY-SA. Datos de MusicBrainz.', L.cx, y); y += 26;
    label(g, 'Más escuchadas en tu biblioteca', y); y += 10;
    y += trackRows(g, trs.slice(0, 5), y, true) + 18;
    label(g, 'Álbumes', y); y += 18;
    y += albumGrid(g, albs, y, 150) + 10;
    return y - y0 + 10;
  }
  function drawAlbum(g, y0) {
    const ai = A.albumId, al = LIB.albums[ai]; if (!al) return 0;
    if (!al.disc) al.disc = discOf(al);
    const cs = A.phone ? Math.min(220, L.cw * 0.62) : 250, slide = A.vinylT * cs * 0.46;
    let y = y0 + 6;
    // el disco sale de la funda con peso y gira mientras suena
    if (A.vinylT > 0.005) {
      g.save(); g.translate(L.cx + cs / 2 + slide, y + cs / 2); g.rotate(A.spin); g.drawImage(al.disc, -cs * 0.48, -cs * 0.48, cs * 0.96, cs * 0.96); g.restore();
    }
    g.save(); g.shadowColor = 'rgba(0,0,0,0.55)'; g.shadowBlur = 30; g.shadowOffsetY = 16; rr(g, L.cx, y, cs, cs, 10); g.fillStyle = '#000'; g.fill(); g.restore();
    g.save(); rr(g, L.cx, y, cs, cs, 10); g.clip(); g.drawImage(al.cover, L.cx, y, cs, cs); g.restore();
    hits.push({ k: 'albumCover', i: ai, x: L.cx, y, w: cs, h: cs });
    let tx, ty, tw;
    if (A.phone) { tx = L.cx; tw = L.cw; } else { tx = L.cx + cs + slide + 32; tw = L.cw - (tx - L.cx); }
    const ts = A.phone ? 28 : Math.min(42, tw / Math.max(4, al.t.length * 0.78));
    // el bloque de texto queda centrado a la altura de la portada
    const blockH = ts * 1.18 + 80 + 46;
    ty = A.phone ? y + cs + 30 : y + (cs - blockH) / 2 - ts * 0.18;
    g.fillStyle = ON; g.font = `700 ${ts}px Unbounded, Inter, sans-serif`; g.fillText(fit(g, al.t, tw), tx, ty + ts);
    const n = al.tracks.length, mins = Math.round(al.tracks.reduce((s, i) => s + (LIB.tracks[i].d || 0), 0) / 60);
    g.fillStyle = DIM; g.font = '400 14px Inter, sans-serif'; g.fillText(fit(g, [al.a, al.y, `${n} canciones`, mins ? `${mins} minutos` : ''].filter(Boolean).join(', '), tw), tx, ty + ts + 26);
    let chx = tx; const chips = [al.fmt, LIB.sample ? 'Datos de MusicBrainz' : 'Tu archivo'].filter(Boolean);
    g.font = '500 12px Inter, sans-serif';
    chips.forEach(c => { const w = g.measureText(c).width + 22; rr(g, chx, ty + ts + 40, w, 26, 13); g.fillStyle = 'rgba(255,255,255,0.08)'; g.fill(); g.fillStyle = ON; g.fillText(c, chx + 11, ty + ts + 57); chx += w + 8; });
    const py = ty + ts + 80;
    const ph = pillRow(tx, py, tw, [
      { label: 'Reproducir', icon: 1, act: () => playList(al.tracks, false) },
      { label: 'Aleatorio', act: () => playList(al.tracks, true) },
      { label: A.vinyl ? 'Guardar el vinilo' : 'Ver el vinilo', act: () => { A.vinyl = !A.vinyl; A.dirty = true; }, pressed: A.vinyl }
    ]);
    y = (A.phone ? py + ph : Math.max(y + cs, py + ph)) + 30;
    label(g, 'Canciones', y); y += 10;
    y += trackRows(g, al.tracks, y, 'album') + 20;
    return y - y0;
  }
  const ICON = { prev: '<svg viewBox="0 0 24 24" fill="currentColor" style="width:20px;height:20px"><path d="M6 5h2v14H6zm3.5 7L19 5v14z"/></svg>', next: '<svg viewBox="0 0 24 24" fill="currentColor" style="width:20px;height:20px"><path d="M16 5h2v14h-2zM5 5l9.5 7L5 19z"/></svg>', play: '<svg viewBox="0 0 24 24" fill="currentColor" style="width:26px;height:26px"><path d="M8 5v14l11-7z"/></svg>', pause: '<svg viewBox="0 0 24 24" fill="currentColor" style="width:26px;height:26px"><path d="M6 5h4v14H6zm8 0h4v14h-4z"/></svg>', min: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="width:18px;height:18px"><path d="M6 9l6 6 6-6"/></svg>' };
  // la página de cada mix y la de Groma: portada grande difuminada, el nombre y sus canciones
  function drawMix(g, y0) {
    const isG = A.mixId === 'groma', cur = LIB.tracks[A.cur] || LIB.tracks[0];
    let m;
    const all = LIB.tracks.map((t, i) => i), byName = (a, b) => LIB.tracks[a].t.localeCompare(LIB.tracks[b].t, 'es');
    if (A.mixId === 'genres' || A.mixId === 'folders') return drawGroups(g, y0, A.mixId);
    if (A.mixId === 'all') m = { id: 'all', name: 'Canciones', al: (LIB.tracks[A.cur] || LIB.tracks[0]).al, sub: `${all.length} canciones`, list: all.slice().sort(byName) };
    else if (A.mixId === 'fav') { const f = favs(); m = { id: 'fav', name: 'Favoritas', al: f.length ? LIB.tracks[f[0]].al : 0, sub: `${f.length} canciones`, list: f }; }
    else if (A.mixId.startsWith('f:')) { const d = A.mixId.slice(2), l = all.filter(i => folderOf(LIB.tracks[i]) === d); m = { id: A.mixId, name: d.split('/').pop(), al: l.length ? LIB.tracks[l[0]].al : 0, sub: `${d}, ${l.length} canciones`, list: l }; }
    else if (A.mixId.startsWith('g:') && !mixes().some(x => x.id === A.mixId)) { const ge = A.mixId.slice(2), l = all.filter(i => LIB.tracks[i].g === ge); m = { id: A.mixId, name: ge, al: l.length ? LIB.tracks[l[0]].al : 0, sub: `${l.length} canciones`, list: l }; }
    else if (isG) {
      const all = LIB.tracks.map((t, i) => i), same = all.filter(i => i !== A.cur && LIB.tracks[i].g === cur.g);
      const order = same.map(i => [hash(LIB.tracks[i].key + ':g' + (A.seed || 1)), i]).sort((a, b) => a[0] - b[0]).map(x => x[1]);
      m = { id: 'groma', name: 'Groma', al: cur.al, sub: `Sigue con ${cur.g}, desde ${cur.t}`, list: order };
    } else m = mixes().find(x => x.id === A.mixId) || mixes()[0];
    const al = LIB.albums[m.al] || LIB.albums[0], bh = A.phone ? 330 : 310, by = y0 - L.top;
    g.save(); g.globalAlpha = 0.9; const bs = Math.max(W * 1.2, bh * 1.7); g.drawImage(al.blur, (W - bs) / 2, by - bs * 0.4, bs, bs); g.restore();
    const fade = g.createLinearGradient(0, by, 0, by + bh); fade.addColorStop(0, 'rgba(7,7,9,0.05)'); fade.addColorStop(0.65, 'rgba(7,7,9,0.6)'); fade.addColorStop(1, 'rgba(7,7,9,1)');
    g.fillStyle = fade; g.fillRect(0, by, W, bh); g.fillStyle = '#070709'; g.fillRect(0, by + bh - 1, W, H);
    let y = y0 + (A.phone ? 60 : 48);
    const kicker = isG ? 'Modo de escucha' : m.id === 'fav' || m.id === 'all' ? 'Tu biblioteca' : m.id.startsWith('f:') ? 'Carpeta' : m.id.startsWith('g:') && !mixes().some(x => x.id === m.id) ? 'Género' : 'Mix hecho con lo que escuchas';
    g.fillStyle = DIM; g.font = '600 12px Inter, sans-serif'; g.fillText(kicker, L.cx, y); y += 14;
    const fs = Math.min(A.phone ? 44 : 64, L.cw / Math.max(5, m.name.length * 0.74));
    g.fillStyle = ON; g.font = `800 ${fs}px Unbounded, Inter, sans-serif`; g.fillText(fit(g, m.name, L.cw), L.cx, y + fs * 0.9); y += fs + 18;
    const mins = Math.round(m.list.reduce((t, i) => t + (LIB.tracks[i].d || 0), 0) / 60);
    g.fillStyle = DIM; g.font = '400 14px Inter, sans-serif';
    const about = isG ? `Groma lee la etiqueta de género de tus archivos y sigue con canciones de ${cur.g} cuando termina la que suena. ${m.list.length} canciones esperan en la fila.`
      : m.id === 'fav' ? `Las canciones que marcaste con el corazón. Para añadir una, haz clic derecho o mantenla presionada.`
      : m.id === 'all' ? `Todas tus canciones, de la A a la Z.`
      : m.id.startsWith('f:') ? `Las canciones de esta carpeta de tu equipo.`
      : m.id.startsWith('g:') && !mixes().some(x => x.id === m.id) ? `Las canciones con la etiqueta ${m.name}. ${m.list.length} en total.`
      : m.id === 'later' ? `Las canciones de tu biblioteca que todavía no escuchas. ${m.list.length} canciones${mins ? `, ${mins} minutos` : ''}.`
      : m.id === 'random' ? `Toda tu biblioteca en otro orden cada vez que la abres. ${m.list.length} canciones.`
      : `${m.sub}${mins ? `, ${mins} minutos` : ''}. Se arma otra vez con lo que más escuchas.`;
    y += wrap(g, about, L.cx, y + 4, Math.min(L.cw, 560), 21, 3) * 21 + 16;
    const plain = ['all', 'fav'].includes(m.id) || m.id.startsWith('f:') || (m.id.startsWith('g:') && !mixes().some(x => x.id === m.id));
    const pills = plain ? [{ label: 'Reproducir', icon: 1, act: () => playList(m.list, false) }, { label: 'Aleatorio', act: () => playList(m.list, true) }] : isG ? [
      { label: A.groma ? 'Apagar Groma' : 'Encender Groma', icon: 'groma', act: () => setGroma(!A.groma), pressed: A.groma },
      { label: 'Reproducir lo que sigue', icon: 1, act: () => { if (m.list.length) { playList(m.list, false); setGroma(true); } } }
    ] : [
      { label: 'Reproducir', icon: 1, act: () => playList(m.list, false) },
      { label: 'Aleatorio', act: () => playList(m.list, true) },
      { label: 'Cambiar', act: () => { mixMenu(L.cx + 300, y + 40, m.id); } }
    ];
    y += pillRow(L.cx, y, L.cw, pills) + 26;
    if (!m.list.length) { g.fillStyle = DIM; g.font = '400 14px Inter, sans-serif'; g.fillText(isG ? 'No hay otras canciones de este género todavía.' : 'Todavía no hay canciones aquí.', L.cx, y + 10); return y + 40 - y0; }
    label(g, isG ? 'Lo que sigue con Groma' : 'Canciones', y); y += 10;
    y += trackRows(g, m.list.slice(0, 60), y, false) + 20;
    return y - y0;
  }
  function drawGroups(g, y0, kind) {
    const isF = kind === 'folders', map = new Map();
    LIB.tracks.forEach((t, i) => { const k = isF ? folderOf(t) : t.g; if (!map.has(k)) map.set(k, []); map.get(k).push(i); });
    let y = y0 + (A.phone ? 50 : 40);
    g.fillStyle = DIM; g.font = '600 12px Inter, sans-serif'; g.fillText('Tu biblioteca', L.cx, y); y += 14;
    g.fillStyle = ON; g.font = '800 44px Unbounded, Inter, sans-serif'; g.fillText(isF ? 'Carpetas' : 'Géneros', L.cx, y + 40); y += 66;
    g.fillStyle = DIM; g.font = '400 14px Inter, sans-serif'; g.fillText(isF ? 'Como están en tu equipo. Groma las recuerda y solo vuelve a leer las que cambian.' : 'Sacados de la etiqueta de género de cada archivo.', L.cx, y); y += 30;
    const rh = 64;
    [...map.entries()].sort((a, b) => b[1].length - a[1].length).forEach(([name, l], k) => {
      const ry = y + k * rh, key = 'grp:' + name, al = LIB.albums[LIB.tracks[l[0]].al];
      if (A.hover === key) { rr(g, L.cx - 8, ry + 2, L.cw + 16, rh - 4, 12); g.fillStyle = 'rgba(255,255,255,0.05)'; g.fill(); }
      drawCover(g, al, L.cx, ry + 8, 48, 8);
      g.fillStyle = ON; g.font = '600 15px Inter, sans-serif'; g.fillText(fit(g, isF ? name.split('/').pop() : name, L.cw - 160), L.cx + 64, ry + 30);
      g.fillStyle = DIM; g.font = '400 13px Inter, sans-serif'; g.fillText(fit(g, isF ? `${name}, ${l.length} canciones` : `${l.length} canciones`, L.cw - 160), L.cx + 64, ry + 49);
      g.strokeStyle = FAINT; g.lineWidth = 1.6; g.beginPath(); g.moveTo(L.cx + L.cw - 9, ry + 27); g.lineTo(L.cx + L.cw - 4, ry + 32); g.lineTo(L.cx + L.cw - 9, ry + 37); g.stroke();
      hits.push({ k: 'libGroup', i: (isF ? 'f:' : 'g:') + name, key, x: L.cx, y: ry, w: L.cw, h: rh });
    });
    return y + map.size * rh + 30 - y0;
  }
  // pantalla completa: portada, controles y, debajo, a continuación, letra o información
  const NOWICON = {
    shuffle: 'M4 7h3c5 0 5 10 10 10h3M4 17h3c2 0 3-1.5 4-3M14 9c1-1.3 2-2 3-2h3M18 4l3 3-3 3M18 14l3 3-3 3',
    repeat: 'M5 11V9a3 3 0 0 1 3-3h11M16 3l3 3-3 3M19 13v2a3 3 0 0 1-3 3H5M8 21l-3-3 3-3',
    fav: 'M12 19.5s-7-4.3-7-9.4A3.9 3.9 0 0 1 12 8a3.9 3.9 0 0 1 7 2.1c0 5.1-7 9.4-7 9.4z',
    vol: 'M4 9.5h3l4-3.5v12l-4-3.5H4zM15 9a4 4 0 0 1 0 6M17.5 6.5a7.5 7.5 0 0 1 0 11',
    more: ''
  };
  function nowBtn(g, id, x, y, s, on, label, act) {
    const key = 'nb:' + id, hov = A.hover === key;
    if (hov) { g.beginPath(); g.arc(x + s / 2, y + s / 2, s / 2, 0, 7); g.fillStyle = 'rgba(255,255,255,0.08)'; g.fill(); }
    g.save(); const k = (s * 0.5) / 24; g.translate(x + s / 2 - 12 * k, y + s / 2 - 12 * k); g.scale(k, k);
    g.strokeStyle = on ? ON : DIM; g.lineWidth = 1.8 / k * k * 1.0; g.lineJoin = g.lineCap = 'round';
    if (id === 'more') { g.fillStyle = on ? ON : DIM; [6, 12, 18].forEach(cx => { g.beginPath(); g.arc(cx, 12, 1.7, 0, 7); g.fill(); }); }
    else { const P2 = new Path2D(NOWICON[id]); if (id === 'fav' && on) { g.fillStyle = ON; g.fill(P2); } g.stroke(P2); }
    g.restore();
    if (on && id !== 'fav') { g.beginPath(); g.arc(x + s / 2, y + s - 3, 2, 0, 7); g.fillStyle = ON; g.fill(); }
    hits.push({ k: 'nowBtn', key, label, x, y, w: s, h: s, act });
  }
  function lyricsOf(tr) {
    if (S.lyricsSrc === 'No buscar letras') return { off: true };
    if (tr.lyr) return { lines: String(tr.lyr).split(/\r?\n/).filter(Boolean).slice(0, 40).map((l, k, a) => ({ t: (k / a.length), l: l.replace(/^\[[\d:.]+\]\s*/, '') })), from: 'la letra guardada en el archivo' };
    if (!LIB.sample) return { none: true };
    // letra de ejemplo para la maqueta; en la app llega sincronizada, línea por línea
    const L0 = ['Bajo la luz que se hunde despacio', 'todo lo que pesa encuentra su lugar', 'la tarde cae sobre el mismo espacio', 'y no hay prisa para regresar', '', 'Si me jalas, voy', 'si te suelto, vuelves', 'somos lo que el suelo', 'no deja escapar'];
    return { lines: L0.map((l, k) => ({ t: k / L0.length, l })), from: S.lyricsSrc.includes('LRCLIB') ? 'LRCLIB, letras sincronizadas gratis' : 'un archivo .lrc' };
  }
  function drawNow(g, y0) {
    const tr = LIB.tracks[A.cur], al = LIB.albums[tr.al], P = al.pal3, rgb = (c, a = 1) => `rgba(${c.map(v => clamp(v, 0, 1) * 255 | 0).join(',')},${a})`;
    // fondo, según Ajustes
    if (S.nowBg === 'Negro') { g.fillStyle = '#070709'; g.fillRect(0, 0, W, H); }
    else if (S.nowBg === 'Colores del álbum') { const bg = g.createLinearGradient(0, 0, W, H); bg.addColorStop(0, rgb(P[2].map(v => v * 0.45))); bg.addColorStop(0.55, rgb(P[1].map(v => v * 0.3))); bg.addColorStop(1, '#070709'); g.fillStyle = bg; g.fillRect(0, 0, W, H); }
    else { g.save(); const bs = Math.max(W, H) * 1.5; g.globalAlpha = 0.95; g.drawImage(al.blur, (W - bs) / 2, (H - bs) / 2, bs, bs); g.restore(); }
    const sh = g.createLinearGradient(0, 0, 0, H); sh.addColorStop(0, 'rgba(7,7,9,0.35)'); sh.addColorStop(1, 'rgba(7,7,9,0.88)'); g.fillStyle = sh; g.fillRect(0, 0, W, H);
    const left = A.phone ? 0 : L.side.w, cw = W - left, wide = !A.phone && cw > 640, oy = wide ? 0 : (y0 - L.top);
    const vinyl = !!S.nowVinyl;
    // la portada
    const cs = A.phone ? Math.min(W - 64, H * 0.36) : wide ? Math.min(H * 0.58, cw * 0.36) : Math.min(cw * 0.46, H * 0.4, 300);
    const colW = wide ? Math.min(460, cw - cs - 48 - cw * 0.12) : cw - 48;
    const blockW = wide ? cs + 56 + colW : cs, bx = wide ? left + (cw - blockW) / 2 - (vinyl ? cs * 0.1 : 0) : left + (cw - cs) / 2;
    const cy = wide ? (H - cs) / 2 - 10 : 70 + oy;
    if (vinyl) { if (!al.disc) al.disc = discOf(al); g.save(); g.translate(bx + cs / 2 + cs * 0.22, cy + cs / 2); g.rotate(A.spin); g.drawImage(al.disc, -cs * 0.48, -cs * 0.48, cs * 0.96, cs * 0.96); g.restore(); }
    g.save(); g.shadowColor = 'rgba(0,0,0,0.6)'; g.shadowBlur = 50; g.shadowOffsetY = 24; rr(g, bx, cy, cs, cs, 18); g.fillStyle = '#000'; g.fill(); g.restore();
    g.save(); rr(g, bx, cy, cs, cs, 18); g.clip(); g.drawImage(al.cover, bx, cy, cs, cs); g.restore();
    hits.push({ k: 'nowCover', key: 'nowCover', x: bx, y: cy, w: cs, h: cs }); A.nowCoverRect = { x: bx, y: cy, s: cs, al };
    // la columna: título, datos, tiempo, controles y pestañas
    const tx = wide ? bx + cs + 56 + (vinyl ? cs * 0.22 : 0) : left + Math.max(24, (cw - Math.min(cw - 48, 560)) / 2), tw = wide ? Math.min(colW, W - tx - 40) : Math.min(cw - 48, 560);
    let y = wide ? Math.max(64, (H - 560) / 2) : cy + cs + 36;
    const fav = !!(FAV && FAV[tr.key]);
    g.fillStyle = ON; g.font = `700 ${A.phone ? 24 : 30}px Unbounded, Inter, sans-serif`; g.fillText(fit(g, tr.t, tw - 96), tx, y + (A.phone ? 22 : 28));
    nowBtn(g, 'fav', tx + tw - 84, y, 40, fav, fav ? 'Quitar de favoritas' : 'Añadir a favoritas', () => { FAV = FAV || {}; if (FAV[tr.key]) delete FAV[tr.key]; else FAV[tr.key] = 1; saveFav(); A.dirty = true; });
    nowBtn(g, 'more', tx + tw - 40, y, 40, false, 'Más opciones', () => { const h0 = hits.find(h => h.k === 'nowCover'); ctxFor({ k: 'track', i: A.cur, list: A.queue }, { x: tx + tw - 200, y: y + 44 }); });
    y += A.phone ? 50 : 58;
    g.fillStyle = DIM; g.font = '400 15px Inter, sans-serif'; g.fillText(fit(g, `${tr.a}, ${al.t}`, tw), tx, y); y += 14;
    if (S.nowInfo) {
      const chips = [tr.g, al.y, tr.file ? (tr.file.name.split('.').pop() || '').toUpperCase() : (al.fmt || 'FLAC'), `${PC[tr.key] || 0} veces`].filter(Boolean).map(String);
      let chx = tx; g.font = '500 12px Inter, sans-serif';
      chips.forEach(c => { const w = g.measureText(c).width + 20; if (chx + w > tx + tw) return; rr(g, chx, y + 6, w, 24, 12); g.fillStyle = 'rgba(255,255,255,0.08)'; g.fill(); g.fillStyle = ON; g.fillText(c, chx + 10, y + 22); chx += w + 6; });
      y += 36;
    }
    // tiempo con la luz del disco
    y += 18; const d = tr.d || 0, t = clamp(A.t, 0, 1);
    rr(g, tx, y, tw, 4, 2); g.fillStyle = 'rgba(255,255,255,0.18)'; g.fill();
    const lg = g.createLinearGradient(tx, 0, tx + tw, 0); P.forEach((c, k) => lg.addColorStop(k / 2, rgb(c)));
    rr(g, tx, y, Math.max(4, tw * t), 4, 2); g.fillStyle = lg; g.fill();
    g.fillStyle = DIM; g.font = '400 12px Inter, sans-serif'; g.fillText(fmt(d * t) || '0:00', tx, y + 22); g.textAlign = 'right'; g.fillText(fmt(d), tx + tw, y + 22); g.textAlign = 'left';
    hits.push({ k: 'seek', x: tx, y: y - 10, w: tw, h: 24 });
    y += 40;
    // controles: los de cristal en el centro, los pequeños a los lados
    const rowW = 40 + 14 + 56 + 14 + 72 + 14 + 56 + 14 + 40, rx = tx + (tw - rowW) / 2;
    nowBtn(g, 'shuffle', rx, y + 16, 40, !!A.shuffle, A.shuffle ? 'Desactivar aleatorio' : 'Aleatorio', () => { A.shuffle = !A.shuffle; if (A.shuffle && A.queue.length) { const rest = A.queue.filter(i => i !== A.cur).sort((a, b) => hash(a + ':s' + Date.now()) % 3 - 1); A.queue = [A.cur, ...rest]; } A.dirty = true; });
    setPill(0, ICON.prev, rx + 54, y + 8, 56, 56, prev);
    setPill(1, A.playing ? ICON.pause : ICON.play, rx + 124, y, 72, 72, () => setPlaying(!A.playing));
    setPill(2, ICON.next, rx + 210, y + 8, 56, 56, () => next(false));
    nowBtn(g, 'repeat', rx + 280, y + 16, 40, !!A.repeat, A.repeat ? 'No repetir' : 'Repetir', () => { A.repeat = !A.repeat; A.dirty = true; });
    y += 92;
    // fila de abajo: Groma solo con su icono y el volumen
    setPill(3, GROMA_SVG, tx, y, 44, 44, () => setGroma(!A.groma), A.groma); PILLS[3].el.setAttribute('aria-label', A.groma ? 'Apagar Groma' : 'Encender Groma'); PILLS[3].el.title = 'Groma: sigue con el mismo género';
    if (S.nowVol) {
      const vx = tx + 64, vw = Math.min(180, tw - 64 - 10), vy = y + 22, vol = A.vol == null ? 0.7 : A.vol;
      g.save(); g.translate(vx, vy - 9); g.scale(0.75, 0.75); g.strokeStyle = DIM; g.lineWidth = 2.2; g.lineJoin = g.lineCap = 'round'; g.stroke(new Path2D(NOWICON.vol)); g.restore();
      rr(g, vx + 28, vy - 2, vw - 28, 4, 2); g.fillStyle = 'rgba(255,255,255,0.18)'; g.fill(); rr(g, vx + 28, vy - 2, (vw - 28) * vol, 4, 2); g.fillStyle = ON; g.fill();
      g.beginPath(); g.arc(vx + 28 + (vw - 28) * vol, vy, 6, 0, 7); g.fillStyle = ON; g.fill();
      hits.push({ k: 'vol', x: vx + 28, y: vy - 12, w: vw - 28, h: 24 });
    }
    y += 64;
    // pestañas
    const tabs = ['A continuación', 'Letra', 'Información']; if (!A.nowTab) A.nowTab = S.nowTab;
    g.font = '600 13px Inter, sans-serif'; const tws = tabs.map(t2 => g.measureText(t2).width + 28), segW = tws.reduce((a, b) => a + b, 0) + 8;
    rr(g, tx, y, segW, 36, 18); g.fillStyle = 'rgba(255,255,255,0.06)'; g.fill();
    let sx = tx + 4; tabs.forEach((t2, k) => { const on = A.nowTab === t2; if (on) { rr(g, sx, y + 4, tws[k], 28, 14); g.fillStyle = 'rgba(255,255,255,0.14)'; g.fill(); } g.fillStyle = on ? ON : DIM; g.fillText(t2, sx + 14, y + 23); hits.push({ k: 'nowBtn', key: 'nt:' + k, label: t2, x: sx, y: y + 4, w: tws[k], h: 28, act: () => { A.nowTab = t2; A.dirty = true; } }); sx += tws[k]; });
    y += 50;
    const room = !wide ? 6 : Math.max(2, Math.floor((H - y - 30) / 48));
    if (A.nowTab === 'A continuación') {
      const q = A.queue.length ? A.queue : LIB.tracks.map((x, i) => i), k = q.indexOf(A.cur), up = [];
      if (A.groma) { const pool = LIB.tracks.map((x, i) => i).filter(i => i !== A.cur && LIB.tracks[i].g === tr.g); for (let n = 0; n < Math.min(room, pool.length); n++) up.push(pool[(hash(tr.key) + n) % pool.length]); }
      else for (let n = 1; n <= room && n < q.length; n++) up.push(q[(k + n) % q.length]);
      g.fillStyle = DIM; g.font = '400 12px Inter, sans-serif'; g.fillText(A.groma ? `Groma sigue con ${tr.g}` : A.repeat ? 'Se repite la fila al terminar' : `${q.length} en la fila`, tx, y + 2); y += 18;
      up.forEach((ti, n) => { const it = LIB.tracks[ti], a = LIB.albums[it.al], ry = y + 4 + n * 48, key = 'up' + n; if (A.hover === key) { rr(g, tx - 8, ry - 4, tw + 16, 46, 10); g.fillStyle = 'rgba(255,255,255,0.06)'; g.fill(); } drawCover(g, a, tx, ry, 38, 8); g.fillStyle = ON; g.font = '600 13px Inter, sans-serif'; g.fillText(fit(g, it.t, tw - 110), tx + 50, ry + 16); g.fillStyle = DIM; g.font = '400 12px Inter, sans-serif'; g.fillText(fit(g, it.a, tw - 110), tx + 50, ry + 33); g.textAlign = 'right'; g.fillText(fmt(it.d) || '', tx + tw, ry + 24); g.textAlign = 'left'; hits.push({ k: 'track', i: ti, list: q, key, x: tx, y: ry - 4, w: tw, h: 46 }); });
      y += up.length * 48;
    } else if (A.nowTab === 'Letra') {
      const ly = lyricsOf(tr);
      if (ly.off || ly.none) { g.fillStyle = DIM; g.font = '400 14px Inter, sans-serif'; y += wrap(g, ly.off ? 'La búsqueda de letras está apagada en Ajustes, Pantalla completa.' : 'No encontré la letra en el archivo. Con la búsqueda en línea encendida, Groma la pide a LRCLIB.', tx, y + 10, tw, 21, 3) * 21 + 10; }
      else {
        const cur = Math.floor(t * ly.lines.length), show = Math.min(room + 1, ly.lines.length), start = clamp(cur - 1, 0, Math.max(0, ly.lines.length - show));
        for (let n = 0; n < show; n++) { const ln = ly.lines[start + n], on = start + n === cur; g.fillStyle = on ? ON : start + n < cur ? FAINT : DIM; g.font = `${on ? 700 : 600} ${on ? 19 : 17}px Inter, sans-serif`; g.fillText(fit(g, ln.l || '·', tw), tx, y + 18 + n * 36); }
        y += show * 36 + 6; g.fillStyle = FAINT; g.font = '400 11px Inter, sans-serif'; g.fillText(`Letra: ${ly.from}`, tx, y + 8); y += 20;
      }
    } else {
      const rows = [['Título', tr.t], ['Artista', tr.a], ['Álbum', al.t], ['Año', al.y || 'Sin dato'], ['Género', tr.g], ['Duración', fmt(tr.d) || 'Sin dato'], ['Formato', tr.file ? tr.file.name.split('.').pop().toUpperCase() : (al.fmt || 'FLAC')], ['Escuchada', `${PC[tr.key] || 0} veces`], ['Carpeta', folderOf(tr)], ['Datos', LIB.sample ? 'MusicBrainz' : 'Tu archivo']].slice(0, !wide ? 10 : room + 1);
      rows.forEach(([k2, v], n) => { const ry = y + n * 30; g.fillStyle = DIM; g.font = '400 13px Inter, sans-serif'; g.fillText(k2, tx, ry + 16); g.fillStyle = ON; g.font = '500 13px Inter, sans-serif'; g.fillText(fit(g, String(v), tw - 110), tx + 110, ry + 16); });
      y += rows.length * 30 + 6;
    }
    setPillTop(ICON.min + 'Cerrar', left + 20, 18 + oy, pillWidth('Cerrar', 1), 40);
    return !wide ? (y - oy) - L.top + (A.phone ? 170 : 60) : H;
  }
  function setPillTop(html, x, y, w, h) { const b = $('nowClose'); b.innerHTML = html; Object.assign(b.style, { left: x + 'px', top: y + 'px', width: w + 'px', height: h + 'px' }); b.hidden = false; nowCloseRect = { x, y, w, h }; }
  let nowCloseRect = null;
  function drawScene() {
    const g = sg; g.setTransform(SDPR, 0, 0, SDPR, 0, 0);
    const [r, gg, b] = A.wallRGB;
    g.fillStyle = '#070709'; g.fillRect(0, 0, W, H);
    const wall = g.createRadialGradient(W * 0.72, -H * 0.1, 0, W * 0.72, -H * 0.1, Math.max(W, H) * 0.95);
    wall.addColorStop(0, `rgba(${r | 0},${gg | 0},${b | 0},0.55)`); wall.addColorStop(0.55, `rgba(${r | 0},${gg | 0},${b | 0},0.12)`); wall.addColorStop(1, 'rgba(7,7,9,0)');
    g.fillStyle = wall; g.fillRect(0, 0, W, H);
    hits = []; PILLS.forEach(p => p.on = false); $('nowClose').hidden = true; nowCloseRect = null;
    g.textBaseline = 'alphabetic'; g.textAlign = 'left';
    const y0 = L.top - (A.scroll[A.view] || 0) + (A.enter || 0);
    if (A.view === 'artist') { const f = LIB.albums.find(a => a.a === A.artist); A.pal1 = f ? f.pal3 : A.pal0; } else if (A.view === 'album') A.pal1 = (LIB.albums[A.albumId] || {}).pal3 || A.pal0; else A.pal1 = A.pal0;
    const h = ({ lib: drawHome, artist: drawArtist, album: drawAlbum, now: drawNow, mix: drawMix })[A.view](g, y0);
    drawMorph(g);
    A.max = Math.max(0, h - (H - L.top - L.bottom));
    placePills();
    makeBlur();
  }

  /* ---------- Pocket Glass: el shader ---------- */
  const N = 8;
  let gl = null;
  try { gl = glc.getContext('webgl', { premultipliedAlpha: false, antialias: false }); } catch (e) { gl = null; }
  const VS = 'attribute vec2 a_pos; varying vec2 v_uv; void main(){ v_uv = a_pos * 0.5 + 0.5; gl_Position = vec4(a_pos, 0.0, 1.0); }';
  const FS = `
    precision highp float;
    varying vec2 v_uv;
    uniform sampler2D u_tex;
    uniform sampler2D u_blur;
    uniform vec2 u_res;
    uniform float u_time;
    uniform vec4 u_rect[${N}];
    uniform vec4 u_shape[${N}];
    uniform vec4 u_lens[${N}];
    uniform vec4 u_ext[${N}];
    uniform vec3 u_pal[6];
    uniform vec4 u_warp;
    float sdRoundBox(vec2 p, vec2 b, float r) { vec2 q = abs(p) - b + vec2(r); return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }
    vec2 nrm(vec2 p, vec2 b, float r) {
      vec2 q = abs(p) - b + vec2(r);
      vec2 g = (q.x > 0.0 && q.y > 0.0) ? normalize(q) : (q.x > q.y ? vec2(1.0, 0.0) : vec2(0.0, 1.0));
      return g * vec2(p.x < 0.0 ? -1.0 : 1.0, p.y < 0.0 ? -1.0 : 1.0);
    }
    float hash21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
    vec3 tex(vec2 uv) { return texture2D(u_tex, clamp(uv, vec2(0.001), vec2(0.999))).rgb; }
    vec3 albumCol(float t, float which) {
      vec3 a = u_pal[0], b = u_pal[1], c = u_pal[2];
      if (which > 0.5) { a = u_pal[3]; b = u_pal[4]; c = u_pal[5]; }
      return t < 0.5 ? mix(a, b, t * 2.0) : mix(b, c, (t - 0.5) * 2.0);
    }
    vec3 bokeh(vec2 uv, vec2 dir, float blurPx, float ca) {
      vec2 px = 1.0 / u_res; vec3 acc = vec3(0.0); float wSum = 0.0;
      for (int i = 0; i < 12; i++) {
        float fi = float(i); float t = (fi + 0.5) / 12.0; float r = sqrt(t) * blurPx; float ang = fi * 2.39996323;
        vec2 s = uv + vec2(cos(ang), sin(ang)) * r * px; vec2 c = dir * ca; float w = 1.0 - t * 0.25;
        acc += vec3(tex(s + c).r, tex(s).g, tex(s - c).b) * w; wSum += w;
      }
      return acc / wSum;
    }
    void main() {
      vec2 fp = vec2(v_uv.x * u_res.x, (1.0 - v_uv.y) * u_res.y);
      // al cambiar de sección todo cae un instante hacia un pozo de gravedad y se asienta
      // mantener presionado: un agujero negro pellizca y jala lo que tiene alrededor
      vec2 wd = fp - u_warp.xy; float wr = length(wd) / max(u_warp.w, 1.0), hs = u_warp.z;
      float hfall = hs * exp(-wr * wr * 1.15);
      vec2 pull = wd * hfall * (1.4 + 1.4 * exp(-wr * 3.0)); float shadow = 0.0;
      for (int i = 0; i < ${N}; i++) {
        if (u_shape[i].y < 0.5) continue;
        vec2 rel = fp - u_rect[i].xy; float sd = sdRoundBox(rel, u_rect[i].zw, u_shape[i].x);
        if (sd >= 0.0) {
          float fall = max(u_shape[i].w, 4.0); float nr = sd / fall;
          pull += nrm(rel, u_rect[i].zw, u_shape[i].x) * u_shape[i].z * exp(-nr * nr * 1.45);
          shadow += exp(-sd / (fall * 1.35)) * 0.08 * step(0.01, u_shape[i].z);
        }
      }
      vec3 col = tex((fp + pull) / u_res);
      float pl = length(pull); if (pl > 0.4) { col.r = tex((fp + pull * 1.16) / u_res).r; col.b = tex((fp + pull * 0.84) / u_res).b; }
      float core = u_warp.w * 0.07 * max(hs, 0.0), rr0 = length(wd);
      col *= mix(1.0, smoothstep(core * 0.85, core * 1.9, rr0), step(0.01, hs));
      float ring = exp(-pow((rr0 - core * 1.25) / max(1.5, core * 0.22), 2.0)) * max(hs, 0.0);
      col += albumCol(fract(atan(wd.y, wd.x) / 6.2831 + 0.5), 0.0) * ring * 0.45;
      col *= 1.0 - clamp(shadow, 0.0, 0.5);
      for (int i = 0; i < ${N}; i++) {
        if (u_shape[i].y < 0.5) continue;
        vec2 rel = fp - u_rect[i].xy; vec4 rc = u_rect[i]; float rad = u_shape[i].x;
        float sd = sdRoundBox(rel, rc.zw, rad);
        if (sd < 0.0) {
          vec4 Ln = u_lens[i];
          float minHalf = max(min(rc.z, rc.w), 1.0);
          float edgeNorm = clamp(1.0 + sd / minHalf, 0.0, 1.0);
          float rCurve = clamp(edgeNorm, 0.0, 1.0);
          float barrel = 1.0 + 0.34 * rCurve * rCurve * (Ln.x - 0.85);
          vec2 dir = nrm(rel, rc.zw, rad);
          bool lens = Ln.x > 1.01;
          vec2 p = lens ? (rc.xy + rel / Ln.x / barrel) / u_res : fp / u_res;
          float e = lens ? smoothstep(0.0, 1.0, rCurve) : exp(sd / 26.0);
          vec3 c = lens ? bokeh(p, dir, Ln.y * (3.2 + 11.5 * pow(e, 1.45)), Ln.z * (0.003 + 0.014 * pow(e, 1.45))) : texture2D(u_blur, clamp((fp + pull) / u_res, vec2(0.001), vec2(0.999))).rgb;
          c = mix(c, vec3(0.085, 0.085, 0.105), Ln.w);
          float top = clamp(0.5 - rel.y / max(rc.w, 1.0) * 0.5, 0.0, 1.0);
          c += vec3(0.9, 0.92, 0.96) * smoothstep(-4.0, 0.0, sd) * (0.04 + 0.12 * top) * (lens ? 1.0 : 0.5);
          if (lens) {
            // la luz de color sale de la portada que suena y se asienta abajo, donde el cristal pesa
            float band = smoothstep(-5.0, -0.5, sd);
            float low = smoothstep(0.1 - u_ext[i].z * 1.1, 1.0, rel.y / max(rc.w, 1.0));
            float xx = clamp(rel.x / max(rc.z, 1.0) * 0.5 + 0.5, 0.0, 1.0);
            float mid = exp(-pow(rel.x / max(rc.z * 0.6, 1.0), 2.0));
            float tintBody = u_ext[i].z * smoothstep(-0.6, 1.0, rel.y / max(rc.w, 1.0)) * 0.55;
            c = mix(c, albumCol(xx, u_ext[i].y), clamp(band * low * mid * u_ext[i].x + tintBody, 0.0, 0.9));
          }
          c += (hash21(fp + fract(u_time) * 131.0) - 0.5) * 0.027;
          col = mix(col, c, smoothstep(0.0, -1.5, sd) * u_shape[i].y);
        }
      }
      gl_FragColor = vec4(col, 1.0);
    }`;
  let prog = null, U = {}, gtex = null, btex = null;
  if (gl) {
    const sh = (ty, src) => { const s = gl.createShader(ty); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(s)); return s; };
    prog = gl.createProgram(); gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { console.error(gl.getProgramInfoLog(prog)); prog = null; }
  }
  if (prog) {
    gl.useProgram(prog);
    const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, 'a_pos'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    ['u_tex', 'u_res', 'u_time', 'u_rect', 'u_shape', 'u_lens', 'u_ext', 'u_pal', 'u_warp', 'u_blur'].forEach(n => U[n] = gl.getUniformLocation(prog, n));
    gtex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, gtex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.uniform1i(U.u_tex, 0);
    btex = gl.createTexture(); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, btex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.uniform1i(U.u_blur, 1); gl.activeTexture(gl.TEXTURE0);
  }
  const fallback2d = prog ? null : glc.getContext('2d');
  // lentes: zoom, desenfoque, aberración, tinte (los valores de Gravity Pocket para la cápsula)
  const LENS = { pocket: [1.55, 0.86, 0.32, 0.22], pill: [1.75, 0.8, 0.36, 0.32], mica: [1.0, 1.0, 0.05, 0.42], micaStrong: [1.0, 1.0, 0.05, 0.64], ghost: [1.0, 0.0, 0.0, 0.0], clear: [1.0, 0.0, 0.0, 0.94] };
  const shapes = Array.from({ length: N }, () => ({ on: 0, x: 0, y: 0, w: 0, h: 0, r: 0, g: 0, reach: 0, lens: LENS.pocket, prism: 0, pal: 0 }));
  const hov = { player: 0, playerT: 0, nav: 0, navT: 0 };
  $('player').addEventListener('pointerenter', () => hov.playerT = 1); $('player').addEventListener('pointerleave', () => hov.playerT = 0);
  function shapeSet(i, b, on, grav, reach, lens, prismAmt, dx) {
    const s = shapes[i]; s.on = on; if (!b) { s.on = 0; return; }
    if (S.lite) { grav = 0; prismAmt = 0; lens = lens === LENS.ghost ? lens : LENS.clear; }
    s.x = b.x + (dx || 0); s.y = b.y; s.w = b.w; s.h = b.h; s.r = b.r != null ? b.r : Math.min(b.w, b.h) / 2; s.g = grav; s.reach = reach; s.lens = lens; s.prism = prismAmt;
  }
  function renderGL(t) {
    const glowP = Math.min(1, A.glow);
    shapeSet(0, L.player, A.view === 'now' ? 0 : 1, 4.6 * (1 + hov.player * 0.7 + glowP * 0.8), 22, LENS.pocket, 0.35 + 0.65 * glowP); shapes[0].tint = A.gromaT;
    let off = 0;
    if (A.phone) {
      shapeSet(1, L.nav, 1, 4.2, 20, LENS.pocket, 0.25);
      off = -(1 - A.drawerT) * (L.side.w + 20);
      shapeSet(2, L.side, A.drawerT > 0.01 ? Math.min(1, A.drawerT * 1.6) : 0, 0, 0, LENS.micaStrong, 0, off);
      $('side').style.transform = `translateX(${off}px)`;
    } else { shapeSet(1, L.side, 1, 0, 0, LENS.mica, 0); shapes[2].on = 0; }
    if (A.panelT > 0.01 && A.panelBox) shapeSet(2, A.panelBox, Math.min(1, A.panelT * 1.5), 6 * A.panelT, 30, LENS.micaStrong, 0);
    PILLS.forEach((p, k) => { shapeSet(3 + k, { x: p.x, y: p.y, w: p.w, h: p.h, r: p.h / 2 }, p.vis ? 1 : 0, 3.2 * (0.12 + p.hov * 0.35 + Math.max(0, p.pull) * 3.2), 18 + 22 * Math.max(0, p.pull), LENS.pill, 0.2 + 0.5 * p.hov + (p.el.getAttribute('aria-pressed') === 'true' ? 0.6 : 0)); shapes[3 + k].pal = 1; });
    if (drag && drag.active) shapeSet(7, { x: drag.gx - 46, y: drag.gy - 46, w: 92, h: 92, r: 12 }, 1, 16, 46, LENS.ghost, 0); else shapes[7].on = 0;
    if (!prog) { if (fallback2d) { fallback2d.setTransform(1, 0, 0, 1, 0, 0); fallback2d.drawImage(scene, 0, 0); } return; }
    if (A.dirty || A.uploaded !== true) { gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, btex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, blurA); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, gtex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, scene); A.uploaded = true; }
    const R = [], SH = [], Ls = [], E = [], k = SDPR, gm = (S.reduce ? 0.35 : 1) * S.gravity / 100, op = S.glass / 100;
    shapes.forEach(s => { R.push((s.x + s.w / 2) * k, (s.y + s.h / 2) * k, s.w / 2 * k, s.h / 2 * k); SH.push(s.r * k, s.on, s.g * k * gm, s.reach * k); Ls.push(s.lens[0], s.lens[1], s.lens[2], Math.min(0.92, s.lens[3] + op * 0.6)); E.push(s.albumOff ? 0 : s.prism, s.pal, s.tint || 0, 0); });
    gl.uniform2f(U.u_res, glc.width, glc.height); gl.uniform1f(U.u_time, t);
    const GREY = [[0.75, 0.75, 0.8], [0.9, 0.9, 0.94], [0.6, 0.6, 0.66]];
    const P0 = S.albumColors ? (A.pal0 || GREY) : GREY, P1 = S.albumColors ? (A.pal1 || P0) : GREY;
    gl.uniform3fv(U.u_pal, new Float32Array([...P0[0], ...P0[1], ...P0[2], ...P1[0], ...P1[1], ...P1[2]]));
    gl.uniform4f(U.u_warp, A.hole.x * k, A.hole.y * k, S.reduce || S.lite ? 0 : A.hole.s, 170 * k);
    gl.uniform4fv(U.u_rect, new Float32Array(R)); gl.uniform4fv(U.u_shape, new Float32Array(SH)); gl.uniform4fv(U.u_lens, new Float32Array(Ls)); gl.uniform4fv(U.u_ext, new Float32Array(E));
    gl.drawArrays(gl.TRIANGLES, 0, 6);
  }

  /* ---------- tocar, desplazar y arrastrar ---------- */
  let ptr = null, drag = null;
  const ghost = $('ghost');
  const toLocal = e => { const r = appEl.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  const hitAt = (x, y) => { for (let i = hits.length - 1; i >= 0; i--) { const h = hits[i]; if (x >= h.x && x <= h.x + h.w && y >= h.y && y <= h.y + h.h) return h; } return null; };
  glc.addEventListener('wheel', e => { e.preventDefault(); A.target[A.view] = clamp(A.target[A.view] + e.deltaY, -60, A.max + 60); }, { passive: false });
  glc.addEventListener('pointerdown', e => {
    const p = toLocal(e), h = hitAt(p.x, p.y);
    ptr = { id: e.pointerId, x0: p.x, y0: p.y, x: p.x, y: p.y, t0: performance.now(), h, moved: false, mode: null, lastY: p.y, lastT: performance.now(), v: 0 };
    glc.setPointerCapture(e.pointerId);
    if (h && (h.k === 'album' || h.k === 'track' || h.k === 'albumCover' || h.k === 'mix' || h.k === 'artistName')) holdStart(p.x, p.y, () => { if (ptr) ptr.used = true; ctxFor(h, p); });
  });
  glc.addEventListener('pointermove', e => {
    const p = toLocal(e);
    if (!ptr) { const h = hitAt(p.x, p.y), key = h ? (h.key || h.k + h.i) : null; if (key !== A.hover) { A.hover = key; A.dirty = true; } glc.style.cursor = h ? 'pointer' : 'default'; return; }
    ptr.x = p.x; ptr.y = p.y;
    // en pantalla completa, jalar hacia abajo la devuelve al reproductor
    if (A.view === 'now' && !(drag && drag.active) && (A.scroll.now || 0) <= 2 && p.y - ptr.y0 > 90 && Math.abs(p.x - ptr.x0) < 90) { holdCancel(); ptr = null; collapseNow(); return; }
    const d = Math.hypot(p.x - ptr.x0, p.y - ptr.y0);
    if (drag && drag.active) { moveDrag(e, p); return; }
    if (!ptr.moved && d > 6) {
      ptr.moved = true; holdCancel();
      const h = ptr.h, held = performance.now() - ptr.t0;
      if (h && (h.k === 'album' || h.k === 'track' || h.k === 'albumCover') && (!A.phone || held > 200)) { startDrag(h, p.x, p.y); return; }
      ptr.mode = 'scroll';
    }
    if (ptr.mode === 'scroll') {
      const dy = p.y - ptr.lastY, now = performance.now();
      A.scroll[A.view] -= dy; A.target[A.view] = A.scroll[A.view];
      ptr.v = -dy / Math.max(1, now - ptr.lastT) * 16; ptr.lastY = p.y; ptr.lastT = now; A.dirty = true;
    }
  });
  const endPtr = e => {
    if (!ptr) return; holdCancel();
    if (drag && drag.active) endDrag(e);
    else if (!ptr.moved && ptr.h && !ptr.used) activate(ptr.h);
    else if (ptr.mode === 'scroll') A.vel = ptr.v;
    ptr = null;
  };
  glc.addEventListener('pointerup', endPtr); glc.addEventListener('pointercancel', endPtr);
  function activate(h) {
    if (h.k === 'album') { A.albumId = h.i; A.vinyl = false; A.vinylT = 0; setView('album', h.x + h.w / 2, h.y + h.w / 2); A.scroll.album = A.target.album = 0; }
    else if (h.k === 'track') setTrack(h.i, true, h.list);
    else if (h.k === 'nowBtn') h.act();
    else if (h.k === 'nowCover') collapseNow();
    else if (h.k === 'vol') { const f = clamp((ptr && ptr.x != null ? ptr.x - h.x : h.w * 0.7) / h.w, 0, 1); A.vol = f; if (!fading) audio.volume = f; A.dirty = true; }
    else if (h.k === 'libRow') { if (h.i === 'albums') { setView('album'); A.scroll.album = A.target.album = 0; } else if (h.i === 'artists') setView('artist'); else openMix(h.i); }
    else if (h.k === 'libGroup') openMix(h.i);
    else if (h.k === 'albumCover') { A.vinyl = !A.vinyl; A.dirty = true; }
    else if (h.k === 'mix') openMix(h.i);
    else if (h.k === 'seek') { const f = clamp((ptr.x - h.x) / h.w, 0, 1); const tr = LIB.tracks[A.cur]; if (tr.file && audio.duration) audio.currentTime = f * audio.duration; else A.t = f; A.dirty = true; }
  }
  function startDrag(h, x, y) {
    hideCtx();
    const al = LIB.albums[h.k === 'track' ? LIB.tracks[h.i].al : h.i];
    drag = { active: true, h, list: h.k === 'track' ? [h.i] : al.tracks.slice(), gx: x, gy: y, vx: 0, vy: 0, tx: x, ty: y, rot: 0, target: null, hoverTab: 0 };
    ghost.width = ghost.height = Math.round(92 * SDPR); ghost.getContext('2d').drawImage(al.cover, 0, 0, ghost.width, ghost.height);
    ghost.hidden = false; ghost.style.opacity = '1';
    if (!A.drawer && A.phone) setDrawer(true);
    A.hover = null; A.dirty = true;
  }
  function moveDrag(e, p) {
    drag.tx = p.x; drag.ty = p.y;
    ghost.style.visibility = 'hidden';
    const el = document.elementFromPoint ? document.elementFromPoint(e.clientX, e.clientY) : null;
    ghost.style.visibility = '';
    const pl = el && el.closest('.pl'), tab = el && el.closest('.pltab'); drag.overPanel = !!(el && el.closest('.plpanel'));
    appEl.querySelectorAll('.pl.target, .pltab.target').forEach(x => x.classList.remove('target'));
    drag.target = pl || null;
    if (pl) pl.classList.add('target');
    if (tab) { tab.classList.add('target'); drag.hoverTab = drag.hoverTab || performance.now(); if (!A.drawer && performance.now() - drag.hoverTab > 300) setDrawer(true); } else drag.hoverTab = 0;
  }
  function endDrag() {
    const tgt = drag.target, src = drag.h.src; appEl.querySelectorAll('.target').forEach(x => x.classList.remove('target'));
    const keyOf = i => LIB.tracks[i].key;
    if (tgt && !(src && src.pl === +tgt.dataset.i)) {
      const pl = PL[+tgt.dataset.i], keys = drag.list.map(keyOf).filter(k => !pl.tracks.includes(k));
      pl.tracks.push(...keys);
      if (src) PL[src.pl].tracks = PL[src.pl].tracks.filter(k => !drag.list.map(keyOf).includes(k));
      savePL(); renderPL(); if (A.panel) renderPanel();
      const n = keys.length; toast(src ? `Moví ${LIB.tracks[drag.list[0]].t} a ${pl.name}` : n ? `Añadí ${n} ${n === 1 ? 'canción' : 'canciones'} a ${pl.name}` : `Ya estaban en ${pl.name}`);
      const r = tgt.getBoundingClientRect(), a = appEl.getBoundingClientRect();
      drag.tx = r.left - a.left + 30; drag.ty = r.top - a.top + r.height / 2; drag.drop = true;
    } else if (src && !drag.overPanel) {
      const pl = PL[src.pl]; pl.tracks = pl.tracks.filter(k => !drag.list.map(keyOf).includes(k)); savePL(); renderPL(); renderPanel();
      toast(`Saqué ${LIB.tracks[drag.list[0]].t} de ${pl.name}`); drag.ty = H + 80; drag.tx = drag.gx; drag.drop = true;
    } else { drag.tx = ptr ? ptr.x0 : drag.gx; drag.ty = ptr ? ptr.y0 : drag.gy; drag.back = true; }
    drag.active = false; drag.ending = 0.32;
  }
  function stepDrag(dt) {
    if (!drag) return;
    const k = 380, c = 2 * Math.sqrt(k) * 0.72;
    drag.vx += (k * (drag.tx - drag.gx) - c * drag.vx) * dt; drag.vy += (k * (drag.ty - drag.gy) - c * drag.vy) * dt;
    drag.gx += drag.vx * dt; drag.gy += drag.vy * dt;
    drag.rot = clamp(drag.vx * 0.012, -0.35, 0.35);
    let s = 1.06;
    if (drag.ending != null) { drag.ending -= dt; const f = clamp(drag.ending / 0.32, 0, 1); s = drag.drop ? 0.35 + 0.7 * f : 1; ghost.style.opacity = String(drag.drop ? f : f); if (drag.ending <= 0) { ghost.hidden = true; drag = null; A.dirty = true; return; } }
    ghost.style.transform = `translate(${drag.gx - 46}px, ${drag.gy - 46}px) rotate(${drag.rot}rad) scale(${s})`;
    A.dirty = true;
  }

  /* ---------- playlists ---------- */
  function mosaic(c, pl) {
    c.width = c.height = Math.round(34 * SDPR); const g = c.getContext('2d'), s = c.width;
    g.fillStyle = '#1a1a22'; g.fillRect(0, 0, s, s);
    const als = [...new Set(pl.tracks.map(trackByKey).filter(i => i >= 0).map(i => LIB.tracks[i].al))].slice(0, 4);
    if (als.length === 1) g.drawImage(LIB.albums[als[0]].cover, 0, 0, s, s);
    else als.forEach((ai, n) => g.drawImage(LIB.albums[ai].cover, (n % 2) * s / 2, Math.floor(n / 2) * s / 2, s / 2, s / 2));
    if (!als.length) { g.strokeStyle = 'rgba(255,255,255,0.3)'; g.setLineDash([4, 4]); g.strokeRect(4, 4, s - 8, s - 8); }
  }
  function renderPL() {
    const box = $('pls'); box.textContent = '';
    PL.forEach((pl, i) => {
      const n = pl.tracks.filter(k => trackByKey(k) >= 0).length;
      const b = document.createElement('button'); b.className = 'pl'; b.dataset.i = i;
      const c = document.createElement('canvas'); mosaic(c, pl);
      const t = document.createElement('div'); const nb = document.createElement('b'); nb.textContent = pl.name; const ns = document.createElement('span');
      ns.textContent = n ? `${n} ${n === 1 ? 'canción' : 'canciones'}${pl.miss ? `, faltan ${pl.miss}` : ''}` : 'Arrastra portadas aquí';
      t.append(nb, ns); b.append(c, t);
      b.addEventListener('click', () => { const list = pl.tracks.map(trackByKey).filter(x => x >= 0); if (list.length) { playList(list, false); box.querySelectorAll('.pl').forEach(x => x.classList.toggle('on', x === b)); } });
      box.appendChild(b);
    });
  }
  $('newpl').addEventListener('submit', e => { e.preventDefault(); const v = $('plName').value.trim(); if (!v) return; PL.unshift({ name: v, tracks: [] }); $('plName').value = ''; savePL(); renderPL(); renderPanel(); toast(`Creé ${v}. Arrastra portadas o canciones hasta ella.`); });
  appEl.querySelectorAll('.imp [data-src]').forEach(b => b.addEventListener('click', () => {
    const src = b.dataset.src, seed = hash(src), pick = LIB.tracks.map((t, i) => i).filter(i => (hash(LIB.tracks[i].key + src) % 3) === 0).slice(0, 12);
    const miss = 2 + seed % 4, name = `De ${src}: ${['Noches', 'Para correr', 'Domingo'][seed % 3]}`;
    PL.unshift({ name, tracks: pick.map(i => LIB.tracks[i].key), miss, src }); savePL(); renderPL(); renderPanel();
    $('impMsg').textContent = `Ejemplo: encontré ${pick.length} de ${pick.length + miss} canciones en tu biblioteca. Las ${miss} que faltan no están en tu carpeta. ${IMPORT_NOTE[src]}`;
  }));

  const IMPORT_NOTE = {
    YouTube: 'En la app real se pega el enlace de una playlist pública, o se usa el archivo de Google Takeout.',
    Spotify: 'En la app real se usa el archivo de datos que Spotify te deja descargar, porque su API no está abierta para apps nuevas.',
    Deezer: 'En la app real se pega el enlace de una playlist pública.'
  };

  /* ---------- clic derecho: personalizar mixes y arreglar datos ---------- */
  const ctx = $('ctx'), dlg = $('dlg');
  function hideCtx() { ctx.hidden = true; }
  document.addEventListener('pointerdown', e => { if (!ctx.hidden && !ctx.contains(e.target)) hideCtx(); }, true);
  function showCtx(x, y, title, items) {
    ctx.textContent = ''; const b = document.createElement('b'); b.textContent = title; ctx.appendChild(b);
    items.forEach(it => {
      if (it === '-') { ctx.appendChild(document.createElement('hr')); return; }
      if (it.covers) { const gd = document.createElement('div'); gd.className = 'grid'; LIB.albums.slice(0, 16).forEach((al, ai) => { const btn = document.createElement('button'); btn.setAttribute('aria-label', `Usar la portada de ${al.t}`); const c = document.createElement('canvas'); c.width = c.height = 88; c.getContext('2d').drawImage(al.cover, 0, 0, 88, 88); btn.appendChild(c); btn.addEventListener('click', () => { hideCtx(); it.covers(ai); }); gd.appendChild(btn); }); ctx.appendChild(gd); return; }
      const btn = document.createElement('button'); btn.setAttribute('role', 'menuitem'); btn.textContent = it.label; btn.addEventListener('click', () => { hideCtx(); it.act(); }); ctx.appendChild(btn);
    });
    ctx.hidden = false; const w = ctx.offsetWidth || 230, h = ctx.offsetHeight || 260;
    ctx.style.left = clamp(x, 8, W - w - 8) + 'px'; ctx.style.top = clamp(y, 8, H - h - 8) + 'px';
    const f = ctx.querySelector('button'); if (f) f.focus();
  }
  function ask(title, fields, onSave) {
    dlg.textContent = ''; const h = document.createElement('h5'); h.textContent = title; dlg.appendChild(h);
    const inputs = fields.map((f, k) => { const l = document.createElement('label'); l.textContent = f.label; const i = document.createElement('input'); i.id = 'dlgf' + k; i.value = f.value == null ? '' : f.value; l.appendChild(i); dlg.appendChild(l); return i; });
    const row = document.createElement('div'); row.className = 'row';
    const cancel = document.createElement('button'); cancel.type = 'button'; cancel.textContent = 'Cancelar'; cancel.addEventListener('click', () => dlg.hidden = true);
    const ok = document.createElement('button'); ok.className = 'main'; ok.textContent = 'Guardar'; row.append(cancel, ok); dlg.appendChild(row);
    dlg.onsubmit = e => { e.preventDefault(); onSave(inputs.map(i => i.value.trim())); dlg.hidden = true; A.dirty = true; renderPL(); if (A.panel) renderPanel(); };
    dlg.hidden = false; inputs[0] && inputs[0].focus();
  }
  function editAlbum(ai) {
    const al = LIB.albums[ai];
    ask('Arreglar datos del álbum', [{ label: 'Título', value: al.t }, { label: 'Artista', value: al.a }, { label: 'Año', value: al.y }, { label: 'Género', value: al.g }], ([t, a, y, g]) => {
      if (t) al.t = t; if (a) { al.a = a; al.tracks.forEach(i => LIB.tracks[i].a = a); } al.y = parseInt(y, 10) || ''; if (g) { al.g = g; al.tracks.forEach(i => LIB.tracks[i].g = g); }
      subLine(); toast('Guardé los datos del álbum. En la app real también se escriben en tus archivos.');
    });
  }
  function editTrack(ti) {
    const tr = LIB.tracks[ti];
    ask('Arreglar datos de la canción', [{ label: 'Título', value: tr.t }, { label: 'Artista', value: tr.a }, { label: 'Género', value: tr.g }], ([t, a, g]) => { if (t) tr.t = t; if (a) tr.a = a; if (g) tr.g = g; if (ti === A.cur) { $('pTitle').textContent = tr.t; subLine(); } toast('Guardé los datos de la canción.'); });
  }
  function renameArtist(name) {
    ask('Cambiar el nombre del artista', [{ label: 'Nombre', value: name }], ([n]) => { if (!n || n === name) return; LIB.tracks.forEach(t => { if (t.a === name) t.a = n; }); LIB.albums.forEach(a => { if (a.a === name) a.a = n; }); A.artist = n; subLine(); toast(`Ahora es ${n} en toda la app.`); });
  }
  function mixMenu(x, y, id) {
    const m = mixes().find(q => q.id === id); if (!m) return;
    const e = A.mixEdit[id] || (A.mixEdit[id] = {});
    const artists = [...new Set(LIB.tracks.map(t => t.a))].slice(0, 6), genres = [...new Set(LIB.tracks.map(t => t.g))].slice(0, 6);
    showCtx(x, y, m.name, [
      { label: 'Reproducir', act: () => playMix(id) },
      { label: 'Cambiar el nombre', act: () => ask('Nombre del mix', [{ label: 'Nombre', value: m.name }], ([n]) => { if (n) e.name = n; }) },
      '-', { covers: ai => { e.al = ai; A.dirty = true; } },
      '-', ...artists.map(a => ({ label: `Solo de ${a}`, act: () => { e.artist = a; e.genre = null; A.dirty = true; } })),
      ...genres.map(gn => ({ label: `Solo de ${gn}`, act: () => { e.genre = gn; e.artist = null; A.dirty = true; } })),
      { label: 'Volver a como era', act: () => { delete A.mixEdit[id]; A.dirty = true; } }
    ]);
  }
  function addToMenu(list) { return PL.slice(0, 5).map((pl, i) => ({ label: `Añadir a ${pl.name}`, act: () => { const ks = list.map(t => LIB.tracks[t].key).filter(k => !pl.tracks.includes(k)); pl.tracks.push(...ks); savePL(); renderPL(); if (A.panel) renderPanel(); toast(`Añadí ${ks.length} a ${pl.name}`); } })); }
  function coverFile(ai) {
    const inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'image/*';
    inp.onchange = async () => { const f = inp.files[0]; if (!f) return; const im = await loadImg(f); if (!im) return; const al = LIB.albums[ai]; al.cover = coverFromImage(im); finishAlbum(al); if (LIB.tracks[A.cur].al === ai) setTrack(A.cur, A.playing); A.dirty = true; renderPL(); toast('Cambié la portada.'); };
    inp.click();
  }
  glc.addEventListener('contextmenu', e => { e.preventDefault(); holdCancel(); const p = toLocal(e), h = hitAt(p.x, p.y); if (!h) { hideCtx(); return; } ctxFor(h, p); });
  function ctxFor(h, p) {
    if (h.k === 'mix') mixMenu(p.x, p.y, h.i);
    else if (h.k === 'album' || h.k === 'albumCover') { const al = LIB.albums[h.i]; showCtx(p.x, p.y, al.t, [{ label: 'Reproducir', act: () => playList(al.tracks, false) }, { label: 'Arreglar datos del álbum', act: () => editAlbum(h.i) }, { label: 'Cambiar la portada', act: () => coverFile(h.i) }, { label: `Ir a ${al.a}`, act: () => { A.artist = al.a; setView('artist'); A.artist = al.a; } }, '-', ...addToMenu(al.tracks)]); }
    else if (h.k === 'track') { const tr = LIB.tracks[h.i]; showCtx(p.x, p.y, tr.t, [{ label: 'Reproducir', act: () => setTrack(h.i, true, h.list) }, { label: FAV && FAV[tr.key] ? 'Quitar de favoritas' : 'Añadir a favoritas', act: () => { FAV = FAV || {}; if (FAV[tr.key]) delete FAV[tr.key]; else FAV[tr.key] = 1; saveFav(); A.dirty = true; toast(FAV[tr.key] ? 'Añadida a favoritas' : 'Quitada de favoritas'); } }, { label: 'Arreglar datos de la canción', act: () => editTrack(h.i) }, { label: 'Arreglar datos del álbum', act: () => editAlbum(tr.al) }, '-', ...addToMenu([h.i])]); }
    else if (h.k === 'artistName') showCtx(p.x, p.y, h.i, [{ label: 'Cambiar el nombre del artista', act: () => renameArtist(h.i) }, { label: 'Reproducir todo', act: () => playList(LIB.tracks.map((t, i) => i).filter(i => LIB.tracks[i].a === h.i), false) }]);
  }

  /* ---------- ajustes ---------- */
  const S = { reduce: reduce, gravity: 100, glass: 0, contrast: false, bigUi: false, albumColors: true, flash: false, mono: false, balance: 0, describe: true, keys: true, fade: 4, xfade: false, gapless: true, norm: 'Normal', eq: 'Sin cambios', gromaMix: 70, autoplay: true, countPlays: true, short: true, folderArt: true, mbFill: true, cache: 'Hasta 500 MB', lyrics: true, haptics: true, captions: false, lite: false, nowVinyl: false, nowTab: 'A continuación', nowInfo: true, lyricsSrc: 'Archivo y etiquetas, luego LRCLIB', nowBg: 'Portada difuminada', nowVol: true };
  try { Object.assign(S, JSON.parse(localStorage.getItem('groma-settings') || '{}')); } catch (e) {}
  const saveS = () => { try { localStorage.setItem('groma-settings', JSON.stringify(S)); } catch (e) {} applyS(); };
  function applyS() { appEl.classList.toggle('lite', !!S.lite); appEl.classList.toggle('contrast', !!S.contrast); appEl.classList.toggle('big-ui', !!S.bigUi); A.dirty = true; }
  const SETTINGS = [
    ['Accesibilidad', [
      ['lite', 'sw', 'Modo ligero', 'Cambia el cristal por cápsulas negras lisas, sin gravedad ni difuminado. Para equipos lentos o si algo se ve mal.'],
      ['reduce', 'sw', 'Reducir movimiento', 'Quita la caída, el rebote y la deformación. Lo que cambia, cambia con un fundido corto.'],
      ['gravity', 'range', 'Intensidad de la gravedad', 'Cuánto curvan la luz el reproductor y los botones.', 0, 150, '%'],
      ['glass', 'range', 'Cristal más opaco', 'Más color detrás del cristal para leer mejor.', 0, 100, '%'],
      ['contrast', 'sw', 'Más contraste', 'Textos secundarios más claros.'],
      ['bigUi', 'sw', 'Botones y textos más grandes', 'Para tocar con menos precisión.'],
      ['albumColors', 'sw', 'Colores del álbum en la interfaz', 'Si lo apagas, el cristal y los botones quedan en blanco y gris.'],
      ['flash', 'sw', 'Sin destellos ni parpadeos', 'Evita cambios bruscos de luz al cambiar de canción.'],
      ['describe', 'sw', 'Describir portadas al lector de pantalla', 'Lee el título, el artista y los colores de cada portada.'],
      ['captions', 'sw', 'Letras grandes en pantalla completa', 'Muestra la letra de la canción con texto grande cuando la tenga.'],
      ['keys', 'sw', 'Atajos de teclado', 'Espacio para pausar, flechas para cambiar de canción.'],
      ['haptics', 'sw', 'Vibración al soltar en un imán', 'En el teléfono, un toque corto cuando algo se pega a su lugar.'],
      ['mono', 'sw', 'Audio mono', 'Junta los dos canales, útil si oyes con un solo oído.'],
      ['balance', 'range', 'Balance izquierda y derecha', '', -100, 100, '']
    ]],
    ['Reproducción', [
      ['xfade', 'sw', 'Fundido cruzado', 'Una canción entra mientras la otra se va.'],
      ['fade', 'range', 'Duración del fundido', '', 1, 12, ' s'],
      ['gapless', 'sw', 'Sin silencio entre canciones', 'Para discos que se oyen de corrido.'],
      ['norm', 'sel', 'Igualar volumen', 'Que todas las canciones suenen parecido de fuerte.', ['Apagado', 'Bajo', 'Normal', 'Alto']],
      ['eq', 'sel', 'Ecualizador', '', ['Sin cambios', 'Más graves', 'Voces claras', 'Acústico', 'Noche']],
      ['gromaMix', 'range', 'Groma: qué tan parecido', 'A la izquierda mezcla géneros vecinos, a la derecha se queda en el mismo.', 0, 100, '%'],
      ['autoplay', 'sw', 'Seguir sonando al terminar', 'Cuando acaba un disco, continúa con Groma.']
    ]],
    ['Pantalla completa', [
      ['nowTab', 'sel', 'Qué mostrar al abrir', 'La pestaña que ves primero debajo de los controles.', ['A continuación', 'Letra', 'Información']],
      ['nowBg', 'sel', 'Fondo', '', ['Portada difuminada', 'Colores del álbum', 'Negro']],
      ['nowVinyl', 'sw', 'Mostrar el vinilo', 'El disco gira detrás de la portada mientras suena.'],
      ['nowInfo', 'sw', 'Datos del archivo', 'Formato, año y cuántas veces lo escuchaste, debajo del título.'],
      ['nowVol', 'sw', 'Control de volumen', ''],
      ['lyricsSrc', 'sel', 'De dónde sacar la letra', 'Primero busca un archivo .lrc junto a la canción o la letra guardada en el archivo.', ['Archivo y etiquetas, luego LRCLIB', 'Solo archivo y etiquetas', 'No buscar letras']]
    ]],
    ['Biblioteca', [
      ['__sources', 'sources', 'De dónde viene tu música', 'Groma junta todo en una sola biblioteca, guarda lo que leyó y al abrir solo revisa lo que cambió.'],
      ['__rescan', 'btn', 'Revisar cambios ahora', 'Busca canciones nuevas o borradas sin leer todo de nuevo.', 'Revisar'],
      ['short', 'sw', 'Ignorar audios de menos de 30 segundos', 'Deja fuera notas de voz y tonos.'],
      ['folderArt', 'sw', 'Usar la portada de la carpeta', 'Si el archivo no trae portada, usa cover.jpg o folder.jpg.'],
      ['mbFill', 'sw', 'Completar datos con MusicBrainz', 'Año, sello y formato, como vinilo de 12 pulgadas. Puedes arreglar cualquier dato con clic derecho.']
    ]],
    ['Traer playlists', [
      ['__yt', 'btn', 'YouTube', 'Pegas el enlace de una playlist pública, o subes el archivo de Google Takeout.', 'Probar'],
      ['__sp', 'btn', 'Spotify', 'Subes el archivo de datos que Spotify te deja descargar. Su API solo deja entrar a 5 personas por app.', 'Probar'],
      ['__dz', 'btn', 'Deezer', 'Pegas el enlace de una playlist pública. Deezer no está aceptando apps nuevas.', 'Probar']
    ]],
    ['Privacidad y espacio', [
      ['countPlays', 'sw', 'Contar lo que escuchas', 'Sirve para tus mixes y lo más escuchado. Todo se queda en este equipo.'],
      ['__clear', 'btn', 'Borrar historial de escuchas', '', 'Borrar'],
      ['cache', 'sel', 'Espacio para portadas', '', ['Hasta 200 MB', 'Hasta 500 MB', 'Hasta 2 GB', 'Sin límite']]
    ]]
  ];
  function magSwitch(label, on, onChange) {
    const b = document.createElement('button'); b.className = 'sw2'; b.type = 'button'; b.setAttribute('role', 'switch'); b.setAttribute('aria-label', label); b.setAttribute('aria-checked', String(on));
    const knob = document.createElement('i'); b.appendChild(knob); const TR = 24; let d = null;
    const set = v => { on = v; b.setAttribute('aria-checked', String(v)); b.style.removeProperty('--k'); b.classList.remove('drag'); onChange(v); };
    b.addEventListener('pointerdown', e => { d = { x: e.clientX, moved: false }; b.setPointerCapture && b.setPointerCapture(e.pointerId); });
    b.addEventListener('pointermove', e => { if (!d) return; const dx = e.clientX - d.x; if (Math.abs(dx) > 3) d.moved = true; if (d.moved) { b.classList.add('drag'); b.style.setProperty('--k', clamp((on ? TR : 0) + dx, -3, TR + 3) + 'px'); } });
    b.addEventListener('pointerup', e => { if (!d) return; const dd = d; d = null; if (dd.moved) { const k = clamp((on ? TR : 0) + (e.clientX - dd.x), 0, TR); set(k > TR / 2); } else set(!on); });
    b.addEventListener('pointercancel', () => { d = null; b.classList.remove('drag'); b.style.removeProperty('--k'); });
    b.addEventListener('click', e => { if (e.detail === 0) set(!on); });
    return b;
  }
  // deslizador con peso: el botón es un plomo que hunde la línea, más cuando lo arrastras
  function gSlider(min, max, val, unit, label, onInput) {
    const NS = 'http://www.w3.org/2000/svg', w = 180, pad = 9, y0 = 15, el = document.createElement('div'); el.className = 'gs';
    el.tabIndex = 0; el.setAttribute('role', 'slider'); el.setAttribute('aria-label', label); el.setAttribute('aria-valuemin', min); el.setAttribute('aria-valuemax', max);
    const out = document.createElement('output'); const svg = document.createElementNS(NS, 'svg'); svg.setAttribute('viewBox', `0 0 ${w} 30`); svg.setAttribute('width', w); svg.setAttribute('height', 30);
    const pl = document.createElementNS(NS, 'path'), pr = document.createElementNS(NS, 'path'), th = document.createElementNS(NS, 'circle'); pl.setAttribute('class', 'on'); pr.setAttribute('class', 'off'); th.setAttribute('r', 7.5);
    svg.append(pr, pl, th); el.append(out, svg);
    const st = { v: val, sag: 3, sv: 0, drag: false, raf: 0, last: 0 };
    const draw = () => {
      const f = (st.v - min) / (max - min), tx = pad + (w - 2 * pad) * f, ty = y0 + st.sag;
      pl.setAttribute('d', `M${pad} ${y0} C${pad + (tx - pad) * 0.62} ${y0} ${tx - (tx - pad) * 0.22} ${ty} ${tx} ${ty}`);
      pr.setAttribute('d', `M${tx} ${ty} C${tx + (w - pad - tx) * 0.22} ${ty} ${w - pad - (w - pad - tx) * 0.62} ${y0} ${w - pad} ${y0}`);
      th.setAttribute('cx', tx); th.setAttribute('cy', ty); out.textContent = Math.round(st.v) + unit; el.setAttribute('aria-valuenow', Math.round(st.v)); el.setAttribute('aria-valuetext', Math.round(st.v) + unit);
    };
    const anim = now => {
      const dt = Math.min(0.033, ((now - (st.last || now)) / 1000) || 0.016); st.last = now;
      const target = S.reduce ? 3 : st.drag ? 8 : 3; st.sv += (220 * (target - st.sag) - 2 * Math.sqrt(220) * 0.32 * st.sv) * dt; st.sag += st.sv * dt; draw();
      if (st.drag || Math.abs(st.sag - target) > 0.02 || Math.abs(st.sv) > 0.02) st.raf = requestAnimationFrame(anim); else { st.raf = 0; st.last = 0; }
    };
    const wake = () => { if (!st.raf) st.raf = requestAnimationFrame(anim); };
    const set = v => { v = clamp(Math.round(v), min, max); if (v !== st.v) { st.sv += (v > st.v ? 1 : -1) * 18; st.v = v; onInput(v); } draw(); wake(); };
    const fromX = e => { const r = svg.getBoundingClientRect(); return min + clamp((e.clientX - r.left - pad * r.width / w) / (r.width * (w - 2 * pad) / w), 0, 1) * (max - min); };
    svg.addEventListener('pointerdown', e => { st.drag = true; svg.setPointerCapture && svg.setPointerCapture(e.pointerId); set(fromX(e)); el.focus(); });
    svg.addEventListener('pointermove', e => { if (st.drag) set(fromX(e)); });
    ['pointerup', 'pointercancel'].forEach(t => svg.addEventListener(t, () => { st.drag = false; wake(); }));
    el.addEventListener('keydown', e => { const step = Math.max(1, Math.round((max - min) / 20)); const k = { ArrowRight: step, ArrowUp: step, ArrowLeft: -step, ArrowDown: -step }[e.key]; if (k) { e.preventDefault(); set(st.v + k); } else if (e.key === 'Home') { e.preventDefault(); set(min); } else if (e.key === 'End') { e.preventDefault(); set(max); } });
    draw(); return el;
  }
  // de dónde viene la música: carpetas del equipo, discos, carpetas de red y servidores
  const SRC_TYPES = {
    folder: ['Carpeta en este equipo', '<path d="M3.8 7.2a1.7 1.7 0 0 1 1.7-1.7h4l1.8 2h7.2a1.7 1.7 0 0 1 1.7 1.7v8.1a1.7 1.7 0 0 1-1.7 1.7H5.5a1.7 1.7 0 0 1-1.7-1.7z"/>'],
    drive: ['Disco externo', '<rect x="4" y="7" width="16" height="10" rx="2.5"/><circle cx="16.5" cy="12" r="1" fill="currentColor" stroke="none"/><path d="M7 12h5"/>'],
    smb: ['Carpeta compartida en la red', '<rect x="4" y="4" width="16" height="7" rx="2"/><path d="M12 11v4M5 19h14M12 15v4"/><circle cx="7.5" cy="7.5" r=".9" fill="currentColor" stroke="none"/>'],
    subsonic: ['Servidor Navidrome u OpenSubsonic', '<circle cx="12" cy="12" r="7.5"/><path d="M4.5 12h15M12 4.5c2.2 2.2 2.2 12.8 0 15M12 4.5c-2.2 2.2-2.2 12.8 0 15"/>']
  };
  let SRC = null; try { SRC = JSON.parse(localStorage.getItem('groma-src') || 'null'); } catch (e) { SRC = null; }
  const saveSrc = () => { try { localStorage.setItem('groma-src', JSON.stringify(SRC)); } catch (e) {} };
  function sourcesBlock(label, help) {
    if (!SRC) SRC = [{ id: 1, type: 'folder', name: 'Música', path: LIB.sample ? 'Música de ejemplo' : 'Tu carpeta', n: LIB.tracks.length, on: true }];
    const box = document.createElement('div'); box.className = 'srcbox';
    const head = document.createElement('div'); head.className = 'srchead'; const hb = document.createElement('b'); hb.textContent = label; const hs = document.createElement('span'); hs.textContent = help; head.append(hb, hs); box.appendChild(head);
    const list = document.createElement('div'); list.className = 'srclist'; box.appendChild(list);
    const draw = () => {
      list.textContent = '';
      SRC.forEach(src => {
        const row = document.createElement('div'); row.className = 'srcrow' + (src.on ? '' : ' off');
        const ic = document.createElement('span'); ic.className = 'srcic'; ic.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${SRC_TYPES[src.type][1]}</svg>`;
        const tx = document.createElement('div'); const nb = document.createElement('b'); nb.textContent = src.name; const ps = document.createElement('span');
        ps.textContent = `${src.path}, ${src.n != null ? src.n + ' canciones' : (src.type === 'subsonic' ? 'se conecta en la app' : 'se lee en la app')}`; tx.append(nb, ps);
        const sw = magSwitch(`Usar ${src.name}`, src.on, v => { src.on = v; saveSrc(); row.classList.toggle('off', !v); if (NATIVE) NATIVE.rescan(); toast(v ? `${src.name} vuelve a tu biblioteca` : `Sus canciones se ocultan; no se borra nada`); });
        const rm = document.createElement('button'); rm.className = 'act ghostbtn'; rm.textContent = 'Quitar'; rm.setAttribute('aria-label', `Quitar ${src.name}`);
        rm.addEventListener('click', () => { SRC = SRC.filter(x => x !== src); saveSrc(); draw(); toast(`Quité ${src.name}. Tus archivos siguen donde estaban.`); if (NATIVE) NATIVE.rescan(); });
        row.append(ic, tx, sw, rm); list.appendChild(row);
      });
    };
    draw();
    // agregar: primero el tipo, después lo que ese tipo necesita
    const add = document.createElement('div'); add.className = 'srcadd'; box.appendChild(add);
    const showTypes = () => {
      add.textContent = '';
      Object.entries(SRC_TYPES).forEach(([k, [name, ico]]) => {
        const b = document.createElement('button'); b.className = 'srctype'; b.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${ico}</svg>`; const sp = document.createElement('span'); sp.textContent = name; b.appendChild(sp);
        b.addEventListener('click', () => NATIVE && k !== 'subsonic' && k !== 'smb' ? NATIVE.addFolder(k) : NATIVE && k === 'subsonic' ? toast('Navidrome y OpenSubsonic llegan en una próxima versión.') : k === 'folder' || k === 'drive' ? ($('dirIn').click(), toast('Elige la carpeta. Groma la lee aquí y no sube nada.')) : showForm(k)); add.appendChild(b);
      });
    };
    const showForm = k => {
      add.textContent = ''; const f = document.createElement('form'); f.className = 'srcform';
      const lab = (t, ph, id, type) => { const l = document.createElement('label'); const sp = document.createElement('span'); sp.textContent = t; const i = document.createElement('input'); i.placeholder = ph; i.id = id; i.type = type || 'text'; i.autocomplete = 'off'; l.append(sp, i); f.appendChild(l); return i; };
      const nm = lab('Nombre', k === 'smb' ? 'Música del servidor' : 'Mi Navidrome', 'srcName');
      const ad = lab(k === 'smb' ? 'Ruta de la carpeta' : 'Dirección del servidor', k === 'smb' ? '\\\\SERVIDOR\\Musica' : 'http://servidor:4533', 'srcAddr');
      let us = null; if (k === 'subsonic') { us = lab('Usuario', 'tu usuario', 'srcUser'); const n = document.createElement('p'); n.className = 'pnote'; n.textContent = 'La contraseña se pide en la app y se guarda en el llavero del sistema, no aquí.'; f.appendChild(n); }
      const row = document.createElement('div'); row.className = 'srcbtns'; const ok = document.createElement('button'); ok.className = 'act'; ok.textContent = 'Guardar'; const no = document.createElement('button'); no.type = 'button'; no.className = 'act ghostbtn'; no.textContent = 'Cancelar'; no.addEventListener('click', showTypes); row.append(no, ok); f.appendChild(row);
      f.addEventListener('submit', e => { e.preventDefault(); if (!ad.value.trim()) { ad.focus(); toast('Falta la ruta o la dirección.'); return; } SRC.push({ id: Date.now(), type: k, name: nm.value.trim() || SRC_TYPES[k][0], path: ad.value.trim(), n: null, on: true }); saveSrc(); draw(); showTypes(); if (NATIVE) NATIVE.rescan(); else toast('Guardado. En la app, Groma la lee y la suma a tu biblioteca.'); });
      add.appendChild(f); setTimeout(() => nm.focus(), 20);
    };
    showTypes();
    return box;
  }
  // Ajustes es una ventana aparte: tapa toda la app y tiene su propio menú de secciones
  let setSec = 0, setT = 0;
  const SI = d => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
  const SET_ICONS = [
    SI('<circle cx="12" cy="5.2" r="1.9"/><path d="M5 9.2l7 1.4 7-1.4M12 10.6v4.2M8.8 20.5l3.2-5.7 3.2 5.7"/>'),
    SI('<path d="M8.5 6.3v11.4l9-5.7z"/>'),
    SI('<rect x="3.5" y="4.5" width="17" height="15" rx="3"/><rect x="7" y="8" width="6" height="6" rx="1.4"/><path d="M15.5 9h2M15.5 12h2M7 16.5h10.5"/>'),
    SI('<rect x="3.8" y="3.8" width="16.4" height="16.4" rx="3"/><circle cx="12" cy="12" r="4.4"/><circle cx="12" cy="12" r="0.9"/>'),
    SI('<path d="M12 4v9.5M8 9.6l4 3.9 4-3.9M5 15.5v2.7a1.8 1.8 0 0 0 1.8 1.8h10.4a1.8 1.8 0 0 0 1.8-1.8v-2.7"/>'),
    SI('<rect x="5" y="10.5" width="14" height="9.5" rx="2.6"/><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5"/>')
  ];
  function renderSettings() {
    const tabs = $('setTabs');
    if (!tabs.querySelector('.nav')) SETTINGS.forEach(([title], n) => { const b = document.createElement('button'); b.className = 'nav'; b.innerHTML = SET_ICONS[n] || ''; const sp = document.createElement('span'); sp.textContent = title; b.appendChild(sp); b.addEventListener('click', () => { setSec = n; renderSettings(); $('settings').scrollTop = 0; }); tabs.appendChild(b); });
    tabs.querySelectorAll('.nav').forEach((b, n) => { if (n === setSec) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
    const el = $('settings'); el.textContent = '';
    const [title, opts] = SETTINGS[setSec];
    const sec = document.createElement('section'); const h4 = document.createElement('h4'); h4.textContent = title; sec.appendChild(h4);
      opts.forEach(([key, type, label, help, a, b, unit]) => {
        if (type === 'sources') { sec.appendChild(sourcesBlock(label, help)); return; }
        const row = document.createElement('div'); row.className = 'opt'; const t = document.createElement('div'); const lb = document.createElement('b'); lb.textContent = label; t.appendChild(lb);
        if (help) { const sp = document.createElement('span'); sp.textContent = help; t.appendChild(sp); }
        let ctl;
        if (type === 'sw') { ctl = magSwitch(label, !!S[key], v => { S[key] = v; saveS(); }); }
        else if (type === 'range') { ctl = gSlider(+a, +b, +S[key], unit, label, v => { S[key] = v; saveS(); }); ctl.id = 'set-' + key; }
        else if (type === 'sel') { ctl = document.createElement('select'); ctl.id = 'set-' + key; ctl.setAttribute('aria-label', label); a.forEach(o => { const op = document.createElement('option'); op.textContent = o; if (S[key] === o) op.selected = true; ctl.appendChild(op); }); ctl.addEventListener('change', () => { S[key] = ctl.value; saveS(); }); }
        else { ctl = document.createElement('button'); ctl.className = 'act'; ctl.textContent = a; ctl.addEventListener('click', () => {
          if (key === '__folder') $('dirIn').click(); else if (key === '__rescan' && NATIVE) NATIVE.rescan(); else if (key === '__rescan') toast(LIB.sample ? 'Con la biblioteca de ejemplo no hay carpeta que revisar.' : 'En la app real solo se leen las carpetas que cambiaron.');
          else if (key === '__clear') { PC = {}; saveCounts(); A.dirty = true; toast('Borré el historial de escuchas.'); }
          else { closeSettings(); setPanel(true); toast('Abrí el panel de playlists para probarlo.'); }
        }); }
        row.append(t, ctl); sec.appendChild(row);
      });
      el.appendChild(sec);
  }
  function openSettings() { const w = $('setwin'); clearTimeout(setT); w.hidden = false; renderSettings(); requestAnimationFrame(() => w.classList.add('on')); if (A.phone) setDrawer(false); setTimeout(() => $('setBack').focus(), 30); }
  function closeSettings() { const w = $('setwin'); w.classList.remove('on'); clearTimeout(setT); setT = setTimeout(() => { w.hidden = true; }, S.reduce ? 0 : 240); $('openSettings').focus(); }
  $('openSettings').addEventListener('click', openSettings);
  $('winMin').addEventListener('click', () => toast('En la app de escritorio, esto minimiza Groma.')); $('winMax').addEventListener('click', () => toast('En la app de escritorio, esto agranda la ventana.')); $('winClose').addEventListener('click', () => toast('En la app de escritorio, esto cierra Groma. La música puede seguir en la bandeja si lo eliges en Ajustes.')); $('setBack').addEventListener('click', closeSettings);
  applyS();

  function makeDrop(box, dropEl, dripEl, axis, itemSel) {
    const D = { head: 0, hv: 0, tail: 0, tv: 0, init: false, p: null, dx: 0, dy: 0, dvx: 0, dvy: 0, dr: 0, drv: 0 };
    box.addEventListener('pointermove', e => { const r = box.getBoundingClientRect(); D.p = { x: e.clientX - r.left, y: e.clientY - r.top }; });
    box.addEventListener('pointerleave', () => { D.p = null; });
    const spring = (x, v, t, k, z, dt) => { v += (k * (t - x) - 2 * Math.sqrt(k) * z * v) * dt; return [x + v * dt, v]; };
    D.step = dt => {
      const items = [...box.querySelectorAll(itemSel || (axis === 'y' ? ':scope > .nav' : ':scope > .ib'))].filter(el => el.offsetParent !== null);
      const cur = items.find(el => el.getAttribute('aria-current') === 'page') || items[0]; if (!cur) return;
      const br = box.getBoundingClientRect(), cr = cur.getBoundingClientRect(), Y = axis === 'y';
      const center = Y ? cr.top - br.top + cr.height / 2 : cr.left - br.left + cr.width / 2;
      const cross = Y ? cr.left - br.left : cr.top - br.top, len = Y ? cr.width : cr.height, size = Y ? cr.height : cr.width;
      if (!D.init) { D.head = D.tail = center; D.dx = Y ? cross + len / 2 : center; D.dy = Y ? center : cross + len / 2; D.init = true; }
      // la gota se queda en la selección; al cambiar, el frente corre y la cola llega después, como agua
      const fast = S.reduce ? 1 : 0.7;
      [D.head, D.hv] = spring(D.head, D.hv, center, 260, fast, dt);
      [D.tail, D.tv] = spring(D.tail, D.tv, D.head, 60, 0.95, dt);
      const a = Math.min(D.head, D.tail), b = Math.max(D.head, D.tail), stretch = b - a, thin = clamp(1 - stretch / (size * 5), 0.55, 1);
      if (Y) { const L = size + stretch, Wd = len * thin, off = (len - Wd) / 2; Object.assign(dropEl.style, { width: Wd + 'px', height: L + 'px', transform: `translate(${cross + off}px, ${a - size / 2}px)` }); }
      else { // en la barra de abajo la gota es un punto bajo el icono, sin fondo
        const L = 6 + stretch, t = 6 * thin; Object.assign(dropEl.style, { width: L + 'px', height: t + 'px', transform: `translate(${a - 3}px, ${cross + len - t + 2}px)` }); }
      // una gotita sale a seguirte solo cuando el puntero está fuera de la selección
      const hx = Y ? cross + len / 2 : center, hy = Y ? center : cross + len - 1;
      let tx = hx, ty = hy, tr = 0;
      if (D.p && !S.reduce) { const inside = Y ? Math.abs(D.p.y - center) < size * 0.55 : Math.abs(D.p.x - center) < size * 0.55; if (!inside) { tx = D.p.x; ty = Y ? D.p.y : cross + len - 1; tr = Y ? 11 : 3.5; } }
      [D.dx, D.dvx] = spring(D.dx, D.dvx, tx, 120, 0.72, dt); [D.dy, D.dvy] = spring(D.dy, D.dvy, ty, 120, 0.72, dt); [D.dr, D.drv] = spring(D.dr, D.drv, tr, 160, 0.8, dt);
      const r = Math.max(0, D.dr);
      Object.assign(dripEl.style, { width: 2 * r + 'px', height: 2 * r + 'px', transform: `translate(${D.dx - r}px, ${D.dy - r}px)` });
    };
    return D;
  }
  const dropSide = makeDrop($('side'), $('drop'), $('drip'), 'y'), dropNav = makeDrop($('navp'), $('dropP'), $('dripP'), 'x');
  const dropSet = { y: makeDrop($('setTabs'), $('dropS'), $('dripS'), 'y'), x: makeDrop($('setTabs'), $('dropS'), $('dripS'), 'x') };

  /* ---------- tu música: se lee aquí, nada se sube ---------- */
  let tagLib = null;
  function ensureTags() {
    if (tagLib) return tagLib;
    tagLib = new Promise(res => {
      const s = document.createElement('script'); s.src = 'vendor/jsmediatags.min.js';
      const done = () => res(!!window.jsmediatags); s.onload = done; s.onerror = done; setTimeout(done, 9000); document.head.appendChild(s);
    });
    return tagLib;
  }
  const readTags = f => new Promise(res => { if (!window.jsmediatags) return res({}); try { window.jsmediatags.read(f, { onSuccess: t => res(t.tags || {}), onError: () => res({}) }); } catch (e) { res({}); } });
  const loadImg = blob => new Promise(res => { const u = URL.createObjectURL(blob), im = new Image(); im.onload = () => res(im); im.onerror = () => res(null); im.src = u; });
  function coverFromImage(im) { const c = document.createElement('canvas'); c.width = c.height = 360; const g = c.getContext('2d'); const s = Math.min(im.naturalWidth, im.naturalHeight); g.drawImage(im, (im.naturalWidth - s) / 2, (im.naturalHeight - s) / 2, s, s, 0, 0, 360, 360); return c; }
  const cleanGenre = g => { const s = String(g || '').replace(/^\(\d+\)\s*/, '').trim(); return s || 'Sin género'; };
  async function loadFiles(list) {
    const files = Array.from(list || []);
    const audios = files.filter(f => /\.(mp3|m4a|flac|ogg|oga|opus|wav|aac)$/i.test(f.name) || /^audio\//.test(f.type));
    const images = files.filter(f => /\.(jpe?g|png|webp)$/i.test(f.name));
    const msg = $('loadMsg');
    if (!audios.length) { msg.textContent = 'No encontré archivos de audio en lo que elegiste.'; return; }
    const MAX = 800, use = audios.slice(0, MAX);
    msg.textContent = 'Preparando el lector de etiquetas…';
    const ok = await ensureTags();
    const dirOf = f => (f.webkitRelativePath || f.name).split('/').slice(0, -1).join('/');
    const folderImg = new Map();
    images.forEach(f => { const d = dirOf(f), pri = /cover|folder|front/i.test(f.name) ? 0 : 1; const cur = folderImg.get(d); if (!cur || pri < cur.pri) folderImg.set(d, { f, pri }); });
    const albums = new Map(), tracks = [];
    for (let i = 0; i < use.length; i++) {
      const f = use[i], tg = ok ? await readTags(f) : {};
      const dir = dirOf(f), folder = dir.split('/').pop() || 'Sin álbum';
      const alName = (tg.album || folder).trim(), artist = (tg.artist || tg.TPE2 && tg.TPE2.data || 'Artista desconocido').toString().trim();
      const key = artist.toLowerCase() + '|' + alName.toLowerCase();
      let al = albums.get(key);
      if (!al) { al = { t: alName, a: artist, y: parseInt(tg.year, 10) || '', g: cleanGenre(tg.genre), fmt: (f.name.split('.').pop() || '').toUpperCase(), tracks: [], pic: null, dir }; albums.set(key, al); }
      if (!al.pic && tg.picture && tg.picture.data) al.pic = new Blob([new Uint8Array(tg.picture.data)], { type: tg.picture.format || 'image/jpeg' });
      const num = parseInt(String(tg.track || '').split('/')[0], 10) || 999;
      tracks.push({ bpm: tg.TBPM && +tg.TBPM.data || null, tkey: tg.TKEY && tg.TKEY.data || null, lyr: tg.lyrics && (tg.lyrics.lyrics || tg.lyrics) || null, t: (tg.title || f.name.replace(/\.[^.]+$/, '')).trim(), a: artist, alKey: key, g: cleanGenre(tg.genre || al.g), d: 0, num, file: f, dir, key: key + '|' + (tg.title || f.name) });
      if (i % 12 === 0) { msg.textContent = `Leí ${i + 1} de ${use.length} archivos.`; await new Promise(r => setTimeout(r, 0)); }
    }
    const alist = [...albums.values()].sort((a, b) => a.a.localeCompare(b.a) || (a.y || 0) - (b.y || 0));
    const idx = new Map(alist.map((a, i) => [a.a.toLowerCase() + '|' + a.t.toLowerCase(), i]));
    msg.textContent = 'Preparando las portadas…';
    for (const al of alist) {
      let im = al.pic ? await loadImg(al.pic) : null;
      if (!im && folderImg.has(al.dir)) im = await loadImg(folderImg.get(al.dir).f);
      const pal = ['#141418', '#5a5a70', '#d8d8e4'];
      al.cover = im ? coverFromImage(im) : makeCover({ t: al.t, a: al.a, k: ['sun', 'orbit', 'type', 'lines', 'portrait', 'grid'][hash(al.t) % 6], pal: SAMPLE[hash(al.a) % SAMPLE.length].pal });
      finishAlbum(al);
    }
    tracks.sort((a, b) => idx.get(a.alKey) - idx.get(b.alKey) || a.num - b.num || a.t.localeCompare(b.t));
    tracks.forEach((t, i) => { t.al = idx.get(t.alKey); alist[t.al].tracks.push(i); });
    LIB = { albums: alist, tracks, sample: false }; seedCounts();
    PL = [{ name: 'Favoritas', tracks: [] }]; renderPL();
    A.cur = 0; A.queue = []; A.albumId = 0; A.artist = tracks[0].a; Object.keys(A.scroll).forEach(k => A.scroll[k] = A.target[k] = 0);
    setTrack(0, false); setView('lib');
    msg.textContent = `Listo: ${tracks.length} canciones y ${alist.length} álbumes de tu carpeta${audios.length > MAX ? `, de ${audios.length} en total para esta prueba` : ''}. ${ok ? '' : 'No pude cargar el lector de etiquetas, así que usé los nombres de carpeta y archivo. '}Nada salió de este navegador.`;
  }
  $('dirIn').addEventListener('change', e => { const fs0 = e.target.files; if (fs0 && fs0.length) { const top = ((fs0[0].webkitRelativePath || '').split('/')[0]) || 'Carpeta'; SRC = SRC || []; if (!SRC.some(x => x.path === top)) { SRC.push({ id: Date.now(), type: 'folder', name: top, path: top, n: [...fs0].filter(f => /\.(mp3|flac|m4a|ogg|opus|wav|aac)$/i.test(f.name)).length, on: true }); saveSrc(); } if (!$('setwin').hidden) renderSettings(); } loadFiles(fs0); });
  $('fileIn').addEventListener('change', e => loadFiles(e.target.files));
  appEl.addEventListener('dragover', e => { if (e.dataTransfer && [...e.dataTransfer.types].includes('Files')) { e.preventDefault(); appEl.classList.add('drop'); } });
  appEl.addEventListener('dragleave', e => { if (e.target === appEl || !appEl.contains(e.relatedTarget)) appEl.classList.remove('drop'); });
  appEl.addEventListener('drop', e => { e.preventDefault(); appEl.classList.remove('drop'); loadFiles(e.dataTransfer.files); });

  // una cortina oscura tapa la ventana hasta saber si toca la bienvenida o tu biblioteca, para que no se vea nada a medias
  function unboot() { const b = document.getElementById('boot'); if (!b) return; requestAnimationFrame(() => { b.style.opacity = '0'; setTimeout(() => b.remove(), 260); }); }
  if (!(window.__TAURI__ && window.__TAURI__.core)) unboot();

  /* ---------- Bienvenida: la primera vez, de dónde viene tu música y la lectura con el pozo ---------- */
  const OB = (() => {
    const PRISM = ['#3ba6ff', '#b9a8ff', '#ff5d8f', '#ffb35c'];
    const RMq = () => S.reduce;
    let root = null, step = 0, raf = 0, reading = null, picked = [];
    let mini = null;
    const ob = { active: false, start, progress: p => { if (reading) reading.feed(p); if (mini) mini.feed(p); }, wait: done => { ob.active = true; showMini({ done }); } };
    const icon = {
      folder: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M3.8 7.2a1.7 1.7 0 0 1 1.7-1.7h4l1.8 2h7.2a1.7 1.7 0 0 1 1.7 1.7v8.1a1.7 1.7 0 0 1-1.7 1.7H5.5a1.7 1.7 0 0 1-1.7-1.7z"/></svg>',
      drive: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><rect x="4" y="7" width="16" height="10" rx="2.5"/><circle cx="16.5" cy="12" r="1" fill="currentColor" stroke="none"/><path d="M7 12h5"/></svg>',
      smb: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><rect x="4" y="4" width="16" height="7" rx="2"/><path d="M12 11v4M5 19h14M12 15v4"/><circle cx="7.5" cy="7.5" r=".9" fill="currentColor" stroke="none"/></svg>',
      subsonic: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><circle cx="12" cy="12" r="7.5"/><path d="M4.5 12h15M12 4.5c2.2 2.2 2.2 12.8 0 15M12 4.5c-2.2 2.2-2.2 12.8 0 15"/></svg>'
    };
    const h = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };

    function start() {
      if (root) return;
      ob.active = true;
      root = h('div', 'ob'); root.setAttribute('role', 'dialog'); root.setAttribute('aria-label', 'Bienvenida a Groma');
      root.innerHTML = `
        <div class="ob-drag" data-tauri-drag-region></div>
        <svg width="0" height="0" style="position:absolute" aria-hidden="true"><filter id="obgoo"><feGaussianBlur in="SourceGraphic" stdDeviation="2.2" result="b"/><feColorMatrix in="b" values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 22 -9"/></filter></svg>
        <div class="ob-steps" aria-hidden="true"><i style="left:2px"></i><i style="left:24px"></i><i style="left:46px"></i><i style="left:68px"></i><b></b></div>
        <section class="ob-s on" data-s="0"><div class="ob-in ob-c">
          <svg class="ob-mark" viewBox="0 0 64 64" aria-hidden="true"><defs><linearGradient id="obpg" x1="21" x2="43" y1="0" y2="0" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#3ba6ff"/><stop offset=".33" stop-color="#b9a8ff"/><stop offset=".66" stop-color="#ff5d8f"/><stop offset="1" stop-color="#ffb35c"/></linearGradient><radialGradient id="obpm" cx="32" cy="42" r="10" gradientTransform="translate(32 42) scale(1.5 1) translate(-32 -42)" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#fff"/><stop offset=".4" stop-color="#fff" stop-opacity=".95"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient><mask id="obpmk" maskUnits="userSpaceOnUse" x="0" y="0" width="64" height="64"><rect width="64" height="64" fill="url(#obpm)"/></mask></defs>
            <path class="pocket" d="M19 17H45A12 12 0 0 1 45 41C41 41 38.5 47.5 32 47.5C25.5 47.5 23 41 19 41A12 12 0 0 1 19 17Z" fill="none" stroke="#f4f4f6" stroke-width="3.4"/>
            <path class="prism" d="M19 17H45A12 12 0 0 1 45 41C41 41 38.5 47.5 32 47.5C25.5 47.5 23 41 19 41A12 12 0 0 1 19 17Z" fill="none" stroke="url(#obpg)" stroke-width="4.4" mask="url(#obpmk)"/>
            <g class="disc"><circle cx="32" cy="32" r="8.4" fill="#f4f4f6"/><circle cx="32" cy="32" r="5.3" fill="none" stroke="#8a8a94" stroke-width=".8"/><circle cx="32" cy="32" r="1.7" fill="#0b0b0e"/></g></svg>
          <div class="ob-word" aria-label="Groma"><span>G</span><span>r</span><span>o</span><span>m</span><span>a</span></div>
          <p class="ob-sub">Tu música, la que ya tienes, con peso y con luz.</p>
          <div class="ob-row"><button class="ob-btn" data-go="1">Empezar</button></div>
        </div></section>
        <section class="ob-s" data-s="1"><div class="ob-in">
          <p class="ob-kick">Paso 1 de 3</p>
          <p class="ob-mid">¿De dónde viene tu música?</p>
          <p class="ob-sub">Elige una o varias. Groma junta todo en una sola biblioteca y no mueve ni copia tus archivos.</p>
          <div class="ob-src">
            <button class="ob-card" data-k="folder"><span class="ic">${icon.folder}</span><div class="tx"><b>Una carpeta de este equipo</b><span>Como Música o Descargas</span></div><span class="well"><i></i></span></button>
            <button class="ob-card" data-k="drive"><span class="ic">${icon.drive}</span><div class="tx"><b>Un disco externo</b><span>USB o un segundo disco</span></div><span class="well"><i></i></span></button>
            <div class="ob-card ob-smb" data-k="smb" role="group" aria-label="Una carpeta en la red"><span class="ic">${icon.smb}</span><div class="tx"><b>Una carpeta en la red</b><span>SMB, como un NAS u otra PC</span>
              <form class="ob-smbf"><input placeholder="\\\\SERVIDOR\\Musica" aria-label="Ruta de la carpeta en la red" spellcheck="false" autocomplete="off"><button class="ob-btn sm">Agregar</button></form></div><span class="well"><i></i></span></div>
            <div class="ob-card soon" aria-disabled="true"><span class="ic">${icon.subsonic}</span><div class="tx"><b>Navidrome o un servidor</b><span>Muy pronto, también localhost</span></div></div>
          </div>
          <div class="ob-picked" aria-live="polite"></div>
          <div class="ob-row"><button class="ob-btn" data-go="2" id="obRead" disabled>Leer mi música</button><button class="ob-btn soft" data-go="0">Atrás</button></div>
        </div></section>
        <section class="ob-s" data-s="2"><div class="ob-in ob-c">
          <p class="ob-kick">Paso 2 de 3</p>
          <p class="ob-mid">Leyendo tu música</p>
          <p class="ob-sub">Las portadas de lo que Groma va leyendo caen hacia el centro. Solo pasa esta vez: después recuerda lo que leyó y abre al instante.</p>
          <canvas class="ob-hole" aria-hidden="true"></canvas>
          <p class="ob-now" aria-live="polite"></p>
          <div class="ob-count"><span class="n1">0 canciones</span><span class="n2">Buscando archivos…</span></div>
          <div class="ob-row"><button class="ob-btn" data-go="3" id="obTune">Seguir mientras lee</button></div>
        </div></section>
        <section class="ob-s" data-s="3"><div class="ob-in">
          <p class="ob-kick">Paso 3 de 3</p>
          <p class="ob-mid">Cómo quieres que se vea</p>
          <div class="ob-opts">
            <div class="ob-opt"><div><b>Cristal completo</b><span>Si tu equipo va lento, apágalo y Groma usa cápsulas lisas.</span></div><button class="ob-sw" role="switch" data-k="glass" aria-label="Cristal completo"><i></i></button></div>
            <div class="ob-opt"><div><b>Colores del álbum</b><span>El cristal y los botones toman los colores de lo que suena.</span></div><button class="ob-sw" role="switch" data-k="albumColors" aria-label="Colores del álbum"><i></i></button></div>
            <div class="ob-opt"><div><b>Reducir movimiento</b><span>Quita la caída, el rebote y la deformación.</span></div><button class="ob-sw" role="switch" data-k="reduce" aria-label="Reducir movimiento"><i></i></button></div>
          </div>
          <div class="ob-row"><button class="ob-btn" id="obDone">Abrir Groma</button><button class="ob-btn soft" data-go="2">Atrás</button></div>
        </div></section>`;
      appEl.appendChild(root);
      root.addEventListener('click', e => { const b = e.target.closest('[data-go]'); if (b && !b.disabled) go(+b.dataset.go); });
      // fuentes
      root.querySelectorAll('.ob-card[data-k="folder"], .ob-card[data-k="drive"]').forEach(c => c.addEventListener('click', async () => {
        const dir = await NATIVE.pick(); if (!dir) return;
        addSource(c.dataset.k, dir, c);
      }));
      const smb = root.querySelector('.ob-smbf');
      smb.addEventListener('submit', e => { e.preventDefault(); const v = smb.querySelector('input').value.trim(); if (!v) return; addSource('smb', v, root.querySelector('.ob-smb')); smb.querySelector('input').value = ''; });
      root.querySelectorAll('.ob-card').forEach(magnetize);
      // interruptores imantados
      const val = { glass: !S.lite, albumColors: S.albumColors !== false, reduce: !!S.reduce };
      root.querySelectorAll('.ob-sw').forEach(s => {
        const k = s.dataset.k; s.setAttribute('aria-checked', String(val[k]));
        s.addEventListener('click', () => {
          const on = s.getAttribute('aria-checked') !== 'true'; s.setAttribute('aria-checked', String(on));
          if (k === 'glass') S.lite = !on; else S[k] = on; saveS();
          const knob = s.querySelector('i'), x = on ? 24 : 0;
          if (!RMq() && knob.animate) { knob.style.transition = 'none'; knob.animate([{ transform: `translateX(${on ? 0 : 24}px)` }, { offset: .22, transform: `translateX(${(on ? 0 : 24) + (on ? 1.5 : -1.5)}px)`, easing: 'cubic-bezier(.85,0,1,.45)' }, { offset: .9, transform: `translateX(${x}px) scale(1.07, .93)` }, { transform: `translateX(${x}px)` }], { duration: 340 }).onfinish = () => { knob.style.transition = ''; }; }
        });
      });
      root.querySelector('#obDone').addEventListener('click', finish);
      (SRC || []).filter(s => ['folder', 'drive', 'smb'].includes(s.type)).forEach(s => picked.push(s));
      drawPicked(); go(0);
    }

    function addSource(type, path, card) {
      SRC = SRC || [];
      if (!SRC.some(s => s.path === path)) { const s = { id: Date.now() + Math.random(), type, name: NATIVE.base(path), path, n: null, on: true }; SRC.push(s); picked.push(s); saveSrc(); }
      if (card) pull(card);
      drawPicked();
    }
    function drawPicked() {
      const list = root.querySelector('.ob-picked'); list.textContent = '';
      picked.forEach(s => {
        const d = h('div'); const a = h('b'); a.textContent = s.name; const p = h('span'); p.textContent = s.path;
        const x = h('button', 'ob-x', '<svg viewBox="0 0 14 14" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M4 4l6 6M10 4l-6 6"/></svg>'); x.setAttribute('aria-label', `Quitar ${s.name}`);
        x.addEventListener('click', () => { picked = picked.filter(q => q !== s); SRC = (SRC || []).filter(q => q !== s); saveSrc(); drawPicked(); });
        const t = h('div', 'pt'); t.append(a, p); d.append(t, x); list.appendChild(d);
      });
      root.querySelector('#obRead').disabled = !picked.length;
      root.querySelectorAll('.ob-card[data-k]').forEach(c => { const on = picked.some(s => s.type === c.dataset.k); if (c.classList.contains('on') && !on) { c.classList.add('off'); setTimeout(() => c.classList.remove('off'), 400); } c.classList.toggle('on', on); });
    }
    // imán: el icono se inclina hacia el puntero, con tope
    function magnetize(c) {
      const ic = c.querySelector('.ic'); if (!ic) return;
      c.addEventListener('pointermove', e => { if (RMq() || c.classList.contains('soon')) return; const r = ic.getBoundingClientRect(); const dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2); const d = Math.hypot(dx, dy) || 1, k = Math.min(5, 260 / (d + 30)); ic.style.transform = `translate(${dx / d * k}px, ${dy / d * k}px)`; });
      c.addEventListener('pointerleave', () => { ic.style.transform = ''; });
    }
    // agujero negro: la elegida se hunde hacia su centro y las demás se jalan hacia ella
    function pull(c) {
      if (RMq() || !c.animate) return;
      c.animate([{ transform: 'none' }, { transform: 'scale(.955)', filter: 'brightness(1.12)' }, { transform: 'none' }], { duration: 820, easing: 'cubic-bezier(.45,0,.25,1)' });
      const r0 = c.getBoundingClientRect(), cy = r0.top + r0.height / 2, cx = r0.left + r0.width / 2;
      root.querySelectorAll('.ob-card').forEach(o => { if (o === c) return; const r = o.getBoundingClientRect(); const dx = cx - (r.left + r.width / 2), dy = cy - (r.top + r.height / 2), d = Math.hypot(dx, dy) || 1, k = Math.min(9, 1400 / d); o.animate([{ transform: 'none' }, { transform: `translate(${dx / d * k}px, ${dy / d * k}px) scale(.985)` }, { transform: 'none' }], { duration: 820, easing: 'cubic-bezier(.45,0,.25,1.3)' }); });
    }

    function go(n) {
      const prev = step; step = n;
      root.querySelectorAll('.ob-s').forEach(s => { const k = +s.dataset.s; s.classList.remove('out'); if (k === prev && k !== n) { s.classList.add('out'); setTimeout(() => s.classList.remove('out'), 820); } s.classList.toggle('on', k === n); });
      const blob = root.querySelector('.ob-steps b'), dots = [...root.querySelectorAll('.ob-steps i')], d = Math.min(n, 3), from = Math.min(prev, 3);
      blob.style.width = (10 + Math.abs(d - from) * 22) + 'px'; blob.style.left = (Math.min(d, from) * 22) + 'px';
      setTimeout(() => { blob.style.width = '10px'; blob.style.left = (d * 22) + 'px'; }, RMq() ? 0 : 260);
      dots.forEach((x, i) => x.classList.toggle('pull', Math.abs(i - d) === 1)); setTimeout(() => dots.forEach(x => x.classList.remove('pull')), 520);
      if (n === 2 && !reading) read();
    }


    // halo de colores alrededor del pozo: el prisma de la marca, que el pellizco también jala hacia dentro; el centro queda negro
    let haloC = null, haloKey = '';
    function drawHalo(ctx, X, Y, R, dpr, amp) {
      const key = [Math.round(X), Math.round(Y), Math.round(R), dpr].join();
      if (key !== haloKey) {
        haloKey = key; const S2 = Math.ceil((R + 22) * 2 * dpr);
        haloC = document.createElement('canvas'); haloC.width = haloC.height = S2; const hg = haloC.getContext('2d'), c = S2 / 2;
        const cg = hg.createConicGradient(-Math.PI / 2, c, c);
        ['#3ba6ff', '#b9a8ff', '#ff5d8f', '#ffb35c', '#3ba6ff'].forEach((col, i) => cg.addColorStop(i / 4, col));
        hg.fillStyle = cg; hg.fillRect(0, 0, S2, S2);
        hg.globalCompositeOperation = 'destination-in';
        const m = hg.createRadialGradient(c, c, 0, c, c, (R + 22) * dpr);
        m.addColorStop(0, 'rgba(0,0,0,0)'); m.addColorStop(0.16, 'rgba(0,0,0,0)'); m.addColorStop(0.32, 'rgba(0,0,0,.95)'); m.addColorStop(0.6, 'rgba(0,0,0,.55)'); m.addColorStop(1, 'rgba(0,0,0,0)');
        hg.fillStyle = m; hg.fillRect(0, 0, S2, S2);
      }
      ctx.save(); ctx.globalAlpha = Math.min(1, 0.78 + amp * 0.22); ctx.globalCompositeOperation = 'lighter';
      ctx.drawImage(haloC, X - R - 22, Y - R - 22, (R + 22) * 2, (R + 22) * 2); ctx.restore();
    }
    // lectura real: el lado nativo avisa cada portada nueva y Groma la deja caer al pozo
    function read() {
      const cv = root.querySelector('.ob-hole'), g = cv.getContext('2d'), DPRr = Math.min(1.5, window.devicePixelRatio || 1);
      let W = 0, H = 0, off = null, og = null, lut = null;
      const size = () => { W = cv.clientWidth; H = cv.clientHeight; cv.width = Math.round(W * DPRr); cv.height = Math.round(H * DPRr); off = document.createElement('canvas'); off.width = cv.width; off.height = cv.height; og = off.getContext('2d'); };
      size();
      const n1 = root.querySelector('.n1'), n2 = root.querySelector('.n2'), now = root.querySelector('.ob-now'), btn = root.querySelector('#obTune');
      let total = 0, done = 0, shown = 0, bodies = [], queue = [], last = performance.now(), f = 0, fv = 0, pulse = 0, glow = 0, sag = 0, sagV = 0, finished = false, spawnT = 0;
      const art = new Map();
      reading = {
        feed(p) {
          if (p.total) total = p.total; if (p.done != null) done = Math.max(done, p.done);
          if (p.cover && !art.has(p.cover)) { const im = new Image(); im.decoding = 'async'; im.onload = () => queue.push({ im, title: p.title, artist: p.artist }); im.src = NATIVE.convertFileSrc(p.cover); art.set(p.cover, im); }
          else if (p.title && queue.length < 3 && Math.random() < 0.2) queue.push({ im: null, title: p.title, artist: p.artist });
        }
      };
      reading.done = NATIVE.rescan().then(lib => { finished = true; reading && (reading.finished = true); total = lib ? lib.tracks.length : total; done = total; btn.textContent = 'Siguiente'; if (!total) { now.textContent = 'No encontré canciones en esas carpetas. Vuelve atrás y elige otra.'; } });
      const cx = () => W / 2, cy = 142;
      function frame(t) {
        try { step2(t); } catch (e) { console.error('Groma: dibujo de la lectura', e); }
        raf = requestAnimationFrame(frame);
      }
      function step2(t) {
        const dt = Math.min(0.05, (t - last) / 1000); last = t;
        if (cv.clientWidth !== W) size();
        const R = Math.min(W / 2 - 24, 116);
        spawnT -= dt;
        if (queue.length && spawnT <= 0 && bodies.length < 9) { const q = queue.shift(); bodies.push({ a: Math.random() * Math.PI * 2, r: R + 14, v: 0, s: 40 + Math.random() * 10, ...q, hue: (Math.random() * 360) | 0 }); spawnT = RMq() ? 0 : 0.28; }
        og.setTransform(DPRr, 0, 0, DPRr, 0, 0); og.clearRect(0, 0, W, H);
        drawHalo(og, cx(), cy, R, DPRr, pulse);
        bodies = bodies.filter(b => {
          b.v += (34 + 9000 / Math.max(400, b.r * b.r) * 30) * dt; b.r -= b.v * dt;
          if (b.r <= 6) { shown++; pulse = 1; fv += 4.5; glow = Math.min(1, glow + 0.6); sagV += 30; if (b.title) now.textContent = b.artist ? `${b.title}, de ${b.artist}` : b.title; return false; }
          const x = cx() + Math.cos(b.a) * b.r, y = cy + Math.sin(b.a) * b.r, sz = b.s * Math.min(1, Math.pow(Math.max(0, b.r - 6) / 74, 0.8));
          og.globalAlpha = Math.min(1, (R + 14 - b.r) / 18 + 0.15); og.save(); og.beginPath(); og.roundRect(x - sz / 2, y - sz / 2, sz, sz, Math.max(1, sz * 0.16)); og.clip();
          if (b.im) { og.filter = 'saturate(1.45) brightness(1.18)'; og.drawImage(b.im, x - sz / 2, y - sz / 2, sz, sz); og.filter = 'none'; } else { const gr = og.createLinearGradient(x - sz / 2, y - sz / 2, x + sz / 2, y + sz / 2); gr.addColorStop(0, '#3a3a40'); gr.addColorStop(1, '#18181b'); og.fillStyle = gr; og.fillRect(x - sz / 2, y - sz / 2, sz, sz); }
          og.restore(); og.globalAlpha = 1; return true;
        });
        const target = !finished || bodies.length || queue.length ? 0.6 : 0;
        fv += ((target - f) * 120 - fv * 15) * dt; f += fv * dt; pulse *= Math.pow(0.05, dt);
        g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, cv.width, cv.height);
        g.drawImage(off, 0, 0);
        if (Math.abs(f) >= 0.003) {
          // el pellizco por anillos: cada anillo se dibuja tomado de más lejos del centro.
          // No lee pixeles, así funciona también con las portadas que vienen de tus carpetas.
          const X0 = cx(), RMAX = Math.hypot(W, H), RW0 = 150, steps = 64;
          for (let k = steps; k >= 1; k--) {
            const r = RMAX * Math.pow(k / steps, 2), q = r / RW0, fall = f * Math.exp(-q * q * 1.15), src = r * (1 + fall * (1.4 + 1.4 * Math.exp(-q * 3)));
            if (src - r < 0.05 && k > 8) continue;
            g.save(); g.setTransform(DPRr, 0, 0, DPRr, 0, 0); g.beginPath(); g.arc(X0, cy, r, 0, 7); g.clip();
            g.clearRect(X0 - r, cy - r, r * 2, r * 2);
            g.translate(X0, cy); g.scale(r / src, r / src); g.translate(-X0, -cy);
            g.drawImage(off, 0, 0, W, H); g.restore();
          }
        }
        g.setTransform(DPRr, 0, 0, DPRr, 0, 0);
        const core = 6 + Math.max(0, f) * 12 + pulse * 4, X = cx();
        const q = g.createRadialGradient(X, cy, core * 0.7, X, cy, core * 3.6); q.addColorStop(0, 'rgba(0,0,0,1)'); q.addColorStop(0.45, 'rgba(0,0,0,.9)'); q.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = q; g.beginPath(); g.arc(X, cy, core * 3.6, 0, 7); g.fill();
        g.beginPath(); g.arc(X, cy, core, 0, 7); g.fillStyle = '#000'; g.fill();
        glow *= Math.pow(0.15, dt);
        if (glow > 0.02) { const lin = g.createLinearGradient(X - core, 0, X + core, 0); PRISM.forEach((c, i) => lin.addColorStop(i / 3, c)); g.save(); g.globalAlpha = glow; g.strokeStyle = lin; g.lineWidth = 2.4; g.beginPath(); g.arc(X, cy, core + 1, Math.PI * 0.2, Math.PI * 0.8); g.stroke(); g.restore(); }
        // la cuerda se hunde con el peso de lo leído
        const p = total ? Math.min(1, done / total) : 0, ly = 296, lx0 = 6, lx1 = W - 6;
        const tg = 6 + p * 16; sagV += ((tg - sag) * 90 - sagV * 9) * dt; sag += sagV * dt;
        const pt = u => [lx0 + (lx1 - lx0) * u, ly + sag * 4 * u * (1 - u)];
        g.lineCap = 'round'; g.lineWidth = 3;
        g.beginPath(); for (let u = 0; u <= 1.0001; u += 0.02) { const [x, y] = pt(u); u ? g.lineTo(x, y) : g.moveTo(x, y); } g.strokeStyle = 'rgba(244,244,246,.12)'; g.stroke();
        g.beginPath(); for (let u = 0; u <= p + 0.0001; u += 0.01) { const [x, y] = pt(Math.min(u, p)); u ? g.lineTo(x, y) : g.moveTo(x, y); } g.strokeStyle = '#f4f4f6'; g.stroke();
        const [wx, wy] = pt(p); g.beginPath(); g.arc(wx, wy, 6, 0, 7); g.fillStyle = '#f4f4f6'; g.fill();
        if (reading) { reading.total = total; reading.doneN = done; }
        n1.textContent = `${done.toLocaleString('es')} canciones`;
        n2.textContent = total ? (finished ? 'Listo' : `de ${total.toLocaleString('es')}`) : 'Buscando archivos…';
        if (finished && total && !bodies.length && !queue.length) now.textContent = `Listo, ya leí ${total.toLocaleString('es')} canciones`;
      }
      raf = requestAnimationFrame(frame);
    }

    function finish() {
      if (!root) return;
      // si todavía está leyendo, Groma abre igual y sigue leyendo; un aviso encima cuenta cuánto falta
      if (reading && reading.done && !reading.finished) showMini(reading);
      try { localStorage.setItem('groma-ob', '1'); } catch (e) {}
      const el = root;
      if (!RMq() && el.animate) {
        el.animate([{ opacity: 1, transform: 'none', filter: 'none' }, { opacity: 0, transform: 'scale(.86)', filter: 'blur(8px)' }], { duration: 620, easing: 'cubic-bezier(.55,0,.8,.3)', fill: 'both' }).onfinish = () => el.remove();
      } else el.remove();
      cancelAnimationFrame(raf); root = null; reading = null; A.dirty = true;
      ob.active = !!mini;
    }
    function showMini(r) {
      const veil = h('div', 'ob-mini-veil'), card = h('div', 'ob-mini');
      card.setAttribute('role', 'status');
      card.innerHTML = '<span class="dot" aria-hidden="true"></span><div><b>Leyendo tu música</b><span class="c">Ya casi</span></div>';
      appEl.append(veil, card);
      const c = card.querySelector('.c');
      let total = r.total || 0, done = r.doneN || 0;
      const draw = () => { c.textContent = total ? `${done.toLocaleString('es')} de ${total.toLocaleString('es')} canciones` : 'Buscando archivos…'; };
      draw();
      mini = { feed(p) { if (p.total) total = p.total; if (p.done != null) done = Math.max(done, p.done); draw(); } };
      r.done.then(() => {
        mini = null; ob.active = false;
        const end = () => { veil.remove(); card.remove(); };
        if (!S.reduce && card.animate) { veil.style.transition = 'opacity .5s'; veil.style.opacity = '0'; card.animate([{ opacity: 1, transform: 'translateX(-50%)' }, { opacity: 0, transform: 'translateX(-50%) scale(.6)', filter: 'blur(4px)' }], { duration: 520, easing: 'cubic-bezier(.55,0,.8,.3)', fill: 'both' }).onfinish = end; } else end();
      });
    }
    return ob;
  })();

  /* ---------- Novedades: la primera vez que abres una versión nueva ---------- */
  const NOTES = {
    '0.1.3': {
      title: 'Lo nuevo en Groma',
      items: [
        ['magnet', 'Suena al instante', 'La siguiente canción ya está cargada, así que cambiar o saltar se oye enseguida.'],
        ['welcome', 'Fundido cruzado', 'En Ajustes, Reproducción. Una canción entra mientras la otra se va.'],
        ['window', 'Lectura más rápida', 'Cada carpeta saca su portada una sola vez. Al abrir ya no se ve la interfaz a medias.']
      ]
    },
    '0.1.2': {
      title: 'Lo nuevo en Groma',
      items: [
        ['welcome', 'Bibliotecas grandes', 'La lectura ya no se queda pegada con miles de canciones, y puedes entrar mientras termina.'],
        ['window', 'Tu música está protegida', 'Groma solo lee tus carpetas. Nunca escribe, mueve ni borra nada en ellas.'],
        ['magnet', 'Portadas más rápidas', 'Se preparan de 16 en 16 para que la ventana no se frene.']
      ]
    },
    '0.1.1': {
      title: 'Lo nuevo en Groma',
      items: [
        ['welcome', 'Una bienvenida para empezar', 'La primera vez eliges de dónde viene tu música y Groma la lee con tus portadas cayendo al pozo.'],
        ['window', 'La ventana entera es la app', 'Ya no se ve el marco de la maqueta ni la música de ejemplo.'],
        ['magnet', 'Interruptores imantados', 'Se despegan, se aceleran y quedan pegados, sin rebote.']
      ]
    }
  };
  const NOTE_ICON = {
    welcome: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><path d="M7 6.5h10a4.5 4.5 0 0 1 0 9c-1.7 0-2.9 3-5 3s-3.3-3-5-3a4.5 4.5 0 0 1 0-9z"/><circle cx="12" cy="11.5" r="2.2"/></svg>',
    window: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><rect x="3.5" y="5" width="17" height="14" rx="3"/><path d="M3.5 9h17"/></svg>',
    magnet: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><rect x="3.5" y="8" width="17" height="8" rx="4"/><circle cx="16" cy="12" r="2.3" fill="currentColor" stroke="none"/></svg>'
  };
  async function whatsNew() {
    let ver = null;
    try { ver = TAURI.app && TAURI.app.getVersion ? await TAURI.app.getVersion() : null; } catch (e) {}
    if (!ver) return;
    let seen = null; try { seen = localStorage.getItem('groma-seen-version'); } catch (e) {}
    try { localStorage.setItem('groma-seen-version', ver); } catch (e) {}
    // quien instala por primera vez ve la bienvenida, no las novedades
    if (!seen && OB.active) return;
    if (seen === ver || !NOTES[ver]) return;
    setTimeout(() => showNotes(ver), OB.active ? 0 : 900);
  }
  function showNotes(ver) {
    const N = NOTES[ver]; if (!N || OB.active) return;
    const veil = h2('div', 'nw-veil'), box = h2('div', 'nw');
    box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', N.title);
    box.innerHTML = `<span class="lumen" aria-hidden="true"></span><span class="chip">Versión ${ver}</span><h4>${N.title}</h4><ul>${N.items.map(([ic, b, s]) => `<li>${NOTE_ICON[ic] || ''}<div><b>${b}</b><span>${s}</span></div></li>`).join('')}</ul><div class="row"><span></span><button class="ob-btn">Seguir escuchando</button></div>`;
    const core = h2('div', 'nw-core');
    appEl.append(veil, core, box);
    const fsvg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); fsvg.setAttribute('width', '0'); fsvg.setAttribute('height', '0'); fsvg.style.position = 'absolute';
    const mapC = document.createElement('canvas'); mapC.width = mapC.height = 128; const mg = mapC.getContext('2d'), md = mg.createImageData(128, 128);
    for (let y = 0; y < 128; y++) for (let x = 0; x < 128; x++) { const u = (x + .5) / 64 - 1, v = (y + .5) / 64 - 1, r = Math.hypot(u, v), k = r < 1 ? Math.pow(1 - r, 1.6) * (0.35 + 0.65 * Math.exp(-r * 3)) : 0, i4 = (y * 128 + x) * 4; md.data[i4] = 128 + 127 * u * k; md.data[i4 + 1] = 128 + 127 * v * k; md.data[i4 + 2] = 128; md.data[i4 + 3] = 255; }
    mg.putImageData(md, 0, 0);
    fsvg.innerHTML = `<filter id="nwpinch" x="0" y="0" width="1" height="1" primitiveUnits="objectBoundingBox" color-interpolation-filters="sRGB"><feImage href="${mapC.toDataURL()}" x="0" y="0" width="1" height="1" preserveAspectRatio="none" result="m"/><feDisplacementMap in="SourceGraphic" in2="m" scale="0" xChannelSelector="R" yChannelSelector="G"/></filter>`;
    appEl.appendChild(fsvg);
    const dmap = fsvg.querySelector('feDisplacementMap'), RM2 = S.reduce || !box.animate;
    requestAnimationFrame(() => veil.classList.add('on'));
    const w = box.offsetWidth, hh = box.offsetHeight, d = 58, ins = (y, x, r) => `inset(${y}px ${x}px ${y}px ${x}px round ${r}px)`, T = 'translate(-50%, -50%)';
    if (!RM2) {
      const fall = box.offsetTop + hh / 2 + 30, ix = (w - d) / 2, iy = (hh - d) / 2;
      box.animate([
        { transform: `translate(-50%, calc(-50% - ${fall}px))`, clipPath: ins(iy, ix, d / 2), easing: 'cubic-bezier(.5,0,.85,.5)' },
        { offset: .36, transform: T, clipPath: ins(iy, ix, d / 2), easing: 'cubic-bezier(.3,.7,.4,1)' },
        { offset: .46, transform: T, clipPath: ins(iy + 9, ix - 14, d / 2 - 6), easing: 'cubic-bezier(.35,0,.25,1)' },
        { offset: .8, transform: T, clipPath: ins(-6, -8, 32), easing: 'cubic-bezier(.4,0,.4,1)' },
        { offset: .91, transform: T, clipPath: ins(2, 1, 27) },
        { transform: T, clipPath: ins(0, 0, 28) }
      ], { duration: 1200 });
      const lumen = box.querySelector('.lumen');
      lumen.animate([{ opacity: 1 }, { offset: .5, opacity: 1 }, { offset: .9, opacity: 0 }, { opacity: 0 }], { duration: 1200, fill: 'both' });
      [...box.children].filter(ch => ch !== lumen && ch.tagName !== 'UL').forEach(ch => ch.animate([{ opacity: 0 }, { offset: .55, opacity: 0 }, { offset: .82, opacity: 1 }, { opacity: 1 }], { duration: 1200 }));
      [...box.querySelectorAll('li')].forEach((li, i) => li.animate([{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], { duration: 420, delay: 720 + i * 70, easing: 'cubic-bezier(.2,.9,.3,1)', fill: 'backwards' }));
    }
    let closing = false;
    const close = () => {
      if (closing) return; closing = true;
      const end = () => { box.remove(); veil.remove(); core.remove(); fsvg.remove(); };
      veil.classList.remove('on');
      if (RM2) { end(); return; }
      const D = 900; box.style.filter = 'url(#nwpinch)';
      box.animate([
        { transform: T, clipPath: ins(0, 0, 28), opacity: 1 },
        { offset: .35, transform: `${T} scale(.97)`, clipPath: ins(hh * .06, w * .05, 34), opacity: 1, easing: 'cubic-bezier(.6,0,.85,.35)' },
        { offset: .9, transform: `${T} scale(.5)`, clipPath: ins(hh / 2 - 6, w / 2 - 6, 6), opacity: 1 },
        { transform: `${T} scale(.45)`, clipPath: ins(hh / 2, w / 2, 0), opacity: 0 }
      ], { duration: D, fill: 'both' }).onfinish = end;
      core.animate([{ transform: 'scale(0)', opacity: 0 }, { offset: .55, transform: 'scale(0)', opacity: 0 }, { offset: .74, transform: 'scale(.9)', opacity: 1 }, { offset: .9, transform: 'scale(1.12)', opacity: 1 }, { transform: 'scale(0)', opacity: 0 }], { duration: D + 180, easing: 'cubic-bezier(.4,0,.2,1)', fill: 'both' });
      const t0 = performance.now(); const tick = t => { const u = Math.min(1, (t - t0) / D), e = u * u * (3 - 2 * u); dmap.setAttribute('scale', String(1.25 * e)); if (u < 1) requestAnimationFrame(tick); }; requestAnimationFrame(tick);
    };
    box.querySelector('button').addEventListener('click', close); veil.addEventListener('click', close);
    box.addEventListener('keydown', e => { if (e.key === 'Escape') close(); });
    setTimeout(() => box.querySelector('button').focus({ preventScroll: true }), 1250);
  }
  function h2(tag, cls) { const e = document.createElement(tag); e.className = cls; return e; }

  /* ---------- Groma en el escritorio: carpetas reales, memoria de la biblioteca y ventana ---------- */
  const TAURI = window.__TAURI__;
  const NATIVE = TAURI && TAURI.core ? (() => {
    const { invoke, convertFileSrc } = TAURI.core;
    const win = TAURI.window && TAURI.window.getCurrentWindow ? TAURI.window.getCurrentWindow() : null;
    appEl.classList.add('native');
    // la cápsula de la ventana hace lo que dice
    const bind = (id, fn) => $(id).addEventListener('click', e => { e.stopImmediatePropagation(); fn(); }, true);
    if (win) { bind('winMin', () => win.minimize()); bind('winMax', () => win.toggleMaximize()); bind('winClose', () => win.close()); }
    const imgFrom = url => new Promise(res => { const im = new Image(); im.onload = () => res(im); im.onerror = () => res(null); im.src = url; });
    const base = p => String(p).split(/[\\/]/).filter(Boolean).pop() || p;
    const under = (p, r) => p === r || p.startsWith(r.endsWith('/') || r.endsWith('\\') ? r : r + (r.includes('\\') ? '\\' : '/'));
    let scanning = false;
    async function apply(lib, quiet) {
      if (!lib || !lib.tracks || !lib.tracks.length) return false;
      const albums = new Map(), tracks = [];
      lib.tracks.forEach(x => {
        const artist = x.album_artist || x.artist, key = artist.toLowerCase() + '|' + x.album.toLowerCase();
        let al = albums.get(key);
        if (!al) { al = { t: x.album, a: artist, y: x.year || '', g: cleanGenre(x.genre), fmt: (x.file_name.split('.').pop() || '').toUpperCase(), tracks: [], coverPath: x.cover, dir: x.dir }; albums.set(key, al); }
        if (!al.coverPath && x.cover) al.coverPath = x.cover;
        tracks.push({ t: x.title, a: x.artist, alKey: key, g: cleanGenre(x.genre), d: x.duration || 0, num: (x.disc_no || 1) * 1000 + (x.track_no || 999), file: { name: x.file_name }, url: convertFileSrc(x.path), path: x.path, dir: x.dir, bpm: x.bpm ? Math.round(x.bpm) : null, tkey: x.key || null, lyr: x.lyrics || null, key: x.path });
      });
      const alist = [...albums.values()].sort((a, b) => a.a.localeCompare(b.a, 'es') || (a.y || 0) - (b.y || 0) || a.t.localeCompare(b.t, 'es'));
      const idx = new Map(alist.map((a, i) => [a.a.toLowerCase() + '|' + a.t.toLowerCase(), i]));
      if (!quiet) toast(`Preparando ${alist.length} portadas…`);
      // las portadas se cargan de 16 en 16 para que miles de álbumes no frenen la ventana
      for (let k = 0; k < alist.length; k += 16) {
        const part = alist.slice(k, k + 16);
        const ims = await Promise.all(part.map(al => al.coverPath ? imgFrom(convertFileSrc(al.coverPath)) : null));
        part.forEach((al, i) => {
          const im = ims[i];
          al.cover = im ? coverFromImage(im) : makeCover({ t: al.t, a: al.a, k: ['sun', 'orbit', 'type', 'lines', 'portrait', 'grid'][hash(al.t) % 6], pal: SAMPLE[hash(al.a) % SAMPLE.length].pal });
          finishAlbum(al);
        });
        if (OB.active) OB.progress({});
        await new Promise(r => setTimeout(r, 0));
      }
      tracks.sort((a, b) => idx.get(a.alKey) - idx.get(b.alKey) || a.num - b.num || a.t.localeCompare(b.t, 'es'));
      tracks.forEach((t, i) => { t.al = idx.get(t.alKey); alist[t.al].tracks.push(i); });
      const keepCur = LIB.tracks[A.cur] && LIB.tracks[A.cur].path, wasPlaying = A.playing;
      LIB = { albums: alist, tracks, sample: false }; seedCounts();
      // conservar las veces escuchadas de antes
      try { const s = JSON.parse(localStorage.getItem('groma-pc') || '{}'); Object.assign(PC, s); } catch (e) {}
      const ci = keepCur ? tracks.findIndex(t => t.path === keepCur) : -1;
      A.cur = ci >= 0 ? ci : 0; if (ci < 0) { A.queue = []; A.albumId = 0; A.artist = tracks[0].a; }
      renderPL(); setTrack(A.cur, ci >= 0 && wasPlaying); if (ci < 0) setView('lib'); A.dirty = true;
      return true;
    }
    function roots() { return (SRC || []).filter(s => s.on && ['folder', 'drive', 'smb'].includes(s.type)).map(s => s.path); }
    async function rescan() {
      if (scanning) return null; scanning = true; let out = null;
      const rs = roots();
      try {
        const lib = await invoke('scan_library', { roots: rs });
        (SRC || []).forEach(s => { if (['folder', 'drive', 'smb'].includes(s.type)) s.n = lib.tracks.filter(t => under(t.path, s.path)).length; }); saveSrc();
        if (!$('setwin').hidden) renderSettings();
        out = lib;
        if (lib.tracks.length) { await apply(lib, true); if (!OB.active) toast(lib.read_now ? `Listo: ${lib.tracks.length} canciones. Leí ${lib.read_now} nuevas o cambiadas.` : `Tu biblioteca está al día: ${lib.tracks.length} canciones.`); }
        else if (rs.length) toast('No encontré canciones en esas carpetas.');
      } catch (e) { toast('No pude leer esa carpeta. Revisa que exista y que Groma tenga permiso.'); }
      scanning = false; return out;
    }
    if (TAURI.event && TAURI.event.listen) TAURI.event.listen('scan-progress', ev => { const p = ev.payload || {}; if (OB.active) { OB.progress(p); return; } if (p.total) toast(`Leyendo tu música: ${p.done} de ${p.total}`); });
    async function pick() {
      if (!TAURI.dialog || !TAURI.dialog.open) { toast('No pude abrir el selector de carpetas.'); return null; }
      const dir = await TAURI.dialog.open({ directory: true, multiple: false, title: 'Elige una carpeta de música' });
      return Array.isArray(dir) ? dir[0] : dir;
    }
    async function addFolder(type) {
      const dir = await pick(); if (!dir) return;
      SRC = SRC || []; if (!SRC.some(s => s.path === dir)) SRC.push({ id: Date.now(), type: type || 'folder', name: base(dir), path: dir, n: null, on: true });
      saveSrc(); if (!$('setwin').hidden) renderSettings(); rescan();
    }
    // al abrir: la memoria primero, para que todo aparezca al instante, y luego una revisión de lo que cambió
    (async () => {
      if (!SRC) { SRC = []; saveSrc(); }
      let had = false;
      try { had = await apply(await invoke('load_library'), true); } catch (e) {}
      // sin biblioteca guardada todavía: la ventana espera tu música en vez de enseñar la de ejemplo
      if (roots().length) { const r = rescan(); if (!had) OB.wait(r.then(() => {})); }
      else if (!had) OB.start();
      unboot();
      whatsNew();
    })();
    return { rescan, addFolder, pick, roots, convertFileSrc, base };
  })() : null;


  function autoDevice() { const ph = window.innerWidth < 640; if (ph !== A.phone) { const b = document.querySelector(`#devSeg [data-d="${ph ? 'phone' : 'desk'}"]`); if (b) b.click(); } }
  window.addEventListener('resize', autoDevice);

  /* ---------- arranque ---------- */
  autoDevice(); renderPL(); layout(); setTrack(0, false); setView('lib');
  new ResizeObserver(() => layout()).observe(appEl);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { if (LIB.sample) { const old = LIB; buildSample(); seedCounts(); LIB.tracks.forEach((t, i) => t.d = old.tracks[i] ? old.tracks[i].d : t.d); setTrack(A.cur, A.playing); renderPL(); } A.dirty = true; });

  function appStep(dt, t) {
    if (S.reduce) dt = Math.max(dt, 0.033);
    // desplazamiento: sigue al objetivo con resorte, inercia y borde elástico
    const v = A.view;
    if (!ptr || ptr.mode !== 'scroll') {
      if (Math.abs(A.vel) > 0.05) { A.target[v] += A.vel; A.vel *= Math.pow(0.92, dt * 60); }
      A.target[v] = clamp(A.target[v], -60, A.max + 60);
      if (A.target[v] < 0) A.target[v] += (0 - A.target[v]) * Math.min(1, dt * 8);
      if (A.target[v] > A.max) A.target[v] += (A.max - A.target[v]) * Math.min(1, dt * 8);
      const d = A.target[v] - A.scroll[v];
      if (Math.abs(d) > 0.1) { A.scroll[v] += d * Math.min(1, dt * 14); A.dirty = true; } else A.scroll[v] = A.target[v];
    }
    // cajón de playlists
    const dt0 = A.drawer ? 1 : 0, ddv = (dt0 - A.drawerT); A.drawerT += ddv * Math.min(1, dt * 10); if (Math.abs(ddv) < 0.002) { A.drawerT = dt0; if (!A.drawer && A.phone) $('side').hidden = true; }
    // vinilo: sale con peso, gira con inercia
    const vt = A.vinyl ? 1 : 0; A.vinylV = (A.vinylV || 0) + ((vt - A.vinylT) * 150 - (A.vinylV || 0) * 2 * Math.sqrt(150) * 0.6) * dt; A.vinylT += A.vinylV * dt;
    if (Math.abs(vt - A.vinylT) > 0.002 || Math.abs(A.vinylV) > 0.002) A.dirty = true;
    const playingHere = A.playing && LIB.tracks[A.cur] && (A.view === 'now' || LIB.tracks[A.cur].al === A.albumId);
    if (A.view === 'now' && !A.vinyl) A.vinyl = true;
    A.spinW += ((playingHere && A.vinylT > 0.5 ? 3.49 : 0) - A.spinW) * Math.min(1, dt * (playingHere ? 1.2 : 2.4));
    if (A.spinW > 0.01) { A.spin += A.spinW * dt; if (A.view === 'album' || A.view === 'now') A.dirty = true; }
    // color de fondo: se funde hacia la portada nueva
    for (let k = 0; k < 3; k++) { const d = A.wallTo[k] - A.wallRGB[k]; if (Math.abs(d) > 0.3) { A.wallRGB[k] += d * Math.min(1, dt * 2.5); A.dirty = true; } }
    // hover con resorte para la gravedad de los cristales
    hov.player += (hov.playerT - hov.player) * Math.min(1, dt * 8);
    PILLS.forEach(p => { p.hov += (p.hovT - p.hov) * Math.min(1, dt * 9); p.pv += (-150 * p.pull - 2 * Math.sqrt(150) * 0.42 * p.pv) * dt; p.pull += p.pv * dt; if (Math.abs(p.pull) > 0.003 || Math.abs(p.pv) > 0.003) A.dirty = true; else { p.pull = 0; p.pv = 0; } });
    A.glow *= Math.exp(-dt * 1.4);
    const mot = S.reduce ? 0 : 1;
    if (Math.abs(A.enter) > 0.05 || Math.abs(A.enterV) > 0.05) { if (!mot) { A.enter = 0; A.enterV = 0; } else { const ke = 170, ce = 2 * Math.sqrt(ke) * 0.66; A.enterV += (-ke * A.enter - ce * A.enterV) * dt; A.enter += A.enterV * dt; } A.dirty = true; } else { A.enter = 0; A.enterV = 0; }
    const ds = (A.scroll[A.view] || 0) - (A.lastScroll || 0); A.lastScroll = A.scroll[A.view] || 0;
    A.mixFall.forEach(f => { const b = f.sag; if (!b) return;
      // el scroll hunde un poco el nombre y vuelve con un rebote suave
      const kick = Math.abs(ds) * mot; if (kick > 0.01) b.v += kick * 7;
      b.v += (-170 * b.x - 2 * Math.sqrt(170) * 0.38 * b.v) * dt; b.x += b.v * dt; b.x = clamp(b.x, -6, 9);
      if (Math.abs(b.x) > 0.02 || Math.abs(b.v) > 0.02) A.dirty = true; else { b.x = 0; b.v = 0; }
    });
    const pt = A.panel ? 1 : 0; A.panelV = (A.panelV || 0) + ((pt - A.panelT) * 200 - (A.panelV || 0) * 2 * Math.sqrt(200) * 0.78) * dt; A.panelT += A.panelV * dt;
    if (Math.abs(pt - A.panelT) < 0.002 && Math.abs(A.panelV) < 0.002) { A.panelT = pt; if (!A.panel) $('plpanel').hidden = true; }
    placePanel();
    stepHole(dt); A.hold = 0;
    if (A.morph) { A.morph.t += dt / 0.4; A.dirty = true; if (A.morph.t >= 1) A.morph = null; }
    const gt = A.groma ? 1 : 0; if (Math.abs(gt - A.gromaT) > 0.002) { A.gromaT += (gt - A.gromaT) * Math.min(1, dt * 4); A.dirty = true; } else A.gromaT = gt;
    // plomada del reproductor mientras carga
    // progreso
    const tr = LIB.tracks[A.cur];
    if (tr) { if (tr.file) { A.t = audio.duration ? audio.currentTime / audio.duration : 0; } else if (A.playing) { A.t += dt / (tr.d || 200); if (A.t >= 1) next(true); } }
    $('pFill').style.width = (clamp(A.t, 0, 1) * 100).toFixed(2) + '%';
    if (A.view === 'now' && A.playing) A.dirty = true;
    stepDrag(dt);
    if (A.phone) dropNav.step(dt); else dropSide.step(dt);
    if (!$('setwin').hidden) dropSet[A.phone ? 'x' : 'y'].step(dt);
    if (A.dirty) { drawScene(); }
    renderGL(t);
    A.dirty = false;
  }

  let prevT = performance.now();
  function tick(now) {
    const dt = Math.min(0.033, Math.max(0.001, (now - prevT) / 1000)); prevT = now;
    appStep(dt, now / 1000);
    requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
}
