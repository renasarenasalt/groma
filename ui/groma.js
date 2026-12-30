/* Groma: la app de música. Todo sale de tu biblioteca; no hay datos de ejemplo. */
'use strict';
const $ = id => document.getElementById(id);
const appEl = $('app'), scroller = $('scroller'), page = $('page');
const TAURI = window.__TAURI__;
const HAS = !!(TAURI && TAURI.core);
const invoke = HAS ? TAURI.core.invoke : async () => { throw new Error('sin app'); };
const load = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } };
const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const hash = s => { let h = 2166136261; s = String(s); for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const fmt = s => (s > 0 && isFinite(s)) ? (s >= 3600 ? `${Math.floor(s / 3600)}:${String(Math.floor(s % 3600 / 60)).padStart(2, '0')}` : `${Math.floor(s / 60)}`) + `:${String(Math.floor(s % 60)).padStart(2, '0')}` : '0:00';
const fmtLong = s => { const m = Math.round(s / 60); return m >= 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${m} min`; };
const num = n => n.toLocaleString('es');
const plural = (n, a, b) => `${num(n)} ${n === 1 ? a : b}`;
const cmp = (a, b) => a.localeCompare(b, 'es', { sensitivity: 'base', numeric: true });

// crea un elemento: h('div', { class: 'x', onclick }, 'texto', otroElemento)
function h(tag, attrs, ...kids) {
  const e = document.createElement(tag);
  if (attrs) for (const k in attrs) {
    const v = attrs[k]; if (v == null || v === false) continue;
    if (k === 'class') e.className = v; else if (k === 'html') e.innerHTML = v; else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'style' && typeof v === 'object') Object.assign(e.style, v); else e.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids.flat()) if (c != null && c !== false) e.append(c.nodeType ? c : String(c));
  return e;
}
const ICON = {
  gear: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><circle cx="12" cy="12" r="3"/><path d="M12 3.5v2.2M12 18.3v2.2M3.5 12h2.2M18.3 12h2.2M6 6l1.6 1.6M16.4 16.4 18 18M6 18l1.6-1.6M16.4 7.6 18 6"/></svg>',
  refresh: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M19 12a7 7 0 1 1-2.1-5M19 4v4h-4"/></svg>',
  info: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><circle cx="12" cy="12" r="8.5"/><path d="M12 11v5.5M12 7.6v.2"/></svg>',
  play: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>',
  pause: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z"/></svg>',
  shuffle: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M4 7h3c5 0 5 10 10 10h3M17 4l3 3-3 3M4 17h3c1.5 0 2.5-.9 3.3-2M17 14l3 3-3 3M13.7 9c.8-1.1 1.8-2 3.3-2h3"/></svg>',
  groma: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M7 6.5h10a4.5 4.5 0 0 1 0 9c-1.7 0-2.9 3-5 3s-3.3-3-5-3a4.5 4.5 0 0 1 0-9z"/><circle cx="12" cy="12.6" r="2.6" fill="currentColor" stroke="none"/></svg>',
  star: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 4l2.4 5 5.6.6-4.2 3.8 1.2 5.6L12 16.2 7 19l1.2-5.6L4 9.6l5.6-.6z"/></svg>',
  starOn: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 4l2.4 5 5.6.6-4.2 3.8 1.2 5.6L12 16.2 7 19l1.2-5.6L4 9.6l5.6-.6z"/></svg>',
  more: '<svg viewBox="0 0 24 24" fill="currentColor"><circle cx="5" cy="12" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="19" cy="12" r="1.8"/></svg>',
  grid: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="4" y="4" width="7" height="7" rx="2"/><rect x="13" y="4" width="7" height="7" rx="2"/><rect x="4" y="13" width="7" height="7" rx="2"/><rect x="13" y="13" width="7" height="7" rx="2"/></svg>',
  list: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M9 6h11M9 12h11M9 18h11"/><circle cx="4.5" cy="6" r="1"/><circle cx="4.5" cy="12" r="1"/><circle cx="4.5" cy="18" r="1"/></svg>',
  folder: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M3.5 7.5a2 2 0 0 1 2-2h4l2 2h7a2 2 0 0 1 2 2v7.5a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2z"/></svg>',
  chev: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 6l6 6-6 6"/></svg>',
  x: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  next: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M5 12h11M12 7l5 5-5 5"/><path d="M20 5v14"/></svg>',
  queue: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M4 6h11M4 11h11M4 16h7M17 13v6M14 16h6"/></svg>',
  plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 5v14M5 12h14"/></svg>',
  disc: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="2.2"/></svg>',
  user: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="8.5" r="3.5"/><path d="M5 20c1.2-3.6 4-5.5 7-5.5s5.8 1.9 7 5.5"/></svg>',
  trash: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M5 7h14M10 7V5h4v2M7 7l1 12h8l1-12"/></svg>',
  edit: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M4 20h4L19 9l-4-4L4 16z"/></svg>',
  rep1: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M17 3l3 3-3 3M4 11V9a3 3 0 0 1 3-3h13M7 21l-3-3 3-3M20 13v2a3 3 0 0 1-3 3H4"/><path d="M11.5 10.5l1-.5v4.5" stroke-width="1.6"/></svg>',
  rep: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M17 3l3 3-3 3M4 11V9a3 3 0 0 1 3-3h13M7 21l-3-3 3-3M20 13v2a3 3 0 0 1-3 3H4"/></svg>'
};
const ic = name => { const t = document.createElement('template'); t.innerHTML = ICON[name]; return t.content.firstChild; };

/* ---------- ajustes que se guardan ---------- */
const S = Object.assign({
  xfade: false, fade: 6, vol: 0.8, muted: false, right: true, reduce: matchMedia('(prefers-reduced-motion: reduce)').matches, glow: true, spin: true,
  view: { artists: 'grid', albums: 'grid', genres: 'grid' }, sort: { songs: ['artist', 1], artists: 'name', albums: 'artist', genres: 'count' }, tree: {}
}, load('groma-app', {}));
let saveT = 0; const saveS = () => { clearTimeout(saveT); saveT = setTimeout(() => save('groma-app', S), 200); };
let SRC = load('groma-src', null); const saveSrc = () => save('groma-src', SRC);
const A = { dirty: false }; // la bienvenida lo toca al terminar
let PC = load('groma-plays', {});             // veces escuchada, por ruta
let HIST = load('groma-hist', []);            // [ruta, cuándo] de lo último escuchado
let PL = load('groma-pls', []);               // tus playlists: { id, name, paths }
const savePC = () => { save('groma-plays', PC); save('groma-hist', HIST.slice(0, 600)); };
const savePL = () => save('groma-pls', PL);

let toastT = 0;
function toast(msg, ms = 2600) { const t = $('toast'); t.textContent = msg; t.classList.remove('off'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.add('off'), ms); }

// varios artistas en una línea larga: el primero y cuántos más ("Atsuko Asahi y 3 más"); el nombre completo queda en el título
function shortArtists(a) {
  const parts = String(a || '').split(/\s*(?:\/|;|,|\s&\s|\sx\s|\sfeat\.?\s|\sft\.?\s|\sand\s|\sy\s)\s*/i).filter(Boolean);
  return parts.length > 2 ? `${parts[0]} y ${parts.length - 1} más` : String(a || '');
}

// ---------- internet: en la app las consultas salen desde la parte nativa de Groma (con su nombre, como piden MusicBrainz y Discogs)
// y Groma anota qué respondió cada sitio, para mostrarlo en Ajustes > Datos de internet
const WEBSTAT = load('groma-webstat', {});
const srcOf = u => /musicbrainz/.test(u) ? 'MusicBrainz' : /discogs/.test(u) ? 'Discogs' : /lrclib/.test(u) ? 'LRCLIB' : /wikidata/.test(u) ? 'Wikidata' : /wikipedia/.test(u) ? 'Wikipedia' : /wikimedia/.test(u) ? 'Wikimedia Commons' : 'Internet';
function noteWeb(u, ok, msg) { WEBSTAT[srcOf(u)] = { at: Date.now(), ok, msg: String(msg || '').slice(0, 120) }; save('groma-webstat', WEBSTAT); }
async function netJSON(url) {
  try {
    let j;
    if (HAS) j = JSON.parse(await invoke('web_get', { url }));
    else { const r = await fetch(url, { headers: { Accept: 'application/json' } }); if (!r.ok) throw new Error(r.status === 404 ? '404' : String(r.status)); j = await r.json(); }
    noteWeb(url, true, 'respondió bien'); return j;
  } catch (e) { const m = String(e && e.message || e); noteWeb(url, m === '404', m === '404' ? 'no tiene ese dato' : m); throw new Error(m); }
}

/* Gravity: el movimiento y el cristal de Groma, en piezas que usa toda la app.
   - Pocket Glass: cristal que refracta lo que tiene detrás. En el borde la luz se dobla hacia dentro
     y se separa en colores, como un lente de bolsillo.
   - Gravedad: lo que tocas se inclina hacia el puntero como un imán y vuelve sin rebote.
   - Caer y pellizcar: lo que aparece cae como una gota y se abre; lo que se va se hunde hacia un punto. */
const GRAV = (() => {
  const NS = 'http://www.w3.org/2000/svg';
  const reduce = () => document.documentElement.classList.contains('reduce') || matchMedia('(prefers-reduced-motion: reduce)').matches;
  const svg = document.createElementNS(NS, 'svg'); svg.setAttribute('width', '0'); svg.setAttribute('height', '0'); svg.setAttribute('aria-hidden', 'true'); svg.style.position = 'absolute';
  const defs = document.createElementNS(NS, 'defs'); svg.append(defs); document.body.append(svg);
  const cache = new Map(); let n = 0;
  // el mapa del lente: cerca del borde empuja la imagen hacia dentro, en el centro la deja quieta
  function map(w, h, r, bezel) {
    const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'), img = g.createImageData(w, h), d = img.data;
    const sd = (x, y) => { const qx = Math.abs(x - w / 2) - (w / 2 - r), qy = Math.abs(y - h / 2) - (h / 2 - r); return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r; };
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const k = (y * w + x) * 4, s = sd(x + 0.5, y + 0.5);
      let dx = 0, dy = 0;
      if (s < 0 && -s < bezel) {
        const nx = sd(x + 1.5, y + 0.5) - sd(x - 0.5, y + 0.5), ny = sd(x + 0.5, y + 1.5) - sd(x + 0.5, y - 0.5), l = Math.hypot(nx, ny) || 1;
        const t = 1 - (-s) / bezel, m = t * t * (3 - 2 * t); dx = -nx / l * m; dy = -ny / l * m;
      }
      d[k] = 128 + dx * 127; d[k + 1] = 128 + dy * 127; d[k + 2] = 128; d[k + 3] = 255;
    }
    g.putImageData(img, 0, 0); return c.toDataURL();
  }
  function lens(w, h, r, strength) {
    w = Math.max(8, Math.round(w)); h = Math.max(8, Math.round(h)); r = Math.min(Math.round(r), Math.floor(Math.min(w, h) / 2));
    const key = `${w}x${h}x${r}x${strength}`; if (cache.has(key)) return cache.get(key);
    const id = 'lens' + (n++), f = document.createElementNS(NS, 'filter');
    f.setAttribute('id', id); f.setAttribute('x', '0'); f.setAttribute('y', '0'); f.setAttribute('width', w); f.setAttribute('height', h); f.setAttribute('filterUnits', 'userSpaceOnUse'); f.setAttribute('primitiveUnits', 'userSpaceOnUse'); f.setAttribute('color-interpolation-filters', 'sRGB');
    const bezel = Math.min(h * 0.42, 26), s = strength * Math.min(h, 60) * 0.55;
    f.innerHTML = `<feImage href="${map(w, h, r, bezel)}" x="0" y="0" width="${w}" height="${h}" result="m" preserveAspectRatio="none"/>
      <feGaussianBlur in="SourceGraphic" stdDeviation="${(1.2 * strength).toFixed(2)}" result="src"/>
      <feDisplacementMap in="src" in2="m" scale="${s.toFixed(1)}" xChannelSelector="R" yChannelSelector="G" result="dr"/>
      <feDisplacementMap in="src" in2="m" scale="${(s * 1.12).toFixed(1)}" xChannelSelector="R" yChannelSelector="G" result="dg"/>
      <feDisplacementMap in="src" in2="m" scale="${(s * 1.24).toFixed(1)}" xChannelSelector="R" yChannelSelector="G" result="db"/>
      <feColorMatrix in="dr" type="matrix" values="1 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 1 0" result="r"/>
      <feColorMatrix in="dg" type="matrix" values="0 0 0 0 0 0 1 0 0 0 0 0 0 0 0 0 0 0 1 0" result="g"/>
      <feColorMatrix in="db" type="matrix" values="0 0 0 0 0 0 0 0 0 0 0 0 1 0 0 0 0 0 1 0" result="b"/>
      <feBlend in="r" in2="g" mode="screen" result="rg"/><feBlend in="rg" in2="b" mode="screen"/>`;
    defs.append(f); const v = `url(#${id})`; cache.set(key, v); return v;
  }
  // ¿este navegador dobla la luz con un filtro SVG detrás del cristal? (WebView2 y Chrome sí)
  const ok = CSS.supports('backdrop-filter', 'url(#x)') || CSS.supports('-webkit-backdrop-filter', 'url(#x)');
  if (ok) document.documentElement.classList.add('lens-ok');
  const ro = new ResizeObserver(es => es.forEach(e => fit(e.target))); const all = new Set();
  function fit(el) {
    const r = el.getBoundingClientRect(); if (!r.width || !r.height) return;
    const rad = parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0;
    const k = typeof S === 'object' && S.gravity != null ? S.gravity / 100 : 1;
    // la misma lupa de tu concepto en cada botón de cristal; si no existe todavía, la de antes
    el.style.setProperty('--lens', k > 0.02 ? (typeof POCKET !== 'undefined' ? POCKET.lens(r.width, r.height, rad) : lens(r.width, r.height, rad, Math.round(+(el.dataset.lens || 1) * k * 20) / 20)) : 'blur(14px)');
  }
  function glass(el, strength) { el.classList.add('glass'); if (strength) el.dataset.lens = strength; if (ok) { ro.observe(el); all.add(el); fit(el); } return el; }
  function refit() { all.forEach(el => { if (el.isConnected) fit(el); else { all.delete(el); ro.unobserve(el); } }); }

  // gravedad: el elemento se inclina hacia el puntero, como atraído; al soltarlo vuelve seco, sin rebote
  function pull(el, mx0 = 4) { let max = mx0;
    el.classList.add('grav');
    el.addEventListener('pointermove', e => { const r0 = el.getBoundingClientRect(); el.style.setProperty('--mx', (e.clientX - r0.left) + 'px'); el.style.setProperty('--my', (e.clientY - r0.top) + 'px'); if (reduce() || document.documentElement.classList.contains('lite')) return; max = mx0 * (typeof S === 'object' && S.gravity != null ? S.gravity / 100 : 1); const r = r0, dx = (e.clientX - r.left - r.width / 2) / r.width, dy = (e.clientY - r.top - r.height / 2) / r.height; el.style.transform = `translate(${(dx * max * 2).toFixed(2)}px, ${(dy * max * 2).toFixed(2)}px)`; });
    el.addEventListener('pointerleave', () => { el.style.transform = ''; });
    return el;
  }
  // caer como gota: entra redondo desde arriba, aplasta al tocar y se abre en su forma
  function drop(el, radius = 26) {
    if (reduce() || !el.animate) return;
    const r = el.getBoundingClientRect(), d = Math.min(120, r.width, r.height), ix = (r.width - d) / 2, iy = (r.height - d) / 2;
    el.animate([{ clipPath: `inset(${iy}px ${ix}px round ${d / 2}px)`, transform: 'translateY(-60px)' }, { clipPath: `inset(${iy}px ${ix}px round ${d / 2}px)`, transform: 'translateY(4px) scale(1.06,.94)', offset: .35 }, { clipPath: `inset(0 round ${radius}px)`, transform: 'none' }], { duration: 560, easing: 'cubic-bezier(.16,1,.3,1)' });
  }
  // pellizco de agujero negro: se hunde girando hacia un punto y se apaga
  function pinch(el, done) {
    if (reduce() || !el.animate) { done && done(); return; }
    el.animate([{ transform: 'none', filter: 'none', opacity: 1 }, { transform: 'scale(.5) rotate(4deg)', filter: 'blur(2px)', opacity: 1, offset: .6 }, { transform: 'scale(0) rotate(14deg)', filter: 'blur(8px) brightness(.2)', opacity: 0 }], { duration: 420, easing: 'cubic-bezier(.55,0,.8,.3)', fill: 'forwards' }).onfinish = () => done && done();
  }
  // imán: de una posición a otra con un amago en contra y el tirón seco al final
  function snap(el, from, to, prop = 'translateY') {
    if (reduce() || !el.animate || from === to) { el.style.transform = `${prop}(${to}px)`; return; }
    const s = Math.sign(to - from); el.style.transform = `${prop}(${to}px)`;
    el.animate([{ transform: `${prop}(${from}px)` }, { transform: `${prop}(${from - s * 2}px)`, offset: .25 }, { transform: `${prop}(${to}px) scale(1.04,.92)`, offset: .82, easing: 'cubic-bezier(.85,0,1,.45)' }, { transform: `${prop}(${to}px)` }], { duration: 360, easing: 'cubic-bezier(.85,0,1,.45)' });
  }
  // mantener presionado: el elemento se pellizca hacia el dedo como un agujero negro y, al llenarse, abre sus opciones.
  // Clic derecho hace lo mismo en un instante.
  function hold(el, open, ms = 480) {
    let t = null, anim = null, hole = null, start = null;
    let wp = null;
    const clear = () => { clearTimeout(t); t = null; if (wp) { wp.release(); wp = null; } if (anim) { anim.reverse(); anim = null; } if (hole) { const x = hole; hole = null; x.animate([{ transform: x.style.transform, opacity: 1 }, { transform: 'translate(-50%,-50%) scale(0)', opacity: 0 }], { duration: 200, easing: 'ease-out', fill: 'forwards' }).onfinish = () => x.remove(); } };
    const fire = (e, quick) => {
      const r = el.getBoundingClientRect(), ox = e.clientX - r.left, oy = e.clientY - r.top;
      if (!reduce() && el.animate) {
        el.style.transformOrigin = `${ox}px ${oy}px`;
        anim = el.animate([{ transform: 'none', filter: 'none' }, { transform: 'scale(.965)', filter: 'brightness(.88) saturate(1.15)' }], { duration: quick ? 160 : ms, easing: 'cubic-bezier(.55,0,.8,.3)', fill: 'forwards' });
        wp = warp(e.clientX, e.clientY, 150, 30, quick ? 160 : ms);
        hole = document.createElement('i'); hole.className = 'g-hole'; hole.style.left = e.clientX + 'px'; hole.style.top = e.clientY + 'px'; document.body.append(hole);
        hole.animate([{ transform: 'translate(-50%,-50%) scale(0)' }, { transform: 'translate(-50%,-50%) scale(1)' }], { duration: quick ? 160 : ms, easing: 'cubic-bezier(.55,0,.8,.3)', fill: 'forwards' });
      }
      t = setTimeout(() => { t = null; const ev = { clientX: e.clientX, clientY: e.clientY, target: el, stopPropagation() {} }; open(ev); setTimeout(clear, 60); }, quick ? 160 : ms);
    };
    el.addEventListener('pointerdown', e => { if (e.button !== 0 || e.target.closest('button.play,.st,.mn,.x,.ch')) return; start = { x: e.clientX, y: e.clientY }; fire(e, false); });
    el.addEventListener('pointermove', e => { if (t && start && Math.hypot(e.clientX - start.x, e.clientY - start.y) > 8) clear(); });
    // el clic derecho no se cancela al soltar: en algunos sistemas el menú llega antes de soltar el botón
    let quick = false;
    ['pointerup', 'pointercancel', 'dragstart'].forEach(k => el.addEventListener(k, () => { if (t && !quick) clear(); }));
    el.addEventListener('pointerleave', () => { if (t && !quick) clear(); });
    el.addEventListener('contextmenu', e => { e.preventDefault(); e.stopImmediatePropagation(); clear(); quick = true; fire(e, true); setTimeout(() => quick = false, 220); }, true);
    // si el pellizco abrió el menú, el clic que sigue no navega
    el.addEventListener('click', e => { if (el._held) { e.stopImmediatePropagation(); e.preventDefault(); el._held = false; } }, true);
    const o = open; open = ev => { el._held = true; setTimeout(() => el._held = false, 400); o(ev); };
    return el;
  }
  // el logotipo de Groma: Unbounded 800, la O negra pesa y las letras vecinas se inclinan hacia ella
  function wordmark(canvas, color = '#f4f4f6') {
    const dpr = Math.min(2, devicePixelRatio || 1);
    let sag = 1, v = 0, target = 1, raf = 0;
    const draw = () => {
      const W = canvas.clientWidth, H = canvas.clientHeight; if (!W) return;
      if (canvas.width !== Math.round(W * dpr)) { canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr); }
      const g = canvas.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
      // con el menú angosto queda solo la O de Groma
      const short = W < H * 2.4, letters = short ? ['O'] : 'Groma'.split(''), idx = short ? 0 : 2; let size = H * 0.74;
      g.font = `800 ${size}px Unbounded, Inter, sans-serif`;
      let widths = letters.map(ch => g.measureText(ch).width), total = widths.reduce((a, b) => a + b, 0);
      if (total > W * 0.98) { const k = W * 0.98 / total; size *= k; widths = widths.map(w => w * k); g.font = `800 ${size}px Unbounded, Inter, sans-serif`; }
      let x = 0; const c = []; letters.forEach((ch, i) => { c.push(x + widths[i] / 2); x += widths[i]; });
      const base = H * 0.72, dip = 0, ox = c[idx], sig = size * 0.75, yAt = cx => base + dip * Math.exp(-((cx - ox) ** 2) / (2 * sig * sig));
      g.fillStyle = color; g.textBaseline = 'alphabetic'; g.textAlign = 'center';
      letters.forEach((ch, i) => { if (i === idx) return; const cx = c[i], y = yAt(cx), sl = (yAt(cx + 1) - yAt(cx - 1)) / 2; g.save(); g.translate(cx, y); g.rotate(Math.atan(sl) * 0.8); g.fillText(ch, 0, 0); g.restore(); });
      g.fillText(letters[idx], ox, yAt(ox) + dip * 0.25);
    };
    // al pasar el puntero la O pesa un poco más y todo se hunde con ella; al irse vuelve sola
    const step = () => { v += ((target - sag) * 160 - v * 14) * 0.016; sag += v * 0.016; draw(); if (Math.abs(v) > 0.002 || Math.abs(target - sag) > 0.002) raf = requestAnimationFrame(step); else raf = 0; };
    const kick = t => { target = t; if (!raf && !reduce()) raf = requestAnimationFrame(step); else if (reduce()) { sag = t; draw(); } };
    
    new ResizeObserver(draw).observe(canvas); if (document.fonts) document.fonts.ready.then(draw); draw();
  }

  // ---------- agujero negro: un mapa que jala la imagen hacia el centro, fuerte a media distancia y quieto en el borde ----------
  const pmaps = new Map();
  function pinchMap(d) {
    if (pmaps.has(d)) return pmaps.get(d);
    const c = document.createElement('canvas'); c.width = c.height = d; const g = c.getContext('2d'), img = g.createImageData(d, d), px = img.data, R = d / 2;
    for (let y = 0; y < d; y++) for (let x = 0; x < d; x++) {
      const k = (y * d + x) * 4, dx = x + .5 - R, dy = y + .5 - R, r = Math.hypot(dx, dy) / R;
      // la imagen se toma desde más afuera: lo de alrededor parece hundirse hacia el punto
      const m = r < 1 ? Math.sin(Math.PI * r) * (1 - r) * 1.6 : 0, l = Math.hypot(dx, dy) || 1;
      px[k] = 128 + (dx / l) * m * 127; px[k + 1] = 128 + (dy / l) * m * 127; px[k + 2] = 128; px[k + 3] = 255;
    }
    g.putImageData(img, 0, 0); const u = c.toDataURL(); pmaps.set(d, u); return u;
  }
  // un filtro propio para cada deformación, para poder subir y bajar su fuerza en vivo
  function warpFilter(d) {
    const id = 'warp' + (n++), f = document.createElementNS(NS, 'filter');
    f.setAttribute('id', id); f.setAttribute('x', '0'); f.setAttribute('y', '0'); f.setAttribute('width', d); f.setAttribute('height', d); f.setAttribute('filterUnits', 'userSpaceOnUse'); f.setAttribute('primitiveUnits', 'userSpaceOnUse'); f.setAttribute('color-interpolation-filters', 'sRGB');
    f.innerHTML = `<feImage href="${pinchMap(d)}" x="0" y="0" width="${d}" height="${d}" result="m" preserveAspectRatio="none"/><feDisplacementMap in="SourceGraphic" in2="m" scale="0" xChannelSelector="R" yChannelSelector="G" result="dr"/><feDisplacementMap in="SourceGraphic" in2="m" scale="0" xChannelSelector="R" yChannelSelector="G" result="db"/><feColorMatrix in="dr" type="matrix" values="1 0 0 0 0 0 1 0 0 0 0 0 0 0 0 0 0 0 1 0" result="rg"/><feColorMatrix in="db" type="matrix" values="0 0 0 0 0 0 0 0 0 0 0 0 1 0 0 0 0 0 1 0" result="b"/><feBlend in="rg" in2="b" mode="screen"/>`;
    defs.append(f); const dm = f.querySelectorAll('feDisplacementMap');
    return { url: `url(#${id})`, set: v => { dm[0].setAttribute('scale', v.toFixed(2)); dm[1].setAttribute('scale', (v * 1.15).toFixed(2)); }, kill: () => f.remove() };
  }
  // deforma la app alrededor de un punto: crece mientras presionas y se suelta sola
  function warp(x, y, d = 150, peak = 26, ms = 420) {
    const lite = document.documentElement.classList.contains('lite');
    if (!ok || lite || reduce()) return { release() {} };
    const k = typeof S === 'object' && S.gravity != null ? S.gravity / 100 : 1;
    const f = warpFilter(d), el = document.createElement('i'); el.className = 'g-warp';
    el.style.cssText = `left:${x - d / 2}px;top:${y - d / 2}px;width:${d}px;height:${d}px;backdrop-filter:${f.url};-webkit-backdrop-filter:${f.url}`;
    document.body.append(el);
    let v = 0, goal = peak * k, raf = 0, t0 = performance.now(), from = 0, dur = ms, gone = false;
    const ease = t => 1 - Math.pow(1 - t, 3);
    const tick = now => { const t = Math.min(1, (now - t0) / dur); v = from + (goal - from) * ease(t); f.set(v); if (t < 1) raf = requestAnimationFrame(tick); else if (gone) { el.remove(); f.kill(); } };
    raf = requestAnimationFrame(tick);
    return { release(fast) { if (gone) return; gone = true; cancelAnimationFrame(raf); from = v; goal = 0; t0 = performance.now(); dur = fast ? 160 : 240; raf = requestAnimationFrame(tick); } };
  }

  // ---------- la cabeza de la canción: un agujero negro chico que adelgaza la línea y hunde el color de alrededor ----------
  function headHole(track) {
    if (track._hole) return track._hole;
    const fill = track.querySelector('b'), cv = document.createElement('canvas'), lensEl = document.createElement('i');
    cv.className = 'bh-cv'; lensEl.className = 'bh-lens'; track.classList.add('bh'); track.append(cv);
    const D = 34; let f = null; if (ok) { f = warpFilter(D); lensEl.style.backdropFilter = lensEl.style.webkitBackdropFilter = f.url; track.append(lensEl); }
    let hot = 0, hotGoal = 0, raf = 0;
    const draw = () => {
      const dpr = Math.min(2, devicePixelRatio || 1), W = track.clientWidth, H = track.clientHeight; if (!W) return;
      if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
      const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
      const p = Math.max(0, Math.min(1, (parseFloat(fill.style.width) || 0) / 100)), hx = p * W, cy = H / 2;
      const sig = 9 + hot * 3, T = 4, edge = (x, side) => { const q = Math.exp(-((x - hx) ** 2) / (2 * sig * sig)); return cy + side * (T / 2) * (1 - 0.7 * q); };
      const band = (x0, x1, col) => { if (x1 - x0 < .5) return; g.beginPath(); g.moveTo(x0, edge(x0, -1)); for (let x = x0; x <= x1; x += 1) g.lineTo(x, edge(x, -1)); g.lineTo(x1, edge(x1, -1)); for (let x = x1; x >= x0; x -= 1) g.lineTo(x, edge(x, 1)); g.lineTo(x0, edge(x0, 1)); g.closePath(); g.fillStyle = col; g.fill(); };
      // la línea pierde luz cerca del agujero
      const shade = (a, b2) => { const gr = g.createLinearGradient(0, 0, W, 0), w = Math.max(1, W); [[Math.max(0, hx - 3 * sig) / w, a], [Math.max(0, hx - sig * .6) / w, b2], [Math.min(w, hx + sig * .6) / w, b2], [Math.min(w, hx + 3 * sig) / w, a]].forEach(([o, c]) => gr.addColorStop(Math.min(1, Math.max(0, o)), c)); return gr; };
      g.save(); g.beginPath(); g.arc(T / 2, cy, T / 2, 0, 7); g.rect(T / 2, 0, W - T, H); g.arc(W - T / 2, cy, T / 2, 0, 7); g.clip();
      band(0, hx, shade('rgba(244,244,246,.95)', 'rgba(244,244,246,.35)')); band(hx, W, shade('rgba(255,255,255,.15)', 'rgba(255,255,255,.05)')); g.restore();
      // el agujero: solo el centro negro; lo de alrededor se deforma con el lente, sin halo ni anillo
      const r = 4.6 + hot * 1.8, cx = Math.max(r, Math.min(W - r, hx));
      g.fillStyle = '#000'; g.beginPath(); g.arc(cx, cy, r, 0, 7); g.fill();
      if (f) { lensEl.style.transform = `translate(${cx - D / 2}px, ${cy - D / 2}px)`; f.set(7 + hot * 6); }
    };
    const anim = () => { hot += (hotGoal - hot) * .25; draw(); if (Math.abs(hotGoal - hot) > .01) raf = requestAnimationFrame(anim); else { hot = hotGoal; draw(); raf = 0; } };
    const heat = v => { hotGoal = v; if (!raf) raf = requestAnimationFrame(anim); };
    track.addEventListener('pointerenter', () => heat(1)); track.addEventListener('pointerleave', () => { if (!track.classList.contains('drag')) heat(0); });
    new MutationObserver(() => { if (track.classList.contains('drag')) heat(1); else if (!track.matches(':hover')) heat(0); draw(); }).observe(fill, { attributes: true, attributeFilter: ['style'] });
    new MutationObserver(() => { if (!track.classList.contains('drag') && !track.matches(':hover')) heat(0); }).observe(track, { attributes: true, attributeFilter: ['class'] });
    new ResizeObserver(draw).observe(track); draw();
    return (track._hole = { draw });
  }

  // ---------- líquido magnético: una sola forma que se estira hacia el botón, hace cuello y se pega seca ----------
  // Dos extremos (la gota que sale y la que se queda) unidos por un cuello cóncavo que se adelgaza; nunca dos cajas.
  function liquid(layer, axis = 'y') {
    layer.classList.add('g-liq'); layer.replaceChildren();
    const sv = document.createElementNS(NS, 'svg'); sv.setAttribute('class', 'g-liqsvg'); sv.setAttribute('aria-hidden', 'true');
    const path = document.createElementNS(NS, 'path'); sv.append(path); layer.append(sv);
    const H = { p: 0, s: 0, v: 0, vs: 0 }, T = { p: 0, s: 0, v: 0, vs: 0 }; let goal = null, raf = 0, R = 11;
    const X = axis === 'x';
    function draw() {
      const cross = X ? layer.clientHeight : layer.clientWidth; if (!cross) return;
      sv.setAttribute('width', X ? layer.clientWidth : cross); sv.setAttribute('height', X ? cross : layer.clientHeight);
      const r = Math.min(R, cross / 2);
      const A = H.p <= T.p ? H : T, B = A === H ? T : H;
      const a0 = A.p, a1 = A.p + A.s, b0 = B.p, b1 = B.p + B.s, g = b0 - a1, c = cross / 2;
      // en coordenadas del eje: u a lo largo, w a lo ancho
      const P = (u, w) => X ? `${u.toFixed(1)} ${w.toFixed(1)}` : `${w.toFixed(1)} ${u.toFixed(1)}`;
      let d;
      if (g <= 0.5) {
        const u0 = Math.min(a0, b0), u1 = Math.max(a1, b1);
        d = `M ${P(u0 + r, 0)} L ${P(u1 - r, 0)} Q ${P(u1, 0)} ${P(u1, r)} L ${P(u1, cross - r)} Q ${P(u1, cross)} ${P(u1 - r, cross)} L ${P(u0 + r, cross)} Q ${P(u0, cross)} ${P(u0, cross - r)} L ${P(u0, r)} Q ${P(u0, 0)} ${P(u0 + r, 0)} Z`;
      } else {
        const len = Math.max(A.s, B.s), nw = c * Math.max(.16, Math.min(.85, 1 - g / (len * 1.6))), m = a1 + g / 2, k = g * .42;
        d = `M ${P(a0 + r, 0)} Q ${P(a0, 0)} ${P(a0, r)} L ${P(a0, cross - r)} Q ${P(a0, cross)} ${P(a0 + r, cross)} L ${P(a1 - r, cross)} C ${P(a1 + r * .4, cross)} ${P(m - k, c + nw)} ${P(m, c + nw)} C ${P(m + k, c + nw)} ${P(b0 - r * .4, cross)} ${P(b0 + r, cross)} L ${P(b1 - r, cross)} Q ${P(b1, cross)} ${P(b1, cross - r)} L ${P(b1, r)} Q ${P(b1, 0)} ${P(b1 - r, 0)} L ${P(b0 + r, 0)} C ${P(b0 - r * .4, 0)} ${P(m + k, c - nw)} ${P(m, c - nw)} C ${P(m - k, c - nw)} ${P(a1 + r * .4, 0)} ${P(a1 - r, 0)} Z`;
      }
      path.setAttribute('d', d);
    }
    // resortes sin rebote: la gota de adelante llega en unos 0,2 s, la de atrás la sigue un poco después
    function step(o, k, dt) { const c2 = 2 * Math.sqrt(k); o.v += (k * (goal.p - o.p) - c2 * o.v) * dt; o.p += o.v * dt; o.vs += (k * (goal.s - o.s) - c2 * o.vs) * dt; o.s += o.vs * dt; }
    let last = 0;
    function tick(now) {
      const dt = Math.min(.034, (now - (last || now)) / 1000 || .016); last = now;
      step(H, 1400, dt); step(T, 380, dt); draw();
      const done = [H, T].every(o => Math.abs(o.p - goal.p) < .3 && Math.abs(o.v) < 4 && Math.abs(o.s - goal.s) < .3);
      if (done) { H.p = T.p = goal.p; H.s = T.s = goal.s; H.v = T.v = 0; draw(); raf = 0; last = 0; return; }
      raf = requestAnimationFrame(tick);
    }
    function move(pos, size, animate, radius) {
      if (radius) R = radius; goal = { p: pos, s: size };
      if (!animate || reduce() || !H.s) { Object.assign(H, { p: pos, s: size, v: 0, vs: 0 }); Object.assign(T, { p: pos, s: size, v: 0, vs: 0 }); cancelAnimationFrame(raf); raf = 0; draw(); return; }
      if (!raf) { last = 0; raf = requestAnimationFrame(tick); }
    }
    new ResizeObserver(draw).observe(layer);
    return { move };
  }
  // un grupo de botones (aria-pressed) con su indicador de líquido magnético
  function liquidGroup(group, axis = 'x') {
    if (group._liq) return group._liq; group.classList.add('has-liq');
    const layer = document.createElement('div'); layer.className = 'g-liqlayer'; layer.setAttribute('aria-hidden', 'true'); group.prepend(layer);
    const L = liquid(layer, axis); let first = true; const rad = () => parseFloat(getComputedStyle(group.querySelector('button')).borderTopLeftRadius) || 9;
    const sync = () => { const b = group.querySelector('button[aria-pressed="true"]'); if (!b) { layer.style.opacity = 0; return; } layer.style.opacity = 1; L.move((axis === 'x' ? b.offsetLeft : b.offsetTop) - 3, axis === 'x' ? b.offsetWidth : b.offsetHeight, !first, rad()); first = false; };
    new MutationObserver(sync).observe(group, { attributes: true, subtree: true, attributeFilter: ['aria-pressed'] });
    new ResizeObserver(() => { first = true; sync(); }).observe(group); sync();
    return (group._liq = { sync });
  }

  // ---------- los colores de una portada: se toman, se mezclan y se mueven lento, sin mostrar la imagen ----------
  const pals = new Map();
  function palette(url) {
    if (pals.has(url)) return pals.get(url);
    const pr = new Promise(res => {
      const im = new Image(); im.crossOrigin = 'anonymous';
      im.onload = () => {
        try {
          const c = document.createElement('canvas'); c.width = c.height = 32; const g = c.getContext('2d'); g.drawImage(im, 0, 0, 32, 32);
          const d = g.getImageData(0, 0, 32, 32).data, bins = new Map();
          for (let k = 0; k < d.length; k += 4) {
            const r = d[k], gg = d[k + 1], b = d[k + 2], mx = Math.max(r, gg, b), mn = Math.min(r, gg, b), l = (mx + mn) / 510, sat = mx === mn ? 0 : (mx - mn) / (255 - Math.abs(mx + mn - 255) || 1);
            let hue = 0; if (mx !== mn) { hue = mx === r ? ((gg - b) / (mx - mn)) % 6 : mx === gg ? (b - r) / (mx - mn) + 2 : (r - gg) / (mx - mn) + 4; hue = (hue * 60 + 360) % 360; }
            const key = sat < .18 ? 'n' + Math.round(l * 4) : 'h' + Math.round(hue / 24);
            const e = bins.get(key) || { n: 0, r: 0, g: 0, b: 0, sat: 0 }; e.n++; e.r += r; e.g += gg; e.b += b; e.sat += sat; bins.set(key, e);
          }
          // los tonos con color pesan más que los grises, para que el fondo tenga vida
          const list = [...bins.values()].map(e => ({ c: [e.r / e.n, e.g / e.n, e.b / e.n], w: e.n * (0.35 + e.sat / e.n * 1.6) })).sort((a, b) => b.w - a.w).slice(0, 5);
          // colores vivos: cada tono se lleva a una saturación y una luz altas, para que el fondo brille con la portada
          const toHex = (hh, ss, ll) => { const f = n => { const k = (n + hh / 30) % 12, a = ss * Math.min(ll, 1 - ll); return Math.round(255 * (ll - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)))).toString(16).padStart(2, '0'); }; return '#' + f(0) + f(8) + f(4); };
          const hsl = ([r, g2, b]) => { r /= 255; g2 /= 255; b /= 255; const mx = Math.max(r, g2, b), mn = Math.min(r, g2, b), l = (mx + mn) / 2, dd = mx - mn; let hh = 0; if (dd) hh = mx === r ? ((g2 - b) / dd) % 6 : mx === g2 ? (b - r) / dd + 2 : (r - g2) / dd + 4; return [(hh * 60 + 360) % 360, dd ? dd / (1 - Math.abs(2 * l - 1)) : 0, l]; };
          const chroma = list.filter(x => hsl(x.c)[1] > .16), use = chroma.length >= 2 ? chroma : list;
          const hex = use.map(({ c }) => { const [hh, ss, ll] = hsl(c); return ss < .16 ? toHex(hh, ss, Math.max(.42, Math.min(.62, ll))) : toHex(hh, Math.max(.72, Math.min(.95, ss * 1.3)), Math.max(.5, Math.min(.64, ll * 1.25))); });
          while (hex.length < 4) hex.push(hex[hex.length - 1] || '#3ba6ff');
          res(hex);
        } catch (e) { res(null); }
      };
      im.onerror = () => res(null); im.src = url;
    });
    pals.set(url, pr); return pr;
  }
  // varias manchas de color difuminadas que se mueven despacio, cada una a su ritmo
  function aura(box, colors) {
    box.classList.add('g-aura'); box.style.backgroundImage = 'none';
    const old = [...box.querySelectorAll('.g-blob')];
    colors.slice(0, 5).forEach((c, k) => { const b = document.createElement('i'); b.className = 'g-blob b' + k; b.style.setProperty('--c', c); b.style.opacity = 0; box.append(b); requestAnimationFrame(() => requestAnimationFrame(() => b.style.opacity = '')); });
    old.forEach(o => { o.style.opacity = 0; setTimeout(() => o.remove(), 900); });
  }

  // ---------- discos con inercia: arrancan y frenan con peso, nunca giran si la música está detenida ----------
  const spins = new Set(); let sraf = 0, slast = 0;
  function spinLoop(now) {
    const dt = Math.min(.25, (now - (slast || now)) / 1000); slast = now; let any = false;
    spins.forEach(o => {
      if (!o.el.isConnected) { spins.delete(o); return; }
      const goal = !reduce() && o.on() ? o.rpm * 6 : 0;            // grados por segundo
      // arranca con inercia en ~1 s; al pausar frena parejo, como un plato real, y queda quieto en ~1,3 s
      if (goal > o.w) o.w += (goal - o.w) * Math.min(1, dt * 2.2);
      else o.w = Math.max(goal, o.w - (o.rpm * 6 / 1.3) * dt);
      o.a = (o.a + o.w * dt) % 360; o.el.style.rotate = o.a.toFixed(2) + 'deg';
      if (o.w > 0 || goal > 0) any = true;
    });
    if (any) sraf = requestAnimationFrame(spinLoop); else { sraf = 0; slast = 0; }
  }
  function spin(el, on, rpm = 11) { if (el._spin) return el._spin; const o = { el, on, rpm, w: 0, a: 0 }; spins.add(o); el._spin = o; kickSpin(); return o; }
  function kickSpin() { if (!sraf) sraf = requestAnimationFrame(spinLoop); }
  return { spin, kickSpin, palette, aura, glass, pull, drop, pinch, snap, lens, hold, wordmark, refit, ok, warp, headHole, liquid, liquidGroup };
})();
/* ---------- gota de neodimio: ferrofluido que se eriza con el bajo ---------- */
const FERRO = (() => {
  const set = new Set(); let raf = 0, rot = 0, last = 0;
  function make() { const c = document.createElement('canvas'); c.className = 'ferro'; c.width = c.height = 44; c.setAttribute('aria-hidden', 'true'); set.add(c); kick(); return c; }
  function kick() { if (!raf) raf = requestAnimationFrame(loop); }
  function draw(c, b, t) {
    const g = c.getContext('2d'), W = c.width, cx = W / 2, cy = W / 2 + 1, r0 = W * .2; g.clearRect(0, 0, W, W);
    // como el ferrofluido sobre un imán: un cuerpo redondo con púas cónicas que crecen con el bajo
    const N = 9, spike = (typeof P !== 'undefined' && P.playing ? .22 : 0) + b * .7, wob = .035 * Math.sin(t * 2.1);
    g.beginPath();
    for (let k = 0; k <= 240; k++) {
      const th = k / 240 * Math.PI * 2, ph = (th + rot) * N, s = Math.pow(Math.max(0, Math.cos(ph)), 4.5), ki = Math.round(ph / (Math.PI * 2));
      const r = r0 * (1 + wob * Math.sin(th * 3 + t) + spike * s * (.8 + .2 * Math.sin(t * 4 + ki * 1.7)));
      const x = cx + Math.cos(th) * r, y = cy + Math.sin(th) * r * (1 - .05 * b); k ? g.lineTo(x, y) : g.moveTo(x, y);
    }
    g.closePath();
    const gr = g.createRadialGradient(cx - r0 * .45, cy - r0 * .5, r0 * .1, cx, cy, r0 * 2.1);
    gr.addColorStop(0, '#9aa0ad'); gr.addColorStop(.22, '#3b3e47'); gr.addColorStop(.6, '#121318'); gr.addColorStop(1, '#050507');
    g.fillStyle = gr; g.fill();
    g.strokeStyle = 'rgba(190,196,210,.22)'; g.lineWidth = .8; g.stroke();
    g.beginPath(); g.ellipse(cx - r0 * .38, cy - r0 * .42, r0 * .22, r0 * .13, -.6, 0, Math.PI * 2); g.fillStyle = 'rgba(255,255,255,.55)'; g.fill();
  }
  function loop(now) {
    raf = 0; let any = false; const t = now / 1000, dt = Math.min(.1, (now - (last || now)) / 1000); last = now;
    const b = typeof BASS !== 'undefined' ? BASS.level(now) : 0; rot += dt * (.15 + b * .6);
    set.forEach(c => { if (!c.isConnected) { set.delete(c); return; } any = true; draw(c, document.documentElement.classList.contains('reduce') ? 0 : b, t); });
    if (any) raf = requestAnimationFrame(loop); else last = 0;
  }
  return { make, kick };
})();
/* ---------- Pocket Glass, igual que tu concepto (exploracion_capsula v1.2) ----------
   Dentro: lente que agranda 2,1 veces, barril hacia el borde, desenfoque que crece hacia el borde, aberración
   de color en el borde, tinte del color que suena, borde de prisma más claro arriba y grano.
   Fuera: un pozo de gravedad de 19 px que jala el fondo hacia la cápsula y una sombra que cae suave.
   Física: se jala con liga (L·tanh(d/L), L = 70) y vuelve con resorte k = 140 sin rebote, se aplasta con la velocidad,
   la esquina que jalas se agranda más, y al subirla sobre una lista se imanta a cada fila; al soltar, suena esa fila. */
