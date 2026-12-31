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
  const up = () => { clearTimeout(hold); hold = 0; down = null; mini.classList.remove('pinch'); };
  mini.addEventListener('pointerup', up); mini.addEventListener('pointercancel', up);
  mini.addEventListener('contextmenu', e => { e.preventDefault(); menuOpen(true); });
  addEventListener('keydown', e => { if (e.key === 'Escape') menuOpen(false); });
  addEventListener('blur', () => menuOpen(false));
  $('mOpen').onclick = () => { menuOpen(false); T.core.invoke('show_main'); };
  $('mClose').onclick = () => T.core.invoke('toggle_mini');

  // ---------- letra: si la canción trae letra con tiempos, el mini crece un poco hacia arriba y la letra corre con la canción ----------
  const LH = 104, LYRH = 172; let lyr = null, lkey = null, li = -2, lyrOn = false, clock = { pos: 0, at: 0, playing: false };
  const tall = () => document.documentElement.classList.contains('tall');
  async function grow(on) {
    if (on === lyrOn || tall()) return; lyrOn = on;
    const d = LYRH - LH;
    if (on) {
      mini.style.transition = 'none'; mini.style.top = (d + 6) + 'px';
      try { await T.core.invoke('mini_height', { h: LYRH }); } catch (e) { mini.style.top = ''; lyrOn = false; return; }
      requestAnimationFrame(() => requestAnimationFrame(() => { mini.style.transition = ''; mini.classList.add('lyr-on'); mini.style.top = ''; }));
    } else {
      mini.classList.remove('lyr-on'); mini.style.top = (d + 6) + 'px';
      setTimeout(async () => { mini.style.transition = 'none'; try { await T.core.invoke('mini_height', { h: LH }); } catch (e) {} requestAnimationFrame(() => { mini.style.top = ''; requestAnimationFrame(() => mini.style.transition = ''); }); }, 460);
    }
  }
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
    if (s.cover !== last.cover || s.disc !== last.disc) { const u = s.cover ? `url("${s.cover}")` : 'none'; $('art').style.backgroundImage = s.disc ? `url("${s.disc}")` : u; $('behind').style.backgroundImage = u; }
    if (!!s.playing !== !!last.playing && s.playing && !spin) spin = requestAnimationFrame(turn);
    if (s.color) mini.style.setProperty('--c', s.color);
    mini.classList.toggle('playing', !!s.playing); $('ppi').setAttribute('d', s.playing ? 'M7 5h3.5v14H7zM13.5 5H17v14h-3.5z' : 'M8 5v14l11-7z');
    $('bar').style.width = (s.dur ? Math.min(100, s.pos / s.dur * 100) : 0) + '%';
    clock = { pos: s.pos || 0, at: performance.now(), playing: !!s.playing };
    if ('lkey' in s && s.lkey !== lkey) { lkey = s.lkey; lyr = s.lyr && s.lyr.length ? s.lyr : null; li = -2; $('lyr').replaceChildren(); grow(!!lyr); }
    last = s;
  });
  // el vinilo gira mientras suena, como en la barra de abajo (en la vista alta, la portada llena la ventana y queda quieta)
  function turn(now) { const dt = Math.min(.1, (now - (lt || now)) / 1000); lt = now; spin = 0;
    if (!last.playing || document.documentElement.classList.contains('tall')) { lt = 0; return; }
    rot = (rot + dt * 60) % 360; $('art').style.rotate = rot.toFixed(2) + 'deg'; spin = requestAnimationFrame(turn); }
  const fit = () => { const tall = innerHeight > 180; document.documentElement.classList.toggle('tall', tall); if (tall) $('art').style.rotate = '0deg'; else if (last.playing && !spin) spin = requestAnimationFrame(turn); }; addEventListener('resize', fit); fit();
  emit('hello');
})();
