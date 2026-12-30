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
use lofty::tag::{Accessor, ItemKey, TagExt};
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
        .invoke_handler(tauri::generate_handler![load_library, scan_library, read_cover, open_link, read_lrc, web_get, read_tag_fields, write_tags, undo_tags, list_tag_backups, web_image, toggle_mini, show_main])
        .run(tauri::generate_context!())
        .expect("no se pudo abrir Groma");
}

// ---------- datos de internet ----------
// Groma solo consulta estos sitios, y solo para leer: nunca manda nada tuyo, ni tus archivos ni tus rutas.
const WEB_HOSTS: &[&str] = &["coverartarchive.org", "musicbrainz.org", "api.discogs.com", "lrclib.net", "www.wikidata.org", "commons.wikimedia.org", "upload.wikimedia.org"];
fn web_host_ok(url: &str) -> bool {
    let rest = match url.strip_prefix("https://") { Some(r) => r, None => return false };
    let host = rest.split(|c| c == '/' || c == '?' || c == '#').next().unwrap_or("").to_ascii_lowercase();
    if host.contains('@') || host.contains(':') { return false; }
    WEB_HOSTS.iter().any(|h| host == *h) || host.ends_with(".wikipedia.org") && host.split('.').count() == 3 || host.ends_with(".archive.org")
}
#[tauri::command]
async fn web_get(url: String) -> Result<String, String> {
    if !web_host_ok(&url) { return Err("sitio no permitido".into()); }
    tauri::async_runtime::spawn_blocking(move || {
        let agent = ureq::AgentBuilder::new().timeout(std::time::Duration::from_secs(15)).redirects(2).build();
        let r = agent.get(&url)
            .set("User-Agent", concat!("Groma/", env!("CARGO_PKG_VERSION"), " ( https://github.com/renasarenasalt/groma )"))
            .set("Accept", "application/json")
            .call();
        match r {
            Ok(resp) => { let mut s = String::new(); use std::io::Read; resp.into_reader().take(6 * 1024 * 1024).read_to_string(&mut s).map_err(|e| e.to_string())?; Ok(s) }
            Err(ureq::Error::Status(code, _)) => Err(format!("{}", code)),
            Err(e) => Err(format!("sin conexión: {}", e.kind())),
        }
    }).await.map_err(|e| e.to_string())?
}

// ---------- guardar datos en tus archivos (solo cuando tú lo confirmas) ----------
// Lo único que Groma escribe en tu música: algunas etiquetas y la portada que va dentro del archivo, de las canciones que marcaste.
// Nunca renombra, mueve ni borra. Antes de escribir guarda lo que había, en sus propios datos, para que puedas deshacerlo.
#[derive(Serialize, Deserialize, Clone, Default)]
pub struct TagFields { album_artist: Option<String>, year: Option<String>, genre: Option<String>, label: Option<String>, has_cover: bool }

fn known_track(app: &AppHandle, path: &str) -> Result<PathBuf, String> {
    let c = read_cache(app);
    if !c.files.contains_key(path) { return Err("Groma no conoce ese archivo".into()); }
    let p = PathBuf::from(path);
    if !p.is_file() || !is_audio(&p) { return Err("no es una canción".into()); }
    if !c.roots.iter().any(|r| !r.is_empty() && p.starts_with(Path::new(r))) { return Err("está fuera de tus carpetas".into()); }
    Ok(p)
}
fn backups_dir(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = app.path().app_data_dir().map_err(|e| e.to_string())?.join("respaldo-etiquetas");
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?; Ok(dir)
}
fn get_fields(tag: &lofty::tag::Tag) -> TagFields {
    TagFields {
        album_artist: tag.get_string(&ItemKey::AlbumArtist).map(|s| s.to_string()),
        year: tag.get_string(&ItemKey::Year).or_else(|| tag.get_string(&ItemKey::RecordingDate)).map(|s| s.to_string()),
        genre: tag.genre().map(|s| s.to_string()),
        label: tag.get_string(&ItemKey::Label).map(|s| s.to_string()),
        has_cover: tag.pictures().iter().any(|p| p.pic_type() == lofty::picture::PictureType::CoverFront) || !tag.pictures().is_empty(),
    }
}
#[tauri::command]
fn read_tag_fields(app: AppHandle, path: String) -> Result<TagFields, String> {
    let p = known_track(&app, &path)?;
    let tf = Probe::open(&p).map_err(|e| e.to_string())?.read().map_err(|e| e.to_string())?;
    Ok(tf.primary_tag().or_else(|| tf.first_tag()).map(get_fields).unwrap_or_default())
}
#[derive(Deserialize)]
pub struct TagWrite { paths: Vec<String>, album_artist: Option<String>, year: Option<String>, genre: Option<String>, label: Option<String>, cover_url: Option<String>, title: String }
#[derive(Serialize, Deserialize)]
struct BackupEntry { path: String, before: TagFields, cover_file: Option<String> }
#[derive(Serialize, Deserialize)]
struct Backup { id: String, at: u64, title: String, entries: Vec<BackupEntry>, undone: bool }