const POCKET = (() => {
  const NS = 'http://www.w3.org/2000/svg', BASE = { zoom: 2.10, blur: 0.54, ab: 0.21, grain: 0.27, grav: 19, reach: 40, shadow: .42 };
  const svg = document.createElementNS(NS, 'svg'); svg.setAttribute('width', 0); svg.setAttribute('height', 0); svg.style.position = 'absolute'; const defs = document.createElementNS(NS, 'defs'); svg.append(defs);
  document.body ? document.body.append(svg) : addEventListener('DOMContentLoaded', () => document.body.append(svg));
  const ok = CSS.supports('backdrop-filter', 'url(#x)') || CSS.supports('-webkit-backdrop-filter', 'url(#x)');
  const cache = new Map(); let n = 0;
  const sdBox = (px, py, bx, by, r) => { const qx = Math.abs(px) - bx + r, qy = Math.abs(py) - by + r; return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r; };
  const nrm = (px, py, bx, by, r) => { const qx = Math.abs(px) - bx + r, qy = Math.abs(py) - by + r; let gx, gy; if (qx > 0 && qy > 0) { const l = Math.hypot(qx, qy); gx = qx / l; gy = qy / l; } else if (qx > qy) { gx = 1; gy = 0; } else { gx = 0; gy = 1; } return [gx * (px < 0 ? -1 : 1), gy * (py < 0 ? -1 : 1)]; };
  const corner = (px, py, bx, by, r) => { const ix = Math.max(bx - r, 0), iy = Math.max(by - r, 0), ox = Math.max(Math.abs(px) - ix, 0), oy = Math.max(Math.abs(py) - iy, 0); return Math.min(1, Math.hypot(ox, oy) / Math.max(r, 1)); };
  // el mapa de la lente: para cada punto, de dónde toma la luz (la misma cuenta que el sombreador de tu concepto)
  function lensMaps(w, h, r, fx) {
    const bx = w / 2, by = h / 2, minHalf = Math.max(Math.min(bx, by), 1), z0 = BASE.zoom, focus = fx * bx * .8;
    const off = new Float32Array(w * h * 2), edge = new Float32Array(w * h); let mx = 1;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const rx = x + .5 - bx, ry = y + .5 - by, sd = sdBox(rx, ry, bx, by, r), k = y * w + x;
      if (sd >= 0) continue;
      const en = Math.min(1, Math.max(0, 1 + sd / minHalf)), cF = corner(rx, ry, bx, by, r), rc = Math.min(1, en * (.76 + .36 * cF));
      const fr = rx - focus, near = fx ? Math.exp(-(fr * fr + ry * ry) / Math.max(bx * by * .9, 1)) : 0;
      const z = z0 * (1 + (.18 * cF * en + .6 * near)), barrel = 1 + .34 * rc * rc * (z0 - .85);
      const sx = focus * .35 + (rx - focus * .35) / Math.max(z, .5) / barrel, sy = ry / Math.max(z, .5) / barrel;
      off[k * 2] = sx - rx; off[k * 2 + 1] = sy - ry; mx = Math.max(mx, Math.abs(sx - rx), Math.abs(sy - ry));
      const e = rc * rc * (3 - 2 * rc); edge[k] = Math.pow(e, 1.45);
    }
    const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'), im = g.createImageData(w, h), d = im.data;
    const m = document.createElement('canvas'); m.width = w; m.height = h; const gm = m.getContext('2d'), mi = gm.createImageData(w, h), md = mi.data;
    for (let k = 0; k < w * h; k++) { d[k * 4] = 128 + off[k * 2] / mx * 127; d[k * 4 + 1] = 128 + off[k * 2 + 1] / mx * 127; d[k * 4 + 2] = 128; d[k * 4 + 3] = 255; md[k * 4] = md[k * 4 + 1] = md[k * 4 + 2] = 255; md[k * 4 + 3] = edge[k] * 255; }
    g.putImageData(im, 0, 0); gm.putImageData(mi, 0, 0);
    return { map: c.toDataURL(), mask: m.toDataURL(), scale: mx * 2 };
  }
  function lens(w, h, r, fx = 0) {
    w = Math.max(8, Math.round(w)); h = Math.max(8, Math.round(h)); r = Math.min(Math.round(r), Math.floor(Math.min(w, h) / 2));
    const key = `L${w}x${h}x${r}x${fx}`; if (cache.has(key)) return cache.get(key);
    const { map, mask, scale } = lensMaps(w, h, r, fx), id = 'pk' + (n++), f = document.createElementNS(NS, 'filter');
    [['id', id], ['x', 0], ['y', 0], ['width', w], ['height', h], ['filterUnits', 'userSpaceOnUse'], ['primitiveUnits', 'userSpaceOnUse'], ['color-interpolation-filters', 'sRGB']].forEach(([a, v]) => f.setAttribute(a, v));
    const ab = 1 + BASE.ab * .2, b0 = BASE.blur * 3.2, b1 = BASE.blur * (3.2 + 11.5);
    f.innerHTML = `<feImage href="${map}" x="0" y="0" width="${w}" height="${h}" result="m" preserveAspectRatio="none"/>
      <feImage href="${mask}" x="0" y="0" width="${w}" height="${h}" result="e" preserveAspectRatio="none"/>
      <feDisplacementMap in="SourceGraphic" in2="m" scale="${(scale / ab).toFixed(1)}" xChannelSelector="R" yChannelSelector="G" result="dr"/>
      <feDisplacementMap in="SourceGraphic" in2="m" scale="${scale.toFixed(1)}" xChannelSelector="R" yChannelSelector="G" result="dg"/>
      <feDisplacementMap in="SourceGraphic" in2="m" scale="${(scale * ab).toFixed(1)}" xChannelSelector="R" yChannelSelector="G" result="db"/>
      <feColorMatrix in="dr" type="matrix" values="1 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 1 0" result="r"/>
      <feColorMatrix in="dg" type="matrix" values="0 0 0 0 0 0 1 0 0 0 0 0 0 0 0 0 0 0 1 0" result="g"/>
      <feColorMatrix in="db" type="matrix" values="0 0 0 0 0 0 0 0 0 0 0 0 1 0 0 0 0 0 1 0" result="b"/>
      <feBlend in="r" in2="g" mode="screen" result="rg"/><feBlend in="rg" in2="b" mode="screen" result="rgb"/>
      <feGaussianBlur in="rgb" stdDeviation="${(b0 / 2).toFixed(2)}" result="near"/>
      <feGaussianBlur in="rgb" stdDeviation="${(b1 / 2).toFixed(2)}" result="far"/>
      <feComposite in="far" in2="e" operator="in" result="farE"/><feComposite in="near" in2="e" operator="out" result="nearE"/>
      <feMerge><feMergeNode in="nearE"/><feMergeNode in="farE"/></feMerge>`;
    defs.append(f); const v = `url(#${id})`; cache.set(key, v); return v;
  }
  // el pozo de afuera: el fondo se curva hacia la cápsula, cada vez menos al alejarse
  function well(w, h, r) {
    const R = Math.ceil(BASE.reach * 2.4), W = Math.round(w) + R * 2, H = Math.round(h) + R * 2, key = `W${W}x${H}x${r}`; if (cache.has(key)) return cache.get(key);
    const bx = w / 2, by = h / 2, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'), im = g.createImageData(W, H), d = im.data, s = BASE.grav;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const rx = x + .5 - W / 2, ry = y + .5 - H / 2, sd = sdBox(rx, ry, bx, by, r), k = (y * W + x) * 4; let px = 0, py = 0;
      if (sd >= 0) { const nr = sd / BASE.reach, [nx, ny] = nrm(rx, ry, bx, by, r), m = Math.exp(-nr * nr * 1.45); px = nx * m; py = ny * m; }
      d[k] = 128 + px * 127; d[k + 1] = 128 + py * 127; d[k + 2] = 128; d[k + 3] = 255;
    }
    g.putImageData(im, 0, 0);
    const id = 'pw' + (n++), f = document.createElementNS(NS, 'filter');
    [['id', id], ['x', 0], ['y', 0], ['width', W], ['height', H], ['filterUnits', 'userSpaceOnUse'], ['primitiveUnits', 'userSpaceOnUse'], ['color-interpolation-filters', 'sRGB']].forEach(([a, v]) => f.setAttribute(a, v));
    f.innerHTML = `<feImage href="${c.toDataURL()}" x="0" y="0" width="${W}" height="${H}" result="m" preserveAspectRatio="none"/><feDisplacementMap in="SourceGraphic" in2="m" scale="${(s * 2).toFixed(1)}" xChannelSelector="R" yChannelSelector="G"/>`;
    defs.append(f); const v = { f: `url(#${id})`, R }; cache.set(key, v); return v;
  }
  // grano fino, como el de tu concepto (0,27)
  const grain = (() => { const c = document.createElement('canvas'); c.width = c.height = 96; const g = c.getContext('2d'), im = g.createImageData(96, 96); for (let k = 0; k < im.data.length; k += 4) { const v = Math.random() * 255; im.data[k] = im.data[k + 1] = im.data[k + 2] = v; im.data[k + 3] = 255; } g.putImageData(im, 0, 0); return c.toDataURL(); })();

  function attach(el, o = {}) {
    if (el._pocket) return el._pocket;
    el.classList.add('pocket'); el.style.setProperty('--pk-grain', `url("${grain}")`); const gr = document.createElement('i'); gr.className = 'pk-grain'; gr.setAttribute('aria-hidden', 'true'); el.prepend(gr); el.style.setProperty('--pk-grain-a', (BASE.grain * .22).toFixed(3));
    const wellEl = document.createElement('div'); wellEl.className = 'pk-well'; wellEl.setAttribute('aria-hidden', 'true'); el.parentNode.insertBefore(wellEl, el);
    let focusSide = 0;
    const fit = () => { const r = el.getBoundingClientRect(); if (!r.width) return; const rad = parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0, k = typeof S === 'object' && S.gravity != null ? S.gravity / 100 : 1;
      if (ok && k > .02) { el.style.setProperty('--pk-lens', lens(r.width, r.height, rad, focusSide)); const wl = well(r.width, r.height, rad); wellEl.style.setProperty('--pk-well', wl.f); wellEl.style.setProperty('--pk-R', wl.R + 'px'); el.classList.add('pk-on'); } else el.classList.remove('pk-on');
      wellEl.style.left = el.offsetLeft + 'px'; wellEl.style.top = el.offsetTop + 'px'; wellEl.style.width = el.offsetWidth + 'px'; wellEl.style.height = el.offsetHeight + 'px'; wellEl.style.borderRadius = rad + 'px'; };
    new ResizeObserver(fit).observe(el); addEventListener('resize', fit); fit();

    // física: liga, resorte sin rebote, aplastado por velocidad, imán de filas
    let drag = null, X = 0, Y = 0, vx = 0, vy = 0, raf = 0, last = 0, target = null, snapY = null;
    const L = 70, Kc = 140, Cc = 2 * Math.sqrt(Kc), rows = () => [...document.querySelectorAll(o.rows || '.vwin .trow, .tops .top')].filter(r => { const b = r.getBoundingClientRect(); return b.height && b.bottom > 0 && b.top < innerHeight - 90; });
    const paint = () => { const sp = Math.min(1, Math.hypot(vx, vy) / 1800), sq = .045 * sp, ang = Math.atan2(vy, vx);
      const sx = 1 + sq * Math.abs(Math.cos(ang)) - sq * .6 * Math.abs(Math.sin(ang)), sy = 1 + sq * Math.abs(Math.sin(ang)) - sq * .6 * Math.abs(Math.cos(ang));
      const t = `translate(${X.toFixed(1)}px, ${Y.toFixed(1)}px) scale(${sx.toFixed(4)}, ${sy.toFixed(4)})`; el.style.transform = t; wellEl.style.transform = t; };
    function step(now) {
      const dt = Math.min(.033, (now - (last || now)) / 1000); last = now; raf = 0;
      if (!drag) {
        const gy = snapY != null ? snapY : 0;
        const ax = -Kc * X - Cc * vx, ay = -Kc * (Y - gy) - Cc * vy; vx += ax * dt; vy += ay * dt; X += vx * dt; Y += vy * dt;
        if (Math.abs(X) < .3 && Math.abs(Y - gy) < .3 && Math.hypot(vx, vy) < 4) { X = 0; Y = gy; vx = vy = 0; paint(); if (snapY == null) { el.style.transform = ''; wellEl.style.transform = ''; } return; }
      }
      paint(); raf = requestAnimationFrame(step);
    }
    const kick = () => { if (!raf) { last = 0; raf = requestAnimationFrame(step); } };
    el.addEventListener('pointerdown', e => {
      if (e.button !== 0 || e.target.closest('button, input, a, .track, .prog, [role="slider"]')) return;
      const r = el.getBoundingClientRect(); focusSide = e.clientX < r.left + r.width / 3 ? -1 : e.clientX > r.right - r.width / 3 ? 1 : 0; fit();
      drag = { x: e.clientX, y: e.clientY, lx: e.clientX, ly: e.clientY, t: performance.now(), moved: false }; snapY = null; el.setPointerCapture(e.pointerId); el.classList.add('pk-drag');
    });
    el.addEventListener('pointermove', e => {
      // íconos: se inclinan hacia el puntero cerca de 90 px y se hunden al presionar
      el.querySelectorAll('.ctl button, .extra button, .ibtn').forEach(b => { const q = b.getBoundingClientRect(), dx = e.clientX - (q.left + q.width / 2), dy = e.clientY - (q.top + q.height / 2), d = Math.hypot(dx, dy);
        if (d < 90) { const k = (1 - d / 90) * .16; b.style.setProperty('--tx', (-dy * k * .9).toFixed(2) + 'deg'); b.style.setProperty('--ty', (dx * k * .9).toFixed(2) + 'deg'); } else { b.style.removeProperty('--tx'); b.style.removeProperty('--ty'); } });
      if (!drag) return;
      const now = performance.now(), dt = Math.max(.008, (now - drag.t) / 1000); vx = (e.clientX - drag.lx) / dt; vy = (e.clientY - drag.ly) / dt; drag.lx = e.clientX; drag.ly = e.clientY; drag.t = now;
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y; if (Math.hypot(dx, dy) > 4) drag.moved = true;
      if (dy < -40 && o.onPick) {
        // sobre la lista: columna con liga corta (10), fila con imán (160): se asienta en la fila más cercana
        const rs = rows(), r0 = el.getBoundingClientRect(), cy = r0.top - Y + r0.height / 2 + dy; let best = null, bd = 1e9;
        rs.forEach(rw => { const b = rw.getBoundingClientRect(), d = Math.abs(b.top + b.height / 2 - cy); if (d < bd) { bd = d; best = rw; } });
        X = 10 * Math.tanh(dx / 10);
        if (best && bd < 90) { const b = best.getBoundingClientRect(), want = b.top + b.height / 2 - (r0.top - Y + r0.height / 2); Y = Y + (want - Y) * .35 + (dy - want) * .06; if (target !== best) { if (target) target.classList.remove('pk-target'); target = best; best.classList.add('pk-target'); o.onHover && o.onHover(best); } }
        else { Y = dy; if (target) { target.classList.remove('pk-target'); target = null; o.onHover && o.onHover(null); } }
      } else { X = L * Math.tanh(dx / L); Y = L * Math.tanh(dy / L); if (target) { target.classList.remove('pk-target'); target = null; o.onHover && o.onHover(null); } }
      paint();
    });
    const up = () => { if (!drag) return; const moved = drag.moved; drag = null; el.classList.remove('pk-drag'); focusSide = 0; fit();
      if (target && o.onPick) { const t = target; target = null; t.classList.remove('pk-target'); o.onHover && o.onHover(null); o.onPick(t); }
      kick(); return moved; };
    el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up); el.addEventListener('lostpointercapture', up);
    el.addEventListener('pointerleave', () => el.querySelectorAll('.ctl button, .extra button, .ibtn').forEach(b => { b.style.removeProperty('--tx'); b.style.removeProperty('--ty'); }));
    // el tinte y el borde toman el color de lo que suena
    const tint = c => el.style.setProperty('--pk-tint', c);
    el._pocket = { fit, tint }; return el._pocket;
  }
  return { attach, ok, lens };
})();

/* ---------- datos de internet: MusicBrainz, Wikidata, Wikipedia, Wikimedia Commons y Discogs ----------
   Solo se envía el nombre del artista o del álbum. Lo encontrado se guarda en los datos de Groma
   (no en tus carpetas de música) y se vuelve a buscar según el ajuste. Sin internet, no pasa nada. */
