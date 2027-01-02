/* ---------- movimientos de Groma (los que elegiste, en su versión reforzada) ----------
   Tres fuerzas: magnetismo (lo que se une o se elige), agujero negro (lo que se va) y Glass Pocket (lo que flota encima).
   Todo corre solo mientras algo se mueve y se apaga con Reducir movimiento: ahí lo que cambia, cambia con un fundido corto.
   Este archivo no cambia cómo se ve Groma quieta: solo cómo se mueve. */
(() => {
  const de = document.documentElement, D = document;
  const rm = () => de.classList.contains('reduce') || de.classList.contains('lite');
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const ctr = el => { const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height }; };
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const A = (el, k, o) => el && el.animate ? el.animate(k, o) : null;
  const vis = el => { if (!el || !el.isConnected) return false; const r = el.getBoundingClientRect(); return r.width > 0 && r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth; };
  // un paso por cuadro hasta que fn devuelva false
  const sim = fn => new Promise(res => { let last = performance.now(), t0 = last; const f = t => { const dt = Math.min(32, t - last); last = t; if (fn(dt, t - t0) === false || t - t0 > (fn.long || 4000)) { res(); return; } requestAnimationFrame(f); }; requestAnimationFrame(f); });
  const squash = () => {}; // 2 ene: sin aplastar ni rebotar al llegar; todo se pega donde queda
  // caída con gravedad real: acelera y se pega al tocar, sin rebote
  async function fall(el, h = 70, { g = .0026, rest = .22, land } = {}) {
    if (rm()) { A(el, [{ opacity: 0 }, { opacity: 1 }], 160); return; }
    let y = -h, v = 0, b = 0, first = true; el.style.translate = `0 ${y}px`; const o0 = el.style.transformOrigin; el.style.transformOrigin = '50% 100%';
    await sim(dt => { v += g * dt; y += v * dt; if (y >= 0) { y = 0; if (first) { first = false; land && land(v); } el.style.translate = ''; return false; } el.style.translate = `0 ${y}px`; });
    el.style.transformOrigin = o0;
  }
  // atracción: el empuje crece al acercarse y al llegar se pega seco
  async function attract(el, x0, y0, { G = .34, x1 = 0, y1 = 0, frame, noSquash } = {}) {
    if (rm()) { el.style.translate = x1 || y1 ? `${x1}px ${y1}px` : ''; frame && frame(x1, y1, 1); return; }
    let px = x0, py = y0, vx = 0, vy = 0; const d0 = Math.hypot(x1 - x0, y1 - y0) || 1;
    el.style.translate = `${px}px ${py}px`;
    await sim(dt => { const dx = x1 - px, dy = y1 - py, d = Math.hypot(dx, dy); if (d < 1) return false; const a = G / (d + 36); vx += dx / d * a * dt; vy += dy / d * a * dt; const nx = px + vx * dt, ny = py + vy * dt; if ((x1 - nx) * dx + (y1 - ny) * dy <= 0) return false; px = nx; py = ny; el.style.translate = `${px}px ${py}px`; frame && frame(px, py, 1 - d / d0); });
    el.style.translate = x1 || y1 ? `${x1}px ${y1}px` : ''; frame && frame(x1, y1, 1); if (!noSquash) squash(el, Math.min(.12, Math.hypot(vx, vy) * .05), Math.abs(vy) > Math.abs(vx));
  }
  // agujero negro: lo que se va se estira hacia el punto, gira y acelera hasta desaparecer
  async function swallow(el, px, py, { K = .5, spin = .08 } = {}) {
    if (rm()) { el.style.opacity = 0; return; }
    const c = ctr(el), rx = px - c.x, ry = py - c.y, d0 = Math.hypot(rx, ry) || 1; let qx = 0, qy = 0, vx = -ry / d0 * spin, vy = rx / d0 * spin;
    await sim((dt, t) => { const dx = rx - qx, dy = ry - qy, d = Math.hypot(dx, dy); if (d < 3 || t > 1600) return false; const a = K * (1 + Math.max(0, t - 500) / 150) / (d + 22); vx += dx / d * a * dt; vy += dy / d * a * dt; const dr = Math.pow(.994, dt); vx *= dr; vy *= dr; qx += vx * dt; qy += vy * dt;
      const k = clamp(1 - d / d0, 0, 1), s = Math.max(.03, Math.pow(d / d0, .8)), th = Math.atan2(dy, dx);
      el.style.transform = `translate(${qx}px,${qy}px) rotate(${th}rad) scale(${(1 + k * 1.5) * s},${(1 - k * .55) * s}) rotate(${-th}rad) rotate(${k * 40}deg)`; el.style.filter = `brightness(${1 - k * .75})`; el.style.opacity = d < 24 ? d / 24 : 1; });
    el.style.opacity = 0;
  }
  const unswallow = el => { el.style.transform = ''; el.style.filter = ''; el.style.opacity = ''; };
  // el punto negro donde algo se va
  function hole(x, y, sz = 14) {
    const h = D.createElement('i'); h.className = 'mo-hole'; h.style.cssText = `left:${x - sz / 2}px;top:${y - sz / 2}px;width:${sz}px;height:${sz}px`; D.body.append(h);
    A(h, [{ transform: 'scale(0)' }, { transform: 'scale(1)' }], { duration: 200, easing: 'cubic-bezier(.16,1,.3,1)' });
    return { close() { const a = A(h, [{ transform: 'scale(1)' }, { transform: 'scale(0)' }], { duration: 220, fill: 'forwards' }); if (a) a.onfinish = () => h.remove(); else h.remove(); } };
  }

  // ---------- inclinarse hacia una masa: un solo bucle para todos los grupos, que se apaga cuando todo queda quieto ----------
  const groups = new Set(); let traf = 0;
  function tilt(massFn, itemsFn, { max = 6, r = 90, sign = 1, smooth = .16, prop = 'translate' } = {}) {
    const g = { massFn, itemsFn, max, r, sign, smooth, prop, st: new Map() }; groups.add(g); return { kick: () => kick(), g };
  }
  function kick() { if (!traf && !rm()) traf = requestAnimationFrame(tloop); }
  function tloop() {
    traf = 0; let any = false;
    groups.forEach(g => {
      const m = g.massFn(); let items = g.itemsFn() || [];
      const rs = m && m.m > 0 ? items.map(it => it.getBoundingClientRect()) : null; // primero se mide todo, después se mueve
      items.forEach((it, i) => { let o = g.st.get(it); if (!o) { o = { x: 0, y: 0 }; g.st.set(it, o); } let tx = 0, ty = 0;
        if (rs) { const rc = rs[i], cx = rc.left + rc.width / 2 - o.x, cy = rc.top + rc.height / 2 - o.y, dx = m.x - cx, dy = m.y - cy, d = Math.hypot(dx, dy) || 1; if (d > 4) { const f = g.sign * g.max * m.m / (1 + (d / g.r) ** 2); tx = dx / d * f; ty = dy / d * f; } }
        o.x += (tx - o.x) * g.smooth; o.y += (ty - o.y) * g.smooth;
        if (Math.abs(o.x) < .03 && Math.abs(o.y) < .03 && !tx && !ty) { if (o.x || o.y) { it.style[g.prop] = ''; o.x = o.y = 0; } }
        else { it.style[g.prop] = `${o.x.toFixed(2)}px ${o.y.toFixed(2)}px`; any = true; } });
      // lo que ya no está en el grupo vuelve a su lugar
      g.st.forEach((o, it) => { if (!items.includes(it)) { if (it.isConnected) it.style[g.prop] = ''; g.st.delete(it); } });
      if (m && m.m > 0 && m.live !== false) any = true;
    });
    if (any) traf = requestAnimationFrame(tloop);
  }
  // Glass Pocket: lo que pasa bajo el cristal se agranda en el centro y se aparta en el borde, como bajo una lente
  const lenses = new Set(); let lraf = 0;
  function lensRows(glassFn, rowsFn, { R = 70, amp = .16, push = 10 } = {}) { const L = { glassFn, rowsFn, R, amp, push, on: new Set() }; lenses.add(L); return L; }
  function lensKick() { if (!lraf && !rm()) lraf = requestAnimationFrame(lloop); }
  function lloop() {
    lraf = 0; let any = false;
    lenses.forEach(L => {
      const g = L.glassFn(); const rows = g ? L.rowsFn() : [];
      const now = new Set();
      if (g) { const ys = rows.map(r => { const rc = r.getBoundingClientRect(); return rc.top + rc.height / 2 - (r._lensY || 0); });
        rows.forEach((r, i) => { const dy = ys[i] - g.y, t = 1 - Math.abs(dy) / L.R; if (t <= 0) return; now.add(r);
          const py = Math.sign(dy) * L.push * t * (1 - t) * 4 * (g.m ?? 1); r._lensY = py; r.style.scale = `${(1 + L.amp * .35 * t * t * (g.m ?? 1)).toFixed(3)} ${(1 + L.amp * t * t * (g.m ?? 1)).toFixed(3)}`; r.style.translate = `0 ${py.toFixed(2)}px`; }); any = true; }
      L.on.forEach(r => { if (!now.has(r)) { r.style.scale = ''; r.style.translate = ''; r._lensY = 0; } }); L.on = now;
      if (g && g.live) any = true;
    });
    if (any) lraf = requestAnimationFrame(lloop);
  }

  const $ = id => D.getElementById(id);
  const rowsIn = (sel, y0, y1) => [...D.querySelectorAll(sel)].filter(r => { const b = r.getBoundingClientRect(); return b.height && b.bottom > y0 && b.top < y1; });

  /* ================= magnetismo ================= */

  // 15. Play y pausa: al tocarlo se aplasta un poco y anterior y siguiente se inclinan hacia él y vuelven
  { const pp = $('play'); if (pp) { const st = { m: 0, t: 0 };
    pp.addEventListener('click', () => { if (rm()) return; st.m = 1; st.t = performance.now(); squash(pp, .08); kick(); });
    tilt(() => { if (!st.m) return null; st.m = Math.max(0, 1 - (performance.now() - st.t) / 420); return st.m > 0 ? { ...ctr(pp), m: st.m } : null; }, () => [$('prev'), $('next')].filter(Boolean), { max: 7, r: 70, smooth: .3 }); } }

  // 37. Mantener presionado un botón de la cápsula: los de al lado se inclinan hacia él mientras lo mantienes
  { const pl = $('player'); if (pl) { const st = { b: null, m: 0, last: null };
    const btns = () => [...pl.querySelectorAll('.ctl button, .extra button')].filter(b => b.offsetWidth);
    pl.addEventListener('pointerdown', e => { const b = e.target.closest('.ctl button, .extra button'); if (!b || rm()) return; st.b = st.last = b; kick(); });
    ['pointerup', 'pointerleave', 'pointercancel'].forEach(k => pl.addEventListener(k, () => { st.b = null; kick(); }));
    let t0 = performance.now();
    tilt(() => { const now = performance.now(), dt = now - t0; t0 = now; st.m += ((st.b ? 1 : 0) - st.m) * Math.min(1, dt / 90); if (st.m < .01 && !st.b) { st.m = 0; return null; } return st.last ? { ...ctr(st.last), m: st.m, live: true } : null; },
      () => btns().filter(b => b !== st.last), { max: 6, r: 80, smooth: .3 }); } }

  // 16. Barra con agujero negro: el nombre y los tiempos se inclinan hacia la cabeza de la canción mientras avanza
  { const seek = $('seek'), fill = $('pFill'); if (seek && fill) { let live = false;
    const mass = () => { if (!live) return null; const r = seek.getBoundingClientRect(); if (!r.width) return null; const p = (parseFloat(fill.style.width) || 0) / 100; return { x: r.left + r.width * p, y: r.top + r.height / 2, m: 1, live: true }; };
    tilt(mass, () => [$('pTitle'), $('pArtist'), $('tNow'), $('tEnd')].filter(Boolean), { max: 5, r: 60 });
    seek.addEventListener('pointerenter', () => { live = true; kick(); }); seek.addEventListener('pointerleave', () => { if (!seek.classList.contains('drag')) { live = false; kick(); } });
    D.addEventListener('pointerup', () => { if (!seek.matches(':hover')) { live = false; kick(); } }); } }

  // 20. La gota del menú: las secciones se inclinan hacia la gota mientras pasa, más las que tiene más cerca
  { const ind = $('navInd'); if (ind) { let until = 0;
    const head = () => { const p = ind.querySelector('path'); return p && performance.now() < until ? { ...ctr(p), m: 1 } : null; };
    tilt(head, () => [...D.querySelectorAll('#nav button, #nav2 button')].filter(b => b.offsetWidth), { max: 3, r: 40, smooth: .25 });
    D.addEventListener('click', e => { if (e.target.closest('#nav button')) { until = performance.now() + 600; kick(); } }, true); } }

  // 21. Pestañas con líquido: los nombres se inclinan hacia el indicador mientras se estira entre ellas
  { let until = 0, grp = null;
    tilt(() => { if (!grp || performance.now() > until) return null; const l = grp.querySelector('.g-liqlayer path'); return l ? { ...ctr(l), m: 1 } : null; },
      () => grp && performance.now() <= until + 400 ? [...grp.querySelectorAll('button')] : [], { max: 4, r: 50, smooth: .25 });
    D.addEventListener('click', e => { const g = e.target.closest('.has-liq'); if (g && e.target.closest('button')) { grp = g; until = performance.now() + 600; kick(); } }, true); }

  // 32. La fila que suena es la masa de la lista: las de al lado se inclinan un poco hacia ella
  { let on = false; const cur = () => { const c = [...D.querySelectorAll('.vwin .trow.cur, .trows .trow.cur')].find(vis); return c ? { ...ctr(c), m: 1 } : null; };
    const near = () => { const c = [...D.querySelectorAll('.vwin .trow.cur, .trows .trow.cur')].find(vis); if (!c || !c.parentNode) return []; const all = [...c.parentNode.children].filter(x => x.classList && x.classList.contains('trow')); const i = all.indexOf(c); return all.slice(Math.max(0, i - 3), i).concat(all.slice(i + 1, i + 4)); };
    tilt(cur, near, { max: 4, r: 50, smooth: .2 });
    const scr = $('scroller') || D.querySelector('.main'); let st = 0;
    const wake = () => { clearTimeout(st); st = setTimeout(kick, 40); };
    (scr || D).addEventListener('scroll', wake, { passive: true, capture: true });
    new MutationObserver(wake).observe(D.body, { subtree: true, attributes: true, attributeFilter: ['class'], childList: false });
    void on; }

  // 33. Ordenar la cola: la fila que arrastras es la masa; las demás se inclinan hacia ella y se pegan al soltar
  { let drag = null, pt = null;
    D.addEventListener('dragstart', e => { const r = e.target.closest && e.target.closest('.qi'); if (r) { drag = r; kick(); } });
    D.addEventListener('dragover', e => { if (drag) { pt = { x: e.clientX, y: e.clientY }; kick(); } });
    ['dragend', 'drop'].forEach(k => D.addEventListener(k, () => { drag = null; pt = null; kick(); }));
    tilt(() => drag && pt ? { x: pt.x, y: pt.y, m: 1, live: true } : null, () => drag ? [...D.querySelectorAll('#rq .qi')].filter(r => r !== drag && vis(r)) : [], { max: 6, r: 60 }); }

  // 36. Favorita: la estrella se deja atraer por el puntero cuando se acerca y, al tocarla, se pega acelerando, sin rebote
  { let p = null, star = null;
    D.addEventListener('pointermove', e => { const s = e.target.closest && e.target.closest('.st'); if (s) { star = s; p = { x: e.clientX, y: e.clientY }; kick(); } else if (star) { p = null; kick(); } }, { passive: true });
    tilt(() => { if (!star || !p || !star.isConnected) return null; return { x: p.x, y: p.y, m: 1, live: true }; }, () => star && star.isConnected ? [star.querySelector('svg') || star].filter(Boolean) : [], { max: 7, r: 34, smooth: .2 });
    D.addEventListener('click', e => { const s = e.target.closest && e.target.closest('.st'); if (!s || rm()) return; setTimeout(() => { const n = D.activeElement && D.activeElement.closest && D.activeElement.closest('.st') || s; const sv = (n.isConnected ? n : s).querySelector('svg'); if (sv) A(sv, [{ transform: 'scale(1.3)' }, { transform: 'scale(1)' }], { duration: 260, easing: 'cubic-bezier(.55,0,1,.45)' }); }, 0); }, true); }

  // 40. Interruptor con imán: la bolita arranca lento, acelera al acercarse al otro lado y se pega con un golpecito
  D.addEventListener('click', e => { const b = e.target.closest && e.target.closest('.sw, .ob-sw'); if (!b || rm()) return;
    setTimeout(() => { const k = b.firstElementChild || b.querySelector('i'); if (!k) return; k.getAnimations && k.getAnimations().forEach(a => a.cancel());
      const on = b.getAttribute('aria-checked') === 'true'; attract(k, on ? -20 : 20, 0, { G: .09 }).then(() => { k.style.translate = ''; }); }, 0); }, true);

  // 41. Repetir: el ícono gira con peso y se pega donde queda, sin pasarse
  { const rep = $('rep'); if (rep) rep.addEventListener('click', () => { if (rm()) return; setTimeout(() => { const sv = rep.querySelector('svg'); if (!sv) return; const st = { th: -360, w: 0 };
    sim(dt => { for (let i = 0; i < 2; i++) { const h = dt / 2; st.w += (-.00014 * st.th - .0237 * st.w) * h; st.th += st.w * h; } sv.style.rotate = st.th.toFixed(2) + 'deg'; if (Math.abs(st.th) < .3 && Math.abs(st.w) < .002) { sv.style.rotate = ''; return false; } }); }, 0); }); }

  // 35. Agregar a la cola: la portada vuela en una curva con gravedad, la cápsula se estira hacia ella y al final la recibe
  { const pl = $('player'); let flyP = null; const capT = pl ? tilt(() => flyP ? { ...flyP, m: 1, live: true } : null, () => pl ? [pl.querySelector('.ctl')].filter(Boolean) : [], { max: 7, r: 110, smooth: .25 }) : null;
    let lastPt = null; D.addEventListener('pointerdown', e => { lastPt = { x: e.clientX, y: e.clientY, t: performance.now(), el: e.target }; }, true);
    const fly = () => { if (rm() || !pl || !lastPt || performance.now() - lastPt.t > 4000) return; const src = lastPt.el && lastPt.el.closest && lastPt.el.closest('.trow, .card, .tile, .qi, .lrow, .top');
      const cvEl = src && src.querySelector('.cv img, .cv, img'); const a = cvEl ? ctr(cvEl) : { x: lastPt.x, y: lastPt.y, w: 40, h: 40 }, b = ctr(pl.querySelector('.ctl') || pl);
      const o = D.createElement('i'); o.className = 'mo-fly'; const bg = cvEl && (cvEl.tagName === 'IMG' ? cvEl.src : (cvEl.querySelector('img') || {}).src); if (bg) o.style.backgroundImage = `url("${bg}")`;
      const sz = clamp(Math.min(a.w, a.h), 28, 64); o.style.cssText += `;left:${a.x - sz / 2}px;top:${a.y - sz / 2}px;width:${sz}px;height:${sz}px`; D.body.append(o);
      const dx = b.x - a.x, dy = b.y - a.y, Tf = 760, g = .0011, vx = dx / Tf, vy0 = (dy - .5 * g * Tf * Tf) / Tf;
      sim((dt, t) => { const q = Math.min(1, t / Tf); let x = vx * t, y = vy0 * t + .5 * g * t * t; if (q > .78) { const k = (q - .78) / .22; x += (dx - x) * k * k; y += (dy - y) * k * k; } o.style.transform = `translate(${x}px,${y}px) scale(${1 - q * .7})`; flyP = { x: a.x + x, y: a.y + y }; capT && capT.kick(); if (q >= 1) return false; })
        .then(() => { o.remove(); flyP = null; kick(); squash(pl, .04); }); };
    ['addQueue', 'playNext'].forEach(n => { const f = window[n]; if (typeof f === 'function') window[n] = function (...a) { const r = f.apply(this, a); try { fly(); } catch (e) {} return r; }; }); }

  // 43. Guardar en tus archivos: al tocarlo, el ícono cae dentro del botón con peso y se pega
  D.addEventListener('click', e => { const b = e.target.closest && e.target.closest('.pill'); if (!b || rm() || !/Guardar en tus archivos|Save to your files/.test(b.textContent)) return; const sv = b.querySelector('svg'); if (sv) fall(sv, 26, { rest: .25, g: .003 }); squash(b, .04); }, true);

  // 49. Reconectando: mientras se conecta al servidor, un punto orbita el botón; al lograrlo cae en espiral y en su lugar aparece la marca de listo
  D.addEventListener('click', e => { const b = e.target.closest && e.target.closest('.pill'); if (!b || rm() || !/^(Conectar|Connect)$/.test(b.textContent.trim())) return; const box = b.closest('.opt, .dlg, .sets, section') || D.body;
    const dot = D.createElement('i'); dot.className = 'mo-dot'; D.body.append(dot); let th = 0, ok = null, t0 = performance.now(), R = 0;
    const spin = (dt, t) => { const c = ctr(b.isConnected ? b : dot), busy = [...box.querySelectorAll('.sub')].some(m => /Conectando|Connecting/.test(m.textContent));
      if (ok === null && t > 300 && !busy) { ok = !b.isConnected || ![...box.querySelectorAll('.sub')].some(m => m.textContent.trim()); R = Math.max(c.w, c.h) / 2 + 8; }
      if (ok === false) { dot.remove(); return false; }
      if (ok) { R *= Math.pow(.985, dt); th += dt * (.006 + 30 / Math.max(8, R) * .004); } else { R = Math.max(c.w, c.h) / 2 + 8; th += dt * .006; }
      const cx = b.isConnected ? c.x : (dot._cx || c.x), cy = b.isConnected ? c.y : (dot._cy || c.y); dot._cx = cx; dot._cy = cy;
      dot.style.translate = `${(cx + Math.cos(th) * R - 1.5).toFixed(1)}px ${(cy + Math.sin(th) * R * .55 - 1.5).toFixed(1)}px`;
      if (ok && R < 3) { dot.remove(); const ref = D.querySelector('.pill') && [...box.querySelectorAll('.pill')][0]; const mk = D.createElement('i'); mk.className = 'mo-dot'; mk.style.cssText = 'width:16px;height:16px;background:none;border-radius:0'; mk.innerHTML = '<svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true"><path d="M4 10.5l4 4L16 6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>'; mk.style.color = 'var(--text)'; mk.style.translate = `${cx - 8}px ${cy - 8}px`; D.body.append(mk); squash(mk, .2); setTimeout(() => { const a = A(mk, [{ opacity: 1 }, { opacity: 0 }], { duration: 300, fill: 'forwards' }); if (a) a.onfinish = () => mk.remove(); else mk.remove(); }, 1100); return false; }
      if (t > 20000) { dot.remove(); return false; } }; spin.long = 21000; sim(spin); }, true);

  /* ================= Glass Pocket ================= */

  // 44. Aviso que sube: sube atraído a su lugar y agranda lo que pasa por debajo; al irse cae acelerando
  const tEl = $('toast'); let tLens = null;
  { const tw = window.toast; if (typeof tw === 'function') window.toast = function () { const wasOff = tEl && tEl.classList.contains('off'); const r = tw.apply(this, arguments); try { if (wasOff) toastIn(); } catch (e) {} return r; }; }
  // 50. Disco guardado: al terminar de guardar en tus archivos, el círculo cae con gravedad y rebota poco; al tocar, la marca se dibuja de golpe
  { const tw = window.toast; if (typeof tw === 'function') window.toast = function (msg) { const r = tw.apply(this, arguments); try { if (!rm() && tEl && /^(Listo: revisé|Done: I checked)/.test(String(msg))) { const NS = 'http://www.w3.org/2000/svg', sv = D.createElementNS(NS, 'svg'); sv.setAttribute('viewBox', '0 0 20 20'); sv.setAttribute('width', '18'); sv.setAttribute('height', '18'); sv.setAttribute('aria-hidden', 'true'); sv.style.cssText = 'display:inline-block;vertical-align:-4px;margin-right:8px;overflow:visible';
        const c = D.createElementNS(NS, 'circle'); c.setAttribute('cx', 10); c.setAttribute('cy', 10); c.setAttribute('r', 8.5); c.setAttribute('fill', 'none'); c.setAttribute('stroke', 'currentColor'); c.setAttribute('stroke-width', '1.6');
        const k = D.createElementNS(NS, 'path'); k.setAttribute('d', 'M6 10.4l2.7 2.7L14.2 7.4'); k.setAttribute('fill', 'none'); k.setAttribute('stroke', 'currentColor'); k.setAttribute('stroke-width', '1.8'); k.setAttribute('stroke-linecap', 'round'); k.setAttribute('stroke-linejoin', 'round'); k.style.opacity = 0;
        sv.append(c, k); tEl.prepend(sv); fall(sv, 30, { rest: .18, land: () => { k.style.opacity = ''; } }); } } catch (e) {} return r; }; }

  function toastIn() {
    if (!tEl || rm()) return; tEl.getAnimations && tEl.getAnimations().forEach(a => a.cancel());
    attract(tEl, 0, 34, { G: .26, noSquash: true }).then(() => { tEl.style.translate = ''; }); lensKick();
  }
  if (tEl) {
    tLens = lensRows(() => { if (tEl.classList.contains('off')) return null; const c = ctr(tEl); return c.w ? { ...c, m: 1, live: true } : null; }, () => rowsIn('.vwin .trow, .qi', innerHeight - 260, innerHeight), { R: 50, amp: .16, push: 6 });
    new MutationObserver(() => { if (!tEl.classList.contains('off')) { lensKick(); return; } if (rm()) return; // al irse cae acelerando
      let y = 0, v = 0; tEl.style.transition = 'none'; sim(dt => { v += .0022 * dt; y += v * dt; tEl.style.translate = `0 ${y}px`; tEl.style.opacity = clamp(1 - y / 36, 0, 1); if (y > 36) return false; }).then(() => { tEl.style.translate = ''; tEl.style.opacity = ''; tEl.style.transition = ''; lensKick(); }); })
      .observe(tEl, { attributes: true, attributeFilter: ['class'] });
  }

  // 1. Lente de la cápsula: las filas se agrandan al pasar por el centro de la cápsula y se apartan en el borde
  { const pl = $('player'); if (pl) { lensRows(() => { const c = ctr(pl); return c.w ? { ...c, m: 1 } : null; }, () => rowsIn('.vwin .trow', innerHeight - 220, innerHeight), { R: 64, amp: .2, push: 8 });
    const scr = $('scroller'); if (scr) scr.addEventListener('scroll', lensKick, { passive: true }); } }

  // 26. La barra de arriba es cristal: las filas que pasan por debajo se doblan al cruzarla
  { const scr = $('scroller'); if (scr) { const bar = () => D.querySelector('.topbar, .phead.stuck, .shead.stuck');
    lensRows(() => { const b = bar(); if (!b || !vis(b)) return null; const c = ctr(b); return { ...c, y: c.y + c.h / 2 + 6, m: 1 }; }, () => { const b = bar(); if (!b) return []; const y = b.getBoundingClientRect().bottom; return rowsIn('.vwin .trow', y - 40, y + 60); }, { R: 40, amp: .22, push: 6 }); } }

  // 27. Buscar que se abre: el campo de búsqueda agranda lo que tiene debajo, como una lente que pasa por la lista
  { const f = D.querySelector('.finder'); if (f) { let until = 0;
    lensRows(() => { if (!f.classList.contains('open') || performance.now() > until) return null; const c = ctr(f); return { ...c, y: c.y + c.h / 2 + 20, m: clamp(c.w / 240, 0, 1), live: true }; }, () => { const y = f.getBoundingClientRect().bottom; return rowsIn('.vwin .trow, .card, .tile', y - 10, y + 90); }, { R: 42, amp: .18, push: 5 });
    new MutationObserver(() => { if (f.classList.contains('open')) { until = performance.now() + 700; lensKick(); } else lensKick(); }).observe(f, { attributes: true, attributeFilter: ['class'] }); } }

  // 39. Menú que nace del punto: aparta las filas que tiene cerca, más cuanto más cerca, y al cerrar vuelven
  { let menu = null; tilt(() => menu && menu.isConnected ? { ...ctr(menu), m: 1, live: true } : null, () => { if (!menu || !menu.isConnected) return []; const c = ctr(menu); return rowsIn('.vwin .trow, .qi, .lrow', c.y - 200, c.y + 200).filter(r => !menu.contains(r)); }, { max: 9, r: 80, sign: -1 });
    new MutationObserver(ms => ms.forEach(m => m.addedNodes.forEach(n => { if (n.nodeType === 1 && n.classList.contains('ctx')) { menu = n; kick(); } }))).observe(D.body, { childList: true });
    new MutationObserver(() => { if (menu && !menu.isConnected) { menu = null; kick(); } }).observe(D.body, { childList: true }); }

  // 7. Ventana que cae como gota: cae con gravedad y, al tocar, el golpe empuja lo de abajo como una onda
  new MutationObserver(ms => ms.forEach(m => m.addedNodes.forEach(n => { if (n.nodeType !== 1 || !n.classList.contains('dlg-veil') || rm()) return;
    const box = n.querySelector('.confirm, .dlg'); if (!box) return; const c = ctr(box);
    fall(box, 150, { land: v => { rowsIn('.vwin .trow, .card, .tile, .qi', 0, innerHeight).slice(0, 60).forEach(r => { const d = Math.abs(ctr(r).y - c.y), a = Math.min(10, v * 12) * Math.exp(-d / 110); if (a < .4) return; A(r, [{ transform: 'none' }, { transform: `translateY(${a}px)` , offset: .3 }, { transform: `translateY(${-a * .3}px)`, offset: .65 }, { transform: 'none' }], { duration: 520, delay: d * 1.4, easing: 'ease-out' }); }); } }); }))).observe(D.body, { childList: true });

  // 61. Cambiar a modo claro: el tema nuevo se derrama acelerando desde el botón, como algo que cae; al volver se hunde hacia él
  { let at = null; D.addEventListener('pointerdown', e => { at = { x: e.clientX, y: e.clientY }; }, true);
    const al = window.applyLook; if (typeof al === 'function' && D.startViewTransition) window.applyLook = function () {
      const willLight = typeof S === 'object' && S.theme === 'Claro', isLight = de.classList.contains('light');
      if (willLight === isLight || rm() || !at || al.first === undefined && window.applyLook.first === undefined && false) return al.apply(this, arguments);
      const p = at, self = this, args = arguments, Rm = Math.hypot(Math.max(p.x, innerWidth - p.x), Math.max(p.y, innerHeight - p.y));
      const tr = D.startViewTransition(() => al.apply(self, args));
      tr.ready.then(() => { const a = `circle(0px at ${p.x}px ${p.y}px)`, b = `circle(${Rm}px at ${p.x}px ${p.y}px)`;
        if (willLight) de.animate({ clipPath: [a, b] }, { duration: 760, easing: 'cubic-bezier(.55,0,1,.45)', pseudoElement: '::view-transition-new(root)' });
        else de.animate({ clipPath: [b, a] }, { duration: 520, easing: 'cubic-bezier(.55,0,1,.45)', pseudoElement: '::view-transition-old(root)' }); }).catch(() => {});
    }; }

  // 22. El color se derrama: el color de la portada cae con gravedad detrás de la página, lento al principio y acelerando al bajar
  { const gl = $('appGlow'); if (gl) { let last = ''; new MutationObserver(() => { const k = [...gl.querySelectorAll('.g-blob')].map(b => b.style.getPropertyValue('--c')).join(); if (!k || k === last) return; last = k; if (rm()) return;
      sim((dt, t) => { const q = Math.min(1, t / 1250), sp = (140 * q * q).toFixed(1) + '%'; gl.style.webkitMaskImage = gl.style.maskImage = `linear-gradient(180deg, #000 calc(${sp} - 30%), transparent ${sp})`; if (q >= 1) { gl.style.webkitMaskImage = gl.style.maskImage = ''; return false; } }); })
      .observe(gl, { subtree: true, childList: true }); } }

  /* ================= agujero negro ================= */

  // 34. Quitar de la cola: la canción se estira hacia un punto negro en su borde y desaparece acelerando; las de abajo suben atraídas
  D.addEventListener('click', e => { const x = e.target.closest && e.target.closest('.qi .x'); if (!x || rm() || x._go) return; const r = x.closest('.qi');
    e.preventDefault(); e.stopImmediatePropagation(); const c = r.getBoundingClientRect(), px = c.right - 18, py = c.top + c.height / 2, h = hole(px, py, 12);
    const list = r.parentNode, idx = [...list.children].indexOf(r), rh = c.height;
    swallow(r, px, py, { K: .5, spin: .03 }).then(() => { h.close(); x._go = true; x.click(); requestAnimationFrame(() => { [...list.children].slice(idx, idx + 8).forEach((n, i) => { if (n.classList && n.classList.contains('qi')) wait(i * 50).then(() => attract(n, 0, rh, { G: .28 }).then(() => { n.style.translate = ''; })); }); }); }); }, true);

  // 38. Mantener presionada una portada: el agujero negro jala también a las portadas vecinas hacia el punto
  { const st = { x: 0, y: 0, m: 0, goal: 0, el: null }; let t0 = performance.now();
    D.addEventListener('pointerdown', e => { const el = e.target.closest && e.target.closest('.card, .tile, .mixc, .top'); if (!el || e.button || rm()) return; st.x = e.clientX; st.y = e.clientY; st.goal = 1; st.el = el; t0 = performance.now(); kick(); });
    ['pointerup', 'pointercancel', 'dragstart'].forEach(k => D.addEventListener(k, () => { st.goal = 0; kick(); }));
    D.addEventListener('pointermove', e => { if (st.goal && Math.hypot(e.clientX - st.x, e.clientY - st.y) > 8) { st.goal = 0; kick(); } }, { passive: true });
    tilt(() => { const now = performance.now(), dt = now - t0; t0 = now; st.m += (st.goal - st.m) * Math.min(1, dt / 200); if (st.m < .01 && !st.goal) { st.m = 0; return null; } return { x: st.x, y: st.y, m: st.m, live: true }; },
      () => { if (!st.el || !st.el.parentNode) return []; return [...st.el.parentNode.children].filter(n => n !== st.el && n.nodeType === 1 && vis(n)).slice(0, 24); }, { max: 12, r: 110 }); }

  // 25. Volver: sin agujero negro (2 ene, no le gustó); vuelve como antes

  // 31. Buscar y acomodar: las filas que dejan de coincidir se van tragadas hacia el ícono de buscar
  { const q = $('q'), sb = $('sbtn'); if (q && sb) { let prev = null;
    q.addEventListener('keydown', () => { if (rm()) return; prev = [...D.querySelectorAll('.vwin .trow, .sres .trow, .sres .card')].filter(vis).slice(0, 14).map(r => ({ r: r.cloneNode(true), rc: r.getBoundingClientRect(), key: r.textContent })); });
    q.addEventListener('input', () => { if (rm() || !prev) return; const was = prev; prev = null; setTimeout(() => { const now = new Set([...D.querySelectorAll('.vwin .trow, .sres .trow, .sres .card')].filter(vis).map(r => r.textContent)); const out = was.filter(p => !now.has(p.key)); if (!out.length) return;
      const ic = ctr(sb), h = hole(ic.x, ic.y, 12);
      Promise.all(out.slice(0, 8).map((p, i) => { const g = p.r; g.classList.add('mo-ghost'); g.style.cssText = `position:fixed;left:${p.rc.left}px;top:${p.rc.top}px;width:${p.rc.width}px;height:${p.rc.height}px;margin:0;pointer-events:none;z-index:45`; D.body.append(g); return wait(i * 70).then(() => swallow(g, ic.x, ic.y, { K: .6, spin: .05 })).then(() => g.remove()); })).then(() => h.close()); }, 40); }); } }

  // 45. Portadas cargando: mientras cargan, un agujero negro pequeño jala los cuadros hacia el centro; al llegar las portadas, los suelta
  { let live = null; tilt(() => live, () => { if (!live) return []; return [...D.querySelectorAll('.cv.wait, .cdcv.wait')].filter(vis).slice(0, 24); }, { max: 8, r: 90, smooth: .08 });
    const check = () => { const w = [...D.querySelectorAll('.cv.wait, .cdcv.wait')].filter(vis); if (w.length >= 3) { const xs = w.map(ctr); live = { x: xs.reduce((a, b) => a + b.x, 0) / xs.length, y: xs.reduce((a, b) => a + b.y, 0) / xs.length, m: 1 }; } else live = null; kick(); };
    let ct = 0; new MutationObserver(() => { clearTimeout(ct); ct = setTimeout(check, 60); }).observe(D.body, { subtree: true, attributes: true, attributeFilter: ['class'], childList: true }); }

  // 47. Cola vacía: un punto sigue una órbita de verdad alrededor de un agujero negro, más rápido cerca y más lento lejos
  { const rq = $('rq'); if (rq) { let orb = null;
    const mk = () => { const p = [...rq.querySelectorAll('p.sub')].find(x => /vac[ií]a|empty/i.test(x.textContent)); if (!p || rm()) { if (orb) { orb.remove(); orb = null; } return; } if (orb && orb.isConnected) return;
      orb = D.createElement('span'); orb.className = 'mo-orbit'; orb.innerHTML = '<i class="mo-hole-s"></i><i class="mo-sat"></i>'; p.before(orb); const d = orb.lastChild; let x = 18, y = 0, vx = 0, vy = .05; const GM = .045;
      sim(dt => { if (!orb || !orb.isConnected) return false; for (let i = 0; i < 2; i++) { const hh = dt / 2, r = Math.hypot(x, y) || 1, a = GM / (r * r); vx -= x / r * a * hh; vy -= y / r * a * hh; const dr = Math.pow(.9996, hh); vx *= dr; vy *= dr; x += vx * hh; y += vy * hh; } const r = Math.hypot(x, y); if (r < 4) { x = 18; y = 0; vx = 0; vy = Math.sqrt(GM / 18); } d.style.transform = `translate(${x.toFixed(1)}px,${(y * .55).toFixed(1)}px)`; d.style.opacity = clamp((r - 4) / 5, 0, 1); }); };
    new MutationObserver(mk).observe(rq, { childList: true }); mk(); } }

  // 46. Leyendo tu biblioteca: cada canción leída es un punto que cae en espiral al agujero negro del aviso de lectura
  { const chip = $('scanChip'); if (chip) { let on = false;
    const spawn = () => { if (!on || rm() || chip.classList.contains('hide')) return; const c = ctr(chip); if (!c.w) return; const e = D.createElement('i'); e.className = 'mo-dot'; D.body.append(e); const a = Math.random() * 6.28, r0 = 46; let x = Math.cos(a) * r0, y = Math.sin(a) * r0 * .5, vx = -Math.sin(a) * .05, vy = Math.cos(a) * .025; const hx = c.x - c.w / 2 + 14, hy = c.y;
      sim(dt => { const d = Math.hypot(x, y * 2) || 1, ac = .5 / (d * d + 40) * dt * 6; vx -= x / d * ac; vy -= y / d * ac; vx *= .995; vy *= .995; x += vx * dt; y += vy * dt; e.style.transform = `translate(${hx + x - 1.5}px,${hy + y - 1.5}px)`; e.style.opacity = clamp(d / 14, 0, 1); if (d < 5) { e.remove(); return false; } }); };
    let iv = 0; new MutationObserver(() => { on = !chip.classList.contains('hide') && /Leyendo|Reading|leídas|canciones/i.test(chip.textContent); clearInterval(iv); if (on) iv = setInterval(spawn, 140); }).observe(chip, { attributes: true, childList: true, subtree: true, characterData: true }); } }

  // 48. Error calmado: un agujero negro pequeño jala el campo hacia el error y lo suelta; el campo oscila como un resorte hasta quedarse quieto
  { const shake = f => { if (rm() || !f) return; const r = f.getBoundingClientRect(), h = hole(r.right + 10, r.top + r.height / 2, 10); let x = 0, v = 0, closed = false;
      sim((dt, t) => { const F = t < 110 ? .0045 : 0, a = F - .0016 * x - .028 * v; v += a * dt; x += v * dt; f.style.translate = `${x.toFixed(2)}px 0`; if (t > 110 && !closed) { closed = true; h.close(); } if (t > 700 && Math.abs(x) < .2 && Math.abs(v) < .01) return false; }).then(() => { f.style.translate = ''; }); };
    const tw = window.toast; if (typeof tw === 'function') window.toast = function (msg) { const r = tw.apply(this, arguments); try { if (/Escribe la ruta|no es válid|no pude conectar|revisa la dirección|contraseña/i.test(String(msg))) { const a = D.activeElement; if (a && /INPUT/.test(a.tagName)) shake(a); } } catch (e) {} return r; }; }

  /* ================= el vinilo y el tocadiscos ================= */

  // 24. Portada que viaja: al abrir un álbum desde su portada, la portada es atraída a su lugar, acelera al acercarse y se pega con un golpecito
  let openFrom = null; D.addEventListener('click', e => { const c = e.target.closest && e.target.closest('.card, .tile, .vcard'); if (!c) return; const cv = c.querySelector('.cv, .sleeve'); if (cv) openFrom = { ...ctr(cv), t: performance.now() }; }, true);
  const travel = a => { if (!openFrom || performance.now() - openFrom.t > 1200 || rm()) { openFrom = null; return; } const f = openFrom; openFrom = null; const cv = a.querySelector('.cv'); if (!cv) return; const b = ctr(cv), dx = f.x - b.x, dy = f.y - b.y, d0 = Math.hypot(dx, dy) || 1, sc = f.w / (b.w || 1);
    attract(cv, dx, dy, { G: .4, frame: (x, y) => { cv.style.scale = (1 - (1 - sc) * Math.hypot(x, y) / d0).toFixed(3); } }).then(() => { cv.style.scale = ''; cv.style.translate = ''; }); };

  // 9 y 10. El vinilo del álbum rueda al asomarse (gira lo que avanza, la portada se inclina hacia él) y al salir entero la funda retrocede por el empuje
  const rollTo = (art, goalPct) => { const d = art.querySelector('.vinyl'), cv = art.querySelector('.cv'); if (!d) return; const W = d.offsetWidth || 204, X1 = W * goalPct / 100;
    const cur = parseFloat(d.style.translate) || (art._vx != null ? art._vx : 0); let x = cur, v = 0; const dir = Math.sign(X1 - x) || 1; d.style.transition = 'none'; const o = d._spin;
    const out = goalPct >= 60;
    sim(dt => { v += (dir > 0 ? (.3 / (Math.abs(X1 - x) + 28)) : .0016) * dt; const nx = x + dir * v * dt; const done = dir > 0 ? nx >= X1 : nx <= X1; const step = (done ? X1 : nx) - x; x = done ? X1 : nx;
      d.style.translate = `${x.toFixed(1)}px 0`; const rot = step / (W / 2) * 57.3; if (o) { o.a = (o.a + rot) % 360; d.style.rotate = o.a.toFixed(2) + 'deg'; } else d.style.rotate = ((parseFloat(d.style.rotate) || 0) + rot).toFixed(2) + 'deg';
      if (cv) { if (out) cv.style.translate = `${(-x * .22).toFixed(1)}px 0`; else { const k = clamp(x / Math.max(1, W * .28), 0, 1); cv.style.translate = `${(k * 4).toFixed(2)}px 0`; } }
      if (done) return false; }).then(() => { art._vx = x; d.style.transition = ''; d.style.translate = ''; if (cv) { if (out) squash(cv, .03, false); cv.style.translate = ''; } }); };
  new MutationObserver(ms => { if (rm()) return; ms.forEach(m => {
    if (m.type === 'attributes' && m.target.classList && m.target.classList.contains('vart')) { const a = m.target, was = String(m.oldValue || ''); const nowOut = a.classList.contains('out'), wasOut = /\bout\b/.test(was); if (nowOut !== wasOut) rollTo(a, nowOut ? 60 : 28); }
    m.addedNodes && m.addedNodes.forEach(n => { if (n.nodeType === 1) { const a = n.classList && n.classList.contains('vart') ? n : n.querySelector && n.querySelector('.vart.peek'); if (a) requestAnimationFrame(() => { travel(a); const d = a.querySelector('.vinyl'); if (!d) return; d.style.transition = 'none'; d.style.translate = '0px 0'; a._vx = 0; requestAnimationFrame(() => rollTo(a, 28)); }); } });
  }); }).observe(D.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['class'], attributeOldValue: true });

  // 23. Entrar a una página: cada bloque cae desde arriba con gravedad real, uno tras otro, y se aplasta apenas al tocar su lugar
  { const pg = D.querySelector('.page'); if (pg) new MutationObserver(() => { if (!pg.classList.contains('enter') || rm()) return; const kids = [...pg.children].filter(k => !k.classList.contains('metalbg')).slice(0, 8);
    kids.forEach((el, i) => { el.style.opacity = 0; setTimeout(() => { el.style.opacity = ''; fall(el, 36, { rest: .12, g: .0024 }); }, i * 60); }); }).observe(pg, { attributes: true, attributeFilter: ['class'] }); }

  // 28. El cajón de lomos: cada lomo siente al puntero según la distancia al cuadrado; el más cercano sale más y los demás un poco menos
  { let y = null, box = null; const st = new Map(); let sraf = 0;
    const spines = () => box && box.isConnected ? [...box.querySelectorAll('.csp')].filter(vis).slice(0, 60) : [];
    const sloop = () => { sraf = 0; let any = false; spines().forEach(s2 => { const c = s2.getBoundingClientRect(), o = st.get(s2) || 0, dy = y == null ? 1e9 : c.top + c.height / 2 - y, t = 22 / (1 + (dy / 24) ** 2), n = o + (t - o) * .3; if (Math.abs(n) < .05 && t < .05) { if (o) s2.style.translate = ''; st.delete(s2); return; } st.set(s2, n); s2.style.translate = `${n.toFixed(2)}px 0`; any = true; }); st.forEach((v, s2) => { if (!s2.isConnected) st.delete(s2); }); if (any) sraf = requestAnimationFrame(sloop); };
    D.addEventListener('pointermove', e => { const c = e.target.closest && e.target.closest('.cstack'); if (c) { box = c; y = e.clientY; } else y = null; if (!sraf && box && !rm()) sraf = requestAnimationFrame(sloop); }, { passive: true });
    // 29. Sacar un disco del cajón: la portada es atraída del lomo a su lugar, más rápido al acercarse, y las canciones caen una tras otra
    let from = null; D.addEventListener('click', e => { const sp = e.target.closest && e.target.closest('.csp'); if (sp) from = { ...ctr(sp), t: performance.now() }; }, true);
    new MutationObserver(ms => { if (rm() || !from || performance.now() - from.t > 1500) return; ms.forEach(m => m.addedNodes.forEach(n => { if (n.nodeType !== 1 || !n.classList.contains('cdet')) return; const f = from; from = null;
      const cv = n.querySelector('.cdcv'); if (cv) { const b = ctr(cv), dx = f.x - b.x, dy = f.y - b.y, d0 = Math.hypot(dx, dy) || 1; attract(cv, dx, dy, { G: .42, frame: (x, y2) => { const k = Math.hypot(x, y2) / d0; cv.style.scale = (1 - k * .5).toFixed(3); } }).then(() => { cv.style.scale = ''; cv.style.translate = ''; }); }
      [...n.querySelectorAll('.cdsongs li, .cdlado')].slice(0, 14).forEach((e2, j) => { e2.style.opacity = 0; setTimeout(() => { e2.style.opacity = ''; fall(e2, 20, { rest: .1 }); }, 120 + j * 70); }); })); })
      .observe(D.body, { subtree: true, childList: true }); }

  // 12. Brazo del tocadiscos y 13. rascar el disco: se reconocen por sus piezas en Sonando; ver abajo en lo que ya tiene Sonando
  // (el brazo ya se mueve con peso; sin paso de más: se pega donde queda)

  // cuando cambia Reducir movimiento, todo lo que estaba corriendo queda en su lugar
  new MutationObserver(() => { if (rm()) { groups.forEach(g => g.st.forEach((o, it) => { if (it.isConnected) it.style[g.prop] = ''; })); lenses.forEach(L => L.on.forEach(r => { r.style.scale = ''; r.style.translate = ''; })); } }).observe(de, { attributes: true, attributeFilter: ['class'] });

  window.MOTION = { tilt, kick, fall, attract, swallow, squash, lensRows, lensKick };
})();
