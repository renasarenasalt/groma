//! Groma: el lado nativo.
//!
//! Lee las carpetas de música que elige la persona, saca las etiquetas de cada archivo
//! (título, artista, álbum, género, año, BPM, tono, letra y portada) y guarda lo leído
//! en `library.json`. La siguiente vez solo vuelve a leer los archivos que cambiaron,
//! así una biblioteca de 10.000 canciones abre al instante.
//!
//! Tu música solo se lee. Groma abre tus archivos en modo lectura y nunca escribe, mueve,
//! renombra ni borra nada dentro de tus carpetas: ni etiquetas ni portadas. Lo único que
//! escribe es su propia memoria (`library.json`, en la carpeta de datos de la app) y las
//! portadas copiadas (en la carpeta de caché de la app). `escribe_solo_en_groma` lo comprueba
//! antes de cada escritura y se niega si el destino cae dentro de una carpeta de música.

use std::collections::{hash_map::DefaultHasher, HashMap, HashSet};
use std::fs;
use std::hash::{Hash, Hasher};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::Mutex;
use std::time::UNIX_EPOCH;

use lofty::file::{AudioFile, TaggedFileExt};
use lofty::config::ParseOptions;
use lofty::probe::Probe;
use lofty::tag::{Accessor, ItemKey};
use rayon::prelude::*;
use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Emitter, Manager};

const AUDIO_EXT: &[&str] = &["mp3", "flac", "m4a", "mp4", "aac", "ogg", "oga", "opus", "wav", "aiff", "aif", "wma"];
const COVER_NAMES: &[&str] = &["cover", "folder", "front", "album", "albumart"];
const CACHE_VERSION: u32 = 1;

#[derive(Serialize, Deserialize, Clone, Debug, Default)]
pub struct Track {
    pub path: String,
    pub file_name: String,
    pub dir: String,
    pub title: String,
    pub artist: String,
    pub album_artist: Option<String>,
    pub album: String,
    pub genre: Option<String>,
    pub year: Option<u32>,
    pub track_no: Option<u32>,
    pub disc_no: Option<u32>,
    pub duration: f64,
    pub bpm: Option<f64>,
    pub key: Option<String>,
    pub lyrics: Option<String>,
    pub cover: Option<String>,
    /// cuándo cambió el archivo por última vez (segundos), para "Agregadas hace poco"
    #[serde(default)]
    pub added: u64,
}

#[derive(Serialize, Deserialize, Clone, Debug)]
struct Entry {
    size: u64,
    mtime: u64,
    track: Track,
}

#[derive(Serialize, Deserialize, Default)]
struct Cache {
    version: u32,
    roots: Vec<String>,
    files: HashMap<String, Entry>,
}

#[derive(Serialize, Clone)]
pub struct Library {
    pub roots: Vec<String>,
    pub tracks: Vec<Track>,
    pub read_now: usize,
    pub from_memory: usize,
}

#[derive(Serialize, Clone)]
struct Progress {
    done: usize,
    total: usize,
    /// la canción que se acaba de leer, para que la bienvenida muestre su portada entrando al pozo
    title: Option<String>,
    artist: Option<String>,
    cover: Option<String>,
}

fn data_file(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = app.path().app_data_dir().map_err(|e| e.to_string())?;
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    Ok(dir.join("library.json"))
}

fn covers_dir(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = app.path().app_cache_dir().map_err(|e| e.to_string())?.join("covers");
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    Ok(dir)
}

/// Se niega a escribir si `destino` está dentro de alguna carpeta de música elegida.
fn escribe_solo_en_groma(destino: &Path, roots: &[String]) -> Result<(), String> {
    for r in roots {
        if !r.is_empty() && destino.starts_with(Path::new(r)) {
            return Err(format!("Groma no escribe dentro de tu música ({})", r));
        }
    }
    Ok(())
}