const WEB = (() => {
  const KEY = 'groma-web', DAY = 864e5;
  let db = load(KEY, {}); let saveT = 0;
  const keep = () => { clearTimeout(saveT); saveT = setTimeout(() => save(KEY, db), 500); };
  let last = 0; const q = [];
  // MusicBrainz pide una consulta por segundo como mucho; esta fila lo respeta
  function mb(url) {
    return new Promise((res, rej) => { q.push({ url, res, rej }); pump(); });
  }
  let busy = false;
  async function pump() {
    if (busy || !q.length) return; busy = true;
    const { url, res, rej } = q.shift(); const wait = Math.max(0, last + 1100 - Date.now());
    await new Promise(r => setTimeout(r, wait)); last = Date.now();
    try { res(await netJSON(url)); } catch (e) { rej(e); }
    busy = false; pump();
  }
  const getJSON = url => netJSON(url);
  const esc = s => String(s).replace(/(["\\])/g, '\\$1');
  const lang = () => S.wLang === 'Español' ? 'es' : S.wLang === 'Inglés' ? 'en' : (navigator.language || 'es').slice(0, 2);
  const ttl = () => S.wTTL === 'Cada semana' ? 7 : S.wTTL === 'Cada tres meses' ? 90 : 30;
  async function wiki(qid) {
    const d = await getJSON(`https://www.wikidata.org/wiki/Special:EntityData/${qid}.json`);
    const e = d.entities && d.entities[qid]; if (!e) return {};
    const img = e.claims && e.claims.P18 && e.claims.P18[0].mainsnak.datavalue && e.claims.P18[0].mainsnak.datavalue.value;
    const sl = e.sitelinks || {}; const L0 = lang(), site = S.wWiki === false ? null : sl[L0 + 'wiki'] ? L0 : sl.eswiki ? 'es' : sl.enwiki ? 'en' : null;
    let bio = null, bioUrl = null, bioLang = null;
    if (site) {
      try { const s = await getJSON(`https://${site}.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(sl[site + 'wiki'].title)}`); bio = s.extract || null; bioUrl = s.content_urls && s.content_urls.desktop && s.content_urls.desktop.page; bioLang = site; } catch (e) {}
    }
    return { img: img && S.wPhoto !== false ? `https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(img)}?width=1000` : null, bio, bioUrl, bioLang };
  }
  const wdOf = rels => { const r = (rels || []).find(x => x.type === 'wikidata' && x.url && x.url.resource); return r ? r.url.resource.split('/').pop() : null; };
  async function artistRaw(name) {
    const s = await mb(`https://musicbrainz.org/ws/2/artist/?query=${encodeURIComponent(`artist:"${esc(name)}"`)}&fmt=json&limit=3`);
    const a = (s.artists || []).find(x => norm(x.name) === norm(name)) || (s.artists || [])[0];
    if (!a || (a.score != null && a.score < 85)) return { none: true };
    const d = await mb(`https://musicbrainz.org/ws/2/artist/${a.id}?inc=url-rels+tags&fmt=json`);
    const out = { mbid: a.id, type: d.type || null, country: d.country || (d.area && d.area.name) || null, begin: d['life-span'] && d['life-span'].begin || null, tags: (d.tags || []).sort((x, y) => y.count - x.count).slice(0, 4).map(t => t.name) };
    const qid = wdOf(d.relations); if (qid) Object.assign(out, await wiki(qid).catch(() => ({})));
    return out;
  }
  async function albumRaw(title, artist) {
    const s = await mb(`https://musicbrainz.org/ws/2/release-group/?query=${encodeURIComponent(`releasegroup:"${esc(title)}" AND artist:"${esc(artist)}"`)}&fmt=json&limit=3`);
    const g = (s['release-groups'] || [])[0];
    if (!g || (g.score != null && g.score < 85)) return { none: true };
    const d = await mb(`https://musicbrainz.org/ws/2/release-group/${g.id}?inc=url-rels+genres+artist-credits&fmt=json`);
    const out = { mbid: g.id, artist: (d['artist-credit'] || []).map(c => (c.name || (c.artist && c.artist.name) || '') + (c.joinphrase || '')).join('') || null, type: d['primary-type'] || null, date: d['first-release-date'] || null, genres: (d.genres || []).sort((x, y) => y.count - x.count).slice(0, 3).map(x => x.name) };
    // el sello del primer lanzamiento
    try { const r = await mb(`https://musicbrainz.org/ws/2/release?release-group=${g.id}&inc=labels&fmt=json&limit=5`); const rel = (r.releases || []).sort((x, y) => String(x.date || '9').localeCompare(String(y.date || '9')))[0]; const li = rel && (rel['label-info'] || []).find(x => x.label); if (li) out.label = li.label.name; } catch (e) {}
    // dónde está este álbum en Discogs, para el color del vinilo
    const dg = (d.relations || []).find(x => x.type === 'discogs' && x.url && /discogs\.com\/(master|release)\/\d+/.test(x.url.resource)); if (dg) { const m = dg.url.resource.match(/discogs\.com\/(master|release)\/(\d+)/); out.dg = m[1] + ':' + m[2]; }
    const qid = wdOf(d.relations); if (qid) { const w = await wiki(qid).catch(() => ({})); out.bio = w.bio || null; out.bioUrl = w.bioUrl || null; out.bioLang = w.bioLang; }
    return out;
  }

  // ---------- una canción: quién la compuso, quién escribió la letra, quién más toca y cuándo salió ----------
  const ROLE = { composer: 'Compuesta por', lyricist: 'Letra de', writer: 'Escrita por', arranger: 'Arreglos de', producer: 'Producida por' };
  async function songRaw(t) {
    const s = await mb(`https://musicbrainz.org/ws/2/recording/?query=${encodeURIComponent(`recording:"${esc(t.t)}" AND artist:"${esc(t.a)}"`)}&fmt=json&limit=5`);
    const rs = (s.recordings || []).filter(x => x.score == null || x.score >= 90);
    const near = rs.find(x => x.length && t.d && Math.abs(x.length / 1000 - t.d) < 6) || rs[0];
    if (!near) return { none: true };
    const d = await mb(`https://musicbrainz.org/ws/2/recording/${near.id}?inc=artist-credits+work-rels+artist-rels+genres&fmt=json`);
    const out = { mbid: near.id, date: d['first-release-date'] || null, credits: [], with: [] };
    (d['artist-credit'] || []).slice(1).forEach(c => c.artist && out.with.push(c.name || c.artist.name));
    (d.relations || []).forEach(r => { if (r.artist && ROLE[r.type]) out.credits.push([ROLE[r.type], r.artist.name]); });
    const w = (d.relations || []).find(r => r.type === 'performance' && r.work);
    if (w) { try { const wd = await mb(`https://musicbrainz.org/ws/2/work/${w.work.id}?inc=artist-rels&fmt=json`); (wd.relations || []).forEach(r => { if (r.artist && ROLE[r.type]) out.credits.push([ROLE[r.type], r.artist.name]); }); } catch (e) {} }
    const seen = new Set(); out.credits = out.credits.filter(([a, b]) => { const k = a + b; if (seen.has(k)) return false; seen.add(k); return true; }).slice(0, 6);
    out.genres = (d.genres || []).sort((x, y) => y.count - x.count).slice(0, 2).map(x => x.name);
    return out;
  }
  // ---------- el vinilo: Discogs anota de qué color salió cada prensaje ----------
  const COLORS = [['clear', 'transparente', 'rgba(220,225,235,.35)'], ['transparent', 'transparente', 'rgba(220,225,235,.35)'], ['translucent', 'translúcido', 'rgba(220,225,235,.4)'], ['red', 'rojo', '#b3242f'], ['blood', 'rojo', '#8f1622'], ['oxblood', 'rojo vino', '#5e1420'], ['pink', 'rosa', '#e5799e'], ['orange', 'naranja', '#e0772a'], ['yellow', 'amarillo', '#e3c13a'], ['gold', 'dorado', '#c49a3a'], ['green', 'verde', '#2f8f57'], ['mint', 'menta', '#8fd6b6'], ['blue', 'azul', '#2f63c4'], ['purple', 'morado', '#6b3fa6'], ['violet', 'violeta', '#7c4fc2'], ['white', 'blanco', '#e9e9ec'], ['cream', 'crema', '#e9dfc4'], ['silver', 'plateado', '#b8bcc4'], ['grey', 'gris', '#6f727a'], ['gray', 'gris', '#6f727a'], ['smoke', 'humo', 'rgba(90,90,100,.6)'], ['brown', 'café', '#6e4a2e'], ['black', 'negro', '#0c0c0c']];
  const FX = [['splatter', 'salpicado'], ['marble', 'jaspeado'], ['swirl', 'en remolino'], ['galaxy', 'galaxia'], ['picture', 'con imagen']];
  const dgq = []; let dgLast = 0, dgBusy = false;
  // Discogs deja unas 25 consultas por minuto sin cuenta; esta fila espera 2,5 segundos entre una y otra
  function dgFetch(url) { return new Promise((res, rej) => { dgq.push({ url, res, rej }); dgPump(); }); }
  async function dgPump() { if (dgBusy || !dgq.length) return; dgBusy = true; const { url, res, rej } = dgq.shift(); await new Promise(r => setTimeout(r, Math.max(0, dgLast + 2500 - Date.now()))); dgLast = Date.now(); try { res(await getJSON(url)); } catch (e) { rej(e); } dgBusy = false; dgPump(); }
  function readColor(text) {
    const s = ' ' + String(text || '').toLowerCase() + ' ';
    const c = COLORS.find(([w]) => new RegExp(`[^a-z]${w}[^a-z]`).test(s)); if (!c) return null;
    const fx = FX.find(([w]) => s.includes(w));
    return { name: c[1], hex: c[2], fx: fx ? fx[0] : null, fxName: fx ? fx[1] : null, clear: /clear|transparent|translucent/.test(s) };
  }
  // Busca todas las ediciones en vinilo del álbum: las de MusicBrainz (con su nota de edición, como "red vinyl" o "Urban Outfitters")
  // y las de Discogs, que anota el color de cada prensaje. Si hay una de color, el disco toma ese color.
  async function vinylRaw(w) {
    const eds = [], dgRel = [];
    try {
      const r = await mb(`https://musicbrainz.org/ws/2/release?release-group=${w.mbid}&inc=media+url-rels&fmt=json&limit=100`);
      (r.releases || []).forEach(x => {
        const fm = (x.media || []).map(m => m.format || '').join(' ');
        if (!/vinyl|\blp\b|12"|7"|10"/i.test(fm)) return;
        const note = [x.disambiguation, x.title !== undefined && x.packaging === 'Picture disc' ? 'picture' : '', fm].filter(Boolean).join(' ');
        const c = readColor(note);
        const dl = (x.relations || []).find(y => y.type === 'discogs' && y.url && /discogs\.com\/release\/\d+/.test(y.url.resource));
        eds.push({ c, year: (x.date || '').slice(0, 4) || null, ed: x.disambiguation || null, src: 'MusicBrainz', country: x.country || null });
        if (!c && dl) dgRel.push(dl.url.resource.match(/release\/(\d+)/)[1]);
      });
    } catch (e) {}
    if (w.dg && w.dg.startsWith('master:')) {
      try {
        const v = await dgFetch(`https://api.discogs.com/masters/${w.dg.split(':')[1]}/versions?format=Vinyl&per_page=60`);
        (v.versions || []).filter(x => /vinyl/i.test((x.major_formats || []).join(' ') + ' ' + (x.format || ''))).forEach(x => eds.push({ c: readColor(x.format), year: x.released ? String(x.released).slice(0, 4) : null, ed: x.format || null, src: 'Discogs', country: x.country || null }));
      } catch (e) {}
    } else if (w.dg && w.dg.startsWith('release:')) dgRel.unshift(w.dg.split(':')[1]);
    // las ediciones de MusicBrainz sin color anotado: Discogs las revisa una por una (hasta 4, por su límite de consultas)
    for (const id of [...new Set(dgRel)].slice(0, 4)) {
      try { const r = await dgFetch(`https://api.discogs.com/releases/${id}`); const f = (r.formats || []).find(x => /vinyl/i.test(x.name)); if (f) { const txt = [f.text, ...(f.descriptions || [])].join(' '); eds.push({ c: readColor(txt), year: r.year ? String(r.year) : null, ed: f.text || (f.descriptions || []).join(', ') || null, src: 'Discogs', country: r.country || null }); } } catch (e) {}
    }
    try { console.info('[Groma] vinilo', w.mbid, eds.map(e => `${e.src} ${e.year || ''} ${e.ed || ''} → ${e.c ? e.c.name : 'negro'}`)); } catch (e) {}
    if (!eds.length) return { novinyl: true };
    const colored = eds.filter(e => e.c).sort((a, b) => (+a.year || 9999) - (+b.year || 9999));
    const pick = colored[0];
    const names = [...new Set(colored.map(e => e.c.name + (e.c.fxName ? ' ' + e.c.fxName : '')))];
    const base = { count: eds.length, colors: names.slice(0, 6), black: eds.length - colored.length };
    if (!pick) return Object.assign(base, { name: 'negro', hex: '#0c0c0c', from: eds.map(e => e.year).filter(Boolean).sort()[0] || null, src: eds[0].src });
    return Object.assign(base, pick.c, { from: pick.year, ed: pick.ed, src: pick.src });
  }
  const inflight = new Map();
  function get(kind, key, fetcher) {
    if (S.web === false) return Promise.resolve(null);
    const k = kind + ':' + key, have = db[k];
    if (have && Date.now() - have.at < (have.err ? DAY / 48 : ttl() * DAY)) return Promise.resolve(have.err ? null : have);
    if (inflight.has(k)) return inflight.get(k);
    const p = fetcher().then(v => { db[k] = Object.assign({ at: Date.now() }, v); keep(); return v.none ? null : db[k]; }, () => { db[k] = { at: Date.now(), err: true }; keep(); return null; }).finally(() => inflight.delete(k));
    inflight.set(k, p); return p;
  }
  const WEBALB = al => get('al', al.key.split('|').slice(0, 2).join('|'), () => albumRaw(al.t, al.a));
  const peek = (kind, key) => { const v = db[kind + ':' + key]; return v && !v.err && !v.none ? v : null; };
  return {
    artist: r => S.wMb === false && S.wWiki === false && S.wPhoto === false ? Promise.resolve(null) : get('ar', r.key, () => artistRaw(r.name)),
    album: al => S.wMb === false && S.wWiki === false && S.wVinyl === false ? Promise.resolve(null) : get('al', al.key.split('|').slice(0, 2).join('|'), () => albumRaw(al.t, al.a)),
    song: t => S.wSong === false ? Promise.resolve(null) : get('so', (t.a + '|' + t.t).toLowerCase(), () => songRaw(t)),
    // el color del vinilo necesita saber primero dónde está el álbum en Discogs
    vinyl: al => S.wVinyl === false ? Promise.resolve(null) : WEBALB(al).then(w => w && w.mbid ? get('vi2', w.mbid, () => vinylRaw(w)) : null),
    peekVinyl: al => { const w = peek('al', al.key.split('|').slice(0, 2).join('|')); return w && w.mbid ? peek('vi2', w.mbid) : null; },
    peekArtist: r => peek('ar', r.key), peekAlbum: al => peek('al', al.key.split('|').slice(0, 2).join('|')),
    forget(only) { if (only === 'wiki') { Object.keys(db).forEach(k => { if (/^(ar|al):/.test(k)) delete db[k]; }); } else db = {}; save(KEY, db); }
  };
})();
// la línea de créditos que pide la licencia de Wikipedia
const credit = (w, what) => h('p', { class: 'credit' }, w && w.bio ? 'Texto de Wikipedia, licencia CC BY-SA. ' : '', `Datos de ${what}.`, w && w.vinyl ? ' Color del vinilo de Discogs.' : '');

/* ---------- tu biblioteca: canciones, álbumes, artistas, géneros y carpetas ---------- */
const LIB = { tracks: [], albums: [], artists: [], genres: [], byPath: new Map(), albumKey: new Map(), artistKey: new Map(), genreKey: new Map(), tree: [], roots: [], ready: false };
const cleanGenre = g => { const s = String(g || '').replace(/^\(\d+\)\s*/, '').trim(); return s || 'Sin género'; };
const sep = p => (p.includes('\\') ? '\\' : '/');
const baseName = p => String(p).split(/[\\/]/).filter(Boolean).pop() || p;

function fromName(x, roots) {
  if ((x.artist || '').trim() && (x.title || '').trim()) return {};
  let n = String(x.file_name || '').replace(/\.[a-z0-9]{2,5}$/i, '').replace(/^\s*(?:cd\s*\d+[\s.\-_]*)?\d{1,3}(?:[\s.\-_]+)/i, '').trim();
  let a = null; const parts = n.split(/\s+[-–]\s+/);
  if (parts.length >= 2 && !(x.artist || '').trim()) { a = parts[0]; n = parts.slice(1).join(' - '); }
  if (!a && !(x.artist || '').trim()) {
    // Música/Artista/Álbum: el artista es la carpeta de arriba del álbum, si no es una de tus carpetas raíz
    const dir = String(x.dir || ''), home = /^(cd|disc|disk|disco)\s*\d+$/i.test(baseName(dir)) ? dir.replace(/[\\/][^\\/]+$/, '') : dir, up = home.replace(/[\\/][^\\/]+$/, '');
    if (up && up !== home && !roots.some(r => r.replace(/[\\/]+$/, '').toLowerCase() === up.toLowerCase()) && !/^[a-z]:$/i.test(up)) { const b = baseName(up); if (b && !/^(m[uú]sica|music|downloads|descargas)$/i.test(b)) a = b; }
  }
  return { a, t: n || null };
}
function buildLibrary(lib) { if (typeof GNEAR !== "undefined") GNEAR = null;
  const tracks = [], albums = [], artists = [], genres = [];
  const albumKey = new Map(), artistKey = new Map(), genreKey = new Map(), byPath = new Map();
  const src = (lib && lib.tracks) || [];
  src.forEach(x => {
    if (S.short !== false && x.duration && x.duration < 30) return; // notas de voz y tonos fuera
    // sin la portada de la carpeta: solo vale la que trae la canción (Groma la guarda aparte, fuera de tus carpetas)
    if (S.folderArt === false && x.cover && (lib.roots || []).some(r => x.cover.startsWith(r))) x = Object.assign({}, x, { cover: null });
    // sin etiquetas: el nombre del archivo y las carpetas dicen bastante ("08 - Artista - Título", Música/Artista/Álbum/14. Título)
    const guess = fromName(x, lib.roots || []);
    const a = (x.artist || '').trim() || guess.a || 'Artista desconocido';
    const aa = (x.album_artist || '').trim() || a;
    const al = (x.album || '').trim() || baseName(x.dir) || 'Sin álbum';
    const g = cleanGenre(x.genre);
    const t = { i: tracks.length, path: x.path, url: HAS ? TAURI.core.convertFileSrc(x.path) : x.path, t: (x.title || '').trim() || guess.t || x.file_name, a, aa, alName: al, g, y: x.year || 0,
      n: x.track_no || 0, dn: x.disc_no || 1, d: x.duration || 0, cover: x.cover || null, dir: x.dir, lyr: x.lyrics || null, added: x.added || 0, fname: x.file_name };
    t.s = norm(`${t.t} ${a} ${al}`);
    tracks.push(t); byPath.set(t.path, t.i);
    // un álbum es artista + título + su carpeta (sin la de CD1 o Disc 2): así dos ediciones en carpetas distintas no se mezclan
    const home = /^(cd|disc|disk|disco)\s*\d+$/i.test(baseName(x.dir)) ? x.dir.replace(/[\\/][^\\/]+$/, '') : x.dir;
    const ak = norm(aa) + '|' + norm(al) + '|' + norm(home);
    let A1 = albumKey.get(ak);
    if (A1 == null) { A1 = albums.length; albums.push({ i: A1, key: ak, t: al, a: aa, y: 0, g, cover: null, tracks: [], d: 0, added: 0 }); albumKey.set(ak, A1); }
    const AL = albums[A1]; t.al = A1; AL.tracks.push(t.i); AL.d += t.d; if (t.y > AL.y) AL.y = t.y; if (t.added > AL.added) AL.added = t.added; if (!AL.cover && t.cover) AL.cover = t.cover;
    const rk = norm(aa);
    let R = artistKey.get(rk);
    if (R == null) { R = artists.length; artists.push({ i: R, key: rk, name: aa, albums: [], tracks: [], cover: null }); artistKey.set(rk, R); }
    t.ar = R; artists[R].tracks.push(t.i);
    const gk = norm(g);
    let G = genreKey.get(gk);
    if (G == null) { G = genres.length; genres.push({ i: G, key: gk, name: g, tracks: [], albums: new Set() }); genreKey.set(gk, G); }
    t.gi = G; genres[G].tracks.push(t.i); genres[G].albums.add(A1);
  });
  albums.forEach(al => {
    al.tracks.sort((p, q) => tracks[p].dn - tracks[q].dn || (tracks[p].n || 999) - (tracks[q].n || 999) || cmp(tracks[p].fname, tracks[q].fname));
    al.s = norm(`${al.t} ${al.a}`);
    const R = artists[tracks[al.tracks[0]].ar]; R.albums.push(al.i);
    al.discs = new Set(al.tracks.map(i => tracks[i].dn)).size;
  });
  artists.forEach(r => { r.albums.sort((p, q) => (albums[q].y || 0) - (albums[p].y || 0) || cmp(albums[p].t, albums[q].t)); r.cover = (r.albums.map(i => albums[i].cover).find(Boolean)) || null; r.s = norm(r.name); });
  genres.forEach(g => { g.albums = [...g.albums]; g.cover = g.albums.map(i => albums[i].cover).find(Boolean) || null; });
  Object.assign(LIB, { tracks, albums, artists, genres, byPath, albumKey, artistKey, genreKey, roots: (lib && lib.roots) || [], ready: true });
  LIB.order = tracks.map(t => t.i).sort((p, q) => { const x = tracks[p], y = tracks[q]; return cmp(x.aa, y.aa) || (albums[x.al].y - albums[y.al].y) || cmp(x.alName, y.alName) || x.dn - y.dn || (x.n || 999) - (y.n || 999); });
  buildTree();
}

// el árbol de carpetas, como lo ves en tu disco
function buildTree() {
  const roots = (LIB.roots.length ? LIB.roots : [...new Set(LIB.tracks.map(t => t.dir))]).slice().sort(cmp);
  const mk = (name, path) => ({ name, path, kids: new Map(), own: [], count: 0 });
  const top = roots.map(r => mk(baseName(r), r));
  LIB.tracks.forEach(t => {
    const root = top.filter(r => t.dir === r.path || t.dir.startsWith(r.path.replace(/[\\/]$/, '') + sep(r.path))).sort((a, b) => b.path.length - a.path.length)[0];
    if (!root) return;
    const rest = t.dir.slice(root.path.replace(/[\\/]$/, '').length).split(/[\\/]/).filter(Boolean);
    let n = root; n.count++;
    let p = root.path.replace(/[\\/]$/, '');
    for (const part of rest) { p += sep(root.path) + part; let k = n.kids.get(part); if (!k) { k = mk(part, p); n.kids.set(part, k); } k.count++; n = k; }
    n.own.push(t.i);
  });
  LIB.tree = top;
}
function findNode(path, list = LIB.tree) { for (const n of list) { if (n.path === path) return n; if (path.startsWith(n.path)) { const r = findNode(path, [...n.kids.values()]); if (r) return r; } } return null; }
function nodeTracks(n, out = []) { out.push(...n.own); n.kids.forEach(k => nodeTracks(k, out)); return out; }

/* ---------- portadas: llegan como bytes y se achican una vez, para que miles no pesen ---------- */
const COV = new Map(), COVBIG = new Map();
let covBusy = 0; const covQ = [];
function covRun() {
  while (covBusy < 6 && covQ.length) {
    const job = covQ.shift(); covBusy++;
    job().finally(() => { covBusy--; covRun(); });
  }
}
async function shrink(blob, size) {
  try {
    const bm = await createImageBitmap(blob);
    const s = Math.min(size, Math.max(bm.width, bm.height));
    const c = document.createElement('canvas'); const r = s / Math.max(bm.width, bm.height); c.width = Math.round(bm.width * r); c.height = Math.round(bm.height * r);
    const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(bm, 0, 0, c.width, c.height); bm.close && bm.close();
    const out = await new Promise(res => c.toBlob(res, 'image/webp', 0.86));
    return out ? URL.createObjectURL(out) : null;
  } catch (e) { return null; }
}
function fetchCover(p) {
  if (!HAS) return Promise.resolve(new Blob([]));
  return invoke('read_cover', { path: p }).then(buf => new Blob([buf]));
}
function coverURL(p, big) {
  if (!p) return Promise.resolve(null);
  const M = big ? COVBIG : COV;
  if (!M.has(p)) {
    M.set(p, new Promise(res => { covQ.push(() => fetchCover(p).then(b => shrink(b, big ? 720 : 320)).then(res, () => res(null))); covRun(); }));
    if (big && COVBIG.size > ({ Pocas: 10, Normal: 24, Muchas: 80 }[S.cache] || 24)) { const k = COVBIG.keys().next().value; COVBIG.get(k).then(u => u && URL.revokeObjectURL(u)); COVBIG.delete(k); }
  }
  return M.get(p);
}
// un cuadro de portada: muestra iniciales con color mientras llega la imagen, y la pide solo cuando se ve
const PH_COLORS = [['#2a3550', '#121722'], ['#4a2a3c', '#1a1016'], ['#3d3020', '#16120c'], ['#24402f', '#0f1913'], ['#3a2d52', '#141020'], ['#4a3424', '#1a120c']];
const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { io.unobserve(e.target); const f = e.target._load; f && f(); } }), { root: null, rootMargin: '400px' });
function coverBox(cls, path, label, big) {
  const box = h('div', { class: cls, role: S.describe ? 'img' : null, 'aria-label': S.describe ? `Portada: ${label}` : null });
  const [c1, c2] = PH_COLORS[hash(label) % PH_COLORS.length];
  box.append(h('div', { class: 'ph', style: { '--c1': c1, '--c2': c2 } }, initials(label)));
  if (path) {
    box._load = () => coverURL(path, big).then(u => { if (!u) return; const im = new Image(); im.alt = ''; im.decoding = 'async'; im.onload = () => { im.classList.add('ok'); }; im.src = u; box.append(im); });
    io.observe(box);
  }
  return box;
}
function initials(s) { const w = String(s || '?').replace(/[^\p{L}\p{N} ]/gu, '').trim().split(/\s+/).filter(Boolean); return ((w[0] || '?')[0] + (w[1] ? w[1][0] : '')).toUpperCase(); }

/* ---------- reproducción: dos reproductores, la siguiente ya cargada y fundido cruzado opcional ---------- */
const P = { items: [], pos: -1, shuffle: false, repeat: 'off', groma: false, playing: false, peek: null, orig: null, counted: false };
const decks = [new Audio(), new Audio()]; let deck = decks[0]; let fading = null;
const other = () => decks[deck === decks[0] ? 1 : 0];
const curT = () => LIB.tracks[P.items[P.pos]];
const vol = () => (S.muted ? 0 : S.vol);
decks.forEach(d => {
  d.preload = 'auto';
  d.addEventListener('ended', () => { if (d === deck && !fading) next(true); });
  d.addEventListener('timeupdate', () => { if (d !== deck) return; maybeFade(); countPlay(); gapless(); });
  d.addEventListener('play', () => { if (d === deck) { P.playing = true; uiPlay(); } });
  d.addEventListener('pause', () => { if (d === deck && !fading) { P.playing = false; uiPlay(); } });
  d.addEventListener('error', () => { if (d !== deck) return; const t = curT(); toast(t ? `No pude abrir ${t.t}. Paso a la siguiente.` : 'No pude abrir esa canción.'); setTimeout(() => next(true), 600); });
  d.addEventListener('loadedmetadata', () => { if (d === deck) { const t = curT(); if (t && !t.d) t.d = d.duration; uiTime(); } });
});

function playList(list, start = 0, shuffle = false) {
  list = list.filter(i => LIB.tracks[i]); if (!list.length) return;
  P.orig = null; P.shuffle = shuffle;
  if (shuffle) { const first = start > 0 ? list[start] : null; list = shuffled(list); if (first != null) { list.splice(list.indexOf(first), 1); list.unshift(first); } start = 0; }
  P.items = list; P.pos = clamp(start, 0, list.length - 1); P.peek = null;
  loadTrack(true); uiQueue();
}
function shuffled(a) { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; }
function playNext(idxs) { if (P.pos < 0) return playList(idxs); P.items.splice(P.pos + 1, 0, ...idxs); P.peek = null; uiQueue(); preload(); toast(idxs.length === 1 ? `${LIB.tracks[idxs[0]].t} suena después.` : `${num(idxs.length)} canciones suenan después.`); }
function addQueue(idxs) { if (P.pos < 0) return playList(idxs); P.items.push(...idxs); P.peek = null; uiQueue(); preload(); toast(idxs.length === 1 ? `Agregué ${LIB.tracks[idxs[0]].t} a la cola.` : `Agregué ${num(idxs.length)} canciones a la cola.`); }

// qué viene después, sin moverse todavía; next() usa lo mismo para que lo precargado coincida
function peekNext() {
  if (P.pos < 0) return -1;
  if (P.repeat === 'one') return P.items[P.pos];
  if (P.pos + 1 < P.items.length) return P.items[P.pos + 1];
  if (P.repeat === 'all' && P.items.length) return P.items[0];
  if (P.groma || S.autoplay) {
    if (P.peek && P.peek.from === P.items[P.pos]) return P.peek.i;
    const i = gromaPick(P.items.slice(-80)); P.peek = { from: P.items[P.pos], i }; return i;
  }
  return -1;
}
function next(auto) {
  const i = peekNext();
  if (i < 0) { if (auto) { deck.pause(); deck.currentTime = 0; P.playing = false; uiPlay(); } else toast('No hay más canciones en la cola.'); return; }
  if (P.repeat === 'one' && auto) { deck.currentTime = 0; deck.play(); P.counted = false; return; }
  if (P.pos + 1 < P.items.length) P.pos++;
  else if (P.groma || S.autoplay) { if (P.repeat === 'all' && i === P.items[0]) P.pos = 0; else { P.items.push(i); P.pos++; } }
  else P.pos = 0;
  P.peek = null; loadTrack(true); if (P.groma && P.items.length - P.pos - 1 < 8) gromaFill(false); uiQueue();
}
function prev() {
  if (deck.currentTime > 3 || P.pos <= 0) { deck.currentTime = 0; return; }
  P.pos--; P.peek = null; loadTrack(true); uiQueue();
}
function jump(pos) { if (pos < 0 || pos >= P.items.length) return; P.pos = pos; P.peek = null; loadTrack(true); uiQueue(); }

function loadTrack(play) {
  const t = curT(); if (!t) return;
  const o = other();
  if (fading && fading.from === deck) { deck = o; if (o.dataset.src !== t.url) { o.src = t.url; o.dataset.src = t.url; } o.currentTime = 0; }
  else {
    if (fading) { fading.from.pause(); fading.from.volume = vol(); fading = null; }
    if (o.dataset.src === t.url && o.readyState >= 2) { deck.pause(); deck = o; deck.currentTime = 0; }
    else if (deck.dataset.src !== t.url) { deck.src = t.url; deck.dataset.src = t.url; }
    else deck.currentTime = 0;
    deck.volume = vol();
  }
  P.counted = false;
  if (play) { const pr = deck.play(); if (pr && pr.catch) pr.catch(() => {}); }
  uiTrack(); saveState();
  setTimeout(preload, 300);
}
function preload() {
  const i = peekNext(), t = LIB.tracks[i]; if (!t) return;
  const o = other(); if (fading && fading.from === o) return;
  if (o.dataset.src !== t.url) { o.src = t.url; o.dataset.src = t.url; o.load(); }
}
function maybeFade() {
  if (!S.xfade || fading || !P.playing || !deck.duration || !(S.fade > 0) || P.repeat === 'one') return;
  const left = deck.duration - deck.currentTime; if (left > Math.min(S.fade, deck.duration / 3)) return;
  if (peekNext() < 0) return;
  const from = deck, dur = left * 1000; fading = { from, t0: performance.now(), dur };
  next(true);
  const to = deck; to.volume = 0;
  const tick = () => {
    if (!fading || fading.from !== from) return;
    const u = Math.min(1, (performance.now() - fading.t0) / fading.dur), e = u * u * (3 - 2 * u);
    from.volume = vol() * (1 - e); to.volume = vol() * e;
    if (u < 1) requestAnimationFrame(tick); else { from.pause(); from.volume = vol(); fading = null; preload(); }
  };
  requestAnimationFrame(tick);
}
// sin silencio: la siguiente ya está cargada y entra un instante antes de que termine la actual
function gapless() {
  if (!S.gapless || S.xfade || fading || !P.playing || !deck.duration || P.repeat === 'one') return;
  const left = deck.duration - deck.currentTime; if (left > 0.3 || left <= 0) return;
  const o = other(), i = peekNext(); if (i < 0 || o.dataset.src !== LIB.tracks[i].url || o.readyState < 3) return;
  const from = deck; fading = { from, t0: performance.now(), dur: left * 1000 }; next(true); deck.volume = vol();
  setTimeout(() => { from.pause(); fading = null; preload(); }, left * 1000 + 30);
}
function countPlay() {
  const t = curT(); if (!t || P.counted || S.countPlays === false) return;
  const d = deck.duration || t.d; if (!d || deck.currentTime < Math.min(30, d * 0.5)) return;
  P.counted = true; PC[t.path] = (PC[t.path] || 0) + 1; HIST.unshift([t.path, Date.now()]); if (HIST.length > 600) HIST.length = 600; savePC();
}
function toggle() { if (P.pos < 0) { if (LIB.tracks.length) playList(LIB.order, 0, true); return; } if (deck.paused) deck.play().catch(() => {}); else deck.pause(); }
function setShuffle(on) {
  P.shuffle = on;
  if (P.pos >= 0) {
    const ahead = P.items.slice(P.pos + 1);
    if (on) { P.orig = P.items.slice(); P.items = P.items.slice(0, P.pos + 1).concat(shuffled(ahead)); }
    else if (P.orig) { const cur = P.items[P.pos]; P.items = P.orig; P.pos = Math.max(0, P.items.indexOf(cur)); P.orig = null; }
    P.peek = null; preload(); uiQueue();
  }
  $('shuf').setAttribute('aria-pressed', String(on));
}
function setRepeat() {
  P.repeat = P.repeat === 'off' ? 'all' : P.repeat === 'all' ? 'one' : 'off';
  $('rep').setAttribute('aria-pressed', String(P.repeat !== 'off')); $('rep').innerHTML = ICON[P.repeat === 'one' ? 'rep1' : 'rep'];
  $('rep').setAttribute('aria-label', P.repeat === 'off' ? 'Repetir' : P.repeat === 'all' ? 'Repetir la cola' : 'Repetir esta canción');
  P.peek = null; preload();
}
function setGroma(on) { P.groma = on; if (on) gromaFill(true); document.querySelectorAll('#gromaBtn, .ngroma').forEach(b => b.setAttribute('aria-pressed', String(on))); document.querySelectorAll('[data-act="groma"]').forEach(b => b.classList.toggle('on', on)); P.peek = null; preload(); uiQueue(); toast(on ? 'Groma armó una mezcla de este género con canciones de muchos de tus artistas.' : 'Groma apagado: la música se detiene al terminar la cola.'); }
function setVol(v) { S.vol = clamp(v, 0, 1); S.muted = false; if (!fading) deck.volume = vol(); $('vFill').style.width = (S.vol * 100) + '%'; saveS(); }

let stT = 0;
function saveState() { clearTimeout(stT); stT = setTimeout(() => { const t = curT(); save('groma-state', { items: P.items.slice(Math.max(0, P.pos - 200), P.pos + 1000).map(i => LIB.tracks[i].path), pos: Math.min(P.pos, 200), t: deck.currentTime || 0, shuffle: P.shuffle, repeat: P.repeat, groma: P.groma, cur: t && t.path }); }, 400); }
function restoreState() {
  const st = load('groma-state', null); if (!st || !st.items) return;
  const items = st.items.map(p => LIB.byPath.get(p)).filter(i => i != null); if (!items.length) return;
  let pos = st.cur ? items.indexOf(LIB.byPath.get(st.cur)) : -1; if (pos < 0) pos = clamp(st.pos || 0, 0, items.length - 1);
  P.items = items; P.pos = pos; P.shuffle = !!st.shuffle; $('shuf').setAttribute('aria-pressed', String(P.shuffle));
  if (st.repeat && st.repeat !== 'off') { P.repeat = st.repeat === 'one' ? 'all' : 'off'; setRepeat(); }
  if (st.groma) { P.groma = true; $('gromaBtn').setAttribute('aria-pressed', 'true'); }
  const t = curT(); deck.src = t.url; deck.dataset.src = t.url; deck.volume = vol();
  const at = st.t || 0; deck.addEventListener('loadedmetadata', function once() { deck.removeEventListener('loadedmetadata', once); if (at > 1 && at < deck.duration - 2) deck.currentTime = at; }, { once: true });
  uiTrack(); uiQueue(); setTimeout(preload, 800);
}
setInterval(() => { if (P.playing) saveState(); }, 5000);

/* ---------- la barra del reproductor ---------- */
function uiPlay() {
  if (typeof MINI !== 'undefined') MINI.send();
  if (typeof BASS !== 'undefined') { BASS.follow(); FERRO.kick(); }
  $('player').classList.toggle('playing', !!P.playing);
  $('ppIcon').innerHTML = P.playing ? '<path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z"/>' : '<path d="M8 5v14l11-7z"/>';
  $('play').setAttribute('aria-label', P.playing ? 'Pausar' : 'Reproducir');
  $('pArt').classList.toggle('paused', !P.playing); GRAV.kickSpin();
  document.querySelectorAll('.bars').forEach(b => b.classList.toggle('paused', !P.playing));
  if ('mediaSession' in navigator) navigator.mediaSession.playbackState = P.playing ? 'playing' : 'paused';
  NOW.state();
}
function uiTrack() {
  const t = curT(); if (!t) return;
  const al = LIB.albums[t.al];
  if (al.cover) coverURL(al.cover).then(u => u && GRAV.palette(u)).then(c => { if (c && curT() === t) paintIconGlow(c); });
  // el color de fondo sigue a la canción en las páginas que no tienen portada propia, y la tarjeta de Inicio se pone al día
  { const v = here().v; if (['home', 'songs', 'albums', 'genres', 'mix', 'search'].includes(v)) glow(al.cover);
    if (v === 'home') { const old = document.querySelector('.keepw'); if (old) old.replaceWith(keepCard(t.i)); } }
  if (typeof MINI !== 'undefined') setTimeout(() => MINI.send(), 50);
  $('pTitle').textContent = t.t; $('pArtist').textContent = shortArtists(t.a); $('pArtist').title = t.a; $('pTitle').title = t.t; requestAnimationFrame(() => { marquee($('pTitle')); marquee($('pArtist')); });
  document.querySelectorAll('.vart[data-al]').forEach(v => v.classList.toggle('peek', +v.dataset.al === t.al));
  const art = $('pArt'); art.replaceChildren(); art.className = 'art' + (S.spin ? ' spin' : '') + (P.playing ? '' : ' paused');
  coverURL(al.cover).then(u => { if (u && curT() === t) { const im = h('img', { src: u, alt: '' }); art.replaceChildren(im); GRAV.spin(im, () => P.playing && S.spin !== false, 6.5); } });
  $('rTitle').textContent = t.t; $('rArtist').textContent = `${shortArtists(t.a)} · ${al.t}`;
  const rc = $('rCover'); rc.replaceChildren(coverBox('ph-wrap', null, al.t)); coverURL(al.cover, true).then(u => { if (u && curT() === t) rc.replaceChildren(h('img', { src: u, alt: '' })); });
  $('lyr').textContent = t.lyr || 'Esta canción no trae letra en el archivo.';
  document.title = `${t.t} · ${t.a}`;
  if ('mediaSession' in navigator) {
    coverURL(al.cover).then(u => { try { navigator.mediaSession.metadata = new MediaMetadata({ title: t.t, artist: t.a, album: al.t, artwork: u ? [{ src: u, sizes: '320x320', type: 'image/webp' }] : [] }); } catch (e) {} });
  }
  markPlaying(); uiTime(); syncRight(); NOW.sync();
}
function uiTime() {
  const t = curT(), d = deck.duration || (t && t.d) || 0, c = deck.currentTime || 0;
  if (!seeking) $('pFill').style.width = (d ? clamp(c / d, 0, 1) * 100 : 0) + '%';
  $('tNow').textContent = fmt(seeking ? seekAt * d : c); $('tEnd').textContent = fmt(d);
}
let seeking = false, seekAt = 0;
function slider(el, onMove, onUp) {
  const at = e => { const r = el.getBoundingClientRect(); return clamp((e.clientX - r.left) / r.width, 0, 1); };
  el.addEventListener('pointerdown', e => { el.setPointerCapture(e.pointerId); el.classList.add('drag'); onMove(at(e)); const mv = ev => onMove(at(ev)); const up = ev => { el.classList.remove('drag'); el.removeEventListener('pointermove', mv); el.removeEventListener('pointerup', up); onUp && onUp(at(ev)); }; el.addEventListener('pointermove', mv); el.addEventListener('pointerup', up); });
}
slider($('seek'), f => { seeking = true; seekAt = f; $('pFill').style.width = f * 100 + '%'; uiTime(); }, f => { seeking = false; if (deck.duration) deck.currentTime = f * deck.duration; uiTime(); });
$('seek').addEventListener('keydown', e => { if (e.key === 'ArrowRight') deck.currentTime += 5; if (e.key === 'ArrowLeft') deck.currentTime -= 5; });
slider($('vol'), setVol);
$('vol').addEventListener('keydown', e => { if (e.key === 'ArrowRight' || e.key === 'ArrowUp') setVol(S.vol + 0.05); if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') setVol(S.vol - 0.05); });
$('muteBtn').addEventListener('click', () => { S.muted = !S.muted; if (!fading) deck.volume = vol(); $('volWave').style.opacity = S.muted ? 0 : 1; saveS(); });
$('vFill').style.width = (S.vol * 100) + '%';
$('play').addEventListener('click', toggle); $('next').addEventListener('click', () => next(false)); $('prev').addEventListener('click', prev);
$('shuf').addEventListener('click', () => setShuffle(!P.shuffle)); $('rep').addEventListener('click', setRepeat); $('gromaBtn').addEventListener('click', () => setGroma(!P.groma));
$('pTitle').addEventListener('click', () => { const t = curT(); t && go({ v: 'album', k: LIB.albums[t.al].key }); });
$('pArt').addEventListener('click', () => NOW.show()); $('pMax').addEventListener('click', () => NOW.show());
$('pArtist').addEventListener('click', () => { const t = curT(); t && go({ v: 'artist', k: LIB.artists[t.ar].key }); });
setInterval(() => { if (P.playing) uiTime(); }, 250);
if ('mediaSession' in navigator) {
  const ms = navigator.mediaSession;
  try { ms.setActionHandler('play', () => deck.play()); ms.setActionHandler('pause', () => deck.pause()); ms.setActionHandler('nexttrack', () => next(false)); ms.setActionHandler('previoustrack', prev); ms.setActionHandler('seekto', e => { deck.currentTime = e.seekTime; }); } catch (e) {}
}

// el color de la portada: la gota bajo Groma y la línea fina de la cápsula
function paintIconGlow(c) { document.documentElement.style.setProperty('--pc0', c[0]); const pk = $('player')._pocket; if (pk) pk.tint(c[0]); }

// ---------- Groma: una mezcla del género de lo que suena, con canciones de muchos de tus artistas ----------
// Géneros vecinos: los que comparten artistas con este, o palabras ("indie rock" y "rock").
let GNEAR = null;
function nearGenres(gi) {
  if (!GNEAR) GNEAR = new Map();
  if (GNEAR.has(gi)) return GNEAR.get(gi);
  const g = LIB.genres[gi], words = new Set(String(g.name || '').toLowerCase().split(/[\s\-\/&,]+/).filter(w => w.length > 2)), arts = new Set(g.tracks.map(i => LIB.tracks[i].ar)), score = new Map();
  LIB.genres.forEach(o => { if (o.i === gi || !o.tracks.length) return; let s = 0;
    String(o.name || '').toLowerCase().split(/[\s\-\/&,]+/).forEach(w => { if (words.has(w)) s += 3; });
    const oa = new Set(o.tracks.map(i => LIB.tracks[i].ar)); let shared = 0; oa.forEach(a => { if (arts.has(a)) shared++; }); s += Math.min(4, shared);
    if (s) score.set(o.i, s); });
  const out = [...score.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4).map(x => x[0]); GNEAR.set(gi, out); return out;
}
function gromaPick(history) {
  const cur = curT(); if (!cur) return LIB.order[(Math.random() * LIB.order.length) | 0];
  const recent = new Set(history), lastArts = history.slice(-6).map(i => LIB.tracks[i] && LIB.tracks[i].ar), lastAlbs = history.slice(-10).map(i => LIB.tracks[i] && LIB.tracks[i].al);
  const mix = S.gromaMix != null ? S.gromaMix : 70; // qué tanto se queda en el mismo género
  const gs = [cur.gi, ...nearGenres(cur.gi)];
  const cand = [];
  gs.forEach((gi, k) => { const gw = k === 0 ? mix / 100 + .2 : (1 - mix / 100) + .25 / k; LIB.genres[gi].tracks.forEach(i => { if (recent.has(i)) return; const t = LIB.tracks[i];
    let w = gw;
    const n = lastArts.filter(a => a === t.ar).length; w *= n ? Math.pow(.12, n) : 1;            // el mismo artista casi no se repite seguido
    if (t.ar === cur.ar) w *= .25; if (lastAlbs.includes(t.al)) w *= .3;                          // y tampoco el mismo álbum
    w *= 1 + Math.min(2, Math.log1p(PC[t.path] || 0) * .45);                                      // lo que más escuchas pesa un poco más
    if (isFav(t.path)) w *= 1.8;                                                                  // y tus favoritas más
    cand.push([i, w]); }); });
  if (!cand.length) { const pool = LIB.order.filter(i => !recent.has(i)); return (pool.length ? pool : LIB.order)[(Math.random() * (pool.length || LIB.order.length)) | 0]; }
  let tot = 0; cand.forEach(c => tot += c[1]); let r = Math.random() * tot;
  for (const [i, w] of cand) { r -= w; if (r <= 0) return i; } return cand[cand.length - 1][0];
}
// al prender Groma, lo que queda de la cola pasa a ser una mezcla del género; mientras suena, la mezcla se alarga sola
function gromaFill(replace) {
  if (!P.groma || P.pos < 0) return;
  if (replace) P.items.length = P.pos + 1;
  while (P.items.length - P.pos - 1 < 25) P.items.push(gromaPick(P.items.slice(-80)));
  P.peek = null; uiQueue(); preload();
}

// texto que se desliza cuando no cabe: el título largo se lee entero, ida y vuelta, sin prisa
function marquee(el) {
  if (!el) return; const txt = el.textContent; el.classList.remove('marq'); el.replaceChildren(txt);
  if (el.scrollWidth <= el.clientWidth + 1) return;
  const s = h('span', { class: 'mq' }, txt); el.replaceChildren(s); el.classList.add('marq');
  const d = s.scrollWidth - el.clientWidth + 18; el.style.setProperty('--mq-d', d + 'px'); el.style.setProperty('--mq-t', Math.max(6, d / 28 + 4).toFixed(1) + 's');
}
new ResizeObserver(() => { marquee($('pTitle')); marquee($('pArtist')); }).observe($('player'));

// ---------- mini reproductor: la ventana grande le cuenta lo que suena y obedece sus botones ----------
const MINI = (() => {
  if (!HAS || !TAURI.event || !TAURI.event.emit) return { send() {} };
  const dataURL = new Map(); let lastSent = 0;
  const toData = u => { if (!u) return Promise.resolve(null); if (dataURL.has(u)) return dataURL.get(u); const pr = fetch(u).then(r => r.blob()).then(b => new Promise(res => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.readAsDataURL(b); })).catch(() => null); dataURL.set(u, pr); if (dataURL.size > 20) dataURL.delete(dataURL.keys().next().value); return pr; };
  async function send() {
    const t = curT(); const s = { title: t ? t.t : 'Nada sonando', artist: t ? shortArtists(t.a) : '', playing: !!P.playing, pos: deck.currentTime || 0, dur: deck.duration || (t && t.d) || 0, color: getComputedStyle(document.documentElement).getPropertyValue('--pc0').trim() || null, cover: null };
    if (t) s.cover = await coverURL(LIB.albums[t.al].cover, true).then(toData);
    TAURI.event.emit('groma-mini-state', s).catch(() => {});
  }
  TAURI.event.listen('groma-mini-cmd', ({ payload: c }) => { if (c.act === 'toggle') toggle(); else if (c.act === 'next') next(false); else if (c.act === 'prev') prev(); send(); });
  setInterval(() => { if (P.playing && Date.now() - lastSent > 900) { lastSent = Date.now(); send(); } }, 1000);
  return { send };
})();
async function toggleMini() { try { const on = await invoke('toggle_mini'); $('miniBtn') && $('miniBtn').setAttribute('aria-pressed', String(on)); if (on) setTimeout(() => MINI.send(), 600); } catch (e) { toast('No pude abrir el mini reproductor: ' + e); } }

/* ---------- sonido: mono, balance, igualar volumen y ecualizador ----------
   Solo se arma cuando activas alguno; así, apagado, la música va directo como siempre. */
const FX = (() => {
  let ctx = null, nodes = null;
  const EQ = { 'Sin cambios': [0, 0, 0], 'Más graves': [5, 0, -1], 'Voces': [-2, 4, 1], 'Más agudos': [-1, 0, 5], 'Volumen bajo': [4, 1, 3] };
  function need() { return S.mono || Math.abs(S.balance || 0) > 0.01 || S.norm === 'Suave' || (S.eq && S.eq !== 'Sin cambios'); }
  function build() {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    const bass = ctx.createBiquadFilter(); bass.type = 'lowshelf'; bass.frequency.value = 200;
    const mid = ctx.createBiquadFilter(); mid.type = 'peaking'; mid.frequency.value = 1600; mid.Q.value = 0.9;
    const treb = ctx.createBiquadFilter(); treb.type = 'highshelf'; treb.frequency.value = 5000;
    const comp = ctx.createDynamicsCompressor();
    const pan = ctx.createStereoPanner();
    const mono = ctx.createGain(); mono.channelCount = 1; mono.channelCountMode = 'explicit'; mono.channelInterpretation = 'speakers';
    const thru = ctx.createGain();
    bass.connect(mid); mid.connect(treb); treb.connect(comp); comp.connect(pan); pan.connect(thru); thru.connect(ctx.destination);
    nodes = { bass, mid, treb, comp, pan, mono, thru };
    decks.forEach(d => { const src = ctx.createMediaElementSource(d); src.connect(bass); d._src = src; });
  }
  function apply() {
    if (!need() && !ctx) return;
    if (!ctx) { decks.forEach(d => { d.crossOrigin = 'anonymous'; }); try { build(); } catch (e) { toast('No pude preparar el sonido. Quedó como estaba.'); return; } }
    const [b, m, t] = EQ[S.eq] || EQ['Sin cambios'];
    nodes.bass.gain.value = b; nodes.mid.gain.value = m; nodes.treb.gain.value = t;
    const c = nodes.comp; if (S.norm === 'Suave') { c.threshold.value = -24; c.ratio.value = 3; c.knee.value = 24; c.attack.value = 0.01; c.release.value = 0.3; } else { c.threshold.value = 0; c.ratio.value = 1; c.knee.value = 0; }
    nodes.pan.pan.value = clamp(S.balance || 0, -1, 1);
    // mono: los dos canales se juntan en uno y salen por ambos lados
    nodes.pan.disconnect(); nodes.mono.disconnect();
    if (S.mono) { nodes.pan.connect(nodes.mono); nodes.mono.connect(nodes.thru); } else nodes.pan.connect(nodes.thru);
    if (ctx.state === 'suspended') ctx.resume();
  }
  document.addEventListener('pointerdown', () => { if (ctx && ctx.state === 'suspended') ctx.resume(); }, { passive: true });
  return { apply, EQ };
})();

/* ---------- el bajo de lo que suena, para la gota de neodimio ----------
   Una copia muda de la canción pasa por un analizador que no sale a los parlantes: así tu sonido no se toca nunca.
   Si Windows no deja leer el sonido, la gota se queda quieta en vez de inventarse un ritmo. */
const BASS = (() => {
  let ctx = null, an = null, buf = null, sh = null, lvl = 0, peak = .2, sync = 0;
  function ensure() {
    if (ctx) return true;
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      sh = new Audio(); sh.crossOrigin = 'anonymous'; sh.preload = 'auto';
      const src = ctx.createMediaElementSource(sh); an = ctx.createAnalyser(); an.fftSize = 1024; an.smoothingTimeConstant = .6; buf = new Uint8Array(an.frequencyBinCount);
      const mute = ctx.createGain(); mute.gain.value = 0; src.connect(an); an.connect(mute); mute.connect(ctx.destination);
      document.addEventListener('pointerdown', () => { if (ctx.state === 'suspended') ctx.resume(); }, { passive: true });
      return true;
    } catch (e) { ctx = null; return false; }
  }
  // sigue a la canción que suena: misma canción, mismo segundo, play y pausa a la par
  function follow() {
    if (S.ferro === false || !curT()) return;
    if (!ensure()) return;
    const t = curT();
    if (sh.dataset.src !== t.url) { sh.src = t.url; sh.dataset.src = t.url; }
    if (P.playing) { if (Math.abs(sh.currentTime - deck.currentTime) > .2) { try { sh.currentTime = deck.currentTime; } catch (e) {} } if (sh.paused) sh.play().catch(() => {}); if (ctx.state === 'suspended') ctx.resume(); }
    else if (!sh.paused) sh.pause();
  }
  // nivel del bajo (de 0 a 1): la energía entre 30 y 150 Hz, comparada con lo más fuerte que sonó hace poco
  function level(now) {
    if (now - sync > 1500) { sync = now; follow(); }
    if (!an || !P.playing) { lvl *= .9; return lvl; }
    an.getByteFrequencyData(buf);
    const hz = ctx.sampleRate / an.fftSize, a = Math.max(1, Math.round(30 / hz)), b = Math.round(150 / hz);
    let s = 0; for (let k = a; k <= b; k++) s += buf[k]; s /= (b - a + 1) * 255;
    peak = Math.max(s, peak * .995, .08); const v = Math.min(1, s / peak);
    lvl += (v - lvl) * (v > lvl ? .55 : .18); return lvl;
  }
  return { level, follow };
})();

/* ---------- rutas, atrás y adelante ---------- */
const NAV = { stack: [{ v: 'home' }], i: 0 };
const same = (a, b) => a.v === b.v && a.k === b.k && a.q === b.q && !!a.all === !!b.all;
function go(st, replace) {
  NAV.stack[NAV.i].y = scroller.scrollTop;
  if (replace) NAV.stack[NAV.i] = st;
  else if (!same(NAV.stack[NAV.i], st)) { NAV.stack.splice(NAV.i + 1); NAV.stack.push(st); NAV.i++; if (NAV.stack.length > 80) { NAV.stack.shift(); NAV.i--; } }
  render(true);
}
function back() { if (NAV.i > 0) { NAV.stack[NAV.i].y = scroller.scrollTop; NAV.i--; render(true, true); } }
function fwd() { if (NAV.i < NAV.stack.length - 1) { NAV.stack[NAV.i].y = scroller.scrollTop; NAV.i++; render(true, true); } }
const here = () => NAV.stack[NAV.i];

let lists = [];  // listas virtuales en la página, para pintarlas al desplazar
scroller.addEventListener('scroll', () => lists.forEach(l => l.paint()), { passive: true });
page.addEventListener('animationend', () => lists.forEach(l => l.paint(true)));
window.addEventListener('resize', () => { lists.forEach(l => l.paint(true)); placeInd(); });

function render(anim, restore) {
  const st = here(); lists = [];
  page.replaceChildren(); page.className = 'page';
  if (anim && !S.reduce) { void page.offsetWidth; page.classList.add('enter'); }
  if (st.v !== 'search' && document.activeElement !== $('q')) { $('q').value = ''; closeFind(); }
  const V = { home: vHome, songs: vSongs, artists: vArtists, artist: vArtist, albums: vAlbums, album: vAlbum, genres: vGenres, genre: vGenre, folders: vFolders, folder: vFolder, playlist: vPlaylist, search: vSearch, unplayed: vUnplayed, mix: vMix }[st.v] || vHome;
  if (!LIB.tracks.length && !['home'].includes(st.v)) emptyLib(); else V(st);
  scroller.scrollTop = restore ? (st.y || 0) : 0;
  lists.forEach(l => l.paint(true)); requestAnimationFrame(() => lists.forEach(l => l.paint(true)));
  setNav(st.v);
}
function setNav(v) {
  const map = { artist: 'artists', album: 'albums', genre: 'genres', folder: 'folders' };
  const k = map[v] || v;
  document.querySelectorAll('#nav button').forEach(b => b.classList.toggle('on', b.dataset.v === k));
  document.querySelectorAll('#nav2 button').forEach(b => b.classList.toggle('on', b.dataset.act === v));
  document.querySelectorAll('.pl').forEach(b => b.classList.toggle('on', v === 'playlist' && b.dataset.id === here().k));
  placeInd(true);
}
// el indicador del menú es líquido magnético: se estira hacia el botón, se corta y se pega seco
let navLiq = null;
function placeInd(animate) {
  const ind = $('navInd'), on = document.querySelector('#nav button.on');
  if (!navLiq) navLiq = GRAV.liquid(ind, 'y');
  if (!on) { ind.style.opacity = 0; return; }
  ind.style.opacity = 1; navLiq.move(on.offsetTop, on.offsetHeight, animate && !S.reduce);
}
document.querySelectorAll('#nav button').forEach(b => b.addEventListener('click', () => go({ v: b.dataset.v })));

/* el brillo de color detrás de cada página: aparece derramándose desde arriba */
// el color nace detrás del menú de Groma: una hiper mica, más difuminada de ese lado, que sigue al color de la página
let appGlowKey = null;
function appGlow(coverPath) {
  const box = $('appGlow'); if (!box) return; const i = box.firstChild;
  if (!coverPath || S.albumColors === false || !S.glow) { box.classList.add('off'); appGlowKey = null; return; }
  box.classList.remove('off'); if (appGlowKey === coverPath) return; appGlowKey = coverPath;
  coverURL(coverPath).then(u => u && GRAV.palette(u)).then(c => { if (c && appGlowKey === coverPath) GRAV.aura(i, c); });
}
function glow(coverPath) {
  appGlow(coverPath);
  if (!S.glow) return null;
  // si la página ya tiene su fondo de color, solo cambia los colores: las manchas viejas se funden con las nuevas
  const had = page.querySelector(':scope > .glow');
  if (had) { const i0 = had.querySelector('i'); if (coverPath && S.albumColors !== false) coverURL(coverPath).then(u => u && GRAV.palette(u)).then(c => { if (c && had.isConnected) GRAV.aura(i0, c); }); return had; }
  const g = h('div', { class: 'glow' + (S.reduce ? '' : ' pour'), 'aria-hidden': 'true' }); const i = h('i'); g.append(i);
  if (coverPath && S.albumColors !== false) coverURL(coverPath).then(u => u && GRAV.palette(u)).then(c => { if (c) GRAV.aura(i, c); });
  else if (S.albumColors === false) i.style.background = 'radial-gradient(50% 60% at 50% 20%, rgba(244,244,246,.22), transparent)';
  else i.style.background = 'radial-gradient(40% 50% at 30% 30%, rgba(59,166,255,.55), transparent), radial-gradient(40% 50% at 70% 40%, rgba(255,93,143,.45), transparent), radial-gradient(40% 50% at 50% 70%, rgba(255,179,92,.35), transparent)';
  page.append(g); return g;
}

/* ---------- piezas comunes ---------- */
function header(title, sub, ...bar) { page.append(h('h1', { class: 'title' }, title)); if (sub) page.append(h('p', { class: 'sub' }, sub)); if (bar.length) page.append(h('div', { class: 'bar' }, ...bar)); }
// en la página de un álbum, las pistas van en números romanos
const roman = v => { v = v | 0; if (v <= 0 || v > 3999) return v ? String(v) : ''; let o = ''; [[1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'], [100, 'C'], [90, 'XC'], [50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']].forEach(([a, r]) => { while (v >= a) { o += r; v -= a; } }); return o; };
const pill = (label, icon, act, cls) => { const b = h('button', { class: 'pill' + (cls ? ' ' + cls : ''), onclick: act }, icon ? ic(icon) : null, label); if (cls !== 'pri' && cls !== 'danger') GRAV.glass(b, 0.8); GRAV.pull(b, 3); return b; };
function viewSeg(key) {
  // primero corre el líquido hasta el botón y luego cambia la vista
  const set = (v, ev) => { if (S.view[key] === v) return; S.view[key] = v; saveS(); const g = ev.currentTarget.parentNode; g.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b === ev.currentTarget))); setTimeout(() => render(false, true), S.reduce ? 0 : 230); };
  const seg = h('div', { class: 'seg', role: 'group', 'aria-label': 'Tipo de vista' },
    h('button', { 'aria-pressed': String(S.view[key] === 'grid'), onclick: e => set('grid', e), 'aria-label': 'Cuadrícula' }, ic('grid'), 'Cuadrícula'),
    h('button', { 'aria-pressed': String(S.view[key] === 'list'), onclick: e => set('list', e), 'aria-label': 'Lista' }, ic('list'), 'Lista'));
  GRAV.liquidGroup(seg, 'x'); return seg;
}
function sortSel(key, opts) {
  const s = h('select', { class: 'sel', 'aria-label': 'Ordenar', onchange: e => { S.sort[key] = e.target.value; saveS(); render(false, true); } });
  opts.forEach(([v, l]) => s.append(h('option', { value: v, selected: S.sort[key] === v ? true : null }, l))); return s;
}
const plays = i => PC[LIB.tracks[i].path] || 0;
const albumPlays = al => al.tracks.reduce((s, i) => s + plays(i), 0);
function emptyLib() {
  page.append(h('div', { class: 'empty' }, h('b', null, 'Todavía no hay música'), 'Agrega la carpeta donde guardas tus canciones. Groma solo la lee: nunca mueve ni borra tus archivos.', h('br'), pill('Agregar carpeta', 'plus', () => NATIVE && NATIVE.addFolder(), 'pri')));
}

