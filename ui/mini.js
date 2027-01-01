/* Groma mini: recibe lo que suena desde la ventana grande y le manda los botones */
(() => {
  const T = window.__TAURI__, $ = id => document.getElementById(id), mini = $('mini');
  if (!T) return;
  const emit = (act, v) => T.event.emit('groma-mini-cmd', { act, v });
  $('prev').onclick = () => emit('prev'); $('next').onclick = () => emit('next'); $('pp').onclick = () => emit('toggle');
  mini.addEventListener('dblclick', e => { if (!e.target.closest('button')) T.core.invoke('show_main'); });

  // ---------- mantener presionado: la cápsula se pellizca y muestra Abrir Groma y Cerrar el mini ----------
  // moverla sigue igual: si arrastras, la ventana se mueve y no sale el menú
  const W = T.window && T.window.getCurrentWindow ? T.window.getCurrentWindow() : null;
  let hold = 0, down = null;
  const menuOpen = on => { mini.classList.toggle('menu-on', on); $('menu').setAttribute('aria-hidden', String(!on)); };
  mini.addEventListener('pointerdown', e => {
    if (e.button !== 0 || e.target.closest('button')) return;
    if (mini.classList.contains('menu-on')) { menuOpen(false); return; }
    down = { x: e.clientX, y: e.clientY }; mini.classList.add('pinch');
    hold = setTimeout(() => { hold = 0; down = null; mini.classList.remove('pinch'); menuOpen(true); }, 520);
  });
  mini.addEventListener('pointermove', e => {
    if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) < 4) return;
    clearTimeout(hold); hold = 0; down = null; mini.classList.remove('pinch'); if (W) W.startDragging().catch(() => {});
  });
  // un toque sin arrastrar: en modo vinilo pausa o sigue; en modo compacto, tocar el nombre hace lo mismo
  const up = e => { const tap = !!down && hold; clearTimeout(hold); hold = 0; down = null; mini.classList.remove('pinch');
    if (tap && e && e.type === 'pointerup' && (MODE === 'vinilo' || (MODE === 'compacto' && e.target.closest('.meta')))) emit('toggle'); };
  mini.addEventListener('pointerup', up); mini.addEventListener('pointercancel', up);
  mini.addEventListener('contextmenu', e => { e.preventDefault(); menuOpen(true); });
  addEventListener('keydown', e => { if (e.key === 'Escape') menuOpen(false); });
  addEventListener('blur', () => menuOpen(false));
  $('mOpen').onclick = () => { menuOpen(false); T.core.invoke('show_main'); };
  document.querySelectorAll('[data-mode]').forEach(b => b.onclick = () => { menuOpen(false); setMode(b.dataset.mode); });
  $('mClose').onclick = () => T.core.invoke('toggle_mini');

  // ---------- modos: normal, compacto (nombre, avance, volumen y letra) y vinilo (solo el disco) ----------
  const SIZES = { normal: { lh: 104, ly: 172 }, compacto: { lh: 60, ly: 128 }, vinilo: { lh: 112, ly: 112 } };
  let MODE = localStorage.getItem('groma-mini-mode') || 'normal'; if (!SIZES[MODE]) MODE = 'normal';
  const markMode = () => { ['normal', 'compacto', 'vinilo'].forEach(m => document.documentElement.classList.toggle('m-' + m, m === MODE)); document.querySelectorAll('[data-mode]').forEach(b => b.setAttribute('aria-current', String(b.dataset.mode === MODE))); };
  markMode();
  // el modo también se elige en Ajustes de Groma: si cambia allá, el mini lo toma al instante
  addEventListener('storage', e => { if (e.key === 'groma-mini-mode' && e.newValue && e.newValue !== MODE && SIZES[e.newValue]) { const m = e.newValue; MODE = ''; setMode(m); } });
  async function setMode(m) {
    if (m === MODE) return; mini.classList.add('swap'); lyrOn = false; mini.classList.remove('lyr-on', 'vol-on');
    await new Promise(r => setTimeout(r, 180)); MODE = m; localStorage.setItem('groma-mini-mode', m); markMode();
    try { await T.core.invoke('mini_mode', { mode: m }); } catch (e) {}
    requestAnimationFrame(() => { mini.classList.remove('swap'); fit(); showLyr(); });
  }
  // ---------- letra: la viñeta de arriba la abre o la cierra; arrastrarla cambia el alto del mini ----------
  let lyr = null, lkey = null, li = -2, lyrOn = false, clock = { pos: 0, at: 0, playing: false };
  const lyrPref = () => localStorage.getItem('groma-mini-lyr') !== 'off';
  const tall = () => document.documentElement.classList.contains('tall');
  const showLyr = () => { const has = !!lyr && MODE !== 'vinilo'; mini.classList.toggle('has-lyr', has); $('lyrBtn').setAttribute('aria-pressed', String(has && lyrPref())); grow(has && lyrPref()); };
  async function grow(on) {
    const S0 = SIZES[MODE]; if (on === lyrOn || tall()) return; lyrOn = on;
    const d = S0.ly - S0.lh;
    if (on) {
      mini.style.transition = 'none'; mini.style.top = (d + 6) + 'px';
      try { await T.core.invoke('mini_height', { h: S0.ly }); } catch (e) { mini.style.top = ''; lyrOn = false; return; }
      requestAnimationFrame(() => requestAnimationFrame(() => { mini.style.transition = ''; mini.classList.add('lyr-on'); mini.style.top = ''; }));
    } else {
      mini.classList.remove('lyr-on'); mini.style.top = (d + 6) + 'px';
      setTimeout(async () => { mini.style.transition = 'none'; try { await T.core.invoke('mini_height', { h: S0.lh }); } catch (e) {} requestAnimationFrame(() => { mini.style.top = ''; requestAnimationFrame(() => mini.style.transition = ''); }); }, 460);
    }
  }
  const setLyr = on => { localStorage.setItem('groma-mini-lyr', on ? 'on' : 'off'); showLyr(); };
  $('lyrBtn').onclick = () => setLyr(!lyrPref());
  // la viñeta: tocarla abre o cierra; jalarla agranda o encoge el mini en vivo y, al soltar, se queda en el tamaño más cercano
  (() => { const g = $('grip'); let st = null, raf = 0, want = 0;
    const apply = () => { raf = 0; T.core.invoke('mini_height', { h: want }).catch(() => {}); };
    g.addEventListener('pointerdown', e => { e.stopPropagation(); if (e.button !== 0) return; const S0 = SIZES[MODE]; st = { y: e.screenY, h: lyrOn ? S0.ly : S0.lh, moved: false }; g.setPointerCapture(e.pointerId); mini.classList.add('sizing'); });
    g.addEventListener('pointermove', e => { if (!st) return; const S0 = SIZES[MODE], dy = e.screenY - st.y; if (Math.abs(dy) > 3) st.moved = true; if (!st.moved) return;
      want = Math.round(Math.min(S0.ly, Math.max(S0.lh, st.h - dy))); mini.classList.toggle('lyr-on', want > (S0.lh + S0.ly) / 2); if (!raf) raf = requestAnimationFrame(apply); });
    const end = () => { if (!st) return; const S0 = SIZES[MODE], moved = st.moved; st = null; mini.classList.remove('sizing');
      if (!moved) { setLyr(!lyrOn); return; }
      const open = want > (S0.lh + S0.ly) / 2; lyrOn = open; localStorage.setItem('groma-mini-lyr', open ? 'on' : 'off'); mini.classList.toggle('lyr-on', open);
      T.core.invoke('mini_height', { h: open ? S0.ly : S0.lh }).catch(() => {}); $('lyrBtn').setAttribute('aria-pressed', String(open)); };
    g.addEventListener('pointerup', end); g.addEventListener('pointercancel', end); })();
  // ---------- volumen en modo compacto: el botón abre un deslizador en lugar del nombre y se guarda solo ----------
  (() => { let t = 0, st = false; const v = $('vol');
    const close = () => mini.classList.remove('vol-on'), keep = () => { clearTimeout(t); t = setTimeout(close, 2600); };
    $('volBtn').onclick = () => { mini.classList.toggle('vol-on'); keep(); };
    const at = e => { const r = v.getBoundingClientRect(); const x = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)); $('volFill').style.width = (x * 100) + '%'; v.setAttribute('aria-valuenow', Math.round(x * 100)); emit('vol', x); keep(); };
    v.addEventListener('pointerdown', e => { e.stopPropagation(); st = true; v.setPointerCapture(e.pointerId); at(e); });
    v.addEventListener('pointermove', e => { if (st) at(e); }); v.addEventListener('pointerup', () => st = false);
    v.addEventListener('keydown', e => { const n = +(v.getAttribute('aria-valuenow') || 80) / 100; if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { const x = Math.min(1, Math.max(0, n + (e.key === 'ArrowRight' ? .05 : -.05))); $('volFill').style.width = x * 100 + '%'; v.setAttribute('aria-valuenow', Math.round(x * 100)); emit('vol', x); keep(); } });
  })();
  function lyrLine(txt, cls) { const p = document.createElement('p'); p.className = 'l ' + cls; p.textContent = txt && txt.trim() ? txt : '...'; return p; }
  function lyrTick() {
    if (!lyr) return;
    const c = clock.pos + (clock.playing ? (performance.now() - clock.at) / 1000 : 0);
    let i = -1; for (let k = 0; k < lyr.length; k++) { if (lyr[k].t <= c + .15) i = k; else break; }
    if (i === li) return; li = i;
    const box = $('lyr'); box.querySelectorAll('.l').forEach(o => { o.classList.add('out'); setTimeout(() => o.remove(), 420); });
    const cur = lyrLine(i >= 0 ? lyr[i].s : '', 'cur in'), nx = lyr[i + 1] ? lyrLine(lyr[i + 1].s, 'nx in') : null;
    box.append(cur); if (nx) box.append(nx);
    requestAnimationFrame(() => requestAnimationFrame(() => { cur.classList.remove('in'); nx && nx.classList.remove('in'); }));
  }
  setInterval(lyrTick, 200);
  const marq = el => { const txt = el.textContent; el.classList.remove('marq'); el.replaceChildren(txt); if (el.scrollWidth <= el.clientWidth + 1) return; const s = document.createElement('span'); s.className = 'mq'; s.textContent = txt; el.replaceChildren(s); el.classList.add('marq'); const d = s.scrollWidth - el.clientWidth + 18; el.style.setProperty('--d', d + 'px'); el.style.setProperty('--t', Math.max(6, d / 28 + 4) + 's'); };
  let last = {}, rot = 0, spin = 0, lt = 0;
  T.event.listen('groma-mini-state', ({ payload: s }) => {
    if (s.title !== last.title) { $('t').textContent = s.title || 'Nada sonando'; $('a').textContent = s.artist || ''; requestAnimationFrame(() => { marq($('t')); marq($('a')); }); }
    // el disco real del álbum, si Groma encontró su foto; si no, la portada
    if (s.cover !== last.cover || s.disc !== last.disc) { const u = s.cover ? `url("${s.cover}")` : 'none', art = $('art');
      // siempre el vinilo del álbum: la foto del disco si Groma la encontró; si no, un vinilo con la portada como etiqueta
      let lab = art.querySelector('.lab'); if (!lab) { lab = document.createElement('i'); lab.className = 'lab'; art.append(lab); }
      art.classList.toggle('vin', !s.disc); art.style.backgroundImage = s.disc ? `url("${s.disc}")` : ''; lab.style.backgroundImage = s.disc ? 'none' : u; $('behind').style.backgroundImage = u; }
    if (!!s.playing !== !!last.playing && s.playing && !spin) spin = requestAnimationFrame(turn);
    if (s.color) mini.style.setProperty('--c', s.color);
    // el anillo del vinilo toma los colores de la portada que suena
    if (s.pal && s.pal.length && String(s.pal) !== String(last.pal)) { const c = s.pal; ['--r0', '--r1', '--r2', '--r3'].forEach((k, i) => mini.style.setProperty(k, c[i % c.length])); }
    mini.classList.toggle('playing', !!s.playing); $('ppi').setAttribute('d', s.playing ? 'M7 5h3.5v14H7zM13.5 5H17v14h-3.5z' : 'M8 5v14l11-7z');
    { const pc = (s.dur ? Math.min(100, s.pos / s.dur * 100) : 0); $('bar').style.width = pc + '%'; $('bar').parentNode.style.setProperty('--p', pc + '%'); }
    mini.style.setProperty('--p', (s.dur ? Math.min(100, s.pos / s.dur * 100) : 0).toFixed(1) + '%');
    clock = { pos: s.pos || 0, at: performance.now(), playing: !!s.playing };
    if ('lkey' in s && s.lkey !== lkey) { lkey = s.lkey; lyr = s.lyr && s.lyr.length ? s.lyr : null; li = -2; $('lyr').replaceChildren(); showLyr(); }
    if (typeof s.vol === 'number' && !mini.classList.contains('vol-on')) { $('volFill').style.width = (s.vol * 100) + '%'; $('vol').setAttribute('aria-valuenow', Math.round(s.vol * 100)); }
    last = s;
  });
  // el vinilo gira mientras suena, como en la barra de abajo (en la vista alta, la portada llena la ventana y queda quieta)
  function turn(now) { const dt = Math.min(.1, (now - (lt || now)) / 1000); lt = now; spin = 0;
    if (!last.playing || (document.documentElement.classList.contains('tall') && MODE !== 'vinilo')) { lt = 0; return; }
    rot = (rot + dt * 60) % 360; $('art').style.rotate = rot.toFixed(2) + 'deg'; spin = requestAnimationFrame(turn); }
  const fit = () => { const tall = innerHeight > 180 && MODE !== 'vinilo'; document.documentElement.classList.toggle('tall', tall); if (tall) $('art').style.rotate = '0deg'; else if (last.playing && !spin) spin = requestAnimationFrame(turn); }; addEventListener('resize', fit); fit();
  // ---------- cristal Glass Pocket: la portada de atrás se ve a través de una lupa, como en la cápsula de Groma ----------
  (() => { const NS = 'http://www.w3.org/2000/svg', svg = document.createElementNS(NS, 'svg'); svg.setAttribute('width', 0); svg.setAttribute('height', 0); svg.style.position = 'absolute'; document.body.append(svg);
    let key = '';
    const build = () => { const r = mini.getBoundingClientRect(), w = Math.max(40, Math.round(r.width)), h = Math.max(40, Math.round(r.height)), k = w + 'x' + h; if (k === key) return; key = k;
      const S = Math.min(2, devicePixelRatio || 1), W = Math.round(w * S), H = Math.round(h * S), c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'), im = g.createImageData(W, H), d = im.data;
      const bx = w / 2, by = h / 2, R = Math.min(bx, by), z = 1.25; let mx = 1; const off = new Float32Array(W * H * 2);
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const rx = (x + .5) / S - bx, ry = (y + .5) / S - by, qx = Math.max(Math.abs(rx) - (bx - R), 0), qy = Math.max(Math.abs(ry) - (by - R), 0), e = Math.min(1, Math.hypot(qx, qy) / R), b = 1 + .22 * e * e * e, k2 = (y * W + x) * 2;
        off[k2] = rx / z / b - rx; off[k2 + 1] = ry / z / b - ry; mx = Math.max(mx, Math.abs(off[k2]), Math.abs(off[k2 + 1])); }
      for (let k = 0; k < W * H; k++) { d[k * 4] = 128 + Math.round(off[k * 2] / mx * 127); d[k * 4 + 1] = 128 + Math.round(off[k * 2 + 1] / mx * 127); d[k * 4 + 2] = 128; d[k * 4 + 3] = 255; }
      g.putImageData(im, 0, 0);
      svg.innerHTML = `<filter id="ml" x="0" y="0" width="${w}" height="${h}" filterUnits="userSpaceOnUse" primitiveUnits="userSpaceOnUse" color-interpolation-filters="sRGB"><feImage href="${c.toDataURL()}" x="0" y="0" width="${w}" height="${h}" result="m" preserveAspectRatio="none"/><feDisplacementMap in="SourceGraphic" in2="m" scale="${(mx * 255 / 127).toFixed(1)}" xChannelSelector="R" yChannelSelector="G" result="d"/><feGaussianBlur in="d" stdDeviation=".5"/></filter>`; };
    new ResizeObserver(build).observe(mini); build(); })();
  // ---------- posición: abajo a la derecha la primera vez; después, donde lo dejes. Cambiar de modo no lo mueve de esquina ----------
  (() => { try { const p = JSON.parse(localStorage.getItem('groma-mini-pos') || 'null'); if (p && isFinite(p.x) && isFinite(p.y)) T.core.invoke('mini_move', { x: p.x, y: p.y }).catch(() => {}); } catch (e) {}
    if (W && W.onMoved) { let t = 0; W.onMoved(({ payload: q }) => { clearTimeout(t); t = setTimeout(() => localStorage.setItem('groma-mini-pos', JSON.stringify({ x: q.x, y: q.y })), 250); }); }
    T.core.invoke('mini_mode', { mode: MODE }).catch(() => {}); })();
  emit('hello');
})();
