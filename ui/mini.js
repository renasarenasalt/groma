/* Groma mini: recibe lo que suena desde la ventana grande y le manda los botones */
(() => {
  const T = window.__TAURI__, $ = id => document.getElementById(id), mini = $('mini');
  if (!T) return;
  const emit = (act, v) => T.event.emit('groma-mini-cmd', { act, v });
  $('prev').onclick = () => emit('prev'); $('next').onclick = () => emit('next'); $('pp').onclick = () => emit('toggle');
  $('x').onclick = () => T.core.invoke('toggle_mini');
  mini.addEventListener('dblclick', e => { if (!e.target.closest('button')) T.core.invoke('show_main'); });
  // grano fino, como en la cápsula grande
  const c = document.createElement('canvas'); c.width = c.height = 96; const g = c.getContext('2d'), im = g.createImageData(96, 96); for (let k = 0; k < im.data.length; k += 4) { const v = Math.random() * 255; im.data[k] = im.data[k + 1] = im.data[k + 2] = v; im.data[k + 3] = 255; } g.putImageData(im, 0, 0);
  document.querySelector('.grain').style.background = `url(${c.toDataURL()})`;
  const marq = el => { const txt = el.textContent; el.classList.remove('marq'); el.replaceChildren(txt); if (el.scrollWidth <= el.clientWidth + 1) return; const s = document.createElement('span'); s.className = 'mq'; s.textContent = txt; el.replaceChildren(s); el.classList.add('marq'); const d = s.scrollWidth - el.clientWidth + 18; el.style.setProperty('--d', d + 'px'); el.style.setProperty('--t', Math.max(6, d / 28 + 4) + 's'); };
  let last = {}, rot = 0, spin = 0, lt = 0;
  T.event.listen('groma-mini-state', ({ payload: s }) => {
    if (s.title !== last.title) { $('t').textContent = s.title || 'Nada sonando'; $('a').textContent = s.artist || ''; requestAnimationFrame(() => { marq($('t')); marq($('a')); }); }
    if (s.cover !== last.cover) { const u = s.cover ? `url("${s.cover}")` : 'none'; $('art').style.backgroundImage = u; $('behind').style.backgroundImage = u; }
    if (s.color) mini.style.setProperty('--c', s.color);
    mini.classList.toggle('playing', !!s.playing); $('ppi').setAttribute('d', s.playing ? 'M7 5h3.5v14H7zM13.5 5H17v14h-3.5z' : 'M8 5v14l11-7z');
    $('bar').style.width = (s.dur ? Math.min(100, s.pos / s.dur * 100) : 0) + '%';
    last = s;
  });
  // el disco gira mientras suena y frena con peso al pausar, igual que en Groma
  const loop = now => { const dt = Math.min(.25, (now - (lt || now)) / 1000); lt = now; const goal = last.playing ? 39 : 0; spin = goal > spin ? spin + (goal - spin) * Math.min(1, dt * 2.2) : Math.max(goal, spin - 30 * dt); rot = (rot + spin * dt) % 360; if (!document.documentElement.classList.contains('tall')) $('art').style.rotate = rot.toFixed(1) + 'deg'; else $('art').style.rotate = '0deg'; requestAnimationFrame(loop); };
  requestAnimationFrame(loop);
  const fit = () => document.documentElement.classList.toggle('tall', innerHeight > 180); addEventListener('resize', fit); fit();
  emit('hello');
})();