function albumCard(al, round) {
  const c = h('div', { class: 'card', tabindex: 0, draggable: 'true' });
  const cv = coverBox('cv', al.cover, al.t);
  cv.append(h('button', { class: 'play', 'aria-label': `Reproducir ${al.t}`, html: ICON.play, onclick: e => { e.stopPropagation(); playList(al.tracks); } }));
  c.append(cv, h('b', null, al.t), h('span', null, al.y ? `${al.a}, ${al.y}` : al.a));
  c.addEventListener('click', () => go({ v: 'album', k: al.key }));
  c.addEventListener('keydown', e => { if (e.key === 'Enter') go({ v: 'album', k: al.key }); });
  GRAV.hold(c, e => ctxTracks(e, al.tracks, al.t, { album: al }));
  dragSrc(c, () => al.tracks, al.t);
  return c;
}
function artistCard(r) {
  const c = h('div', { class: 'card round', tabindex: 0, draggable: 'true' });
  const cv = coverBox('cv', r.cover, r.name);
  cv.append(h('button', { class: 'play', 'aria-label': `Reproducir ${r.name}`, html: ICON.play, onclick: e => { e.stopPropagation(); playList(artistTracks(r)); } }));
  c.append(cv, h('b', null, r.name), h('span', null, plural(r.albums.length, 'álbum', 'álbumes')));
  c.addEventListener('click', () => go({ v: 'artist', k: r.key }));
  c.addEventListener('keydown', e => { if (e.key === 'Enter') go({ v: 'artist', k: r.key }); });
  GRAV.hold(c, e => ctxTracks(e, artistTracks(r), r.name, { artist: r }));
  dragSrc(c, () => artistTracks(r), r.name);
  return c;
}
const artistTracks = r => r.albums.flatMap(i => LIB.albums[i].tracks);
function listRow(cover, label, title, sub, meta, act, round, ctx) {
  const r = h('div', { class: 'lrow' + (round ? ' round' : ''), tabindex: 0 }, coverBox('cv', cover, label), h('div', null, h('b', null, title), h('span', null, sub)), h('span', { class: 'm' }, meta || ''));
  r.addEventListener('click', act); r.addEventListener('keydown', e => { if (e.key === 'Enter') act(); });
  if (ctx) GRAV.hold(r, e => ctx(e));
  return r;
}
// muchas tarjetas: se agregan por tandas para que la ventana no se congele
function gridOf(items, make, cls) {
  const g = h('div', { class: cls || 'grid' }); let k = 0;
  const step = () => { const end = Math.min(items.length, k + 120); for (; k < end; k++) g.append(make(items[k])); if (k < items.length) requestAnimationFrame(step); };
  step(); return g;
}

/* ---------- lista de canciones (virtual: 6.000 filas sin trabarse) ---------- */
const RH = 48;
let SEL = new Set(), selAnchor = -1;
function songList(list, o = {}) {
  const box = h('div');
  const cols = [['', 'n'], ['', ''], ['Título', 'title'], ['Álbum', 'album'], ['Año', 'year'], ['Género', 'genre'], ['Duración', 'dur'], ['', '']];
  const head = h('div', { class: 'thead' });
  if (o.album) box.classList.add('alb');
  cols.forEach(([l, k], ci) => { const cls = ci === 3 ? 'c ca' : ci === 4 ? 'c cy' : ci === 5 ? 'c' : ''; if (o.sort && k && k !== 'n') { const on = o.sort[0] === k; head.append(h('button', { class: cls + (on ? ' on' : ''), onclick: () => o.onSort(k) }, l + (on ? (o.sort[1] > 0 ? ' ↑' : ' ↓') : ''))); } else head.append(h('span', { class: cls }, ci === 0 ? '#' : l)); });
  const wrap = h('div', { class: 'vlist', style: { height: list.length * RH + 'px' } }), win = h('div', { class: 'vwin' }); wrap.append(win);
  box.append(head, wrap);
  let a0 = -1, a1 = -1;
  const L = { list, paint(force) {
    if (!wrap.isConnected) return;
    const top = wrap.getBoundingClientRect().top - scroller.getBoundingClientRect().top;
    const v0 = clamp(Math.floor(-top / RH) - 10, 0, list.length), v1 = clamp(Math.ceil((scroller.clientHeight - top) / RH) + 10, 0, list.length);
    if (!force && v0 === a0 && v1 === a1) return; a0 = v0; a1 = v1;
    win.style.transform = `translateY(${v0 * RH}px)`;
    const rows = []; for (let k = v0; k < v1; k++) rows.push(row(list[k], k));
    win.replaceChildren(...rows);
  } };
  const cur = () => curT();
  function row(i, k) {
    const t = LIB.tracks[i], playing = cur() === t, al = LIB.albums[t.al];
    const n = h('span', { class: 'n' }); if (playing) n.append(S.ferro === false ? h('span', { class: 'bars' + (P.playing ? '' : ' paused') }, h('i'), h('i'), h('i')) : FERRO.make()); else if (o.trackNo) { n.textContent = roman(t.n); n.classList.add('rom'); if (t.n) n.setAttribute('aria-label', `Pista ${t.n}`); } else n.textContent = k + 1;
    const fav = isFav(t.path);
    const st = h('button', { class: 'st' + (fav ? ' on' : ''), 'aria-label': fav ? 'Quitar de Favoritas' : 'Agregar a Favoritas', html: fav ? ICON.starOn : ICON.star, onclick: e => { e.stopPropagation(); toggleFav(t.path); L.paint(true); } });
    const sub = o.album && t.a === al.a ? null : t.a;
    const tt = h('div', { class: 't' }, h('b', null, t.t), sub ? h('span', null, sub) : null);
    const r = h('div', { class: 'trow' + (playing ? ' cur' : '') + (SEL.has(i) ? ' sel' : ''), draggable: 'true' }, n, st, tt,
      h('span', { class: 'c ca lnk', onclick: e => { e.stopPropagation(); go({ v: 'album', k: al.key }); } }, al.t), h('span', { class: 'c cy' }, t.y || ''), h('span', { class: 'c' }, t.g), h('span', { class: 'd' }, fmt(t.d)),
      h('button', { class: 'mn', 'aria-label': 'Más opciones', html: ICON.more, onclick: e => { e.stopPropagation(); ctxSong(e, i, k, o); } }));
    r.addEventListener('click', e => {
      if (e.ctrlKey || e.metaKey) { SEL.has(i) ? SEL.delete(i) : SEL.add(i); selAnchor = k; }
      else if (e.shiftKey && selAnchor >= 0) { SEL = new Set(list.slice(Math.min(selAnchor, k), Math.max(selAnchor, k) + 1)); }
      else { SEL = new Set([i]); selAnchor = k; }
      L.paint(true);
    });
    r.addEventListener('dblclick', () => playList(list, k));
    GRAV.hold(r, e => { if (!SEL.has(i)) { SEL = new Set([i]); selAnchor = k; } ctxSong(e, i, k, o); L.paint(true); });
    dragSrc(r, () => (SEL.has(i) ? list.filter(x => SEL.has(x)) : [i]), t.t);
    // en una playlist, soltar canciones sobre una fila las mueve a ese lugar
    if (o.pl) dropTarget(r, idxs => movePl(o.pl, idxs, k));
    return r;
  }
  lists.push(L); L.box = box;
  // se pinta en cuanto la lista tiene su lugar en la página, sin esperar a que muevas la rueda
  new ResizeObserver(() => L.paint(true)).observe(wrap);
  [0, 60, 250].forEach(ms => setTimeout(() => L.paint(true), ms));
  return box;
}
function repaintLists() { lists.forEach(l => l.paint(true)); }
function markPlaying() { repaintLists(); uiRightQueue(); }

