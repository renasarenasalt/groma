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

/* ---------- tu biblioteca: canciones, álbumes, artistas, géneros y carpetas ---------- */
const LIB = { tracks: [], albums: [], artists: [], genres: [], byPath: new Map(), albumKey: new Map(), artistKey: new Map(), genreKey: new Map(), tree: [], roots: [], ready: false };
const cleanGenre = g => { const s = String(g || '').replace(/^\(\d+\)\s*/, '').trim(); return s || 'Sin género'; };
const sep = p => (p.includes('\\') ? '\\' : '/');
const baseName = p => String(p).split(/[\\/]/).filter(Boolean).pop() || p;

function buildLibrary(lib) {
  const tracks = [], albums = [], artists = [], genres = [];
  const albumKey = new Map(), artistKey = new Map(), genreKey = new Map(), byPath = new Map();
  const src = (lib && lib.tracks) || [];
  src.forEach(x => {
    const a = (x.artist || '').trim() || 'Artista desconocido';
    const aa = (x.album_artist || '').trim() || a;
    const al = (x.album || '').trim() || baseName(x.dir) || 'Sin álbum';
    const g = cleanGenre(x.genre);
    const t = { i: tracks.length, path: x.path, url: HAS ? TAURI.core.convertFileSrc(x.path) : x.path, t: (x.title || '').trim() || x.file_name, a, aa, alName: al, g, y: x.year || 0,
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
    if (big && COVBIG.size > 24) { const k = COVBIG.keys().next().value; COVBIG.get(k).then(u => u && URL.revokeObjectURL(u)); COVBIG.delete(k); }
  }
  return M.get(p);
}
// un cuadro de portada: muestra iniciales con color mientras llega la imagen, y la pide solo cuando se ve
const PH_COLORS = [['#2a3550', '#121722'], ['#4a2a3c', '#1a1016'], ['#3d3020', '#16120c'], ['#24402f', '#0f1913'], ['#3a2d52', '#141020'], ['#4a3424', '#1a120c']];
const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { io.unobserve(e.target); const f = e.target._load; f && f(); } }), { root: null, rootMargin: '400px' });
function coverBox(cls, path, label, big) {
  const box = h('div', { class: cls });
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
  d.addEventListener('timeupdate', () => { if (d !== deck) return; maybeFade(); countPlay(); });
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
  if (P.groma) {
    if (P.peek && P.peek.from === P.items[P.pos]) return P.peek.i;
    const cur = curT(), recent = new Set(P.items.slice(-60)), pool = LIB.genres[cur.gi].tracks.filter(i => !recent.has(i));
    const all = pool.length ? pool : LIB.order;
    const i = all[(Math.random() * all.length) | 0]; P.peek = { from: cur.i, i }; return i;
  }
  if (P.repeat === 'all' && P.items.length) return P.items[0];
  return -1;
}
function next(auto) {
  const i = peekNext();
  if (i < 0) { if (auto) { deck.pause(); deck.currentTime = 0; P.playing = false; uiPlay(); } else toast('No hay más canciones en la cola.'); return; }
  if (P.repeat === 'one' && auto) { deck.currentTime = 0; deck.play(); P.counted = false; return; }
  if (P.pos + 1 < P.items.length) P.pos++;
  else if (P.groma) { P.items.push(i); P.pos++; }
  else P.pos = 0;
  P.peek = null; loadTrack(true); uiQueue();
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
function countPlay() {
  const t = curT(); if (!t || P.counted) return;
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
function setGroma(on) { P.groma = on; $('gromaBtn').setAttribute('aria-pressed', String(on)); document.querySelectorAll('[data-act="groma"]').forEach(b => b.classList.toggle('on', on)); P.peek = null; preload(); uiQueue(); if (on) toast('Groma sigue con canciones del mismo género cuando se acabe la cola.'); }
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
  $('ppIcon').innerHTML = P.playing ? '<path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z"/>' : '<path d="M8 5v14l11-7z"/>';
  $('play').setAttribute('aria-label', P.playing ? 'Pausar' : 'Reproducir');
  $('pArt').classList.toggle('paused', !P.playing);
  document.querySelectorAll('.bars').forEach(b => b.classList.toggle('paused', !P.playing));
  if ('mediaSession' in navigator) navigator.mediaSession.playbackState = P.playing ? 'playing' : 'paused';
}
function uiTrack() {
  const t = curT(); if (!t) return;
  const al = LIB.albums[t.al];
  $('pTitle').textContent = t.t; $('pArtist').textContent = t.a;
  const art = $('pArt'); art.replaceChildren(); art.className = 'art' + (S.spin ? ' spin' : '') + (P.playing ? '' : ' paused');
  coverURL(al.cover).then(u => { if (u && curT() === t) { art.replaceChildren(h('img', { src: u, alt: '' })); } });
  $('rTitle').textContent = t.t; $('rArtist').textContent = `${t.a} · ${al.t}`;
  const rc = $('rCover'); rc.replaceChildren(coverBox('ph-wrap', null, al.t)); coverURL(al.cover, true).then(u => { if (u && curT() === t) rc.replaceChildren(h('img', { src: u, alt: '' })); });
  $('lyr').textContent = t.lyr || 'Esta canción no trae letra en el archivo.';
  document.title = `${t.t} · ${t.a}`;
  if ('mediaSession' in navigator) {
    coverURL(al.cover).then(u => { try { navigator.mediaSession.metadata = new MediaMetadata({ title: t.t, artist: t.a, album: al.t, artwork: u ? [{ src: u, sizes: '320x320', type: 'image/webp' }] : [] }); } catch (e) {} });
  }
  markPlaying(); uiTime();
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
$('pArt').addEventListener('click', () => { const t = curT(); t && go({ v: 'album', k: LIB.albums[t.al].key }); });
$('pArtist').addEventListener('click', () => { const t = curT(); t && go({ v: 'artist', k: LIB.artists[t.ar].key }); });
setInterval(() => { if (P.playing) uiTime(); }, 250);
if ('mediaSession' in navigator) {
  const ms = navigator.mediaSession;
  try { ms.setActionHandler('play', () => deck.play()); ms.setActionHandler('pause', () => deck.pause()); ms.setActionHandler('nexttrack', () => next(false)); ms.setActionHandler('previoustrack', prev); ms.setActionHandler('seekto', e => { deck.currentTime = e.seekTime; }); } catch (e) {}
}

/* ---------- rutas, atrás y adelante ---------- */
const NAV = { stack: [{ v: 'home' }], i: 0 };
const same = (a, b) => a.v === b.v && a.k === b.k && a.q === b.q;
function go(st, replace) {
  NAV.stack[NAV.i].y = scroller.scrollTop;
  if (replace) NAV.stack[NAV.i] = st;
  else if (!same(NAV.stack[NAV.i], st)) { NAV.stack.splice(NAV.i + 1); NAV.stack.push(st); NAV.i++; if (NAV.stack.length > 80) { NAV.stack.shift(); NAV.i--; } }
  render(true);
}
function back() { if (NAV.i > 0) { NAV.stack[NAV.i].y = scroller.scrollTop; NAV.i--; render(true, true); } }
function fwd() { if (NAV.i < NAV.stack.length - 1) { NAV.stack[NAV.i].y = scroller.scrollTop; NAV.i++; render(true, true); } }
$('back').addEventListener('click', back); $('fwd').addEventListener('click', fwd);
const here = () => NAV.stack[NAV.i];

let lists = [];  // listas virtuales en la página, para pintarlas al desplazar
scroller.addEventListener('scroll', () => lists.forEach(l => l.paint()), { passive: true });
window.addEventListener('resize', () => { lists.forEach(l => l.paint(true)); placeInd(); });

function render(anim, restore) {
  const st = here(); lists = [];
  page.replaceChildren(); page.className = 'page';
  if (anim && !S.reduce) { void page.offsetWidth; page.classList.add('enter'); }
  $('back').disabled = NAV.i === 0; $('fwd').disabled = NAV.i >= NAV.stack.length - 1;
  if (st.v !== 'search' && document.activeElement !== $('q')) $('q').value = '';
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
// el indicador del menú cae en su sitio como un imán: un amago y luego un tirón seco, sin rebote
let indY = null;
function placeInd(animate) {
  const ind = $('navInd'), on = document.querySelector('#nav button.on');
  if (!on) { ind.style.opacity = 0; return; }
  const y = on.offsetTop; ind.style.opacity = 1;
  if (indY == null || !animate || S.reduce || !ind.animate) { ind.style.transform = `translateY(${y}px)`; indY = y; return; }
  if (y === indY) return;
  const d = y - indY, from = indY; indY = y; ind.style.transform = `translateY(${y}px)`;
  ind.animate([{ transform: `translateY(${from}px)` }, { transform: `translateY(${from - Math.sign(d) * 2}px) scale(1, .96)`, offset: .25 }, { transform: `translateY(${y}px) scale(1.04, .92)`, offset: .82, easing: 'cubic-bezier(.85,0,1,.45)' }, { transform: `translateY(${y}px)` }], { duration: 360, easing: 'cubic-bezier(.85,0,1,.45)' });
}
document.querySelectorAll('#nav button').forEach(b => b.addEventListener('click', () => go({ v: b.dataset.v })));

/* el brillo de color detrás de cada página: aparece derramándose desde arriba */
function glow(coverPath) {
  if (!S.glow) return null;
  const g = h('div', { class: 'glow' + (S.reduce ? '' : ' pour'), 'aria-hidden': 'true' }); const i = h('i'); g.append(i);
  if (coverPath) coverURL(coverPath, true).then(u => { if (u) i.style.backgroundImage = `url("${u}")`; });
  else i.style.background = 'radial-gradient(40% 50% at 30% 30%, rgba(59,166,255,.55), transparent), radial-gradient(40% 50% at 70% 40%, rgba(255,93,143,.45), transparent), radial-gradient(40% 50% at 50% 70%, rgba(255,179,92,.35), transparent)';
  page.append(g); return g;
}

/* ---------- piezas comunes ---------- */
function header(title, sub, ...bar) { page.append(h('h1', { class: 'title' }, title)); if (sub) page.append(h('p', { class: 'sub' }, sub)); if (bar.length) page.append(h('div', { class: 'bar' }, ...bar)); }
const pill = (label, icon, act, cls) => h('button', { class: 'pill' + (cls ? ' ' + cls : ''), onclick: act }, icon ? ic(icon) : null, label);
function viewSeg(key) {
  const set = v => { S.view[key] = v; saveS(); render(false, true); };
  return h('div', { class: 'seg', role: 'group', 'aria-label': 'Tipo de vista' },
    h('button', { 'aria-pressed': String(S.view[key] === 'grid'), onclick: () => set('grid'), 'aria-label': 'Cuadrícula' }, ic('grid'), 'Cuadrícula'),
    h('button', { 'aria-pressed': String(S.view[key] === 'list'), onclick: () => set('list'), 'aria-label': 'Lista' }, ic('list'), 'Lista'));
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
  c.addEventListener('contextmenu', e => { e.preventDefault(); ctxTracks(e, al.tracks, al.t, { album: al }); });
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
  c.addEventListener('contextmenu', e => { e.preventDefault(); ctxTracks(e, artistTracks(r), r.name, { artist: r }); });
  dragSrc(c, () => artistTracks(r), r.name);
  return c;
}
const artistTracks = r => r.albums.flatMap(i => LIB.albums[i].tracks);
function listRow(cover, label, title, sub, meta, act, round, ctx) {
  const r = h('div', { class: 'lrow' + (round ? ' round' : ''), tabindex: 0 }, coverBox('cv', cover, label), h('div', null, h('b', null, title), h('span', null, sub)), h('span', { class: 'm' }, meta || ''));
  r.addEventListener('click', act); r.addEventListener('keydown', e => { if (e.key === 'Enter') act(); });
  if (ctx) r.addEventListener('contextmenu', e => { e.preventDefault(); ctx(e); });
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
  cols.forEach(([l, k], ci) => { const cls = ci === 3 || ci === 4 || ci === 5 ? 'c' : ''; if (o.sort && k && k !== 'n') { const on = o.sort[0] === k; head.append(h('button', { class: cls + (on ? ' on' : ''), onclick: () => o.onSort(k) }, l + (on ? (o.sort[1] > 0 ? ' ↑' : ' ↓') : ''))); } else head.append(h('span', { class: cls }, ci === 0 ? '#' : l)); });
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
    const n = h('span', { class: 'n' }); if (playing) n.append(h('span', { class: 'bars' + (P.playing ? '' : ' paused') }, h('i'), h('i'), h('i'))); else n.textContent = o.trackNo ? (t.n || '') : (k + 1);
    const fav = isFav(t.path);
    const st = h('button', { class: 'st' + (fav ? ' on' : ''), 'aria-label': fav ? 'Quitar de Favoritas' : 'Agregar a Favoritas', html: fav ? ICON.starOn : ICON.star, onclick: e => { e.stopPropagation(); toggleFav(t.path); L.paint(true); } });
    const sub = o.album && t.a === al.a ? null : t.a;
    const tt = h('div', { class: 't' }, h('b', null, t.t), sub ? h('span', null, sub) : null);
    const r = h('div', { class: 'trow' + (playing ? ' cur' : '') + (SEL.has(i) ? ' sel' : ''), draggable: 'true' }, n, st, tt,
      h('span', { class: 'c lnk', onclick: e => { e.stopPropagation(); go({ v: 'album', k: al.key }); } }, o.album ? '' : al.t), h('span', { class: 'c' }, t.y || ''), h('span', { class: 'c' }, t.g), h('span', { class: 'd' }, fmt(t.d)),
      h('button', { class: 'mn', 'aria-label': 'Más opciones', html: ICON.more, onclick: e => { e.stopPropagation(); ctxSong(e, i, k, o); } }));
    r.addEventListener('click', e => {
      if (e.ctrlKey || e.metaKey) { SEL.has(i) ? SEL.delete(i) : SEL.add(i); selAnchor = k; }
      else if (e.shiftKey && selAnchor >= 0) { SEL = new Set(list.slice(Math.min(selAnchor, k), Math.max(selAnchor, k) + 1)); }
      else { SEL = new Set([i]); selAnchor = k; }
      L.paint(true);
    });
    r.addEventListener('dblclick', () => playList(list, k));
    r.addEventListener('contextmenu', e => { e.preventDefault(); if (!SEL.has(i)) { SEL = new Set([i]); selAnchor = k; L.paint(true); } ctxSong(e, i, k, o); });
    dragSrc(r, () => (SEL.has(i) ? list.filter(x => SEL.has(x)) : [i]), t.t);
    return r;
  }
  lists.push(L); L.box = box;
  return box;
}
function repaintLists() { lists.forEach(l => l.paint(true)); }
function markPlaying() { repaintLists(); uiRightQueue(); }

/* ---------- Inicio ---------- */
function vHome() {
  const hr = new Date().getHours(), hello = hr < 12 ? 'Buenos días' : hr < 19 ? 'Buenas tardes' : 'Buenas noches';
  const last = HIST.length ? LIB.byPath.get(HIST[0][0]) : null;
  glow(last != null ? LIB.albums[LIB.tracks[last].al].cover : null);
  if (!LIB.tracks.length) { header(hello, null); emptyLib(); return; }
  header(hello, `${plural(LIB.tracks.length, 'canción', 'canciones')}, ${plural(LIB.albums.length, 'álbum', 'álbumes')} y ${plural(LIB.artists.length, 'artista', 'artistas')} en tu biblioteca.`,
    pill('Reproducir al azar', 'shuffle', () => playList(LIB.order, 0, true), 'pri'), pill('Tu mix', null, () => go({ v: 'mix' })));
  const seen = new Set(), recentAl = [];
  for (const [p] of HIST) { const i = LIB.byPath.get(p); if (i == null) continue; const a = LIB.tracks[i].al; if (!seen.has(a)) { seen.add(a); recentAl.push(LIB.albums[a]); } if (recentAl.length >= 14) break; }
  if (recentAl.length) { page.append(h('h2', null, 'Escuchado hace poco')); page.append(gridOf(recentAl, al => albumCard(al), 'grid row')); }
  else page.append(h('p', { class: 'sub', style: { marginTop: '18px' } }, 'Aún no escuchas nada en Groma. Lo que escuches aparecerá aquí.'));
  const top = LIB.order.filter(i => plays(i) > 0).sort((a, b) => plays(b) - plays(a)).slice(0, 8);
  if (top.length) { page.append(h('h2', null, 'Lo más escuchado', h('span', { class: 'more', onclick: () => go({ v: 'songs' }) }, 'Ver canciones'))); page.append(songList(top)); }
  const added = LIB.albums.slice().sort((a, b) => b.added - a.added).slice(0, 14);
  page.append(h('h2', null, 'Agregado hace poco', h('span', { class: 'more', onclick: () => { S.sort.albums = 'added'; saveS(); go({ v: 'albums' }); } }, 'Ver todo')));
  page.append(gridOf(added, al => albumCard(al), 'grid row'));
  if (!recentAl.length) { const day = Math.floor(Date.now() / 864e5); const pick = LIB.albums.slice().sort((a, b) => hash(a.key + day) - hash(b.key + day)).slice(0, 14); page.append(h('h2', null, 'Para descubrir en tu biblioteca')); page.append(gridOf(pick, al => albumCard(al), 'grid row')); }
  const gs = LIB.genres.slice().sort((a, b) => b.tracks.length - a.tracks.length).slice(0, 8);
  page.append(h('h2', null, 'Tus géneros', h('span', { class: 'more', onclick: () => go({ v: 'genres' }) }, 'Ver todos')));
  page.append(gridOf(gs, genreTile, 'tiles'));
}

/* ---------- Canciones ---------- */
function sortTracks(list, [k, d]) {
  const T = LIB.tracks, A2 = LIB.albums;
  const f = { title: (a, b) => cmp(T[a].t, T[b].t), artist: (a, b) => cmp(T[a].aa, T[b].aa) || A2[T[a].al].y - A2[T[b].al].y || cmp(T[a].alName, T[b].alName) || T[a].dn - T[b].dn || T[a].n - T[b].n, album: (a, b) => cmp(T[a].alName, T[b].alName) || T[a].dn - T[b].dn || T[a].n - T[b].n, year: (a, b) => T[a].y - T[b].y, genre: (a, b) => cmp(T[a].g, T[b].g), dur: (a, b) => T[a].d - T[b].d, plays: (a, b) => plays(a) - plays(b), added: (a, b) => T[a].added - T[b].added }[k] || ((a, b) => a - b);
  return list.slice().sort((a, b) => d * f(a, b) || a - b);
}
function vSongs() {
  const s = S.sort.songs || ['artist', 1];
  const list = sortTracks(LIB.order, s);
  header('Canciones', plural(list.length, 'canción', 'canciones'), pill('Reproducir', 'play', () => playList(list), 'pri'), pill('Aleatorio', 'shuffle', () => playList(list, 0, true)), h('span', { class: 'sp' }),
    sortSel2('songs', [['artist', 'Artista'], ['title', 'Título'], ['album', 'Álbum'], ['year', 'Año'], ['added', 'Agregadas'], ['plays', 'Más escuchadas']]));
  page.append(songList(list, { sort: s, onSort: k => { S.sort.songs = [k, s[0] === k ? -s[1] : 1]; saveS(); render(false, true); } }));
}
function sortSel2(key, opts) {
  const cur = S.sort[key] || ['artist', 1];
  const s = h('select', { class: 'sel', 'aria-label': 'Ordenar', onchange: e => { const k = e.target.value; S.sort[key] = [k, k === 'added' || k === 'plays' ? -1 : 1]; saveS(); render(false, true); } });
  opts.forEach(([v, l]) => s.append(h('option', { value: v, selected: cur[0] === v ? true : null }, l))); return s;
}

/* ---------- Artistas y Álbumes ---------- */
function vArtists() {
  const k = S.sort.artists, list = LIB.artists.slice().sort(k === 'count' ? (a, b) => b.tracks.length - a.tracks.length : k === 'plays' ? (a, b) => b.tracks.reduce((s, i) => s + plays(i), 0) - a.tracks.reduce((s, i) => s + plays(i), 0) : (a, b) => cmp(a.name, b.name));
  header('Artistas', plural(list.length, 'artista', 'artistas'), h('span', { class: 'sp' }), sortSel('artists', [['name', 'Nombre'], ['count', 'Más canciones'], ['plays', 'Más escuchados']]), viewSeg('artists'));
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
function vAlbum(st) {
  const al = LIB.albums[LIB.albumKey.get(st.k)]; if (!al) return gone();
  glow(al.cover);
  const r = LIB.artists[LIB.tracks[al.tracks[0]].ar];
  const hero = h('div', { class: 'hero' }, coverBox('cv', al.cover, al.t, true), h('div', null, h('p', { class: 'k' }, 'Álbum'), h('h1', { class: 'title' }, al.t),
    h('p', { class: 'sub' }, h('a', { onclick: () => go({ v: 'artist', k: r.key }) }, al.a), [al.y || null, plural(al.tracks.length, 'canción', 'canciones'), fmtLong(al.d), al.g].filter(Boolean).map(x => `, ${x}`).join(''))));
  page.append(hero);
  page.append(h('div', { class: 'bar' }, pill('Reproducir', 'play', () => playList(al.tracks), 'pri'), pill('Aleatorio', 'shuffle', () => playList(al.tracks, 0, true)), pill('Groma', 'groma', () => { if (!al.tracks.includes(P.items[P.pos])) playList(al.tracks); setGroma(!P.groma); }),
    h('button', { class: 'ibtn', 'aria-label': 'Más opciones', html: ICON.more, onclick: e => ctxTracks(e, al.tracks, al.t, { album: al }) })));
  if (al.discs > 1) {
    const by = new Map(); al.tracks.forEach(i => { const d = LIB.tracks[i].dn; if (!by.has(d)) by.set(d, []); by.get(d).push(i); });
    by.forEach((list, d) => { page.append(h('p', { class: 'disc' }, `Disco ${d}`)); page.append(songList(list, { album: true, trackNo: true, playList: al.tracks })); });
  } else page.append(songList(al.tracks, { album: true, trackNo: true }));
  const more = r.albums.filter(i => i !== al.i).map(i => LIB.albums[i]);
  if (more.length) { page.append(h('h2', null, `Más de ${r.name}`)); page.append(gridOf(more, a => albumCard(a), 'grid row')); }
}
function vArtist(st) {
  const r = LIB.artists[LIB.artistKey.get(st.k)]; if (!r) return gone();
  glow(r.cover);
  const all = artistTracks(r);
  page.append(h('div', { class: 'hero round' }, coverBox('cv', r.cover, r.name, true), h('div', null, h('p', { class: 'k' }, 'Artista'), h('h1', { class: 'title' }, r.name),
    h('p', { class: 'sub' }, `${plural(r.albums.length, 'álbum', 'álbumes')}, ${plural(all.length, 'canción', 'canciones')} en tu biblioteca`))));
  page.append(h('div', { class: 'bar' }, pill('Reproducir', 'play', () => playList(all), 'pri'), pill('Aleatorio', 'shuffle', () => playList(all, 0, true)), pill('Groma', 'groma', () => { if (!all.includes(P.items[P.pos])) playList(all, 0, true); setGroma(!P.groma); })));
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
  t.addEventListener('contextmenu', e => { e.preventDefault(); ctxTracks(e, g.tracks, g.name, {}); });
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
      row.addEventListener('contextmenu', e => { e.preventDefault(); ctxTracks(e, nodeTracks(n), n.name, {}); });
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
$('q').addEventListener('keydown', e => { if (e.key === 'Escape') { $('q').value = ''; $('q').blur(); if (here().v === 'search') back(); } if (e.key === 'Enter') { const r = lists[0]; if (r && r.list.length) playList(r.list, 0); } });
$('q').addEventListener('focus', () => $('qk').classList.add('hide')); $('q').addEventListener('blur', () => { if (!$('q').value) $('qk').classList.remove('hide'); });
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

/* ---------- playlists y Favoritas ---------- */
const FAV = 'fav';
const favPl = () => PL.find(p => p.id === FAV);
const isFav = path => { const f = favPl(); return !!(f && f.set ? f.set.has(path) : f && f.paths.includes(path)); };
function toggleFav(path) {
  let f = favPl(); if (!f) { f = { id: FAV, name: 'Favoritas', paths: [] }; PL.unshift(f); }
  const k = f.paths.indexOf(path); if (k >= 0) f.paths.splice(k, 1); else f.paths.unshift(path);
  f.set = new Set(f.paths); savePL(); renderPLs();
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
  PL.forEach(pl => {
    const tr = plTracks(pl), covers = [...new Set(tr.map(i => LIB.albums[LIB.tracks[i].al].cover).filter(Boolean))].slice(0, 4);
    const mo = h('span', { class: 'mo' + (covers.length === 1 ? ' one' : '') }); covers.forEach(c => coverURL(c).then(u => { if (u) mo.append(h('img', { src: u, alt: '' })); }));
    if (!covers.length) mo.innerHTML = `<span style="grid-column:1/-1;display:grid;place-items:center;color:var(--faint)">${pl.id === FAV ? ICON.starOn.replace('<svg', '<svg width="14" height="14"') : ICON.list.replace('<svg', '<svg width="14" height="14"')}</span>`;
    const b = h('button', { class: 'pl' + (here().v === 'playlist' && here().k === pl.id ? ' on' : ''), 'data-id': pl.id }, mo, h('span', null, h('b', null, pl.name), h('span', null, tr.length ? plural(tr.length, 'canción', 'canciones') : 'Suelta canciones aquí')));
    b.addEventListener('click', () => go({ v: 'playlist', k: pl.id }));
    b.addEventListener('contextmenu', e => { e.preventDefault(); ctxPl(e, pl); });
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
  header(pl.name, list.length ? `${plural(list.length, 'canción', 'canciones')}, ${fmtLong(list.reduce((s, i) => s + LIB.tracks[i].d, 0))}` : 'Arrastra canciones o álbumes a esta playlist en el menú, o usa “Agregar a playlist” con clic derecho.',
    list.length ? pill('Reproducir', 'play', () => playList(list), 'pri') : null, list.length ? pill('Aleatorio', 'shuffle', () => playList(list, 0, true)) : null,
    pl.id !== FAV ? h('button', { class: 'ibtn', 'aria-label': 'Más opciones', html: ICON.more, onclick: e => ctxPl(e, pl) }) : null);
  if (list.length) page.append(songList(list, { pl }));
}
function ctxPl(e, pl) {
  const items = [{ label: 'Reproducir', icon: 'play', act: () => playList(plTracks(pl)) }, { label: 'Aleatorio', icon: 'shuffle', act: () => playList(plTracks(pl), 0, true) }];
  if (pl.id !== FAV) items.push('-', { label: 'Cambiar nombre', icon: 'edit', act: () => renamePl(pl) }, { label: 'Borrar playlist', icon: 'trash', act: () => confirmBox(`¿Borrar ${pl.name}?`, 'Solo se borra la lista. Tus canciones se quedan donde están.', 'Borrar', () => { PL = PL.filter(p => p !== pl); savePL(); renderPLs(); if (here().v === 'playlist' && here().k === pl.id) go({ v: 'home' }, true); toast(`Borré ${pl.name}.`); }) });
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
function setRight(on) { S.right = on; saveS(); appEl.classList.toggle('no-right', !on); appEl.classList.toggle('show-right', on && innerWidth <= 1180); $('rightBtn').setAttribute('aria-pressed', String(on)); }
$('rightBtn').addEventListener('click', () => setRight(!(S.right && (innerWidth > 1180 || appEl.classList.contains('show-right')))));
$('tabQ').addEventListener('click', () => { rTab = 'q'; uiRight(); }); $('tabL').addEventListener('click', () => { rTab = 'l'; uiRight(); });
$('qClear').addEventListener('click', () => { if (P.pos < 0) return; P.items = P.items.slice(0, P.pos + 1); P.peek = null; preload(); uiQueue(); });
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
  r.addEventListener('dblclick', () => pos >= 0 && jump(pos));
  r.addEventListener('contextmenu', e => { e.preventDefault(); showCtx(e, t.t, [{ label: 'Reproducir ahora', icon: 'play', act: () => pos >= 0 ? jump(pos) : playNext([i]) }, { label: 'Ir al álbum', icon: 'disc', act: () => go({ v: 'album', k: al.key }) }, { label: 'Agregar a playlist…', icon: 'plus', sub: plMenu([i]) }]); });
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
  if ((e.ctrlKey || e.metaKey) && (e.key === 'k' || e.key === 'f')) { e.preventDefault(); $('q').focus(); $('q').select(); return; }
  if (e.altKey && e.key === 'ArrowLeft') { e.preventDefault(); back(); return; }
  if (e.altKey && e.key === 'ArrowRight') { e.preventDefault(); fwd(); return; }
  if (typing) return;
  if (e.key === ' ' && !/BUTTON/.test(document.activeElement.tagName)) { e.preventDefault(); toggle(); }
  if (e.key === 'Backspace') back();
  if ((e.ctrlKey || e.metaKey) && e.key === 'ArrowRight') next(false);
  if ((e.ctrlKey || e.metaKey) && e.key === 'ArrowLeft') prev();
  if (e.key === 'Escape') { hideCtx(); SEL.clear(); repaintLists(); }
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

/* ---------- Ajustes: una ventana aparte con sus secciones ---------- */
const VERSION = { v: '0.2.0' };
if (HAS && TAURI.app && TAURI.app.getVersion) TAURI.app.getVersion().then(v => VERSION.v = v).catch(() => {});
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
const open = url => { if (HAS) invoke('open_link', { url }).catch(() => toast('No pude abrir el enlace.')); else window.open(url, '_blank'); };
function openSettings(sec) {
  if (document.querySelector('.dlg-veil.set')) return;
  const veil = h('div', { class: 'dlg-veil set' }), dlg = h('div', { class: 'dlg', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Ajustes' });
  const navB = h('nav', { class: 'dn' }, h('h3', null, 'Ajustes')), body = h('div', { class: 'db' });
  const SECS = [['lib', 'Biblioteca'], ['play', 'Reproducción'], ['look', 'Apariencia'], ['about', 'Acerca de']];
  const show = k => {
    navB.querySelectorAll('button').forEach(b => b.setAttribute('aria-current', String(b.dataset.k === k)));
    body.replaceChildren(h('button', { class: 'ibtn close', 'aria-label': 'Cerrar', html: ICON.x, onclick: close }));
    if (k === 'lib') {
      body.append(h('h4', null, 'Biblioteca'), h('p', { class: 'sub', style: { marginBottom: '14px' } }, 'Groma solo lee estas carpetas. Nunca mueve, cambia ni borra tus archivos de música.'));
      (SRC || []).forEach(s => body.append(h('div', { class: 'fold' }, h('span', { html: ICON.folder, style: { display: 'grid' } }), h('div', null, h('b', null, s.name || baseName(s.path)), h('span', null, s.path)), h('span', { class: 'sub' }, s.n != null ? num(s.n) : ''),
        h('button', { class: 'ibtn', 'aria-label': `Quitar ${s.name} de Groma`, html: ICON.x, onclick: () => confirmBox('¿Quitar esta carpeta de Groma?', 'Groma deja de leerla. Tus archivos no se tocan.', 'Quitar', () => { SRC = SRC.filter(x => x !== s); saveSrc(); show('lib'); NATIVE && NATIVE.rescan(); }) }))));
      if (!(SRC || []).length) body.append(h('p', { class: 'sub' }, 'Aún no hay carpetas.'));
      body.append(h('div', { class: 'bar' }, pill('Agregar carpeta', 'plus', async () => { NATIVE && await NATIVE.addFolder(); show('lib'); }, 'pri'), pill('Volver a leer', null, () => { NATIVE && NATIVE.rescan(true); toast('Reviso tus carpetas. Solo leo lo nuevo o lo que cambió.'); })));
      body.append(opt('Canciones en tu biblioteca', `${plural(LIB.tracks.length, 'canción', 'canciones')}, ${plural(LIB.albums.length, 'álbum', 'álbumes')} y ${plural(LIB.artists.length, 'artista', 'artistas')}.`, h('span')));
      body.append(opt('Borrar lo que Groma recuerda', 'Olvida las veces escuchadas y lo último que sonó. Tus playlists y tus archivos se quedan.', pill('Borrar historial', null, () => confirmBox('¿Borrar el historial?', 'Se borran las veces escuchadas y lo último que sonó.', 'Borrar', () => { PC = {}; HIST = []; savePC(); toast('Borré el historial.'); render(false, true); }))));
    } else if (k === 'play') {
      body.append(h('h4', null, 'Reproducción'));
      const dur = h('input', { type: 'range', min: 1, max: 12, step: 1, value: S.fade, 'aria-label': 'Duración del fundido', oninput: e => { S.fade = +e.target.value; lbl.textContent = `${S.fade} s`; saveS(); } }), lbl = h('span', { class: 'sub', style: { width: '34px', textAlign: 'right' } }, `${S.fade} s`);
      body.append(opt('Fundido cruzado', 'Una canción entra mientras la otra se va.', sw(S.xfade, v => { S.xfade = v; saveS(); }, 'Fundido cruzado')));
      body.append(opt('Duración del fundido', null, h('div', { style: { display: 'flex', gap: '10px', alignItems: 'center' } }, dur, lbl)));
      body.append(opt('La siguiente ya cargada', 'Groma prepara la siguiente canción mientras suena la actual, así cambiar o saltar se oye al instante. Siempre está activo.', h('span')));
      body.append(opt('Groma', 'Cuando se acaba la cola, sigue con canciones del mismo género.', sw(P.groma, v => setGroma(v), 'Groma')));
    } else if (k === 'look') {
      body.append(h('h4', null, 'Apariencia'));
      body.append(opt('Color de la portada detrás', 'El color de la portada se derrama detrás de cada página.', sw(S.glow, v => { S.glow = v; saveS(); render(false, true); }, 'Color de la portada')));
      body.append(opt('Disco que gira', 'La portada del reproductor gira mientras suena.', sw(S.spin, v => { S.spin = v; saveS(); uiTrack(); }, 'Disco que gira')));
      body.append(opt('Reducir movimiento', 'Quita las animaciones de la app.', sw(S.reduce, v => { S.reduce = v; document.documentElement.classList.toggle('reduce', v); saveS(); }, 'Reducir movimiento')));
    } else {
      body.append(h('h4', null, 'Acerca de Groma'), h('div', { class: 'about' },
        h('p', null, `Versión ${VERSION.v}. Hecha por Renas, gratis y sin cuentas: tu música se queda en tu computadora.`),
        h('p', null, 'Si Groma te sirve, puedes apoyarla con un café.'),
        h('div', { class: 'links' },
          h('button', { onclick: () => open('https://ko-fi.com/renasarenas') }, h('div', null, h('b', null, 'Apoyar en Ko-fi'), h('span', null, 'ko-fi.com/renasarenas')), ic('chev')),
          h('button', { onclick: () => open('https://github.com/renasarenasalt') }, h('div', null, h('b', null, 'Renas en GitHub'), h('span', null, 'github.com/renasarenasalt')), ic('chev')),
          h('button', { onclick: () => open('https://github.com/renasarenasalt/cardomen') }, h('div', null, h('b', null, 'Cardomen'), h('span', null, 'Tablero de referencias para artistas')), ic('chev')),
          h('button', { onclick: () => open('https://github.com/renasarenasalt/seetun') }, h('div', null, h('b', null, 'Seetun'), h('span', null, 'Fondos de pantalla para Windows')), ic('chev')))));
    }
  };
  SECS.forEach(([k, l]) => navB.append(h('button', { 'data-k': k, onclick: () => show(k) }, l)));
  dlg.append(navB, body); veil.append(dlg); document.body.append(veil); show(sec || 'lib');
  // entra como una gota redonda que cae y se abre en la ventana
  if (!S.reduce && dlg.animate) { const r = dlg.getBoundingClientRect(), d = 120, ix = (r.width - d) / 2, iy = (r.height - d) / 2; dlg.animate([{ clipPath: `inset(${iy}px ${ix}px round ${d / 2}px)`, transform: 'translateY(-60px)' }, { clipPath: `inset(${iy}px ${ix}px round ${d / 2}px)`, transform: 'translateY(4px) scale(1.06,.94)', offset: .35 }, { clipPath: 'inset(0 round 26px)', transform: 'none' }], { duration: 560, easing: 'cubic-bezier(.16,1,.3,1)' }); }
  function close() {
    const end = () => { veil.remove(); render(false, true); };
    // se va como un pellizco hacia el centro, como el agujero negro
    if (!S.reduce && dlg.animate) { veil.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 420, fill: 'forwards' }); dlg.animate([{ transform: 'none', filter: 'none', opacity: 1 }, { transform: 'scale(.5) rotate(4deg)', filter: 'blur(2px)', opacity: 1, offset: .6 }, { transform: 'scale(0) rotate(14deg)', filter: 'blur(8px) brightness(.2)', opacity: 0 }], { duration: 420, easing: 'cubic-bezier(.55,0,.8,.3)', fill: 'forwards' }).onfinish = end; } else end();
  }
  veil.addEventListener('click', e => { if (e.target === veil) close(); });
  veil.addEventListener('keydown', e => { if (e.key === 'Escape') close(); });
  navB.querySelector('button').focus();
}
$('openSet').addEventListener('click', () => openSettings());
if (S.reduce) document.documentElement.classList.add('reduce');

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
const chip = h('span', { class: 'sub hide', id: 'scanChip', style: { fontSize: '12px', marginLeft: '8px', fontVariantNumeric: 'tabular-nums' }, role: 'status' });
document.querySelector('.top .drag').before(chip);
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
  renderPLs(); setRight(S.right !== false);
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
