//! Groma: el lado nativo.
//!
//! Lee las carpetas de música que elige la persona, saca las etiquetas de cada archivo
//! (título, artista, álbum, género, año, BPM, tono, letra y portada) y guarda lo leído
//! en `library.json`. La siguiente vez solo vuelve a leer los archivos que cambiaron,
//! así una biblioteca de 10.000 canciones abre al instante.

use std::collections::{hash_map::DefaultHasher, HashMap, HashSet};
use std::fs;
use std::hash::{Hash, Hasher};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicUsize, Ordering};
use std::time::UNIX_EPOCH;

use lofty::file::{AudioFile, TaggedFileExt};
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
fn folder_cover(dir: &Path) -> Option<String> {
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

fn read_track(path: &Path, covers: &Path) -> Track {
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
    if let Ok(tagged) = Probe::open(path).and_then(|p| p.read()) {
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
                if !out.exists() {
                    let _ = fs::write(&out, pic.data());
                }
                t.cover = Some(out.to_string_lossy().to_string());
            }
        }
    }
    if t.cover.is_none() {
        t.cover = folder_cover(dir_path);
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
        .map(|e| e.track)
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
    let mut cache = read_cache(app);

    // 1. encontrar los archivos de audio
    let mut found: Vec<(PathBuf, u64, u64)> = Vec::new();
    let mut seen = HashSet::new();
    for root in &roots {
        for e in walkdir::WalkDir::new(root).follow_links(true).into_iter().filter_map(|e| e.ok()) {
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
    let _ = app.emit("scan-progress", Progress { done: from_memory, total });

    // 3. leer las etiquetas en paralelo
    let done = AtomicUsize::new(from_memory);
    let fresh: Vec<(String, Entry)> = todo
        .par_iter()
        .map(|(p, size, mtime)| {
            let track = read_track(p, &covers);
            let n = done.fetch_add(1, Ordering::Relaxed) + 1;
            if n % 40 == 0 || n == total {
                let _ = app.emit("scan-progress", Progress { done: n, total });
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

    let mut tracks: Vec<Track> = new_cache.files.into_values().map(|e| e.track).collect();
    tracks.sort_by(|a, b| a.path.cmp(&b.path));
    Ok(Library { roots, tracks, read_now, from_memory })
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .invoke_handler(tauri::generate_handler![load_library, scan_library])
        .run(tauri::generate_context!())
        .expect("no se pudo abrir Groma");
}