/* ---------- Inicio ---------- */
function vHome() {
  const hr = new Date().getHours(), hello = hr < 12 ? 'Buenos días' : hr < 19 ? 'Buenas tardes' : 'Buenas noches';
  // lo que suena ahora; si no suena nada, lo último que escuchaste
  const last = curT() ? curT().i : HIST.length ? LIB.byPath.get(HIST[0][0]) : null;
  glow(last != null ? LIB.albums[LIB.tracks[last].al].cover : null);
  if (!LIB.tracks.length) { header(hello, null); emptyLib(); return; }
  header(hello, `${plural(LIB.tracks.length, 'canción', 'canciones')}, ${plural(LIB.albums.length, 'álbum', 'álbumes')} y ${plural(LIB.artists.length, 'artista', 'artistas')} en tu biblioteca.`,
    pill('Reproducir al azar', 'shuffle', () => playList(LIB.order, 0, true), 'pri'), pill('Tu mix', null, () => go({ v: 'mix' })));
  const seen = new Set(), recentAl = [];
  for (const [p] of HIST) { const i = LIB.byPath.get(p); if (i == null) continue; const a = LIB.tracks[i].al; if (!seen.has(a)) { seen.add(a); recentAl.push(LIB.albums[a]); } if (recentAl.length >= 14) break; }
  if (last != null) page.append(keepCard(last));
  if (recentAl.length) { page.append(h('h2', null, 'Escuchado hace poco')); page.append(gridOf(recentAl, al => albumCard(al), 'grid row')); }
  else page.append(h('p', { class: 'sub', style: { marginTop: '18px' } }, 'Aún no escuchas nada en Groma. Lo que escuches aparecerá aquí.'));
  // Lo más escuchado: dos filas compactas, una canción por álbum, sin números ni columnas
  const topAl = new Set(), top = [];
  for (const i of LIB.order.filter(i => plays(i) > 0).sort((a, b) => plays(b) - plays(a))) { const a = LIB.tracks[i].al; if (topAl.has(a)) continue; topAl.add(a); top.push(i); if (top.length >= 12) break; }
  if (top.length) { page.append(h('h2', null, 'Lo más escuchado', h('span', { class: 'more', onclick: () => go({ v: 'songs' }) }, 'Ver canciones'))); page.append(topTiles(top)); }
  const added = LIB.albums.slice().sort((a, b) => b.added - a.added).slice(0, 14);
  page.append(h('h2', null, 'Agregado hace poco', h('span', { class: 'more', onclick: () => { S.sort.albums = 'added'; saveS(); go({ v: 'albums' }); } }, 'Ver todo')));
  page.append(gridOf(added, al => albumCard(al), 'grid row'));
  if (!recentAl.length) { const day = Math.floor(Date.now() / 864e5); const pick = LIB.albums.slice().sort((a, b) => hash(a.key + day) - hash(b.key + day)).slice(0, 14); page.append(h('h2', null, 'Para descubrir en tu biblioteca')); page.append(gridOf(pick, al => albumCard(al), 'grid row')); }
  const gs = LIB.genres.slice().sort((a, b) => b.tracks.length - a.tracks.length).slice(0, 8);
  page.append(h('h2', null, 'Tus géneros', h('span', { class: 'more', onclick: () => go({ v: 'genres' }) }, 'Ver todos')));
  page.append(gridOf(gs, genreTile, 'tiles'));
}

function topTiles(list) {
  return h('div', { class: 'tops' }, ...list.map((i, k) => { const t = LIB.tracks[i], al = LIB.albums[t.al];
    const b = h('button', { class: 'top', onclick: () => playList(list, k), oncontextmenu: e => { e.preventDefault(); ctxSong(e, i, k, { list }); }, title: `${t.t}, ${t.a}` }, coverBox('cv', al.cover, al.t), h('span', null, h('b', null, t.t), h('em', null, shortArtists(t.a))));
    return b; }));
}
function keepCard(i) {
  const t = LIB.tracks[i], al = LIB.albums[t.al], r = LIB.artists[t.ar];
  const pos = al.tracks.indexOf(i), after = al.tracks.slice(pos + 1, pos + 4);
  const why = h('p', { class: 'why' }, `Es la canción ${pos + 1} de ${plural(al.tracks.length, 'canción', 'canciones')} de ${al.t}${al.y ? `, que salió en ${al.y}` : ''}. ${plays(i) ? `La escuchaste ${plural(plays(i), 'vez', 'veces')}.` : 'Todavía no la escuchas entera.'}`);
  const cred = h('span');
  WEB.artist(r).then(w => { if (w && w.bio && S.wWiki !== false && why.isConnected) { why.append(' ', w.bio.split('. ')[0] + '.'); cred.replaceChildren(credit(w, 'MusicBrainz')); } });
  const card = h('div', { class: 'keep' }, coverBox('cv', al.cover, al.t, true),
    h('div', null, h('p', { class: 'k' }, 'Sigue escuchando'), h('h3', null, t.t), h('p', { class: 'who' }, h('a', { class: 'lnk', onclick: () => go({ v: 'artist', k: r.key }), title: t.a }, shortArtists(t.a)), ', ', h('a', { class: 'lnk', onclick: () => go({ v: 'album', k: al.key }) }, al.t)), why,
      h('div', { class: 'bar', style: { margin: 0 } }, pill('Seguir', 'play', () => playList(al.tracks, pos), 'pri'), pill('Groma', 'groma', () => { playList(al.tracks, pos); setGroma(true); })), cred),
    after.length ? h('div', { class: 'next' }, h('b', null, 'Después'), ...after.map(j => { const x = LIB.tracks[j]; return h('button', { onclick: () => playList(al.tracks, al.tracks.indexOf(j)) }, coverBox('cv', al.cover, al.t), h('span', null, h('i', null, x.t), h('em', null, shortArtists(x.a)))); })) : h('span'));
  return h('div', { class: 'keepw' }, card);
}

/* ---------- Canciones ---------- */
function sortTracks(list, [k, d]) {
  const T = LIB.tracks, A2 = LIB.albums;
  const f = { title: (a, b) => cmp(T[a].t, T[b].t), artist: (a, b) => cmp(T[a].aa, T[b].aa) || A2[T[a].al].y - A2[T[b].al].y || cmp(T[a].alName, T[b].alName) || T[a].dn - T[b].dn || T[a].n - T[b].n, album: (a, b) => cmp(T[a].alName, T[b].alName) || T[a].dn - T[b].dn || T[a].n - T[b].n, year: (a, b) => T[a].y - T[b].y, genre: (a, b) => cmp(T[a].g, T[b].g), dur: (a, b) => T[a].d - T[b].d, plays: (a, b) => plays(a) - plays(b), added: (a, b) => T[a].added - T[b].added }[k] || ((a, b) => a - b);
  return list.slice().sort((a, b) => d * f(a, b) || a - b);
}
// Canciones: estantes como en YouTube Music, hechos con tu biblioteca; "Ver todas las canciones" abre la lista completa
function vSongs(st = {}) {
  if (st.all) return vSongsAll();
  const all = LIB.order, rnd = a => { const b = a.slice(); for (let k = b.length - 1; k > 0; k--) { const j = (Math.random() * (k + 1)) | 0; [b[k], b[j]] = [b[j], b[k]]; } return b; };
  const oneAlbum = (list, n) => { const seen = new Set(), out = []; for (const i of list) { const a = LIB.tracks[i].al; if (seen.has(a)) continue; seen.add(a); out.push(i); if (out.length >= n) break; } return out; };
  header('Canciones', plural(all.length, 'canción', 'canciones'), pill('Reproducir al azar', 'shuffle', () => playList(all, 0, true), 'pri'), pill('Ver todas las canciones', 'list', () => go({ v: 'songs', all: true })));
  const last = new Map(); HIST.forEach(([p, t]) => { if (!last.has(p)) last.set(p, t); });
  const shelf = (title, list, rows = 2, sub) => { if (!list.length) return; page.append(h('h2', { class: 'shelf' }, title, sub ? h('small', null, sub) : null, h('span', { class: 'more', onclick: () => playList(list, 0) }, 'Reproducir'))); const t = topTiles(list); t.style.setProperty('--rows', rows); t.classList.add('r' + rows); page.append(t); };
  // selección rápida: un poco de lo que más escuchas, tus favoritas y algo al azar, sin repetir álbum
  const w = i => (1 + Math.log1p(plays(i))) * (isFav(LIB.tracks[i].path) ? 2 : 1) * Math.random();
  shelf('Selección rápida', oneAlbum(all.slice().sort((a, b) => w(b) - w(a)), 16), 4, 'Para empezar');
  shelf('Lo que más escuchas', oneAlbum(all.filter(i => plays(i) > 0).sort((a, b) => plays(b) - plays(a)), 12));
  shelf('Agregadas hace poco', oneAlbum(all.slice().sort((a, b) => (LIB.tracks[b].added || 0) - (LIB.tracks[a].added || 0)), 12));
  const month = Date.now() - 30 * 864e5;
  shelf('Favoritas que no escuchas hace rato', oneAlbum(rnd(all.filter(i => isFav(LIB.tracks[i].path) && (last.get(LIB.tracks[i].path) || 0) < month)), 12));
  // por género: tus tres géneros con más canciones escuchadas (o con más canciones, si todavía no escuchas mucho)
  const gs = LIB.genres.filter(g => g.tracks.length >= 6 && g.name && g.name !== 'Sin género').map(g => [g, g.tracks.reduce((s, i) => s + plays(i), 0) * 50 + g.tracks.length]).sort((a, b) => b[1] - a[1]).slice(0, 3);
  gs.forEach(([g]) => shelf(`Lo mejor de ${g.name}`, oneAlbum(g.tracks.slice().sort((a, b) => w(b) - w(a)), 12)));
  // por década
  const dec = new Map(); all.forEach(i => { const y = LIB.tracks[i].y; if (y > 1900) { const d = Math.floor(y / 10) * 10; if (!dec.has(d)) dec.set(d, []); dec.get(d).push(i); } });
  const ds = [...dec.entries()].filter(([, l]) => l.length >= 5).sort((a, b) => b[0] - a[0]);
  if (ds.length) { page.append(h('h2', { class: 'shelf' }, 'Por década')); page.append(h('div', { class: 'decs' }, ...ds.map(([d, l]) => { const covers = [...new Set(l.map(i => LIB.albums[LIB.tracks[i].al].cover).filter(Boolean))].slice(0, 4); const mo = h('span', { class: 'mo' }); covers.forEach(c => coverURL(c).then(u => { if (u) mo.append(h('img', { src: u, alt: '' })); }));
    return h('button', { class: 'dec', onclick: () => playList(l, 0, true) }, mo, h('b', null, `Los ${String(d).slice(-2) === '00' && d < 2000 ? d : d}`), h('span', null, plural(l.length, 'canción', 'canciones'))); }))); }
  shelf('Nunca escuchadas', oneAlbum(rnd(all.filter(i => !plays(i))), 12));
}
function vSongsAll() {
  const s = S.sort.songs || ['artist', 1];
  const list = sortTracks(LIB.order, s);
  header('Todas las canciones', plural(list.length, 'canción', 'canciones'), pill('Reproducir', 'play', () => playList(list), 'pri'), pill('Aleatorio', 'shuffle', () => playList(list, 0, true)), h('span', { class: 'sp' }),
    sortSel2('songs', [['artist', 'Artista'], ['title', 'Título'], ['album', 'Álbum'], ['year', 'Año'], ['added', 'Agregadas'], ['plays', 'Más escuchadas']]));
  page.append(songList(list, { sort: s, onSort: k => { S.sort.songs = [k, s[0] === k ? -s[1] : 1]; saveS(); render(false, true); } }));
}
function sortSel2(key, opts) {
  const cur = S.sort[key] || ['artist', 1];
  const s = h('select', { class: 'sel', 'aria-label': 'Ordenar', onchange: e => { const k = e.target.value; S.sort[key] = [k, k === 'added' || k === 'plays' ? -1 : 1]; saveS(); render(false, true); } });
  opts.forEach(([v, l]) => s.append(h('option', { value: v, selected: cur[0] === v ? true : null }, l))); return s;
}

/* ---------- Artistas y Álbumes ---------- */
function artistPlays(r) { return r.tracks.reduce((x, i) => x + plays(i), 0); }
function featuredArtist() {
  // el recomendado cambia cada día: entre los que más escuchas, o entre los que tienen más discos si aún no escuchas nada
  const day = Math.floor(Date.now() / 864e5), heard = LIB.artists.filter(r => artistPlays(r) > 0);
  const pool = (heard.length >= 3 ? heard.sort((a, b) => artistPlays(b) - artistPlays(a)).slice(0, 12) : LIB.artists.filter(r => r.albums.length >= 2 && r.cover)).slice();
  if (!pool.length) return LIB.artists[0];
  return pool[hash(day + 'f') % pool.length];
}
function featCard(r) {
  const bg = h('i', { class: 'bg' }), cv = coverBox('cv', r.cover, r.name, true);
  if (r.cover) coverURL(r.cover, true).then(u => { if (u) bg.style.backgroundImage = `url("${u}")`; });
  const bio = h('p'), all = artistTracks(r);
  bio.textContent = `${plural(r.albums.length, 'álbum', 'álbumes')} y ${plural(all.length, 'canción', 'canciones')} en tu biblioteca.`;
  const card = h('div', { class: 'feat', tabindex: 0 }, bg, cv, h('div', null, h('p', { class: 'k' }, 'Recomendado para ti'), h('h3', null, r.name), bio,
    h('div', { class: 'bar', style: { margin: 0 } }, pill('Reproducir', 'play', e => { e.stopPropagation(); playList(all); }, 'pri'), pill('Aleatorio', 'shuffle', e => { e.stopPropagation(); playList(all, 0, true); }))));
  WEB.artist(r).then(w => { if (!w || !card.isConnected) return; if (w.bio && S.wWiki !== false) bio.textContent = w.bio.split('. ').slice(0, 2).join('. ') + '.'; if (w.img && S.wPhoto !== false) { bg.style.backgroundImage = `url("${w.img}")`; const im = h('img', { src: w.img, alt: '', class: 'ok', style: { objectPosition: 'center 25%' } }); cv.append(im); } });
  card.addEventListener('click', () => go({ v: 'artist', k: r.key }));
  GRAV.hold(card, e => ctxTracks(e, all, r.name, { artist: r }));
  return card;
}
function vArtists() {
  const k = S.sort.artists, list = LIB.artists.slice().sort(k === 'count' ? (a, b) => b.tracks.length - a.tracks.length : k === 'plays' ? (a, b) => artistPlays(b) - artistPlays(a) : (a, b) => cmp(a.name, b.name));
  header('Artistas', plural(list.length, 'artista', 'artistas'));
  if (list.length > 6) {
    page.append(featCard(featuredArtist()));
    // filas por género: los géneros con más artistas, cada uno con sus artistas
    const byG = new Map(); LIB.artists.forEach(r => { const g = new Map(); r.tracks.forEach(i => { const gi = LIB.tracks[i].gi; g.set(gi, (g.get(gi) || 0) + 1); }); const top = [...g.entries()].sort((a, b) => b[1] - a[1])[0]; if (!top) return; if (!byG.has(top[0])) byG.set(top[0], []); byG.get(top[0]).push(r); });
    [...byG.entries()].filter(e => e[1].length >= 3).sort((a, b) => b[1].length - a[1].length).slice(0, 5).forEach(([gi, rs]) => {
      page.append(h('h2', null, LIB.genres[gi].name, h('span', { class: 'more', onclick: () => go({ v: 'genre', k: LIB.genres[gi].key }) }, 'Ver género')));
      page.append(gridOf(rs.sort((a, b) => artistPlays(b) - artistPlays(a) || b.tracks.length - a.tracks.length).slice(0, 16), artistCard, 'grid row'));
    });
  }
  page.append(h('div', { class: 'bar', style: { marginTop: '34px' } }, h('h2', { style: { margin: 0 } }, 'Todos, de la A a la Z'), h('span', { class: 'sp' }), sortSel('artists', [['name', 'Nombre'], ['count', 'Más canciones'], ['plays', 'Más escuchados']]), viewSeg('artists')));
  if (S.view.artists === 'list') page.append(gridOf(list, r => listRow(r.cover, r.name, r.name, `${plural(r.albums.length, 'álbum', 'álbumes')}, ${plural(r.tracks.length, 'canción', 'canciones')}`, '', () => go({ v: 'artist', k: r.key }), true, e => ctxTracks(e, artistTracks(r), r.name, { artist: r })), 'lrows'));
  else page.append(gridOf(list, artistCard));
}
function vAlbums() {
  const k = S.sort.albums;
  const f = { title: (a, b) => cmp(a.t, b.t), year: (a, b) => b.y - a.y || cmp(a.t, b.t), added: (a, b) => b.added - a.added, plays: (a, b) => albumPlays(b) - albumPlays(a), artist: (a, b) => cmp(a.a, b.a) || a.y - b.y || cmp(a.t, b.t) }[k] || ((a, b) => cmp(a.a, b.a));
  const list = LIB.albums.slice().sort(f);
  header('Álbumes', plural(list.length, 'álbum', 'álbumes'), h('span', { class: 'sp' }), sortSel('albums', [['artist', 'Artista'], ['title', 'Título'], ['year', 'Año'], ['added', 'Agregados hace poco'], ['plays', 'Más escuchados']]), viewSeg('albums'));
  if (S.view.albums === 'list') page.append(gridOf(list, al => listRow(al.cover, al.t, al.t, al.a, [al.y || '', plural(al.tracks.length, 'canción', 'canciones')].filter(Boolean).join(', '), () => go({ v: 'album', k: al.key }), false, e => ctxTracks(e, al.tracks, al.t, { album: al })), 'lrows'));
  else page.append(gridOf(list, al => albumCard(al)));
}
// una fecha de MusicBrainz (2000, 2000-05 o 2000-05-02) dicha como se dice
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const fmtDay = d => { const [y, m, dd] = String(d).split('-'); if (dd) return `el ${+dd} de ${MESES[+m - 1]} de ${y}`; if (m) return `en ${MESES[+m - 1]} de ${y}`; return `en ${y}`; };
// pinta el disco con el color que dice Discogs
// una línea sobre el vinilo: el color que tomó el disco, de qué edición, y cuántas más hay
function vinylLine(v) {
  if (v.novinyl) return 'Sin edición en vinilo conocida';
  const c = v.name + (v.fxName ? ' ' + v.fxName : '');
  if (v.name === 'negro') return `Vinilo negro${v.from ? ' desde ' + v.from : ''}`;
  const more = v.colors && v.colors.length > 1 ? `, también ${v.colors.slice(1, 3).join(' y ')}` : '';
  return `Vinilo ${c}${v.ed ? ' (' + v.ed.slice(0, 40) + ')' : ''}${v.from ? ' ' + v.from : ''}${more}`;
}
function setVinyl(el, v, al) {
  el.classList.remove('clear', 'splatter', 'marble', 'swirl', 'galaxy', 'real');
  const lbl = el.querySelector('span'); if (lbl) lbl.replaceChildren();
  if (!v || v.none || v.novinyl || S.wVinyl === false) { el.style.removeProperty('--vc'); return; }
  el.style.setProperty('--vc', v.hex); if (v.clear) el.classList.add('clear'); if (v.fx && v.fx !== 'picture') el.classList.add(v.fx);
  // existe en vinilo: la etiqueta del centro es de papel con el nombre, no la portada
  el.classList.add('real'); if (lbl && al) lbl.append(h('b', null, al.t), h('i', null, al.a));
}
function vAlbum(st) {
  const al = LIB.albums[LIB.albumKey.get(st.k)]; if (!al) return gone();
  glow(al.cover);
  const r = LIB.artists[LIB.tracks[al.tracks[0]].ar];
  // el vinilo vive detrás de la portada: asoma cuando el disco suena y sale entero con "Ver el vinilo"
  const disc = h('div', { class: 'vinyl', 'aria-hidden': 'true' }, h('span'));
  if (al.cover) coverURL(al.cover).then(u => { if (u) disc.style.setProperty('--art', `url("${u}")`); });
  const art = h('div', { class: 'vart' + (curT() && curT().al === al.i ? ' peek' : ''), 'data-al': al.i }, disc, coverBox('cv', al.cover, al.t, true));
  // el disco gira solo si suena este álbum, y frena con peso al pausar
  GRAV.spin(disc, () => P.playing && !!curT() && curT().al === al.i, 9);
  const hero = h('div', { class: 'hero' }, art, h('div', null, h('p', { class: 'k' }, 'Álbum'), h('h1', { class: 'title' }, al.t),
    h('p', { class: 'sub' }, h('a', { onclick: () => go({ v: 'artist', k: r.key }) }, al.a), [al.y || null, plural(al.tracks.length, 'canción', 'canciones'), fmtLong(al.d), al.g].filter(Boolean).map(x => `, ${x}`).join(''))));
  page.append(hero);
  const facts = h('div', { class: 'facts' }), bio = h('p', { class: 'bio' }), more = h('span'), cred = h('span');
  hero.lastChild.append(facts);
  const fill = w => { if (!w || !hero.isConnected) return; const mbOn = S.wMb !== false; const f = mbOn ? [w.type === 'Album' ? 'Álbum de estudio' : w.type === 'EP' ? 'EP' : w.type === 'Single' ? 'Sencillo' : w.type, w.date ? `Salió ${fmtDay(w.date)}` : null, w.label || null, al.discs > 1 ? `${al.discs} discos` : null, ...(w.genres || [])].filter(Boolean) : []; const vc = WEB.peekVinyl(al); if (vc && S.wVinyl !== false) f.push(vinylLine(vc)); facts.replaceChildren(...f.map(x => h('span', null, x))); if (w.bio && S.wWiki !== false) { bio.textContent = w.bio; if (w.bioUrl) more.replaceChildren(h('a', { class: 'bio-more', onclick: () => openURL(w.bioUrl) }, 'Leer más en Wikipedia')); } cred.replaceChildren(credit(w, 'MusicBrainz')); };
  const paint = v => { if (!v || !disc.isConnected) return; setVinyl(disc, v, al); fill(WEB.peekAlbum(al)); };
  fill(WEB.peekAlbum(al)); paint(WEB.peekVinyl(al)); WEB.album(al).then(w => { fill(w); return WEB.vinyl(al); }).then(paint);
  page.append(bio, more);
  page.append(h('div', { class: 'bar' }, pill('Reproducir', 'play', () => playList(al.tracks), 'pri'), pill('Aleatorio', 'shuffle', () => playList(al.tracks, 0, true)), pill('Groma', 'groma', () => { if (!al.tracks.includes(P.items[P.pos])) playList(al.tracks); setGroma(!P.groma); }),
    pill('Ver el vinilo', 'disc', () => art.classList.toggle('out')), HAS && S.web !== false ? pill('Guardar en tus archivos', 'edit', () => saveToFiles(al)) : null, h('button', { class: 'ibtn', 'aria-label': 'Más opciones', html: ICON.more, onclick: e => ctxTracks(e, al.tracks, al.t, { album: al }) })));
  if (al.discs > 1) {
    const by = new Map(); al.tracks.forEach(i => { const d = LIB.tracks[i].dn; if (!by.has(d)) by.set(d, []); by.get(d).push(i); });
    by.forEach((list, d) => { page.append(h('p', { class: 'disc' }, `Disco ${d}`)); page.append(songList(list, { album: true, trackNo: true, playList: al.tracks })); });
  } else page.append(songList(al.tracks, { album: true, trackNo: true }));
  const moreAl = r.albums.filter(i => i !== al.i).map(i => LIB.albums[i]);
  if (moreAl.length) { page.append(h('h2', null, `Más de ${r.name}`)); page.append(gridOf(moreAl, a => albumCard(a), 'grid row')); }
  page.append(cred);
}
function vArtist(st) {
  const r = LIB.artists[LIB.artistKey.get(st.k)]; if (!r) return gone();
  const all = artistTracks(r);
  const art = h('i', { class: 'art' }), soft = h('i', { class: 'soft' });
  const showImg = u => { const im = new Image(); im.onload = () => { art.style.backgroundImage = `url("${u}")`; art.classList.add('ok'); soft.style.backgroundImage = `url("${u}")`; }; im.src = u; };
  if (r.cover) coverURL(r.cover, true).then(u => { if (u && !art.classList.contains('web')) showImg(u); });
  const bio = h('p', { class: 'bio' }), more = h('span'), facts = h('div', { class: 'facts' }), cred = h('span');
  const hero = h('div', { class: 'ahero' }, soft, art, h('p', { class: 'k' }, 'Artista'), h('h1', { class: 'title' }, r.name),
    h('p', { class: 'sub' }, `${plural(r.albums.length, 'álbum', 'álbumes')}, ${plural(all.length, 'canción', 'canciones')} en tu biblioteca`), facts, bio, more,
    h('div', { class: 'bar' }, pill('Reproducir', 'play', () => playList(all), 'pri'), pill('Aleatorio', 'shuffle', () => playList(all, 0, true)), pill('Groma', 'groma', () => { if (!all.includes(P.items[P.pos])) playList(all, 0, true); setGroma(!P.groma); })), cred);
  page.append(hero);
  const fill = w => {
    if (!w || !hero.isConnected) return;
    if (w.img && S.wPhoto !== false) { art.classList.add('web'); showImg(w.img); }
    const f = S.wMb === false ? [] : [w.type === 'Group' ? 'Grupo' : w.type === 'Person' ? 'Solista' : null, w.country, w.begin ? `Desde ${w.begin.slice(0, 4)}` : null, ...(w.tags || [])].filter(Boolean);
    facts.replaceChildren(...f.map(x => h('span', null, x)));
    if (w.bio && S.wWiki !== false) { bio.textContent = w.bio; if (w.bioUrl) more.replaceChildren(h('a', { class: 'bio-more', onclick: () => openURL(w.bioUrl) }, 'Leer más en Wikipedia')); }
    cred.replaceChildren(credit(w, 'MusicBrainz'));
  };
  fill(WEB.peekArtist(r)); WEB.artist(r).then(fill);
  const top = all.slice().sort((a, b) => plays(b) - plays(a)).slice(0, 5);
  page.append(h('h2', null, top.some(i => plays(i) > 0) ? 'Lo que más escuchas' : 'Canciones'));
  page.append(songList(top));
  page.append(h('h2', null, 'Álbumes')); page.append(gridOf(r.albums.map(i => LIB.albums[i]), a => albumCard(a)));
  if (all.length > 5) { page.append(h('h2', null, 'Todas las canciones')); page.append(songList(all)); }
}
function gone() { page.append(h('div', { class: 'empty' }, h('b', null, 'Esto ya no está en tu biblioteca'), 'Puede que lo hayas movido o borrado de la carpeta.', h('br'), pill('Ir al inicio', null, () => go({ v: 'home' }), 'pri'))); }

/* ---------- Géneros ---------- */
function genreTile(g) {
  const [c1, c2] = PH_COLORS[hash(g.name) % PH_COLORS.length];
  const t = h('div', { class: 'tile', tabindex: 0, style: { '--c1': c1, '--c2': c2 } }, h('b', null, g.name), h('span', null, plural(g.tracks.length, 'canción', 'canciones')));
  if (g.cover) coverURL(g.cover).then(u => { if (u) { const im = h('img', { src: u, alt: '' }); im.onload = () => im.classList.add('ok'); t.append(im); } });
  t.addEventListener('click', () => go({ v: 'genre', k: g.key })); t.addEventListener('keydown', e => { if (e.key === 'Enter') go({ v: 'genre', k: g.key }); });
  GRAV.hold(t, e => ctxTracks(e, g.tracks, g.name, {}));
  return t;
}
function vGenres() {
  const list = LIB.genres.slice().sort(S.sort.genres === 'name' ? (a, b) => cmp(a.name, b.name) : (a, b) => b.tracks.length - a.tracks.length);
  header('Géneros', plural(list.length, 'género', 'géneros'), h('span', { class: 'sp' }), sortSel('genres', [['count', 'Más canciones'], ['name', 'Nombre']]), viewSeg('genres'));
  if (S.view.genres === 'list') page.append(gridOf(list, g => listRow(g.cover, g.name, g.name, plural(g.albums.length, 'álbum', 'álbumes'), plural(g.tracks.length, 'canción', 'canciones'), () => go({ v: 'genre', k: g.key }), false, e => ctxTracks(e, g.tracks, g.name, {})), 'lrows'));
  else page.append(gridOf(list, genreTile, 'tiles'));
}
function vGenre(st) {
  const g = LIB.genres[LIB.genreKey.get(st.k)]; if (!g) return gone();
  glow(g.cover);
  const list = sortTracks(g.tracks, ['artist', 1]);
  header(g.name, `${plural(g.albums.length, 'álbum', 'álbumes')}, ${plural(list.length, 'canción', 'canciones')}`, pill('Reproducir', 'play', () => playList(list), 'pri'), pill('Aleatorio', 'shuffle', () => playList(list, 0, true)), pill('Groma', 'groma', () => { playList(list, 0, true); setGroma(true); }));
  page.append(h('h2', null, 'Álbumes')); page.append(gridOf(g.albums.map(i => LIB.albums[i]).sort((a, b) => cmp(a.a, b.a)), a => albumCard(a), 'grid row'));
  page.append(h('h2', null, 'Canciones')); page.append(songList(list));
}