fn fetch_bytes(url: &str) -> Result<Vec<u8>, String> {
    if !web_host_ok(url) { return Err("sitio no permitido".into()); }
    let agent = ureq::AgentBuilder::new().timeout(std::time::Duration::from_secs(25)).redirects(4).build();
    let r = agent.get(url).set("User-Agent", concat!("Groma/", env!("CARGO_PKG_VERSION"), " ( https://github.com/renasarenasalt/groma )")).call().map_err(|e| e.to_string())?;
    let mut v = Vec::new(); use std::io::Read; r.into_reader().take(12 * 1024 * 1024).read_to_end(&mut v).map_err(|e| e.to_string())?; Ok(v)
}
/// La portada de internet, solo para mostrártela antes de decidir (no se guarda en tu música).
#[tauri::command]
async fn web_image(url: String) -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let b = fetch_bytes(&url)?;
        let mime = if b.starts_with(&[0x89, b'P', b'N', b'G']) { "image/png" } else { "image/jpeg" };
        let mut out = String::with_capacity(b.len() * 4 / 3 + 4);
        const T: &[u8; 64] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
        for c in b.chunks(3) { let n = (c[0] as u32) << 16 | (*c.get(1).unwrap_or(&0) as u32) << 8 | *c.get(2).unwrap_or(&0) as u32;
            out.push(T[(n >> 18 & 63) as usize] as char); out.push(T[(n >> 12 & 63) as usize] as char);
            out.push(if c.len() > 1 { T[(n >> 6 & 63) as usize] as char } else { '=' }); out.push(if c.len() > 2 { T[(n & 63) as usize] as char } else { '=' }); }
        Ok(format!("data:{};base64,{}", mime, out))
    }).await.map_err(|e| e.to_string())?
}
fn set_or_remove(tag: &mut lofty::tag::Tag, key: ItemKey, v: &Option<String>) {
    match v { Some(x) if !x.is_empty() => { tag.insert_text(key, x.clone()); }, _ => { tag.remove_key(&key); } }
}
#[tauri::command]
async fn write_tags(app: AppHandle, w: TagWrite) -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let paths: Vec<PathBuf> = w.paths.iter().map(|p| known_track(&app, p)).collect::<Result<_, _>>()?;
        let cover = match &w.cover_url { Some(u) => Some(fetch_bytes(u)?), None => None };
        let at = std::time::SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_secs()).unwrap_or(0);
        let id = format!("{}", at);
        let dir = backups_dir(&app)?.join(&id); fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
        let mut entries = Vec::new();
        // primero el respaldo de todas; si alguna no se puede leer, no se toca ninguna
        let mut files = Vec::new();
        for (k, p) in paths.iter().enumerate() {
            let tf = Probe::open(p).map_err(|e| e.to_string())?.read().map_err(|e| format!("{}: {}", p.display(), e))?;
            let tag = tf.primary_tag().or_else(|| tf.first_tag());
            let before = tag.map(get_fields).unwrap_or_default();
            let mut cover_file = None;
            if let Some(t) = tag { if let Some(pic) = t.pictures().iter().find(|x| x.pic_type() == lofty::picture::PictureType::CoverFront).or_else(|| t.pictures().first()) {
                let f = dir.join(format!("{}.img", k)); fs::write(&f, pic.data()).map_err(|e| e.to_string())?; cover_file = Some(f.to_string_lossy().to_string()); } }
            entries.push(BackupEntry { path: p.to_string_lossy().to_string(), before, cover_file });
            files.push(tf);
        }
        let b = Backup { id: id.clone(), at, title: w.title.clone(), entries, undone: false };
        fs::write(dir.join("respaldo.json"), serde_json::to_vec_pretty(&b).map_err(|e| e.to_string())?).map_err(|e| e.to_string())?;
        let mut done = 0;
        for (p, mut tf) in paths.iter().zip(files.into_iter()) {
            if tf.primary_tag().is_none() { let tt = tf.primary_tag_type(); tf.insert_tag(lofty::tag::Tag::new(tt)); }
            let tag = tf.primary_tag_mut().unwrap();
            if w.album_artist.is_some() { set_or_remove(tag, ItemKey::AlbumArtist, &w.album_artist); }
            if w.year.is_some() { set_or_remove(tag, ItemKey::Year, &w.year); }
            if let Some(g) = &w.genre { tag.set_genre(g.clone()); }
            if w.label.is_some() { set_or_remove(tag, ItemKey::Label, &w.label); }
            if let Some(c) = &cover { tag.remove_picture_type(lofty::picture::PictureType::CoverFront);
                let mime = if c.starts_with(&[0x89, b'P', b'N', b'G']) { lofty::picture::MimeType::Png } else { lofty::picture::MimeType::Jpeg };
                tag.push_picture(lofty::picture::Picture::new_unchecked(lofty::picture::PictureType::CoverFront, Some(mime), None, c.clone())); }
            tag.save_to_path(p, lofty::config::WriteOptions::default()).map_err(|e| format!("{}: {}", p.display(), e))?;
            done += 1;
        }
        Ok(format!("{}|{}", id, done))
    }).await.map_err(|e| e.to_string())?
}
#[tauri::command]
fn list_tag_backups(app: AppHandle) -> Result<Vec<serde_json::Value>, String> {
    let dir = backups_dir(&app)?; let mut out = Vec::new();
    if let Ok(rd) = fs::read_dir(&dir) { for e in rd.flatten() { if let Ok(b) = fs::read(e.path().join("respaldo.json")) { if let Ok(v) = serde_json::from_slice::<Backup>(&b) {
        out.push(serde_json::json!({ "id": v.id, "at": v.at, "title": v.title, "n": v.entries.len(), "undone": v.undone })); } } } }
    out.sort_by(|a, b| b["at"].as_u64().cmp(&a["at"].as_u64())); Ok(out)
}
#[tauri::command]
async fn undo_tags(app: AppHandle, id: String) -> Result<usize, String> {
    tauri::async_runtime::spawn_blocking(move || {
        if !id.chars().all(|c| c.is_ascii_digit()) { return Err("respaldo no válido".into()); }
        let dir = backups_dir(&app)?.join(&id); let f = dir.join("respaldo.json");
        let mut b: Backup = serde_json::from_slice(&fs::read(&f).map_err(|e| e.to_string())?).map_err(|e| e.to_string())?;
        let mut n = 0;
        for e in &b.entries {
            let p = known_track(&app, &e.path)?;
            let mut tf = Probe::open(&p).map_err(|x| x.to_string())?.read().map_err(|x| x.to_string())?;
            if tf.primary_tag().is_none() { let tt = tf.primary_tag_type(); tf.insert_tag(lofty::tag::Tag::new(tt)); }
            let tag = tf.primary_tag_mut().unwrap();
            set_or_remove(tag, ItemKey::AlbumArtist, &e.before.album_artist); set_or_remove(tag, ItemKey::Year, &e.before.year);
            match &e.before.genre { Some(g) => tag.set_genre(g.clone()), None => { tag.remove_genre(); } }
            set_or_remove(tag, ItemKey::Label, &e.before.label);
            tag.remove_picture_type(lofty::picture::PictureType::CoverFront);
            if let Some(cf) = &e.cover_file { if let Ok(bytes) = fs::read(cf) { let mime = if bytes.starts_with(&[0x89, b'P', b'N', b'G']) { lofty::picture::MimeType::Png } else { lofty::picture::MimeType::Jpeg };
                tag.push_picture(lofty::picture::Picture::new_unchecked(lofty::picture::PictureType::CoverFront, Some(mime), None, bytes)); } }
            tag.save_to_path(&p, lofty::config::WriteOptions::default()).map_err(|x| x.to_string())?; n += 1;
        }
        b.undone = true; let _ = fs::write(&f, serde_json::to_vec_pretty(&b).unwrap_or_default());
        Ok(n)
    }).await.map_err(|e| e.to_string())?
}

// ---------- mini reproductor fijo: una cápsula pequeña siempre encima de todo ----------
#[tauri::command]
fn toggle_mini(app: AppHandle) -> Result<bool, String> {
    if let Some(w) = app.get_webview_window("mini") { let _ = w.close(); return Ok(false); }
    let w = tauri::WebviewWindowBuilder::new(&app, "mini", tauri::WebviewUrl::App("mini.html".into()))
        .title("Groma mini").inner_size(360.0, 104.0).min_inner_size(260.0, 84.0).max_inner_size(520.0, 520.0)
        .decorations(false).transparent(true).always_on_top(true).resizable(true).skip_taskbar(true).shadow(false)
        .build().map_err(|e| e.to_string())?;
    let _ = w.set_focus();
    Ok(true)
}
#[tauri::command]
fn show_main(app: AppHandle) {
    if let Some(w) = app.get_webview_window("main") { let _ = w.unminimize(); let _ = w.show(); let _ = w.set_focus(); }
}