fn read_cache(app: &AppHandle) -> Cache {
    data_file(app)
        .ok()
        .and_then(|p| fs::read(p).ok())
        .and_then(|b| serde_json::from_slice::<Cache>(&b).ok())
        .filter(|c| c.version == CACHE_VERSION)
        .unwrap_or_default()
}

fn write_cache(app: &AppHandle, cache: &Cache) -> Result<(), String> {
    let path = data_file(app)?;
    escribe_solo_en_groma(&path, &cache.roots)?;
    let tmp = path.with_extension("json.tmp");
    let bytes = serde_json::to_vec(cache).map_err(|e| e.to_string())?;
    fs::write(&tmp, bytes).map_err(|e| e.to_string())?;
    fs::rename(&tmp, &path).map_err(|e| e.to_string())
}

/// Deja que la interfaz lea los archivos de estas carpetas (para sonar y ver portadas).
fn allow_dirs(app: &AppHandle, roots: &[String]) {
    let scope = app.asset_protocol_scope();
    for r in roots {
        let _ = scope.allow_directory(r, true);
    }
    if let Ok(c) = covers_dir(app) {
        let _ = scope.allow_directory(c, true);
    }
}

fn is_audio(p: &Path) -> bool {
    p.extension()
        .and_then(|e| e.to_str())
        .map(|e| AUDIO_EXT.contains(&e.to_ascii_lowercase().as_str()))
        .unwrap_or(false)
}

fn stamp(p: &Path) -> Option<(u64, u64)> {
    let m = fs::metadata(p).ok()?;
    let mtime = m.modified().ok()?.duration_since(UNIX_EPOCH).ok()?.as_secs();
    Some((m.len(), mtime))
}

fn first_number(s: &str) -> Option<u32> {
    let digits: String = s.chars().skip_while(|c| !c.is_ascii_digit()).take_while(|c| c.is_ascii_digit()).collect();
    digits.parse().ok()
}

fn hashed(s: &str) -> u64 {
    let mut h = DefaultHasher::new();
    s.hash(&mut h);
    h.finish()
}

/// Una imagen suelta en la carpeta del disco, como cover.jpg o folder.png.
/// Busca la portada como foobar2000: primero la imagen de la carpeta (front, cover, folder...),
/// luego una subcarpeta de arte (artwork, scans, covers) y, si la carpeta es un disco
/// (CD1, Disc 2), la carpeta del álbum de arriba.
fn folder_cover(dir: &Path) -> Option<String> {
    if let Some(c) = folder_cover_here(dir) {
        return Some(c);
    }
    if let Ok(rd) = fs::read_dir(dir) {
        for e in rd.flatten() {
            let n = e.file_name().to_string_lossy().to_ascii_lowercase();
            if e.path().is_dir() && matches!(n.as_str(), "artwork" | "scans" | "covers" | "cover" | "art" | "images") {
                if let Some(c) = folder_cover_here(&e.path()) {
                    return Some(c);
                }
            }
        }
    }
    let name = dir.file_name()?.to_string_lossy().to_ascii_lowercase();
    let disco = name.starts_with("cd") || name.starts_with("disc") || name.starts_with("disk") || name.starts_with("disco");
    if disco {
        return folder_cover_here(dir.parent()?);
    }
    None
}

fn folder_cover_here(dir: &Path) -> Option<String> {
    let rd = fs::read_dir(dir).ok()?;
    let mut best: Option<(usize, PathBuf)> = None;
    for e in rd.flatten() {
        let p = e.path();
        let ext = p.extension().and_then(|x| x.to_str()).unwrap_or("").to_ascii_lowercase();
        if !matches!(ext.as_str(), "jpg" | "jpeg" | "png" | "webp") {
            continue;
        }
        let stem = p.file_stem().and_then(|x| x.to_str()).unwrap_or("").to_ascii_lowercase();
        let rank = COVER_NAMES.iter().position(|n| stem.starts_with(n)).unwrap_or(COVER_NAMES.len());
        if best.as_ref().map(|(r, _)| rank < *r).unwrap_or(true) {
            best = Some((rank, p));
        }
    }
    best.map(|(_, p)| p.to_string_lossy().to_string())
}