/* ---------- Carpetas: el árbol de tu disco ---------- */
function vFolders() {
  header('Carpetas', LIB.tree.length ? 'Tu música como está en tu disco.' : null, h('span', { class: 'sp' }), pill('Agregar carpeta', 'plus', () => NATIVE && NATIVE.addFolder()));
  const tree = h('div', { class: 'tree' });
  const draw = () => {
    tree.replaceChildren();
    const walk = (n, depth) => {
      const kids = [...n.kids.values()].sort((a, b) => cmp(a.name, b.name)), open = !!S.tree[n.path];
      const ch = h('button', { class: 'ch' + (open ? ' open' : '') + (kids.length ? '' : ' none'), 'aria-label': open ? 'Cerrar' : 'Abrir', html: ICON.chev, onclick: e => { e.stopPropagation(); S.tree[n.path] = !open; saveS(); draw(); } });
      const row = h('div', { class: 'tnode', style: { paddingLeft: depth * 18 + 'px' }, tabindex: 0 }, ch, h('span', { html: ICON.folder, style: { display: 'grid' } }), h('b', null, n.name), h('span', null, num(n.count)));
      row.addEventListener('click', () => go({ v: 'folder', k: n.path }));
      GRAV.hold(row, e => ctxTracks(e, nodeTracks(n), n.name, {}));
      tree.append(row);
      if (open) kids.forEach(k => walk(k, depth + 1));
    };
    LIB.tree.forEach(n => walk(n, 0));
  };
  draw(); page.append(tree);
}
function vFolder(st) {
  const n = findNode(st.k); if (!n) return gone();
  const list = nodeTracks(n).sort((a, b) => cmp(LIB.tracks[a].path, LIB.tracks[b].path));
  const firstCover = list.map(i => LIB.albums[LIB.tracks[i].al].cover).find(Boolean); glow(firstCover);
  header(n.name, n.path, pill('Reproducir', 'play', () => playList(list), 'pri'), pill('Aleatorio', 'shuffle', () => playList(list, 0, true)));
  const kids = [...n.kids.values()].sort((a, b) => cmp(a.name, b.name));
  if (kids.length) { page.append(h('h2', null, 'Carpetas')); const t = h('div', { class: 'tree' }); kids.forEach(k => { const r = h('div', { class: 'tnode', tabindex: 0 }, h('span'), h('span', { html: ICON.folder, style: { display: 'grid' } }), h('b', null, k.name), h('span', null, num(k.count))); r.addEventListener('click', () => go({ v: 'folder', k: k.path })); t.append(r); }); page.append(t); }
  page.append(h('h2', null, 'Canciones')); page.append(songList(list));
}

/* ---------- Para ti ---------- */
function vUnplayed() {
  const list = LIB.order.filter(i => !plays(i)).sort((a, b) => LIB.tracks[b].added - LIB.tracks[a].added);
  header('Por escuchar', list.length ? `${plural(list.length, 'canción que aún no suena', 'canciones que aún no suenan')} en Groma, de la más nueva a la más vieja.` : 'Ya escuchaste todo lo que hay en tu biblioteca.', list.length ? pill('Reproducir', 'play', () => playList(list), 'pri') : null, list.length ? pill('Aleatorio', 'shuffle', () => playList(list, 0, true)) : null);
  if (list.length) page.append(songList(list));
}
let MIX = null;
function makeMix() {
  // tus géneros más escuchados (o los que más tienes si aún no escuchas nada), mezclados
  const score = new Map(); LIB.genres.forEach(g => score.set(g.i, g.tracks.reduce((s, i) => s + plays(i), 0) * 3 + g.tracks.length * 0.02));
  const gs = [...score.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4).map(e => e[0]);
  const pool = gs.flatMap(g => LIB.genres[g].tracks);
  MIX = { list: shuffled(pool).slice(0, 80), genres: gs.map(g => LIB.genres[g].name) };
}
function vMix() {
  if (!MIX) makeMix();
  header('Tu mix', `Con lo que más suena en tu biblioteca: ${MIX.genres.join(', ')}.`, pill('Reproducir', 'play', () => playList(MIX.list), 'pri'), pill('Hacer otro', null, () => { makeMix(); render(false); }));
  page.append(songList(MIX.list));
}
document.querySelectorAll('#nav2 button').forEach(b => b.addEventListener('click', () => {
  const a = b.dataset.act;
  if (a === 'unplayed' || a === 'mix') go({ v: a });
  else if (a === 'shuffle') { if (LIB.tracks.length) playList(LIB.order, 0, true); }
  else if (a === 'groma') { if (P.pos < 0 && LIB.tracks.length) playList(LIB.order, 0, true); setGroma(!P.groma); }
}));

/* ---------- Buscar ---------- */
let qT = 0;
$('q').addEventListener('input', () => { clearTimeout(qT); qT = setTimeout(() => { const q = $('q').value.trim(); if (q) go({ v: 'search', q }, here().v === 'search'); else if (here().v === 'search') back(); }, 110); });
$('q').addEventListener('keydown', e => { if (e.key === 'Escape') { $('q').value = ''; $('q').blur(); closeFind(); if (here().v === 'search') back(); } if (e.key === 'Enter') { const r = lists[0]; if (r && r.list.length) playList(r.list, 0); } });
function openFind() { $('finder').classList.add('open'); $('sbtn').setAttribute('aria-expanded', 'true'); $('q').tabIndex = 0; setTimeout(() => $('q').focus(), 30); }
function closeFind() { $('finder').classList.remove('open'); $('sbtn').setAttribute('aria-expanded', 'false'); $('q').tabIndex = -1; }
$('sbtn').addEventListener('click', () => $('finder').classList.contains('open') ? ($('q').value ? $('q').focus() : closeFind()) : openFind());
$('q').addEventListener('blur', () => { if (!$('q').value) setTimeout(closeFind, 120); });
function vSearch(st) {
  const words = norm(st.q).split(/\s+/).filter(Boolean), hit = s => words.every(w => s.includes(w));
  const ar = LIB.artists.filter(r => hit(r.s)).sort((a, b) => b.tracks.length - a.tracks.length).slice(0, 12);
  const al = LIB.albums.filter(a => hit(a.s)).slice(0, 18);
  const tr = LIB.order.filter(i => hit(LIB.tracks[i].s)).slice(0, 400);
  header(`“${st.q}”`, ar.length + al.length + tr.length ? null : 'No encontré nada con eso en tu biblioteca. Prueba con otra palabra.');
  if (ar.length) { page.append(h('h2', null, 'Artistas')); page.append(gridOf(ar, artistCard, 'grid row')); }
  if (al.length) { page.append(h('h2', null, 'Álbumes')); page.append(gridOf(al, a => albumCard(a), 'grid row')); }
  if (tr.length) { page.append(h('h2', null, 'Canciones', h('span', { class: 'more' }, tr.length === 400 ? 'Primeras 400' : plural(tr.length, 'canción', 'canciones')))); page.append(songList(tr)); }
}

/* ---------- guardar en tus archivos: lo que hay ahora al lado de lo nuevo, y tú marcas qué escribir ---------- */
async function saveToFiles(al) {
  const w = await WEB.album(al); const first = LIB.tracks[al.tracks[0]];
  if (!w) { toast('No encontré este álbum en MusicBrainz. Revisa Ajustes > Datos de internet.'); return; }
  let cur = {}; try { cur = await invoke('read_tag_fields', { path: first.path }); } catch (e) { toast('No pude leer las etiquetas de este álbum: ' + e); return; }
  const cap = s => String(s || '').replace(/(^|[\s-])\p{L}/gu, m => m.toUpperCase());
  const rows = [
    ['album_artist', 'Artista del álbum', cur.album_artist || first.aa || '', w.artist || ''],
    ['year', 'Año', cur.year || '', (w.date || '').slice(0, 4)],
    ['genre', 'Género', cur.genre || '', (w.genres || []).slice(0, 2).map(cap).join(', ')],
    ['label', 'Sello', cur.label || '', w.label || '']
  ].filter(r => r[3] && r[3].trim().toLowerCase() !== String(r[2]).trim().toLowerCase());
  const caa = w.mbid ? `https://coverartarchive.org/release-group/${w.mbid}/front-500` : null;
  const picks = new Map(rows.map(r => [r[0], r[0] !== 'label']));
  const tbl = h('table', { class: 'tagtbl' }, h('tr', null, h('th'), h('th', null, 'Campo'), h('th', null, 'Ahora en el archivo'), h('th', null, 'Nuevo')),
    ...rows.map(r => { const ck = h('input', { type: 'checkbox', 'aria-label': r[1] }); ck.checked = picks.get(r[0]); ck.onchange = () => picks.set(r[0], ck.checked);
      return h('tr', null, h('td', null, ck), h('td', null, r[1]), h('td', { class: r[2] ? 'old' : 'old none' }, r[2] || 'vacío'), h('td', { class: 'new' }, r[3], h('span', { class: 'src' }, 'MusicBrainz'))); }));
  const coverCk = h('input', { type: 'checkbox', 'aria-label': 'Portada' }); coverCk.checked = !cur.has_cover;
  const oldCv = coverBox('cvx', al.cover, al.t, true), newCv = h('div', { class: 'cvx new' }, h('small', null, 'Buscando…'));
  if (caa) invoke('web_image', { url: caa }).then(u => { newCv.replaceChildren(h('img', { src: u, alt: '' })); }).catch(() => { newCv.replaceChildren(h('small', null, 'Sin portada en Cover Art Archive')); coverCk.checked = false; coverCk.disabled = true; });
  else { coverCk.checked = false; coverCk.disabled = true; }
  const body = h('div', { class: 'tagdlg' },
    h('p', { class: 'sub' }, `Encontré datos de este álbum en MusicBrainz. Marca lo que quieres escribir en ${plural(al.tracks.length, 'canción', 'canciones')}. Solo cambian etiquetas y la portada que va dentro del archivo: no se renombra, mueve ni borra nada.`),
    h('div', { class: 'tagalb' }, oldCv, h('span', { class: 'arrow' }, '→'), newCv, h('label', { class: 'chk' }, coverCk, ' Poner esta portada')),
    rows.length ? tbl : h('p', { class: 'sub' }, 'Las etiquetas ya coinciden con MusicBrainz.'),
    h('p', { class: 'note' }, 'Antes de escribir, Groma guarda una copia de las etiquetas de ahora en sus datos. Puedes deshacerlo en Ajustes > Datos de internet.'));
  confirmBox('Guardar en tus archivos', body, `Guardar en ${plural(al.tracks.length, 'archivo', 'archivos')}`, async () => {
    const req = { paths: [...new Set(al.tracks.map(i => LIB.tracks[i].path))], title: `${al.t}, ${al.a}`, cover_url: coverCk.checked && caa ? caa : null };
    rows.forEach(r => { if (picks.get(r[0])) req[r[0]] = r[3]; });
    if (!req.cover_url && !rows.some(r => picks.get(r[0]))) { toast('No marcaste nada, así que no cambié nada.'); return; }
    toast('Guardando en tus archivos…');
    try { const res = await invoke('write_tags', { w: req }); const n = +String(res).split('|')[1] || 0; toast(`Listo: guardé los datos en ${plural(n, 'archivo', 'archivos')}. Puedes deshacerlo en Ajustes > Datos de internet.`); if (NATIVE) NATIVE.rescan(false); }
    catch (e) { toast('No pude guardar. No cambié ningún archivo que no se pudiera respaldar. ' + e); }
  });
}

/* ---------- Sonando: la cápsula se abre en toda la ventana y vuelve a cerrarse en ella ---------- */
const cleanLrc = s => String(s).replace(/^\[(ar|ti|al|by|offset|length|re|ve):.*\]\s*$/gim, '').replace(/\[\d+:\d+(\.\d+)?\]/g, '').replace(/\n{3,}/g, '\n\n').trim();
// la letra con sus tiempos, si los trae: [{ t: segundos, s: línea }]
function parseLrc(raw) {
  const out = []; String(raw || '').split(/\r?\n/).forEach(l => { const m = [...l.matchAll(/\[(\d+):(\d+(?:\.\d+)?)\]/g)]; if (!m.length) return; const txt = l.replace(/\[[^\]]*\]/g, '').trim(); m.forEach(x => out.push({ t: +x[1] * 60 + +x[2], s: txt })); });
  return out.length > 2 ? out.sort((a, b) => a.t - b.t) : null;
}
const LYR = new Map();
async function lyricsFull(t) {
  if (LYR.has(t.path)) return LYR.get(t.path);
  let raw = t.lyr || null;
  if (!raw || !parseLrc(raw)) { try { if (HAS) { const f = await invoke('read_lrc', { path: t.path }); if (f) raw = f; } } catch (e) {} }
  if (!parseLrc(raw) && S.web !== false && S.lyricsSrc !== 'Solo el archivo') {
    try { const j = await netJSON(`https://lrclib.net/api/get?artist_name=${encodeURIComponent(t.a)}&track_name=${encodeURIComponent(t.t)}&album_name=${encodeURIComponent(t.alName)}&duration=${Math.round(t.d)}`); raw = j.syncedLyrics || raw || j.plainLyrics || null; } catch (e) {}
  }
  const v = raw ? { plain: cleanLrc(raw), synced: parseLrc(raw) } : null; LYR.set(t.path, v); return v;
}
const lyrics = t => lyricsFull(t).then(v => v && v.plain);
const NOW = (() => {
  // Sonando en grande, como lo hacen los reproductores buenos: portada, título, avance y controles.
  // Lo demás (letra, información y lo que sigue) vive a la derecha, uno a la vez, y se elige abajo.
  const bg = h('i', { class: 'nbg' });
  const disc = h('div', { class: 'ndisc', 'aria-hidden': 'true' }, h('span'));
  const cover = h('div', { class: 'ncv' });
  const title = h('h2', { class: 'nt' }), artist = h('a', { class: 'na' }), album = h('a', { class: 'nal' });
  const fill = h('b'), seek = h('div', { class: 'track', role: 'slider', tabindex: 0, 'aria-label': 'Avance de la canción' }, h('i', null, fill));
  const tNow = h('span'), tEnd = h('span', { class: 'e' });
  const btn = (icon, label, act, cls) => { const b = h('button', { class: cls || '', 'aria-label': label, html: icon, onclick: act }); return b; };
  const pp = btn(ICON.play, 'Reproducir', () => toggle(), 'pp');
  const stageLines = h('div', { class: 'nstl' }), stage = h('div', { class: 'nstage', 'aria-live': 'off' }, stageLines);
  const miniCv = h('div', { class: 'nmcv' }), miniT = h('b'), miniA = h('span'), mini = h('div', { class: 'nmini' }, miniCv, h('div', null, miniT, miniA));
  let LY = null, curLine = -1;
  const lyr = h('div', { class: 'nlyr' }), upnext = h('div', { class: 'nup' }), infoP = h('div', { class: 'ninfo2' });
  // volumen: un altavoz que muestra el nivel y una barra con imanes en 0, 25, 50, 75 y 100
  const vfill = h('b'), vpct = h('span', { class: 'mv-pct' }), vtrack = h('div', { class: 'track mv-track', role: 'slider', tabindex: 0, 'aria-label': 'Volumen' }, h('i', null, vfill), vpct);
  const VIC = lv => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M4 9.5h3.2L12 5.5v13l-4.8-4H4z" fill="currentColor" stroke="none"/>${lv === 0 ? '<path d="M16 9.5l5 5M21 9.5l-5 5"/>' : `<path d="M15.5 9.2a3.6 3.6 0 0 1 0 5.6" opacity="${lv > 0 ? 1 : .25}"/><path d="M17.8 7a6.8 6.8 0 0 1 0 10" opacity="${lv > .34 ? 1 : .25}"/><path d="M20 4.8a9.9 9.9 0 0 1 0 14.4" opacity="${lv > .67 ? 1 : .25}"/>`}</svg>`;
  const vic = h('button', { class: 'mv-ic', 'aria-label': 'Silenciar', onclick: () => { if (S.muted || S.vol === 0) { setVol(S.vol || .5); } else { S.muted = true; deck.volume = 0; saveS(); } paintVol(); } });
  const vol2 = h('div', { class: 'mvol' }, vic, vtrack);
  function paintVol() { const v = S.muted ? 0 : S.vol; vfill.style.width = v * 100 + '%'; vpct.textContent = Math.round(v * 100); vpct.style.left = v * 100 + '%'; vic.innerHTML = VIC(v); vic.setAttribute('aria-label', v === 0 ? 'Activar sonido' : 'Silenciar'); vtrack.setAttribute('aria-valuenow', Math.round(v * 100)); }
  const magnet = f => { const near = Math.round(f * 4) / 4; return Math.abs(f - near) < .035 ? near : f; };
  // arriba, al centro: una manija. Tócala o arrástrala hacia abajo para volver a la cápsula
  const grab = h('button', { class: 'ngrab', 'aria-label': 'Cerrar Sonando (Esc)', onclick: () => hide() }, h('i'));
  const PANES = [['lyr', 'Letra', '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M5 6h10M5 10h14M5 14h8M5 18h11"/></svg>'], ['info', 'Información', ICON.info], ['q', 'A continuación', ICON.queue]];
  if (!S.nowPane) S.nowPane = S.nowTab === 'A continuación' ? 'q' : 'lyr';
  const paneBtns = h('div', { class: 'npanes', role: 'group', 'aria-label': 'Qué mostrar a la derecha' }, ...PANES.map(([k, label, icon]) => h('button', { 'aria-pressed': String(S.nowPane === k), 'aria-label': label, title: label, html: icon, onclick: () => setPane(S.nowPane === k ? 'none' : k) })));
  const moreBtn = h('button', { class: 'nmore', 'aria-label': 'Más opciones', title: 'Más opciones', html: ICON.more, onclick: e => menu(e) });
  const el = h('div', { class: 'now hide', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Sonando' }, bg, h('div', { class: 'nveil' }), grab, mini, stage,
    h('div', { class: 'nbody' },
      h('div', { class: 'nleft' }, h('div', { class: 'nart' }, disc, cover),
        h('div', { class: 'nmeta' }, title, h('p', null, artist, ' · ', album)),
        h('div', { class: 'prog nprog' }, tNow, seek, tEnd),
        h('div', { class: 'ctl nctl' }, btn(ICON.shuffle, 'Aleatorio', () => setShuffle(!P.shuffle), 'on-dot nshuf'), btn('<svg viewBox="0 0 24 24" fill="currentColor"><path d="M6 5h2v14H6zm3.5 7L19 5v14z"/></svg>', 'Anterior', prev), pp, btn('<svg viewBox="0 0 24 24" fill="currentColor"><path d="M16 5h2v14h-2zM5 5l9.5 7L5 19z"/></svg>', 'Siguiente', () => next(false)), btn(ICON.groma, 'Groma', () => setGroma(!P.groma), 'on-dot ngroma')),
        h('div', { class: 'nbottom' }, vol2, h('div', { class: 'nright-btns' }, paneBtns, moreBtn))),
      h('div', { class: 'nright' }, lyr, infoP, upnext)));
  document.body.append(el);
  GRAV.spin(disc, () => P.playing && open, 10);
  GRAV.liquidGroup(paneBtns, 'x'); GRAV.glass(paneBtns, .8); GRAV.glass(moreBtn, .8); GRAV.pull(moreBtn, 3);
  function setPane(k) { S.nowPane = k; saveS(); paneBtns.querySelectorAll('button').forEach((b, i) => b.setAttribute('aria-pressed', String(PANES[i][0] === k))); paint(); }
  function paint() { const k = S.nowPane; el.classList.toggle('stage', k === 'lyr'); el.classList.toggle('nopane', k === 'none' || k === 'lyr'); lyr.classList.toggle('hide', k !== 'lyr'); infoP.classList.toggle('hide', k !== 'info'); upnext.classList.toggle('hide', k !== 'q'); }
  // modo vinilo: el disco pasa al frente y la portada queda detrás, como la funda
  function setVinylMode(v) { S.nowVinylMode = v; saveS(); el.classList.toggle('vmode', !!v); }
  function menu(e) {
    const t = curT(); if (!t) return; const al = LIB.albums[t.al];
    showCtx(e, t.t, [{ label: S.nowVinylMode ? 'Volver a la portada' : 'Modo vinilo', icon: 'disc', act: () => setVinylMode(!S.nowVinylMode) }, { label: 'Información de la canción', icon: 'info', act: () => setPane('info') }, '-', { label: 'Ir al álbum', icon: 'disc', act: () => { hide(); go({ v: 'album', k: al.key }); } }, { label: 'Ir al artista', icon: 'user', act: () => { hide(); go({ v: 'artist', k: LIB.artists[t.ar].key }); } }, { label: 'Limpiar la cola', icon: 'x', act: () => clearQueue() }, { label: 'Agregar a playlist…', icon: 'plus', sub: plMenu([t.i]) }]);
  }
  GRAV.hold(el.querySelector('.nart'), e => menu(e));
  // arrastrar la manija hacia abajo
  // arrastrar la manija hacia abajo: la cápsula empieza a tragarse la ventana mientras arrastras
  let gy = null, moved = false, dt = 0;
  grab.addEventListener('pointerdown', e => { gy = e.clientY; moved = false; dt = 0; grab.setPointerCapture(e.pointerId); });
  grab.addEventListener('pointermove', e => { if (gy == null) return; const d = Math.max(0, e.clientY - gy); if (d > 4) moved = true; if (!moved || S.reduce) return; dt = Math.min(.9, d / (innerHeight * .7)); frame(dt); });
  // al soltar (o si Windows corta el arrastre) termina de tragarse o vuelve a abrirse: nunca queda a medias
  const release = () => { if (gy == null) return; gy = null; if (!moved) return; if (dt > .22) hide(dt); else run(dt, 0, 260, eo, clear); };
  grab.addEventListener('pointerup', release); grab.addEventListener('pointercancel', release); grab.addEventListener('lostpointercapture', release);
  grab.addEventListener('click', e => { if (moved) { e.stopImmediatePropagation(); moved = false; } }, true);
  artist.addEventListener('click', () => { const t = curT(); if (t) { hide(); go({ v: 'artist', k: LIB.artists[t.ar].key }); } });
  album.addEventListener('click', () => { const t = curT(); if (t) { hide(); go({ v: 'album', k: LIB.albums[t.al].key }); } });
  slider(vtrack, f => { const m = magnet(f); if (m !== f && m !== S.vol && !S.reduce) vtrack.animate([{ scale: '1 1' }, { scale: '1.02 1.25' }, { scale: '1 1' }], { duration: 180, easing: 'cubic-bezier(.85,0,1,.45)' }); setVol(m); paintVol(); });
  vtrack.addEventListener('keydown', e => { if (e.key === 'ArrowRight' || e.key === 'ArrowUp') { setVol(Math.min(1, S.vol + .05)); paintVol(); e.preventDefault(); } if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') { setVol(Math.max(0, S.vol - .05)); paintVol(); e.preventDefault(); } });
  GRAV.headHole(seek);
  slider(seek, f => { seeking = true; seekAt = f; fill.style.width = f * 100 + '%'; }, f => { seeking = false; if (deck.duration) deck.currentTime = f * deck.duration; });
  let open = false;
  function sync() {
    const t = curT(); if (!t) return; const al = LIB.albums[t.al];
    title.textContent = t.t; artist.textContent = shortArtists(t.a); artist.title = t.a; album.textContent = al.t;
    cover.replaceChildren(coverBox('cvw', null, al.t)); coverURL(al.cover, true).then(u => { if (u && curT() === t) { cover.replaceChildren(h('img', { src: u, alt: '' })); GRAV.palette(u).then(c => { if (c && curT() === t) GRAV.aura(bg, c); }); disc.style.setProperty('--art', `url("${u}")`); } });
    // la letra: primero la del archivo o un .lrc al lado; si no hay y se permite, se busca en LRCLIB
    // Letra en escenario: al centro de la pantalla, la línea que suena en blanco, las que vienen tenues y las que pasaron se apagan
    miniT.textContent = t.t; miniA.textContent = `${shortArtists(t.a)} · ${al.t}`; miniCv.replaceChildren(); coverURL(al.cover).then(u => { if (u && curT() === t) miniCv.replaceChildren(h('img', { src: u, alt: '' })); });
    LY = null; curLine = -1; stageLines.replaceChildren(h('p', { class: 'nx' }, 'Buscando la letra…')); stageLines.style.transform = '';
    lyricsFull(t).then(v => { if (curT() !== t) return; LY = v; lyr.textContent = v ? v.plain : 'Esta canción no trae letra.';
      if (!v) { stageLines.replaceChildren(h('p', { class: 'nx' }, 'Esta canción no trae letra.')); return; }
      const rows = v.synced ? v.synced.map(x => x.s || '♪') : v.plain.split(/\n/);
      stageLines.replaceChildren(...rows.map((s2, i) => { const p = h('p', { class: v.synced ? 'nl' : 'nl all' }, s2 || ' '); if (v.synced) p.addEventListener('click', () => { deck.currentTime = v.synced[i].t; }); return p; }));
      el.classList.toggle('unsynced', !v.synced); time(); });
    // Información: lo del archivo, los créditos de MusicBrainz y el vinilo de Discogs, en filas
    const ext = (t.fname.split('.').pop() || '').toUpperCase();
    const row = (k, v) => h('div', { class: 'nrow' }, h('span', null, k), h('b', null, v));
    const base = [row('Archivo', [ext, t.y || null].filter(Boolean).join(', ')), row('Escuchada', plays(t.i) ? plural(plays(t.i), 'vez', 'veces') : 'Aún sin escuchar entera')];
    const credBox = h('div'), vinBox = h('div');
    infoP.replaceChildren(h('p', { class: 'nh' }, 'Información'), ...base, credBox, vinBox);
    const showSong = w => { if (!w || curT() !== t) return; const parts = [...(w.with && w.with.length ? [['Con', w.with.join(', ')]] : []), ...(w.credits || []), ...(w.date ? [['Salió por primera vez', w.date.slice(0, 4)]] : [])]; if (parts.length) credBox.replaceChildren(h('p', { class: 'nh' }, 'Créditos'), ...parts.map(([k, v]) => row(k, v)), h('p', { class: 'credit' }, 'Datos de MusicBrainz.')); };
    WEB.song(t).then(showSong);
    const showVin = v => { if (curT() !== t) return; setVinyl(disc, v, al); if (v && !v.none) vinBox.replaceChildren(h('p', { class: 'nh' }, 'Vinilo'), row(v.novinyl ? 'Edición' : 'Color', v.novinyl ? 'No encontré una edición en vinilo' : v.name + (v.fxName ? ' ' + v.fxName : '')), ...(v.ed ? [row('Edición', v.ed)] : []), ...(v.count ? [row('Ediciones en vinilo', String(v.count))] : []), ...(v.colors && v.colors.length > 1 ? [row('Otros colores', v.colors.slice(1).join(', '))] : []), h('p', { class: 'credit' }, `Datos de ${v.src || 'MusicBrainz y Discogs'}.`)); };
    showVin(WEB.peekVinyl(al)); WEB.vinyl(al).then(showVin);
    el.classList.toggle('blackbg', S.nowBg === 'Negro'); el.classList.toggle('novinyl', !S.nowVinyl); vol2.classList.toggle('hide', !S.nowVol); paintVol();
    el.classList.toggle('vmode', !!S.nowVinylMode); paint();
    upnext.replaceChildren(...P.items.slice(P.pos + 1, P.pos + 6).map((i, k) => { const x = LIB.tracks[i]; const r = h('button', { class: 'nq', onclick: () => jump(P.pos + 1 + k) }, h('b', null, x.t), h('span', null, x.a)); return r; }));
    if (!upnext.children.length) upnext.append(h('p', { class: 'sub' }, P.groma ? 'Groma elige la siguiente del mismo género.' : 'No hay más canciones en la cola.'));
    state();
  }
  function state() {
    pp.innerHTML = P.playing ? ICON.pause : ICON.play; pp.setAttribute('aria-label', P.playing ? 'Pausar' : 'Reproducir');
    el.classList.toggle('playing', P.playing);
    el.querySelector('.nshuf').setAttribute('aria-pressed', String(P.shuffle)); el.querySelector('.ngroma').setAttribute('aria-pressed', String(P.groma));
  }
  function lineAt(c) { const L = LY && LY.synced; if (!L) return -1; let i = -1; for (let k = 0; k < L.length; k++) { if (L[k].t <= c + .15) i = k; else break; } return i; }
  function stageSync(c) { const i = lineAt(c); if (i === curLine) return; curLine = i; const ps = stageLines.children; for (let k = 0; k < ps.length; k++) { ps[k].classList.toggle('cur', k === i); ps[k].classList.toggle('past', k < i); } const p = ps[Math.max(0, i)]; if (p) stageLines.style.transform = `translateY(${(-p.offsetTop + stage.clientHeight * .3).toFixed(0)}px)`; }
  function time() { if (!open) return; const t = curT(), d = deck.duration || (t && t.d) || 0, c = deck.currentTime || 0; if (S.nowPane === 'lyr') stageSync(c); if (!seeking) fill.style.width = (d ? clamp(c / d, 0, 1) * 100 : 0) + '%'; tNow.textContent = fmt(c); tEnd.textContent = fmt(d); }
  // líquido magnético: la ventana sale de la cápsula como un chorro que se abre, y al cerrar la cápsula se la traga.
  // La forma es un embudo: abajo se angosta primero hacia la cápsula y arriba la sigue.
  const lerp = (a, b, t) => a + (b - a) * t, eo = t => 1 - Math.pow(1 - t, 3);
  function shape(t) {
    const c = $('player').getBoundingClientRect(), W = innerWidth, H = innerHeight, cr = (c.bottom - c.top) / 2;
    const eT = eo(t), eS = eo(Math.min(1, t * 1.45));
    const top = lerp(0, c.top, eT), xl = lerp(0, c.left, eT), xr = lerp(W, c.right, eT), rt = lerp(0, cr, eT);
    const bot = lerp(H, c.bottom, eS), bl = lerp(0, c.left, eS), br = lerp(W, c.right, eS), rb = lerp(0, cr, eS);
    const y1 = top + (bot - top) * .55, y2 = top + (bot - top) * .45, f = n => n.toFixed(1);
    return `path("M ${f(xl + rt)} ${f(top)} L ${f(xr - rt)} ${f(top)} Q ${f(xr)} ${f(top)} ${f(xr)} ${f(top + rt)} C ${f(xr)} ${f(y1)} ${f(br)} ${f(y2)} ${f(br)} ${f(bot - rb)} Q ${f(br)} ${f(bot)} ${f(br - rb)} ${f(bot)} L ${f(bl + rb)} ${f(bot)} Q ${f(bl)} ${f(bot)} ${f(bl)} ${f(bot - rb)} C ${f(bl)} ${f(y2)} ${f(xl)} ${f(y1)} ${f(xl)} ${f(top + rt)} Q ${f(xl)} ${f(top)} ${f(xl + rt)} ${f(top)} Z")`;
  }
  const body = () => el.querySelector('.nbody');
  function frame(t) { el.style.clipPath = shape(t); const b = body(); b.style.transform = `translateY(${(t * 22).toFixed(1)}vh) scale(${(1 - t * .35).toFixed(3)})`; b.style.opacity = (1 - Math.min(1, t * 1.6)).toFixed(3); }
  let tNowAnim = 0, raf = 0;
  function run(from, to, ms, ease, done) {
    cancelAnimationFrame(raf); const t0 = performance.now();
    const step = now => { const k = Math.min(1, (now - t0) / ms), v = from + (to - from) * ease(k); tNowAnim = v; frame(v); if (k < 1) raf = requestAnimationFrame(step); else { done && done(); } };
    raf = requestAnimationFrame(step);
  }
  const clear = () => { el.style.clipPath = ''; const b = body(); b.style.transform = ''; b.style.opacity = ''; };
  function show() {
    if (open || P.pos < 0) return; open = true; sync(); time(); el.classList.remove('hide');
    if (!S.reduce) { frame(1); run(1, 0, 640, k => eo(k), clear); }
    grab.focus({ preventScroll: true, focusVisible: false });
  }
  function hide(from = 0) {
    if (!open) { cancelAnimationFrame(raf); el.classList.add('hide'); clear(); return; } open = false;
    const end = () => { el.classList.add('hide'); clear(); };
    if (S.reduce) return end();
    // se acelera hacia la cápsula, como atraído por un imán
    run(from, 1, 480 * (1 - from) + 120, k => k * k * (3 - 2 * k) * k, end);
  }
  el.addEventListener('keydown', e => { if (e.key === 'Escape') { e.stopPropagation(); hide(); } });
  setInterval(time, 250);
  return { show, hide, sync, state, get open() { return open; } };
})();

/* ---------- playlists y Favoritas ---------- */
const FAV = 'fav';
const favPl = () => PL.find(p => p.id === FAV);
const isFav = path => { const f = favPl(); return !!(f && f.set ? f.set.has(path) : f && f.paths.includes(path)); };
function toggleFav(path) {
  let f = favPl(); if (!f) { f = { id: FAV, name: 'Favoritas', paths: [] }; PL.unshift(f); }
  const k = f.paths.indexOf(path); if (k >= 0) f.paths.splice(k, 1); else f.paths.unshift(path);
  f.set = new Set(f.paths); savePL(); renderPLs();
}
// la foto de una playlist se guarda en los datos de Groma (no en tus carpetas de música), ya reducida a 480 px
const plImg = pl => pl.img ? localStorage.getItem('groma-plimg-' + pl.id) : null;
function pickPlImg(pl, done) {
  const inp = h('input', { type: 'file', accept: 'image/*', style: { display: 'none' } }); document.body.append(inp);
  inp.addEventListener('change', () => { const f = inp.files && inp.files[0]; inp.remove(); if (!f) return; const url = URL.createObjectURL(f), im = new Image();
    im.onload = () => { const s2 = Math.min(480, im.width, im.height), c = document.createElement('canvas'); c.width = c.height = s2; const g = c.getContext('2d'), m = Math.min(im.width, im.height); g.drawImage(im, (im.width - m) / 2, (im.height - m) / 2, m, m, 0, 0, s2, s2); URL.revokeObjectURL(url);
      try { localStorage.setItem('groma-plimg-' + pl.id, c.toDataURL('image/jpeg', .86)); pl.img = true; savePL(); renderPLs(); done && done(); } catch (e) { toast('No pude guardar esa imagen. Prueba con una más liviana.'); } };
    im.onerror = () => { URL.revokeObjectURL(url); toast('Ese archivo no es una imagen que Groma pueda abrir.'); }; im.src = url; });
  inp.click();
}
function clearPlImg(pl) { localStorage.removeItem('groma-plimg-' + pl.id); pl.img = false; savePL(); renderPLs(); }
// mover canciones dentro de una playlist: las que arrastras quedan justo antes de la fila donde las sueltas
function movePl(pl, idxs, k) {
  const paths = idxs.map(i => LIB.tracks[i].path), mv = new Set(paths), target = pl.paths.map(p => LIB.byPath.get(p)).filter(i => i != null)[k];
  const tp = target != null ? LIB.tracks[target].path : null; if (tp && mv.has(tp) && paths.length === 1) return;
  const rest = pl.paths.filter(p => !mv.has(p)); let at = tp ? rest.indexOf(tp) : rest.length; if (at < 0) at = rest.length;
  const known = new Set(pl.paths); rest.splice(at, 0, ...paths.filter(p => known.has(p) || true)); pl.paths = rest; if (pl.id === FAV) pl.set = new Set(pl.paths);
  savePL(); renderPLs(); if (here().v === 'playlist' && here().k === pl.id) render(false, true);
}
function pinPl(pl, on) { pl.pin = on; savePL(); renderPLs(); toast(on ? `${pl.name} quedó fija arriba en el menú.` : `${pl.name} ya no está fija.`); }
// la mezcla de Groma como playlist: guarda lo que sonó y lo que viene, con el nombre del género
function gromaToPl(pin = true) {
  if (P.pos < 0) return toast('Pon algo a sonar primero.');
  const cur = curT(), g = LIB.genres[cur.gi], idxs = [...new Set(P.items.slice(Math.max(0, P.pos - 10)))];
  const pl = newPl(`Groma: ${g && g.name && g.name !== 'Sin género' ? g.name : cur.a}`, idxs);
  pl.desc = `Mezcla de Groma que empezó con ${cur.t}, de ${shortArtists(cur.a)}.`; pl.pin = pin; savePL(); renderPLs(); go({ v: 'playlist', k: pl.id });
}
function plTracks(pl) { return pl.paths.map(p => LIB.byPath.get(p)).filter(i => i != null); }
function addToPl(pl, idxs) {
  const have = new Set(pl.paths); let n = 0; idxs.forEach(i => { const p = LIB.tracks[i].path; if (!have.has(p)) { pl.paths.push(p); have.add(p); n++; } });
  if (pl.id === FAV) pl.set = new Set(pl.paths);
  savePL(); renderPLs(); toast(n ? `Agregué ${plural(n, 'canción', 'canciones')} a ${pl.name}.` : `Ya estaban en ${pl.name}.`);
  if (here().v === 'playlist' && here().k === pl.id) render(false, true);
}
function newPl(name, idxs) { const pl = { id: 'p' + Date.now().toString(36), name: name.slice(0, 80), paths: [] }; PL.push(pl); savePL(); if (idxs && idxs.length) addToPl(pl, idxs); else renderPLs(); return pl; }
function renderPLs() {
  const box = $('pls'); box.replaceChildren();
  [...PL.filter(p => p.id === FAV), ...PL.filter(p => p.id !== FAV && p.pin), ...PL.filter(p => p.id !== FAV && !p.pin)].forEach(pl => {
    const tr = plTracks(pl), own = plImg(pl), covers = own ? [] : [...new Set(tr.map(i => LIB.albums[LIB.tracks[i].al].cover).filter(Boolean))].slice(0, 4);
    const mo = h('span', { class: 'mo' + (covers.length === 1 || own ? ' one' : '') }); if (own) mo.append(h('img', { src: own, alt: '' })); covers.forEach(c => coverURL(c).then(u => { if (u) mo.append(h('img', { src: u, alt: '' })); }));
    if (!covers.length && !own) mo.innerHTML = `<span style="grid-column:1/-1;display:grid;place-items:center;color:var(--faint)">${pl.id === FAV ? ICON.starOn.replace('<svg', '<svg width="14" height="14"') : ICON.list.replace('<svg', '<svg width="14" height="14"')}</span>`;
    const b = h('button', { class: 'pl' + (pl.pin ? ' pin' : '') + (here().v === 'playlist' && here().k === pl.id ? ' on' : ''), 'data-id': pl.id }, mo, h('span', null, h('b', null, pl.name), h('span', null, tr.length ? plural(tr.length, 'canción', 'canciones') : 'Suelta canciones aquí')));
    b.addEventListener('click', () => go({ v: 'playlist', k: pl.id }));
    GRAV.hold(b, e => ctxPl(e, pl));
    dropTarget(b, idxs => addToPl(pl, idxs));
    box.append(b);
  });
}
$('plAdd').addEventListener('click', () => { const f = $('newpl'); f.classList.toggle('hide'); if (!f.classList.contains('hide')) $('plName').focus(); });
$('newpl').addEventListener('submit', e => { e.preventDefault(); const v = $('plName').value.trim(); if (!v) return; const pl = newPl(v); $('plName').value = ''; $('newpl').classList.add('hide'); go({ v: 'playlist', k: pl.id }); });
$('plName').addEventListener('keydown', e => { if (e.key === 'Escape') { $('newpl').classList.add('hide'); $('plName').value = ''; } });
function vPlaylist(st) {
  const pl = PL.find(p => p.id === st.k); if (!pl) return gone();
  const list = plTracks(pl); glow(list.length ? LIB.albums[LIB.tracks[list[0]].al].cover : null);
  // arriba: la foto de la playlist (la tuya o un mosaico de portadas), el nombre, la descripción y los botones
  const own = plImg(pl), covers = [...new Set(list.map(i => LIB.albums[LIB.tracks[i].al].cover).filter(Boolean))].slice(0, 4);
  const art = h('button', { class: 'plart' + (own || covers.length === 1 ? ' one' : ''), 'aria-label': pl.id === FAV ? 'Favoritas' : 'Cambiar la foto', onclick: () => pl.id !== FAV && pickPlImg(pl, () => render(false, true)) });
  if (own) art.append(h('img', { src: own, alt: '' })); else covers.forEach(c => coverURL(c, true).then(u => { if (u) art.append(h('img', { src: u, alt: '' })); }));
  if (!own && !covers.length) art.innerHTML = pl.id === FAV ? ICON.starOn : ICON.list;
  if (pl.id !== FAV) art.append(h('span', { class: 'plpick' }, 'Cambiar foto'));
  const sub = list.length ? `${plural(list.length, 'canción', 'canciones')}, ${fmtLong(list.reduce((s, i) => s + LIB.tracks[i].d, 0))}` : 'Arrastra canciones o álbumes a esta playlist en el menú, o usa “Agregar a playlist” con clic derecho.';
  page.append(h('div', { class: 'plhero' }, art, h('div', null, h('p', { class: 'k' }, pl.pin ? 'Playlist fija' : 'Playlist'), h('h1', { class: 'title' }, pl.name), pl.desc ? h('p', { class: 'pldesc' }, pl.desc) : null, h('p', { class: 'sub' }, sub),
    h('div', { class: 'bar' }, list.length ? pill('Reproducir', 'play', () => playList(list), 'pri') : null, list.length ? pill('Aleatorio', 'shuffle', () => playList(list, 0, true)) : null,
      pl.id !== FAV ? pill('Editar', 'edit', () => editPl(pl)) : null,
      pl.id !== FAV ? h('button', { class: 'ibtn', 'aria-label': 'Más opciones', html: ICON.more, onclick: e => ctxPl(e, pl) }) : null))));
  if (list.length) { page.append(h('p', { class: 'hint' }, 'Arrastra una canción sobre otra para cambiar el orden.')); page.append(songList(list, { pl })); }
}
// editar todo en un lugar: foto, nombre, descripción y si queda fija en el menú
function editPl(pl) {
  const name = h('input', { class: 'sel', style: { width: '100%', padding: '0 12px', backgroundImage: 'none' }, value: pl.name, maxlength: 80, 'aria-label': 'Nombre' });
  const desc = h('textarea', { class: 'sel', style: { width: '100%', padding: '10px 12px', height: '84px', backgroundImage: 'none', resize: 'none' }, maxlength: 300, 'aria-label': 'Descripción', placeholder: 'De qué va esta playlist (opcional)' }); desc.value = pl.desc || '';
  const pin = h('input', { type: 'checkbox' }); pin.checked = !!pl.pin;
  const body = h('div', { class: 'pledit' }, h('label', null, 'Nombre'), name, h('label', null, 'Descripción'), desc,
    h('div', { class: 'row', style: { gap: '8px', margin: '10px 0' } }, h('button', { class: 'pill', onclick: () => pickPlImg(pl, () => render(false, true)) }, 'Elegir foto…'), plImg(pl) ? h('button', { class: 'pill', onclick: () => { clearPlImg(pl); render(false, true); } }, 'Usar las portadas') : null),
    h('label', { class: 'chk' }, pin, ' Fijar arriba en el menú de la izquierda'));
  confirmBox('Editar playlist', body, 'Guardar', () => { const v = name.value.trim(); if (v) pl.name = v; pl.desc = desc.value.trim().slice(0, 300); pl.pin = pin.checked; savePL(); renderPLs(); if (here().k === pl.id) render(false, true); });
  setTimeout(() => name.focus(), 30);
}
function ctxPl(e, pl) {
  const items = [{ label: 'Reproducir', icon: 'play', act: () => playList(plTracks(pl)) }, { label: 'Aleatorio', icon: 'shuffle', act: () => playList(plTracks(pl), 0, true) }];
  if (pl.id !== FAV) items.push('-', { label: 'Editar', icon: 'edit', act: () => editPl(pl) }, { label: 'Cambiar foto', icon: 'edit', act: () => pickPlImg(pl, () => here().k === pl.id && render(false, true)) }, { label: pl.pin ? 'Dejar de fijar' : 'Fijar arriba en el menú', icon: 'list', act: () => pinPl(pl, !pl.pin) }, { label: 'Cambiar nombre', icon: 'edit', act: () => renamePl(pl) }, { label: 'Borrar playlist', icon: 'trash', act: () => confirmBox(`¿Borrar ${pl.name}?`, 'Solo se borra la lista. Tus canciones se quedan donde están.', 'Borrar', () => { PL = PL.filter(p => p !== pl); localStorage.removeItem('groma-plimg-' + pl.id); savePL(); renderPLs(); if (here().v === 'playlist' && here().k === pl.id) go({ v: 'home' }, true); toast(`Borré ${pl.name}.`); }) });
  showCtx(e, pl.name, items);
}
function renamePl(pl) {
  const inp = h('input', { class: 'sel', style: { width: '100%', padding: '0 12px', backgroundImage: 'none' }, value: pl.name, maxlength: 80, 'aria-label': 'Nombre nuevo' });
  confirmBox('Cambiar nombre', inp, 'Guardar', () => { const v = inp.value.trim(); if (v) { pl.name = v; savePL(); renderPLs(); if (here().k === pl.id) render(false, true); } });
  setTimeout(() => { inp.focus(); inp.select(); }, 30);
}
function confirmBox(title, body, okLabel, ok) {
  const veil = h('div', { class: 'dlg-veil', style: { background: 'rgba(5,5,7,.4)' } });
  const close = () => veil.remove();
  const box = h('div', { class: 'confirm', role: 'dialog', 'aria-modal': 'true' }, h('b', { style: { fontSize: '16px' } }, title), typeof body === 'string' ? h('p', null, body) : h('div', { style: { margin: '12px 0 18px' } }, body),
    h('div', { class: 'row' }, h('button', { class: 'pill', onclick: close }, 'Cancelar'), h('button', { class: 'pill ' + (okLabel === 'Borrar' ? 'danger' : 'pri'), onclick: () => { close(); ok(); } }, okLabel)));
  veil.addEventListener('click', e => { if (e.target === veil) close(); });
  veil.addEventListener('keydown', e => { if (e.key === 'Escape') close(); if (e.key === 'Enter' && e.target.tagName === 'INPUT') { close(); ok(); } });
  veil.append(box); document.body.append(veil); box.querySelector('button.pill:last-child').focus();
}

/* ---------- menú de clic derecho ---------- */
let ctxEl = null;
function hideCtx() { if (ctxEl) { const e = ctxEl; ctxEl = null; if (!S.reduce && e.animate) e.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'scale(.9)', filter: 'blur(3px)' }], { duration: 140, easing: 'ease-in' }).onfinish = () => e.remove(); else e.remove(); } }
function showCtx(e, title, items) {
  hideCtx(); e.stopPropagation && e.stopPropagation();
  const m = h('div', { class: 'ctx', role: 'menu' }, title ? h('div', { class: 'h' }, title) : null);
  const fill = list => { m.querySelectorAll('button,hr').forEach(x => x.remove()); list.forEach(it => { if (it === '-') { m.append(h('hr')); return; } const b = h('button', { role: 'menuitem' }, it.icon ? ic(it.icon) : h('span', { style: { width: '16px' } }), it.label); b.addEventListener('click', ev => { ev.stopPropagation(); if (it.sub) { fill(it.sub()); return; } hideCtx(); it.act(); }); m.append(b); }); };
  fill(items); document.body.append(m);
  const x = e.clientX != null ? e.clientX : e.target.getBoundingClientRect().left, y = e.clientY != null ? e.clientY : e.target.getBoundingClientRect().bottom;
  const r = m.getBoundingClientRect(); m.style.left = clamp(x, 8, innerWidth - r.width - 8) + 'px'; m.style.top = clamp(y, 8, innerHeight - r.height - 8) + 'px';
  if (!S.reduce && m.animate) m.animate([{ opacity: 0, transform: 'scale(.94)' }, { opacity: 1, transform: 'none' }], { duration: 180, easing: 'cubic-bezier(.16,1,.3,1)' });
  ctxEl = m; const f = m.querySelector('button'); f && f.focus({ preventScroll: true });
  m.addEventListener('keydown', ev => { const bs = [...m.querySelectorAll('button')], k = bs.indexOf(document.activeElement); if (ev.key === 'ArrowDown') { ev.preventDefault(); bs[(k + 1) % bs.length].focus(); } if (ev.key === 'ArrowUp') { ev.preventDefault(); bs[(k - 1 + bs.length) % bs.length].focus(); } if (ev.key === 'Escape') hideCtx(); });
}
document.addEventListener('pointerdown', e => { if (ctxEl && !ctxEl.contains(e.target)) hideCtx(); }, true);
const plMenu = idxs => () => [...PL.map(pl => ({ label: pl.name, icon: pl.id === FAV ? 'star' : 'list', act: () => addToPl(pl, idxs) })), '-', { label: 'Nueva playlist', icon: 'plus', act: () => { const inp = h('input', { class: 'sel', style: { width: '100%', padding: '0 12px', backgroundImage: 'none' }, maxlength: 80, placeholder: 'Nombre de la playlist', 'aria-label': 'Nombre de la playlist' }); confirmBox('Nueva playlist', inp, 'Crear', () => { const v = inp.value.trim(); if (v) newPl(v, idxs); }); setTimeout(() => inp.focus(), 30); } }];
function ctxTracks(e, idxs, title, o) {
  const items = [{ label: 'Reproducir', icon: 'play', act: () => playList(idxs) }, { label: 'Aleatorio', icon: 'shuffle', act: () => playList(idxs, 0, true) }, '-', { label: 'Suena después', icon: 'next', act: () => playNext(idxs) }, { label: 'Agregar a la cola', icon: 'queue', act: () => addQueue(idxs) }, { label: 'Agregar a playlist…', icon: 'plus', sub: plMenu(idxs) }];
  if (o.album) items.push('-', { label: `Ir a ${o.album.a}`, icon: 'user', act: () => go({ v: 'artist', k: LIB.artists[LIB.tracks[o.album.tracks[0]].ar].key }) });
  showCtx(e, title, items);
}
function ctxSong(e, i, k, o) {
  const sel = SEL.has(i) && SEL.size > 1 ? [...SEL] : [i], t = LIB.tracks[i];
  const items = [{ label: 'Reproducir', icon: 'play', act: () => sel.length > 1 ? playList(sel) : playList(o.list || lists.find(l => l.list.includes(i)).list, k) }, { label: 'Suena después', icon: 'next', act: () => playNext(sel) }, { label: 'Agregar a la cola', icon: 'queue', act: () => addQueue(sel) }, { label: 'Agregar a playlist…', icon: 'plus', sub: plMenu(sel) }];
  if (o.pl) items.push({ label: sel.length > 1 ? `Quitar ${sel.length} de ${o.pl.name}` : `Quitar de ${o.pl.name}`, icon: 'x', act: () => { const rm = new Set(sel.map(x => LIB.tracks[x].path)); o.pl.paths = o.pl.paths.filter(p => !rm.has(p)); if (o.pl.id === FAV) o.pl.set = new Set(o.pl.paths); savePL(); renderPLs(); render(false, true); } });
  if (sel.length === 1) items.push('-', { label: 'Ir al álbum', icon: 'disc', act: () => go({ v: 'album', k: LIB.albums[t.al].key }) }, { label: 'Ir al artista', icon: 'user', act: () => go({ v: 'artist', k: LIB.artists[t.ar].key }) }, { label: 'Ir a la carpeta', icon: 'folder', act: () => go({ v: 'folder', k: t.dir }) });
  showCtx(e, sel.length > 1 ? plural(sel.length, 'canción', 'canciones') : `${t.t}, ${t.a}`, items);
}

/* ---------- arrastrar canciones y álbumes a una playlist o a la cola ---------- */
let dragIdx = null;
function dragSrc(el, get, label) {
  el.addEventListener('dragstart', e => { dragIdx = get(); e.dataTransfer.effectAllowed = 'copy'; e.dataTransfer.setData('text/plain', label); const g = h('div', { class: 'dragghost', style: { left: '-999px', top: '-999px' } }, dragIdx.length > 1 ? `${label} · ${plural(dragIdx.length, 'canción', 'canciones')}` : label); document.body.append(g); e.dataTransfer.setDragImage(g, 16, 16); setTimeout(() => g.remove(), 0); });
  el.addEventListener('dragend', () => { dragIdx = null; });
}
function dropTarget(el, onDrop) {
  el.addEventListener('dragover', e => { if (!dragIdx) return; e.preventDefault(); el.classList.add('drop'); });
  el.addEventListener('dragleave', () => el.classList.remove('drop'));
  el.addEventListener('drop', e => { e.preventDefault(); el.classList.remove('drop'); if (dragIdx) onDrop(dragIdx); dragIdx = null; });
}

/* ---------- menú derecho: lo que suena, la cola y la letra ---------- */
let rTab = 'q';
function setRight(on) { S.right = on; saveS(); syncRight(true); }
// ---------- la ventana se adapta: puntos de quiebre de Gravity ----------
// l ≥ 1180: todo; m: el panel derecho flota encima; s < 860: el menú queda en íconos y el logo en la O; xs < 600: sin menú lateral
const bpOf = w => w < 600 ? 'xs' : w < 860 ? 's' : w < 1180 ? 'm' : 'l';
let BP = bpOf(innerWidth);
function applyBP(b) { ['m', 's', 'xs'].forEach(k => appEl.classList.toggle('bp-' + k, b === k || (k === 'm' && b !== 'l') || (k === 's' && b === 'xs'))); }
applyBP(BP);
// caer en un agujero negro: la pieza se cierra en un punto que se la traga, con el fondo pellizcado; volver es lo mismo al revés
function blackHole(el, x, y, out, done) {
  const r = el.getBoundingClientRect(); if (!r.width || S.reduce || !el.animate) { done && done(); return; }
  const lx = x - r.left, ly = y - r.top, R = Math.hypot(Math.max(lx, r.width - lx), Math.max(ly, r.height - ly)) + 4;
  const dot = h('i', { class: 'g-bh', style: { left: x + 'px', top: y + 'px' } }); document.body.append(dot);
  const w = GRAV.warp(x, y, 180, 30, 260);
  const kf = [{ clipPath: `circle(${R}px at ${lx}px ${ly}px)`, filter: 'none', opacity: 1 }, { clipPath: `circle(0px at ${lx}px ${ly}px)`, filter: 'blur(2px) brightness(.7)', opacity: .9 }];
  const a = el.animate(out ? kf : kf.slice().reverse(), { duration: out ? 440 : 520, easing: out ? 'cubic-bezier(.55,0,.85,.35)' : 'cubic-bezier(.15,.65,.25,1)' });
  dot.animate([{ transform: 'scale(0)' }, { transform: 'scale(1.6)', offset: .55 }, { transform: 'scale(0)' }], { duration: out ? 520 : 560, easing: 'ease-in-out' }).onfinish = () => dot.remove();
  a.onfinish = () => { w.release(); done && done(); };
}
function syncRight(anim) {
  const show = S.right && P.pos >= 0, rs = document.querySelector('.rside'), btn = $('rightBtn').getBoundingClientRect(), was = !appEl.classList.contains('no-right');
  const set = () => { appEl.classList.toggle('no-right', !show); appEl.classList.toggle('show-right', show && BP !== 'l'); $('rightBtn').setAttribute('aria-pressed', String(show)); };
  if (anim && rs && was && !show) blackHole(rs, btn.left + btn.width / 2, btn.top + btn.height / 2, true, set);
  else { set(); if (anim && rs && !was && show) requestAnimationFrame(() => blackHole(rs, btn.left + btn.width / 2, btn.top + btn.height / 2, false)); }
}
// lo que desaparece se va como un fantasma que cae en el agujero negro; la ventana ya cambió debajo, sin esperar
function ghostOut(el, x, y) { const r = el.getBoundingClientRect(); if (!r.width || S.reduce) return; const g = el.cloneNode(true); g.removeAttribute('id'); g.querySelectorAll('[id]').forEach(n => n.removeAttribute('id'));
  Object.assign(g.style, { position: 'fixed', left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px', margin: 0, zIndex: 60, pointerEvents: 'none', display: getComputedStyle(el).display });
  g.setAttribute('aria-hidden', 'true'); document.body.append(g); blackHole(g, x, y, true, () => g.remove()); setTimeout(() => g.remove(), 1500); }
function checkBP() {
  const b = bpOf(innerWidth); if (b === BP) return;
  const order = ['xs', 's', 'm', 'l'], smaller = order.indexOf(b) < order.indexOf(BP), side = document.querySelector('.side'), rs = document.querySelector('.rside'), from = BP;
  const rsOn = rs && getComputedStyle(rs).display !== 'none';
  if (smaller && from === 'l' && rsOn) ghostOut(rs, innerWidth - 24, 24);
  if (smaller && b === 'xs' && side) ghostOut(side, 24, 24);
  BP = b; applyBP(b); syncRight();
  // al crecer, lo que vuelve sale del mismo punto
  if (!smaller && from === 'xs' && side) requestAnimationFrame(() => blackHole(side, 24, 24, false));
  if (!smaller && b === 'l' && rs && !appEl.classList.contains('no-right')) requestAnimationFrame(() => blackHole(rs, innerWidth - 24, 24, false));
}
new ResizeObserver(() => requestAnimationFrame(checkBP)).observe(document.documentElement); addEventListener('resize', () => requestAnimationFrame(checkBP));
$('rightBtn').addEventListener('click', () => setRight(!(S.right && P.pos >= 0)));
$('tabQ').addEventListener('click', () => { rTab = 'q'; uiRight(); }); $('tabL').addEventListener('click', () => { rTab = 'l'; uiRight(); });
function clearQueue() { if (P.pos < 0) return; const n = P.items.length - P.pos - 1; P.items = P.items.slice(0, P.pos + 1); P.peek = null; preload(); uiQueue(); toast(n ? `Quité ${plural(n, 'canción', 'canciones')} de la cola. ${curT().t} sigue sonando.` : 'La cola ya estaba vacía.'); }
$('qClear').addEventListener('click', clearQueue);
GRAV.hold($('rightBtn'), e => showCtx(e, 'Cola', [{ label: S.right && P.pos >= 0 ? 'Ocultar la cola' : 'Mostrar la cola', icon: 'list', act: () => setRight(!(S.right && P.pos >= 0)) }, { label: 'Limpiar la cola', icon: 'x', act: clearQueue }]));
function uiRight() {
  $('tabQ').setAttribute('aria-pressed', String(rTab === 'q')); $('tabL').setAttribute('aria-pressed', String(rTab === 'l'));
  $('rq').classList.toggle('hide', rTab !== 'q'); $('qHead').classList.toggle('hide', rTab !== 'q'); $('lyr').classList.toggle('hide', rTab !== 'l');
  uiRightQueue();
}
function uiQueue() { uiRightQueue(); }
function uiRightQueue() {
  if (rTab !== 'q') return;
  const box = $('rq'); box.replaceChildren();
  if (P.pos < 0) { box.append(h('p', { class: 'sub' }, 'La cola está vacía. Reproduce un álbum, una playlist o una canción.')); return; }
  const ahead = P.items.slice(P.pos + 1, P.pos + 151);
  if (!ahead.length) { const pk = P.groma ? peekNext() : -1; box.append(h('p', { class: 'sub', style: { padding: '4px 6px' } }, P.groma ? 'Groma elige la siguiente del mismo género.' : P.repeat === 'all' ? 'La cola vuelve a empezar.' : 'No hay más canciones en la cola.')); if (pk >= 0) box.append(qItem(pk, -1)); return; }
  ahead.forEach((i, k) => box.append(qItem(i, P.pos + 1 + k)));
  if (P.items.length - P.pos - 1 > 150) box.append(h('p', { class: 'sub', style: { padding: '6px' } }, `y ${num(P.items.length - P.pos - 151)} más`));
}
let qDrag = -1;
function qItem(i, pos) {
  const t = LIB.tracks[i], al = LIB.albums[t.al];
  const r = h('div', { class: 'qi', draggable: pos >= 0 ? 'true' : null }, coverBox('cv', al.cover, al.t), h('div', null, h('b', null, t.t), h('span', null, t.a)), pos >= 0 ? h('button', { class: 'x', 'aria-label': `Quitar ${t.t} de la cola`, html: ICON.x, onclick: e => { e.stopPropagation(); P.items.splice(pos, 1); P.peek = null; preload(); uiQueue(); } }) : h('span'));
  r.addEventListener('click', e => { if (e.target.closest('.x')) return; pos >= 0 ? jump(pos) : playNext([i]); });
  GRAV.hold(r, e => showCtx(e, t.t, [{ label: 'Reproducir ahora', icon: 'play', act: () => pos >= 0 ? jump(pos) : playNext([i]) }, { label: 'Ir al álbum', icon: 'disc', act: () => go({ v: 'album', k: al.key }) }, { label: 'Agregar a playlist…', icon: 'plus', sub: plMenu([i]) }]));
  if (pos >= 0) {
    r.addEventListener('dragstart', e => { qDrag = pos; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', t.t); });
    r.addEventListener('dragover', e => { if (qDrag < 0) return; e.preventDefault(); r.classList.add('over'); });
    r.addEventListener('dragleave', () => r.classList.remove('over'));
    r.addEventListener('drop', e => { e.preventDefault(); r.classList.remove('over'); if (qDrag < 0 || qDrag === pos) return; const [x] = P.items.splice(qDrag, 1); P.items.splice(qDrag < pos ? pos - 1 : pos, 0, x); qDrag = -1; P.peek = null; preload(); uiQueue(); });
    r.addEventListener('dragend', () => { qDrag = -1; });
  }
  return r;
}
dropTarget($('rq'), idxs => addQueue(idxs));

/* ---------- teclado y botones del mouse ---------- */
document.addEventListener('keydown', e => {
  const typing = /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName);
  if ((e.ctrlKey || e.metaKey) && (e.key === 'k' || e.key === 'f')) { e.preventDefault(); openFind(); $('q').select(); return; }
  if (e.altKey && e.key === 'ArrowLeft') { e.preventDefault(); back(); return; }
  if (e.altKey && e.key === 'ArrowRight') { e.preventDefault(); fwd(); return; }
  if (typing) return;
  if (S.keys === false && e.key !== 'Escape') return;
  if (e.key === ' ' && !/BUTTON/.test(document.activeElement.tagName)) { e.preventDefault(); toggle(); }
  if (e.key === 'Backspace') back();
  if ((e.ctrlKey || e.metaKey) && e.key === 'ArrowRight') next(false);
  if ((e.ctrlKey || e.metaKey) && e.key === 'ArrowLeft') prev();
  if (e.key === 'Escape') { hideCtx(); SEL.clear(); repaintLists(); if (NOW.open) NOW.hide(); }
  if (e.key === 'Enter' && SEL.size) { const l = lists.find(x => x.list.some(i => SEL.has(i))); if (l) playList(l.list, l.list.findIndex(i => SEL.has(i))); }
  if ((e.ctrlKey || e.metaKey) && e.key === 'a' && lists.length) { e.preventDefault(); SEL = new Set(lists[lists.length - 1].list); repaintLists(); }
});
window.addEventListener('mouseup', e => { if (e.button === 3) { e.preventDefault(); back(); } if (e.button === 4) { e.preventDefault(); fwd(); } });
window.addEventListener('mousedown', e => { if (e.button === 3 || e.button === 4) e.preventDefault(); });

/* ---------- la ventana ---------- */
(() => {
  const win = HAS && TAURI.window && TAURI.window.getCurrentWindow ? TAURI.window.getCurrentWindow() : null;
  if (!win) { $('caps').classList.add('hide'); return; }
  $('wMin').onclick = () => win.minimize(); $('wMax').onclick = () => win.toggleMaximize(); $('wClose').onclick = () => { saveState(); win.close(); };
  document.querySelectorAll('[data-tauri-drag-region]').forEach(el => el.addEventListener('dblclick', () => win.toggleMaximize()));
})();

/* ---------- Ajustes: una ventana aparte con sus secciones; todo se guarda al momento ---------- */
const VERSION = { v: '0.3.2' };
if (HAS && TAURI.app && TAURI.app.getVersion) TAURI.app.getVersion().then(v => VERSION.v = v).catch(() => {});
Object.entries({ ferro: true, wMb: true, wSong: true, wWiki: true, wPhoto: true, wVinyl: true, wLang: 'El de Windows', wTTL: 'Cada mes', lite: false, gravity: 100, glassOp: 40, contrast: false, bigUi: false, albumColors: true, flash: false, describe: true, captions: false, keys: true, mono: false, balance: 0, gapless: true, norm: 'Sin cambios', eq: 'Sin cambios', gromaMix: 70, autoplay: true, nowTab: 'Letra', nowBg: 'Portada difuminada', nowVinyl: true, nowVinylMode: false, nowInfo: true, nowVol: true, lyricsSrc: 'Archivo y etiquetas, luego LRCLIB', short: true, folderArt: true, web: true, countPlays: true, cache: 'Normal' }).forEach(([k, v]) => { if (S[k] === undefined) S[k] = v; });
function applyLook() {
  const de = document.documentElement;
  de.classList.toggle('lite', !!S.lite); de.classList.toggle('reduce', !!S.reduce); de.classList.toggle('contrast', !!S.contrast); de.classList.toggle('big', !!S.bigUi); de.classList.toggle('noflash', !!S.flash); de.classList.toggle('mono-ui', !S.albumColors); de.classList.toggle('caps-big', !!S.captions);
  de.style.setProperty('--glass-a', (0.04 + S.glassOp / 100 * 0.5).toFixed(3));
  GRAV.refit && GRAV.refit();
}
function sw(on, onChange, label) {
  const b = h('button', { class: 'sw', role: 'switch', 'aria-checked': String(!!on), 'aria-label': label }, h('i'));
  b.addEventListener('click', () => {
    const v = b.getAttribute('aria-checked') !== 'true'; b.setAttribute('aria-checked', String(v));
    // como un imán: un amago en contra y luego el tirón seco hasta el otro lado
    const knob = b.firstChild; if (!S.reduce && knob.animate) knob.animate([{ transform: `translateX(${v ? -20 : 20}px)` }, { transform: `translateX(${v ? -21.5 : 21.5}px)`, offset: .2 }, { transform: 'translateX(0) scale(1.07,.93)', offset: .85, easing: 'cubic-bezier(.85,0,1,.45)' }, { transform: 'none' }], { duration: 300, easing: 'cubic-bezier(.85,0,1,.45)' });
    onChange(v);
  });
  return b;
}
const opt = (title, desc, ctrl) => h('div', { class: 'opt' }, h('div', null, h('b', null, title), desc ? h('span', null, desc) : null), ctrl);
const openURL = url => { if (HAS) invoke('open_link', { url }).catch(() => toast('No pude abrir el enlace.')); else window.open(url, '_blank'); };
// una opción conectada a S: guarda y aplica en cuanto cambias
const optSw = (k, title, desc, after) => opt(title, desc, sw(S[k], v => { S[k] = v; saveS(); applyLook(); after && after(v); }, title));
function optRange(k, title, desc, min, max, step, unit, after) {
  const lbl = h('span', { class: 'sub', style: { width: '44px', textAlign: 'right' } }, `${S[k]}${unit}`);
  const r = h('input', { type: 'range', min, max, step, value: S[k], 'aria-label': title, oninput: e => { S[k] = +e.target.value; lbl.textContent = `${S[k]}${unit}`; saveS(); applyLook(); after && after(); } });
  return opt(title, desc, h('div', { style: { display: 'flex', gap: '10px', alignItems: 'center' } }, r, lbl));
}
function optSel(k, title, desc, list, after) {
  const s = h('select', { class: 'sel', 'aria-label': title, onchange: e => { S[k] = e.target.value; saveS(); applyLook(); after && after(); } });
  list.forEach(v => s.append(h('option', { value: v, selected: S[k] === v ? true : null }, v))); return opt(title, desc, s);
}
function openSettings(sec) {
  if (document.querySelector('.dlg-veil.set')) return;
  const veil = h('div', { class: 'dlg-veil set' }), dlg = h('div', { class: 'dlg', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Ajustes' });
  const navB = h('nav', { class: 'dn' }, h('h3', null, 'Ajustes')), body = h('div', { class: 'db' });
  const SECS = [['lib', 'Biblioteca'], ['play', 'Reproducción'], ['now', 'Sonando'], ['look', 'Apariencia'], ['access', 'Accesibilidad'], ['web', 'Datos de internet'], ['priv', 'Privacidad'], ['about', 'Acerca de']];
  const rescan = () => NATIVE && NATIVE.rescan(true);
  const show = k => {
    navB.querySelectorAll('button').forEach(b => b.setAttribute('aria-current', String(b.dataset.k === k)));
    body.replaceChildren(h('button', { class: 'ibtn close', 'aria-label': 'Cerrar', html: ICON.x, onclick: close }));
    if (k === 'lib') {
      body.append(h('h4', null, 'Biblioteca'), h('p', { class: 'sub', style: { marginBottom: '14px' } }, 'Groma solo lee estas carpetas. Nunca mueve, cambia ni borra tus archivos de música.'));
      (SRC || []).forEach(s => body.append(h('div', { class: 'fold' }, h('span', { html: ICON.folder, style: { display: 'grid' } }), h('div', null, h('b', null, s.name || baseName(s.path)), h('span', null, s.path)), h('span', { class: 'sub' }, s.n != null ? num(s.n) : ''),
        h('button', { class: 'ibtn', 'aria-label': `Quitar ${s.name} de Groma`, html: ICON.x, onclick: () => confirmBox('¿Quitar esta carpeta de Groma?', 'Groma deja de leerla. Tus archivos no se tocan.', 'Quitar', () => { SRC = SRC.filter(x => x !== s); saveSrc(); show('lib'); rescan(); }) }))));
      if (!(SRC || []).length) body.append(h('p', { class: 'sub' }, 'Aún no hay carpetas.'));
      const unc = h('input', { class: 'sel', style: { width: '260px', padding: '0 12px', backgroundImage: 'none' }, placeholder: '\\\\NAS\\Música', 'aria-label': 'Carpeta de red' });
      body.append(h('div', { class: 'bar' }, pill('Agregar carpeta', 'plus', async () => { NATIVE && await NATIVE.addFolder(); show('lib'); }, 'pri'), pill('Volver a leer', null, () => { rescan(); toast('Reviso tus carpetas. Solo leo lo nuevo o lo que cambió.'); })));
      body.append(opt('Carpeta de red', 'Un NAS o una carpeta compartida (SMB). Escribe su ruta, como \\\\NAS\\Música. Windows debe poder abrirla.', h('div', { style: { display: 'flex', gap: '8px' } }, unc, pill('Agregar', null, () => { const p = unc.value.trim(); if (!/^\\\\[^\\]+\\[^\\]+/.test(p)) { toast('Escribe la ruta completa, como \\\\NAS\\Música.'); return; } SRC = SRC || []; if (!SRC.some(s => s.path === p)) SRC.push({ id: Date.now(), type: 'smb', name: baseName(p), path: p, n: null, on: true }); saveSrc(); show('lib'); rescan(); }))));
      body.append(optSw('short', 'Ignorar audios de menos de 30 segundos', 'Deja fuera notas de voz y tonos.', () => rescan()));
      body.append(optSw('folderArt', 'Usar la portada de la carpeta', 'Si la canción no trae portada, usa cover.jpg o folder.jpg, como foobar2000.', () => rescan()));
      body.append(optSw('countPlays', 'Contar lo que escuchas', 'Sirve para tus mixes y lo más escuchado. Todo se queda en esta computadora.'));
      body.append(optSel('cache', 'Portadas grandes en memoria', 'Cuántas portadas en alta calidad guarda Groma mientras está abierta.', ['Pocas', 'Normal', 'Muchas']));
      body.append(opt('En tu biblioteca', `${plural(LIB.tracks.length, 'canción', 'canciones')}, ${plural(LIB.albums.length, 'álbum', 'álbumes')} y ${plural(LIB.artists.length, 'artista', 'artistas')}.`, h('span')));
    } else if (k === 'play') {
      body.append(h('h4', null, 'Reproducción'));
      body.append(optSw('xfade', 'Fundido cruzado', 'Una canción entra mientras la otra se va.'));
      body.append(optRange('fade', 'Duración del fundido', null, 1, 12, 1, ' s'));
      body.append(optSw('gapless', 'Sin silencio entre canciones', 'Para discos que se oyen de corrido. La siguiente ya está cargada y entra justo al terminar.'));
      body.append(optSel('norm', 'Igualar volumen', 'Que todas las canciones suenen parecido de fuerte.', ['Sin cambios', 'Suave'], () => FX.apply()));
      body.append(optSel('eq', 'Ecualizador', null, Object.keys(FX.EQ), () => FX.apply()));
      body.append(opt('Groma', 'Cuando se acaba la cola, sigue con canciones del mismo género.', sw(P.groma, v => setGroma(v), 'Groma')));
      body.append(optRange('gromaMix', 'Groma: qué tan parecido', 'A la izquierda mezcla géneros vecinos, a la derecha se queda en el mismo.', 0, 100, 5, '%', () => { P.peek = null; preload(); }));
      body.append(optSw('autoplay', 'Seguir sonando al terminar', 'Cuando acaba un disco o una playlist, continúa con Groma.', () => { P.peek = null; preload(); }));
    } else if (k === 'now') {
      body.append(h('h4', null, 'Sonando'), h('p', { class: 'sub', style: { marginBottom: '6px' } }, 'La pantalla grande que se abre desde la cápsula del reproductor.'));
      body.append(optSel('nowTab', 'Qué mostrar a la derecha al abrir', 'Luego lo cambias con los botones de abajo en Sonando.', ['Letra', 'Información', 'A continuación', 'Nada'], () => { S.nowPane = { 'Letra': 'lyr', 'Información': 'info', 'A continuación': 'q', 'Nada': 'none' }[S.nowTab]; saveS(); NOW.sync(); }));
      body.append(optSw('nowVinylMode', 'Modo vinilo', 'El disco gira al frente y la portada queda detrás, como su funda. También está en Más opciones dentro de Sonando.', () => NOW.sync()));
      body.append(optSel('nowBg', 'Fondo', null, ['Portada difuminada', 'Negro'], () => NOW.sync()));
      body.append(optSw('nowVinyl', 'Mostrar el vinilo', 'El disco gira detrás de la portada mientras suena.', () => NOW.sync()));
      body.append(optSw('nowVol', 'Control de volumen', null, () => NOW.sync()));
      body.append(optSel('lyricsSrc', 'De dónde sacar la letra', 'Primero busca un archivo .lrc junto a la canción o la letra guardada en el archivo.', ['Archivo y etiquetas, luego LRCLIB', 'Solo el archivo'], () => NOW.sync()));
    } else if (k === 'look') {
      body.append(h('h4', null, 'Apariencia'));
      body.append(optSw('lite', 'Modo ligero', 'Cambia el cristal por cápsulas negras lisas, sin gravedad ni difuminado. Para equipos lentos o si algo se ve mal.'));
      body.append(optRange('gravity', 'Intensidad de la gravedad', 'Cuánto curvan la luz el reproductor y los botones.', 0, 100, 5, '%'));
      body.append(optRange('glassOp', 'Cristal más opaco', 'Más color detrás del cristal para leer mejor.', 0, 100, 5, '%'));
      body.append(optSw('albumColors', 'Colores del álbum en la interfaz', 'Si lo apagas, el fondo y el cristal quedan en blanco y gris.', () => render(false, true)));
      body.append(optSw('glow', 'Color de la portada detrás', 'El color de la portada se derrama detrás de cada página.', () => render(false, true)));
      body.append(optSw('spin', 'Disco que gira', 'La portada del reproductor gira mientras suena.', () => uiTrack()));
      body.append(optSw('ferro', 'Gota de neodimio', 'En la lista, la canción que suena lleva una gota de metal líquido que se eriza con el bajo.', () => render(false, true)));
    } else if (k === 'access') {
      body.append(h('h4', null, 'Accesibilidad'));
      body.append(optSw('reduce', 'Reducir movimiento', 'Quita la caída, el rebote y la deformación. Lo que cambia, cambia con un fundido corto.'));
      body.append(optSw('contrast', 'Más contraste', 'Textos secundarios más claros.'));
      body.append(optSw('bigUi', 'Botones y textos más grandes', 'Para tocar con menos precisión.', () => render(false, true)));
      body.append(optSw('flash', 'Sin destellos ni parpadeos', 'Evita cambios bruscos de luz al cambiar de canción o de página.'));
      body.append(optSw('describe', 'Describir portadas al lector de pantalla', 'Lee el título y el artista de cada portada.', () => render(false, true)));
      body.append(optSw('captions', 'Letras grandes en Sonando', 'Muestra la letra con texto grande cuando la tenga.'));
      body.append(optSw('keys', 'Atajos de teclado', 'Espacio para pausar, Ctrl y flechas para cambiar de canción, Ctrl K para buscar, Alt y flechas para volver.'));
      body.append(optSw('mono', 'Audio mono', 'Junta los dos canales, útil si oyes con un solo oído.', () => FX.apply()));
      body.append(optRange('balance', 'Balance izquierda y derecha', 'A la izquierda, más por el lado izquierdo.', -1, 1, 0.1, '', () => FX.apply()));
    } else if (k === 'web') {
      const sub = () => show('web'), redo = () => { render(false, true); };
      body.append(h('h4', null, 'Datos de internet'), h('p', { class: 'sub', style: { marginBottom: '6px' } }, 'Groma solo envía el nombre del artista, del álbum o de la canción. Lo que encuentra se guarda en esta computadora y nunca toca tus archivos de música.'));
      body.append(optSw('web', 'Buscar datos en internet', 'Apágalo y Groma no se conecta a ningún sitio.', () => { sub(); redo(); }));
      if (S.web !== false) {
        body.append(h('h5', null, 'Qué buscar'));
        body.append(optSw('wMb', 'Álbumes y artistas', 'De MusicBrainz: tipo de álbum, fecha de salida, sello, géneros, país y desde cuándo toca el artista.', redo));
        body.append(optSw('wSong', 'Información de cada canción', 'De MusicBrainz: quién la compuso, quién escribió la letra, quién más toca y cuándo salió por primera vez. Se ve en Sonando.', redo));
        body.append(optSw('wWiki', 'Biografías', 'De Wikipedia: el texto del artista y del álbum, con su enlace para leer más.', redo));
        body.append(optSel('wLang', 'Idioma de Wikipedia', 'Si no está en ese idioma, usa español y luego inglés.', ['El de Windows', 'Español', 'Inglés'], () => { WEB.forget('wiki'); redo(); }));
        body.append(optSw('wPhoto', 'Fotos de artistas', 'De Wikimedia Commons, con licencia libre.', redo));
        body.append(optSw('wVinyl', 'Color real del vinilo', 'De Discogs: de qué color salió el disco, como rojo, transparente o jaspeado. Si no lo encuentra, se queda negro.', redo));
        body.append(optSel('lyricsSrc', 'Letras', 'De LRCLIB, solo si la canción no trae su letra en un archivo .lrc o en sus etiquetas.', ['Archivo y etiquetas, luego LRCLIB', 'Solo el archivo']));
        // qué respondió cada sitio la última vez, para saber si de verdad está funcionando
        const ago = at => { const m = Math.round((Date.now() - at) / 60000); return m < 1 ? 'hace un momento' : m < 60 ? `hace ${m} min` : m < 1440 ? `hace ${Math.round(m / 60)} h` : `hace ${Math.round(m / 1440)} días`; };
        const st = Object.entries(WEBSTAT).sort((a, b) => b[1].at - a[1].at);
        body.append(h('h5', null, 'Última respuesta de cada sitio'), st.length ? h('div', { class: 'webstat' }, ...st.map(([k, v]) => h('p', { class: v.ok ? 'ok' : 'bad' }, h('b', null, k), ` ${v.ok ? '' : 'falló: '}${v.msg}, ${ago(v.at)}.`))) : h('p', { class: 'sub' }, 'Todavía no consulta ningún sitio. Abre un álbum o un artista y vuelve aquí.'));
        // lo que Groma escribió en tus archivos, con su deshacer
        const bk = h('div', { class: 'webstat' }); body.append(h('h5', null, 'Cambios en tus archivos'), bk);
        if (HAS) invoke('list_tag_backups').then(list => { if (!list.length) { bk.append(h('p', { class: 'sub' }, 'Groma todavía no escribe nada en tus archivos. Solo lo hace cuando tú lo confirmas desde un álbum.')); return; }
          list.slice(0, 8).forEach(b => bk.append(h('p', { class: b.undone ? 'bad' : 'ok' }, h('b', null, b.title), ` ${plural(b.n, 'archivo', 'archivos')}, ${new Date(b.at * 1000).toLocaleString('es')}${b.undone ? ', ya deshecho' : ''} `,
            b.undone ? null : h('button', { class: 'lnk', onclick: () => confirmBox('¿Deshacer este cambio?', `Vuelvo a poner las etiquetas y la portada que tenían ${plural(b.n, 'archivo', 'archivos')} antes.`, 'Deshacer', async () => { try { const n = await invoke('undo_tags', { id: b.id }); toast(`Listo: ${plural(n, 'archivo', 'archivos')} como estaban.`); if (NATIVE) NATIVE.rescan(false); render(false, true); } catch (e) { toast('No pude deshacerlo: ' + e); } }) }, 'Deshacer')))); }).catch(() => {});
        else bk.append(h('p', { class: 'sub' }, 'Solo en la app instalada.'));
        body.append(h('h5', null, 'Cada cuánto'));
        body.append(optSel('wTTL', 'Volver a buscar', 'Lo que ya encontró se usa sin conectarse hasta que pase este tiempo.', ['Cada semana', 'Cada mes', 'Cada tres meses']));
        body.append(opt('Buscar todo de nuevo', 'Olvida lo guardado y lo vuelve a buscar cuando abras cada página.', pill('Olvidar y buscar', null, () => { WEB.forget(); toast('Listo, lo vuelvo a buscar cuando haga falta.'); redo(); })));
        body.append(h('p', { class: 'credit', style: { marginTop: '16px' } }, 'Fuentes: MusicBrainz (CC0), Wikipedia (CC BY-SA), Wikimedia Commons, Discogs y LRCLIB.'));
      }
    } else if (k === 'priv') {
      body.append(h('h4', null, 'Privacidad'), h('p', { class: 'sub', style: { marginBottom: '6px' } }, 'Groma no tiene cuentas ni sube tu música. Lo que recuerda se queda en esta computadora.'));
      body.append(opt('Datos de internet', S.web === false ? 'Apagados. Groma no se conecta a ningún sitio.' : 'Encendidos. Eliges qué se busca y dónde en Datos de internet.', pill('Elegir', null, () => show('web'))));
      body.append(opt('Olvidar los datos de internet', 'Borra las fotos, biografías y letras guardadas. Se vuelven a buscar cuando hagan falta.', pill('Olvidar', null, () => { WEB.forget(); toast('Listo, los olvidé.'); })));
      body.append(opt('Borrar lo que Groma recuerda', 'Olvida las veces escuchadas y lo último que sonó. Tus playlists y tus archivos se quedan.', pill('Borrar historial', null, () => confirmBox('¿Borrar el historial?', 'Se borran las veces escuchadas y lo último que sonó.', 'Borrar', () => { PC = {}; HIST = []; savePC(); toast('Borré el historial.'); render(false, true); }))));
    } else {
      body.append(h('h4', null, 'Acerca de Groma'), h('div', { class: 'about' },
        h('p', null, `Versión ${VERSION.v}. Hecha por Renas, gratis y sin cuentas: tu música se queda en tu computadora.`),
        h('p', null, 'Si Groma te sirve, puedes apoyarla con un café.'),
        h('div', { class: 'links' },
          h('button', { onclick: () => openURL('https://ko-fi.com/renasarenas') }, h('div', null, h('b', null, 'Apoyar en Ko-fi'), h('span', null, 'ko-fi.com/renasarenas')), ic('chev')),
          h('button', { onclick: () => openURL('https://github.com/renasarenasalt') }, h('div', null, h('b', null, 'Renas en GitHub'), h('span', null, 'github.com/renasarenasalt')), ic('chev')),
          h('button', { onclick: () => openURL('https://github.com/renasarenasalt/cardomen') }, h('div', null, h('b', null, 'Cardomen'), h('span', null, 'Tablero de referencias para artistas')), ic('chev')),
          h('button', { onclick: () => openURL('https://github.com/renasarenasalt/seetun') }, h('div', null, h('b', null, 'Seetun'), h('span', null, 'Fondos de pantalla para Windows')), ic('chev'))),
        h('p', { style: { marginTop: '18px', fontSize: '12px' } }, 'Datos de MusicBrainz (CC0). Textos de Wikipedia bajo licencia CC BY-SA. Fotos de Wikimedia Commons. Letras de LRCLIB.')));
    }
    body.querySelectorAll('.pill').forEach(b => { if (!b.classList.contains('glass') && !b.classList.contains('pri')) GRAV.glass(b, .8); });
  };
  SECS.forEach(([k, l]) => navB.append(h('button', { 'data-k': k, onclick: () => show(k) }, l)));
  dlg.append(navB, body); veil.append(dlg); document.body.append(veil); show(sec || 'lib');
  GRAV.drop(dlg, 26);
  function close() { veil.animate && !S.reduce && veil.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 420, fill: 'forwards' }); GRAV.pinch(dlg, () => { veil.remove(); render(false, true); }); }
  veil.addEventListener('click', e => { if (e.target === veil) close(); });
  veil.addEventListener('keydown', e => { if (e.key === 'Escape') close(); });
  navB.querySelector('button').focus();
}
$('openSet').addEventListener('click', () => openSettings());
applyLook();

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
    function drawHalo(ctx, X, Y, R, dpr, amp, k = 1) {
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
      ctx.save(); ctx.globalAlpha = Math.min(1, 0.78 + amp * 0.22) * k; ctx.globalCompositeOperation = 'lighter';
      ctx.drawImage(haloC, X - R - 22, Y - R - 22, (R + 22) * 2, (R + 22) * 2); ctx.restore();
    }
    // lectura real: el lado nativo avisa cada portada nueva y Groma la deja caer al pozo
    function read() {
      const cv = root.querySelector('.ob-hole'), g = cv.getContext('2d'), DPRr = Math.min(1.5, window.devicePixelRatio || 1);
      let W = 0, H = 0, off = null, og = null, lut = null;
      const size = () => { W = cv.clientWidth; H = cv.clientHeight; cv.width = Math.round(W * DPRr); cv.height = Math.round(H * DPRr); off = document.createElement('canvas'); off.width = cv.width; off.height = cv.height; og = off.getContext('2d'); };
      size();
      const n1 = root.querySelector('.n1'), n2 = root.querySelector('.n2'), now = root.querySelector('.ob-now'), btn = root.querySelector('#obTune');
      let total = 0, done = 0, shown = 0, bodies = [], queue = [], last = performance.now(), f = 0, fv = 0, pulse = 0, glow = 0, sag = 0, sagV = 0, finished = false, spawnT = 0, haloA = 1;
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
        if (queue.length && spawnT <= 0 && bodies.length < 9) { const q = queue.shift(); bodies.push({ a0: Math.random() * Math.PI * 2, u: 0, D: 2.6 + Math.random() * 0.6, r0: R + 58 + Math.random() * 16, s: 42 + Math.random() * 10, ...q }); spawnT = RMq() ? 0 : 0.32; }
        og.setTransform(DPRr, 0, 0, DPRr, 0, 0); og.clearRect(0, 0, W, H);
        // al terminar, el color se va y queda solo el hoyo negro
        haloA += ((finished && !bodies.length && !queue.length ? 0 : 1) - haloA) * Math.min(1, dt * 1.8);
        if (haloA > 0.01) drawHalo(og, cx(), cy, R, DPRr, pulse, haloA);
        bodies = bodies.filter(b => {
          // aparece difuminada desde afuera, se acerca lento en curva y al final cae rápido
          b.u += dt / (RMq() ? 0.4 : b.D); const u = Math.min(1, b.u), fallU = Math.pow(u, 2.7);
          b.r = 6 + (b.r0 - 6) * (1 - fallU); b.a = b.a0 + 1.5 * Math.pow(u, 1.6);
          if (u >= 1) { shown++; pulse = 1; fv += 4.5; glow = Math.min(1, glow + 0.6); sagV += 30; if (b.title) now.textContent = b.artist ? `${b.title}, de ${b.artist}` : b.title; return false; }
          const x = cx() + Math.cos(b.a) * b.r, y = cy + Math.sin(b.a) * b.r, sz = b.s * Math.min(1, Math.pow(Math.max(0, b.r - 6) / 74, 0.8));
          const vis = Math.min(1, u / 0.22), bl = (1 - vis) * 7; og.globalAlpha = vis; og.save(); og.beginPath(); og.roundRect(x - sz / 2, y - sz / 2, sz, sz, Math.max(1, sz * 0.16)); og.clip();
          if (b.im) { og.filter = `saturate(1.45) brightness(1.18)${bl > 0.2 ? ` blur(${bl.toFixed(1)}px)` : ''}`; og.drawImage(b.im, x - sz / 2, y - sz / 2, sz, sz); og.filter = 'none'; } else { const gr = og.createLinearGradient(x - sz / 2, y - sz / 2, x + sz / 2, y + sz / 2); gr.addColorStop(0, '#3a3a40'); gr.addColorStop(1, '#18181b'); og.filter = bl > 0.2 ? `blur(${bl.toFixed(1)}px)` : 'none'; og.fillStyle = gr; og.fillRect(x - sz / 2, y - sz / 2, sz, sz); og.filter = 'none'; }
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
    '0.3.2': {
      title: 'Groma con tu Glass Pocket',
      items: [
        ['magnet', 'La lupa de tu concepto', 'La cápsula es una lupa transparente con su pozo de gravedad. Jálala: cede y vuelve sola. El título largo se desliza.'],
        ['welcome', 'Canciones como estantes', 'Selección rápida, lo que más escuchas, tus géneros y décadas, y Ver todas las canciones. Además, un mini reproductor fijo encima de todo.'],
        ['window', 'Tus archivos, solo si tú quieres', 'En un álbum, Guardar en tus archivos muestra lo de ahora al lado de lo nuevo. Groma guarda un respaldo para deshacer.']
      ]
    },
    '0.3.1': {
      title: 'Groma con más color',
      items: [
        ['welcome', 'La letra al centro', 'En Sonando, la letra ocupa la pantalla y la línea que suena se ilumina. Sonando y el Inicio toman los colores de lo que suena.'],
        ['magnet', 'Groma mezcla de verdad', 'Arma una mezcla del género con muchos de tus artistas. Mantén presionado su botón para guardarla como playlist y fijarla en el menú.'],
        ['window', 'Internet que sí responde', 'MusicBrainz, Discogs y las letras pasan por Groma. En Ajustes > Datos de internet ves qué respondió cada sitio.']
      ]
    },
    '0.3.0': {
      title: 'Groma con su cristal',
      items: [
        ['magnet', 'Pocket Glass y gravedad', 'El reproductor y los botones doblan la luz. Mantén presionado algo para abrir sus opciones.'],
        ['welcome', 'Sonando en grande', 'Toca la portada del reproductor: verás quién compuso la canción y el color real de su vinilo.'],
        ['window', 'Datos de internet a tu medida', 'En Ajustes eliges qué traer de MusicBrainz, Wikipedia y Discogs, o lo apagas todo.']
      ]
    },
    '0.2.0': {
      title: 'Groma, ahora con tu música',
      items: [
        ['welcome', 'Toda tu biblioteca', 'Canciones, artistas, álbumes, géneros y el árbol de tus carpetas, en cuadrícula o lista.'],
        ['magnet', 'Buscar, atrás y cola', 'Busca con Ctrl K, vuelve con el botón del mouse o Alt + izquierda, y ordena la cola a la derecha.'],
        ['window', 'Tus playlists', 'Crea playlists y arrastra canciones o álbumes encima. La estrella guarda en Favoritas.']
      ]
    },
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
      // el velo deja de tapar la app en cuanto empieza a cerrarse, aunque la animación no termine
      veil.style.pointerEvents = 'none'; box.style.pointerEvents = 'none'; setTimeout(end, 1400);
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

/* ---------- Groma en tu computadora: carpetas, memoria de la biblioteca y arranque ---------- */
const chip = $('scanChip');
GRAV.wordmark($('wm'));
GRAV.glass($('player'), 1); GRAV.glass($('sbtn'), 1); GRAV.pull($('sbtn'), 3);
GRAV.headHole($('seek')); GRAV.liquidGroup(document.querySelector('.rside .tabs'), 'x');
// mantener presionado el nombre abre lo de la app
GRAV.hold($('wm'), e => showCtx(e, 'Groma', [{ label: 'Ajustes', icon: 'gear', act: () => openSettings() }, { label: 'Volver a leer la biblioteca', icon: 'refresh', act: () => { if (NATIVE) { NATIVE.rescan(true); toast('Reviso tus carpetas. Solo leo lo nuevo o lo que cambió.'); } } }, { label: 'Agregar carpeta', icon: 'plus', act: () => NATIVE && NATIVE.addFolder() }, '-', { label: 'Novedades', icon: 'star', act: () => typeof showNotes === 'function' && showNotes(VERSION.v) }, { label: 'Acerca de Groma', icon: 'info', act: () => openSettings('about') }]));
GRAV.hold($('pArt'), e => { const t = curT(); if (t) ctxSong(e, t.i, P.pos, { list: P.items }); });
const NATIVE = HAS ? (() => {
  let scanning = null;
  const roots = () => (SRC || []).filter(s => s.on !== false && ['folder', 'drive', 'smb'].includes(s.type)).map(s => s.path);
  function apply(lib) {
    const keep = curT() ? curT().path : null, wasPlaying = P.playing, items = P.items.map(i => LIB.tracks[i] && LIB.tracks[i].path);
    buildLibrary(lib);
    // la cola sigue apuntando a las mismas canciones aunque cambien de número
    if (items.length) { P.items = items.map(p => LIB.byPath.get(p)).filter(i => i != null); P.pos = keep ? P.items.indexOf(LIB.byPath.get(keep)) : -1; if (P.pos < 0 && P.items.length) P.pos = 0; if (!P.items.length) P.pos = -1; }
    PL.forEach(p => { if (p.id === FAV) p.set = new Set(p.paths); });
    MIX = null; renderPLs(); render(false, true); uiQueue();
    if (P.pos < 0) restoreState(); else if (!wasPlaying) uiTrack();
  }
  function rescan(loud) {
    if (scanning) return scanning;
    const rs = roots();
    scanning = (async () => {
      try {
        const lib = await invoke('scan_library', { roots: rs });
        (SRC || []).forEach(s => { s.n = lib.tracks.filter(t => t.path.startsWith(s.path)).length; }); saveSrc();
        apply(lib);
        chip.classList.add('hide');
        if (!OB.active && loud !== false) { if (lib.read_now) toast(`Listo: ${plural(lib.tracks.length, 'canción', 'canciones')}. Leí ${num(lib.read_now)} nuevas o cambiadas.`); else if (loud) toast(`Tu biblioteca está al día: ${plural(lib.tracks.length, 'canción', 'canciones')}.`); }
        if (!lib.tracks.length && rs.length) toast('No encontré canciones en esas carpetas.');
        return lib;
      } catch (e) { console.error('Groma: lectura', e); chip.classList.add('hide'); toast('No pude leer esa carpeta. Revisa que exista y que Groma tenga permiso.'); return null; }
      finally { scanning = null; }
    })();
    return scanning;
  }
  if (TAURI.event && TAURI.event.listen) TAURI.event.listen('scan-progress', ev => {
    const p = ev.payload || {}; if (OB.active) { OB.progress(p); return; }
    if (p.total && p.done < p.total) { chip.textContent = `Leyendo ${num(p.done)} de ${num(p.total)}`; chip.classList.remove('hide'); } else chip.classList.add('hide');
  });
  async function pick() { if (!TAURI.dialog || !TAURI.dialog.open) { toast('No pude abrir el selector de carpetas.'); return null; } const d = await TAURI.dialog.open({ directory: true, multiple: false, title: 'Elige una carpeta de música' }); return Array.isArray(d) ? d[0] : d; }
  async function addFolder() { const dir = await pick(); if (!dir) return; SRC = SRC || []; if (!SRC.some(s => s.path === dir)) SRC.push({ id: Date.now(), type: 'folder', name: baseName(dir), path: dir, n: null, on: true }); saveSrc(); toast(`Leo ${baseName(dir)}. Groma solo la lee: no mueve ni borra nada.`); return rescan(); }
  return { rescan, addFolder, pick, roots, apply, convertFileSrc: TAURI.core.convertFileSrc, base: baseName };
})() : null;

(async () => {
  renderPLs(); setRight(S.right !== false); FX.apply();
  setVol(S.vol); $('volWave').style.opacity = S.muted ? 0 : 1;
  if (!NATIVE) { buildLibrary({ tracks: [], roots: [] }); render(false); unboot(); return; }
  if (!SRC) { SRC = []; saveSrc(); }
  let had = false;
  try { const lib = await invoke('load_library'); if (lib && lib.tracks && lib.tracks.length) { NATIVE.apply(lib); had = true; } } catch (e) { console.error('Groma: memoria', e); }
  if (!had) { buildLibrary({ tracks: [], roots: [] }); render(false); }
  if (NATIVE.roots().length) { const r = NATIVE.rescan(false); if (!had) OB.wait(r.then(() => {})); }
  else if (!had) OB.start();
  unboot();
  whatsNew();
})();
// mantener presionado (o clic derecho) el botón de Groma: guardar la mezcla como playlist
function gromaMenu(e) { showCtx(e, 'Groma', [{ label: P.groma ? 'Apagar Groma' : 'Prender Groma', icon: 'groma', act: () => setGroma(!P.groma) }, '-', { label: 'Guardar la mezcla como playlist', icon: 'plus', act: () => gromaToPl(false) }, { label: 'Guardarla y fijarla a la izquierda', icon: 'list', act: () => gromaToPl(true) }]); }
GRAV.hold($('gromaBtn'), gromaMenu);
document.addEventListener('contextmenu', e => { const b = e.target.closest && e.target.closest('.ngroma'); if (b) { e.preventDefault(); gromaMenu(e); } });

// la cápsula con el Pocket Glass de tu concepto: fija abajo, cede un poco cuando la jalas y vuelve sola
POCKET.attach($('player'));

$('miniBtn').addEventListener('click', toggleMini); if (!HAS) $('miniBtn').classList.add('hide');