/// Lo que ya se sabe de cada carpeta durante una lectura: su portada, para no volver a
/// sacar la imagen de cada canción ni buscar cover.jpg una vez por archivo.
#[derive(Default)]
struct PorCarpeta {
    portada: Mutex<HashMap<String, Option<String>>>,
}

fn read_track(path: &Path, covers: &Path, roots: &[String], ctx: &PorCarpeta) -> Track {
    let file_name = path.file_name().and_then(|s| s.to_str()).unwrap_or("").to_string();
    let dir_path = path.parent().unwrap_or(Path::new(""));
    let dir = dir_path.to_string_lossy().to_string();
    let folder = dir_path.file_name().and_then(|s| s.to_str()).unwrap_or("Sin álbum").to_string();
    let stem = path.file_stem().and_then(|s| s.to_str()).unwrap_or(&file_name).to_string();
    let mut t = Track {
        path: path.to_string_lossy().to_string(),
        file_name,
        dir: dir.clone(),
        title: stem,
        artist: "Artista desconocido".into(),
        album: folder,
        ..Default::default()
    };
    // la imagen incrustada se lee siempre: en una carpeta con varios álbumes cada uno trae la suya
    let opciones = ParseOptions::new();
    if let Ok(tagged) = Probe::open(path).map(|p| p.options(opciones)).and_then(|p| p.read()) {
        t.duration = tagged.properties().duration().as_secs_f64();
        if let Some(tag) = tagged.primary_tag().or_else(|| tagged.first_tag()) {
            if let Some(v) = tag.title() { if !v.trim().is_empty() { t.title = v.trim().to_string(); } }
            if let Some(v) = tag.artist() { if !v.trim().is_empty() { t.artist = v.trim().to_string(); } }
            if let Some(v) = tag.album() { if !v.trim().is_empty() { t.album = v.trim().to_string(); } }
            t.genre = tag.genre().map(|g| g.trim().to_string()).filter(|g| !g.is_empty());
            t.album_artist = tag.get_string(&ItemKey::AlbumArtist).map(|s| s.trim().to_string()).filter(|s| !s.is_empty());
            t.year = tag
                .get_string(&ItemKey::Year)
                .or_else(|| tag.get_string(&ItemKey::RecordingDate))
                .or_else(|| tag.get_string(&ItemKey::OriginalReleaseDate))
                .and_then(first_number)
                .filter(|y| *y > 1000);
            t.track_no = tag.track();
            t.disc_no = tag.disk();
            t.bpm = tag
                .get_string(&ItemKey::Bpm)
                .or_else(|| tag.get_string(&ItemKey::IntegerBpm))
                .and_then(|s| s.trim().replace(',', ".").parse::<f64>().ok())
                .filter(|b| *b > 0.0);
            t.key = tag.get_string(&ItemKey::InitialKey).map(|s| s.trim().to_string()).filter(|s| !s.is_empty());
            t.lyrics = tag.get_string(&ItemKey::Lyrics).map(|s| s.to_string()).filter(|s| !s.trim().is_empty());
            // la portada guardada dentro del archivo se copia una sola vez por disco
            if let Some(pic) = tag.pictures().first() {
                let ext = match pic.mime_type().map(|m| m.as_str()) {
                    Some("image/png") => "png",
                    Some("image/webp") => "webp",
                    _ => "jpg",
                };
                let name = format!("{:016x}.{}", hashed(&format!("{}|{}", dir, t.album)), ext);
                let out = covers.join(name);
                if !out.exists() && escribe_solo_en_groma(&out, roots).is_ok() {
                    let _ = fs::write(&out, pic.data());
                }
                t.cover = Some(out.to_string_lossy().to_string());
            }
        }
    }
    if t.cover.is_none() {
        // cover.jpg o folder.png de la carpeta, buscado una sola vez por carpeta
        let sabido = ctx.portada.lock().ok().and_then(|m| m.get(&dir).cloned());
        t.cover = match sabido {
            Some(f) => f,
            None => {
                let f = folder_cover(dir_path);
                if let Ok(mut m) = ctx.portada.lock() { m.insert(dir.clone(), f.clone()); }
                f
            }
        };
    }
    t
}

/// Abre la biblioteca que ya se leyó antes, sin tocar las carpetas.
#[tauri::command]
fn load_library(app: AppHandle) -> Library {
    let cache = read_cache(&app);
    allow_dirs(&app, &cache.roots);
    let roots = cache.roots.clone();
    let mut tracks: Vec<Track> = cache
        .files
        .into_values()
        .filter(|e| roots.iter().any(|r| e.track.path.starts_with(r.as_str())))
        .map(|e| Track { added: e.mtime, ..e.track })
        .collect();
    tracks.sort_by(|a, b| a.path.cmp(&b.path));
    let n = tracks.len();
    Library { roots, tracks, read_now: 0, from_memory: n }
}

/// Revisa las carpetas: lee solo lo nuevo o lo que cambió y olvida lo que ya no está.
#[tauri::command]
async fn scan_library(app: AppHandle, roots: Vec<String>) -> Result<Library, String> {
    let app2 = app.clone();
    tauri::async_runtime::spawn_blocking(move || scan_blocking(&app2, roots))
        .await
        .map_err(|e| e.to_string())?
}

fn scan_blocking(app: &AppHandle, roots: Vec<String>) -> Result<Library, String> {
    allow_dirs(app, &roots);
    let covers = covers_dir(app)?;
    escribe_solo_en_groma(&covers, &roots)?;
    let mut cache = read_cache(app);

    // 1. encontrar los archivos de audio
    let mut found: Vec<(PathBuf, u64, u64)> = Vec::new();
    let mut seen = HashSet::new();
    for root in &roots {
        for e in walkdir::WalkDir::new(root).follow_links(false).into_iter().filter_map(|e| e.ok()) {
            let p = e.path();
            if e.file_type().is_file() && is_audio(p) {
                let key = p.to_string_lossy().to_string();
                if seen.insert(key) {
                    if let Some((size, mtime)) = stamp(p) {
                        found.push((p.to_path_buf(), size, mtime));
                    }
                }
            }
        }
    }

    // 2. separar lo que ya estaba en la memoria de lo que hay que leer
    let total = found.len();
    let mut keep: Vec<(String, Entry)> = Vec::new();
    let mut todo: Vec<(PathBuf, u64, u64)> = Vec::new();
    for (p, size, mtime) in found {
        let key = p.to_string_lossy().to_string();
        match cache.files.remove(&key) {
            Some(e) if e.size == size && e.mtime == mtime => keep.push((key, e)),
            _ => todo.push((p, size, mtime)),
        }
    }
    let from_memory = keep.len();
    let read_now = todo.len();
    let _ = app.emit("scan-progress", Progress { done: from_memory, total, title: None, artist: None, cover: None });
    // también lo que ya estaba en la memoria cuenta como leído: una portada por álbum
    let shown: Mutex<HashSet<String>> = Mutex::new(HashSet::new());
    let ctx = PorCarpeta::default();

    // 3. leer las etiquetas en paralelo
    let done = AtomicUsize::new(from_memory);
    let fresh: Vec<(String, Entry)> = todo
        .par_iter()
        .map(|(p, size, mtime)| {
            let track = read_track(p, &covers, &roots, &ctx);
            let n = done.fetch_add(1, Ordering::Relaxed) + 1;
            // una portada nueva se avisa siempre (una por álbum); lo demás, cada 40 canciones
            let new_cover = track.cover.as_ref().map_or(false, |c| shown.lock().map(|mut s| s.insert(c.clone())).unwrap_or(false));
            if new_cover || n % 40 == 0 || n == total {
                let _ = app.emit("scan-progress", Progress {
                    done: n,
                    total,
                    title: Some(track.title.clone()),
                    artist: Some(track.artist.clone()),
                    cover: if new_cover { track.cover.clone() } else { None },
                });
            }
            (p.to_string_lossy().to_string(), Entry { size: *size, mtime: *mtime, track })
        })
        .collect();

    // 4. guardar la memoria nueva: solo lo que existe en las carpetas elegidas
    let mut files: HashMap<String, Entry> = HashMap::with_capacity(total);
    files.extend(keep);
    files.extend(fresh);
    let new_cache = Cache { version: CACHE_VERSION, roots: roots.clone(), files };
    write_cache(app, &new_cache)?;

    let mut tracks: Vec<Track> = new_cache.files.into_values().map(|e| Track { added: e.mtime, ..e.track }).collect();
    tracks.sort_by(|a, b| a.path.cmp(&b.path));
    Ok(Library { roots, tracks, read_now, from_memory })
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
/// Entrega los bytes de una portada para que la ventana la pinte sin quedar "manchada"
/// por otro origen (así puede sacar sus colores). Solo lee imágenes; nunca escribe.
#[tauri::command]
fn read_cover(path: String) -> Result<tauri::ipc::Response, String> {
    let p = PathBuf::from(&path);
    let ext = p.extension().and_then(|e| e.to_str()).map(|e| e.to_ascii_lowercase()).unwrap_or_default();
    if !["jpg", "jpeg", "png", "webp", "gif", "bmp"].contains(&ext.as_str()) {
        return Err("no es una imagen".into());
    }
    let meta = std::fs::metadata(&p).map_err(|e| e.to_string())?;
    if !meta.is_file() || meta.len() > 25_000_000 {
        return Err("portada no válida".into());
    }
    std::fs::read(&p).map(tauri::ipc::Response::new).map_err(|e| e.to_string())
}

/// Busca la letra en un archivo .lrc con el mismo nombre que la canción, junto a ella. Solo lee.
#[tauri::command]
fn read_lrc(path: String) -> Option<String> {
    let p = PathBuf::from(&path).with_extension("lrc");
    let meta = std::fs::metadata(&p).ok()?;
    if !meta.is_file() || meta.len() > 512_000 { return None; }
    let bytes = std::fs::read(&p).ok()?;
    Some(String::from_utf8_lossy(&bytes).to_string())
}

/// Abre en el navegador solo las páginas de Acerca de (créditos, Ko-fi y las otras apps de renas).
#[tauri::command]
fn open_link(url: String) -> Result<(), String> {
    const PERMITIDAS: &[&str] = &[
        "https://github.com/renasarenasalt",
        "https://ko-fi.com/renasarenas",
        "https://es.wikipedia.org/wiki",
        "https://en.wikipedia.org/wiki",
        "https://musicbrainz.org/artist",
        "https://musicbrainz.org/release-group",
    ];
    let ok = PERMITIDAS.iter().any(|p| url == *p || url.starts_with(&format!("{p}/")));
    if !ok || url.chars().any(|c| c.is_whitespace() || c == '"' || c == '&' || c == '^' || c == '|') {
        return Err("enlace no permitido".into());
    }
    #[cfg(target_os = "windows")]
    let r = std::process::Command::new("rundll32").args(["url.dll,FileProtocolHandler", &url]).spawn();
    #[cfg(target_os = "macos")]
    let r = std::process::Command::new("open").arg(&url).spawn();
    #[cfg(all(unix, not(target_os = "macos")))]
    let r = std::process::Command::new("xdg-open").arg(&url).spawn();
    r.map(|_| ()).map_err(|e| e.to_string())
}

pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .invoke_handler(tauri::generate_handler![load_library, scan_library, read_cover, open_link, read_lrc])
        .run(tauri::generate_context!())
        .expect("no se pudo abrir Groma");
}
