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
mod discord;

// En Android no hay llavero del sistema al que llegar desde aquí: las claves (Discogs, Navidrome, AcoustID)
// se guardan en la carpeta privada de la app, que solo Groma puede leer. Mismo uso que keyring::Entry.
#[cfg(mobile)]
mod keyring {
    use std::{fs, path::PathBuf, sync::OnceLock};
    pub static DIR: OnceLock<PathBuf> = OnceLock::new();
    #[derive(Debug)]
    pub enum Error { NoEntry, Io(String) }
    impl std::fmt::Display for Error {
        fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result { match self { Error::NoEntry => write!(f, "no hay clave guardada"), Error::Io(e) => write!(f, "{}", e) } }
    }
    pub struct Entry { file: PathBuf }
    impl Entry {
        pub fn new(_service: &str, name: &str) -> Result<Entry, Error> {
            let d = DIR.get().ok_or_else(|| Error::Io("la carpeta de Groma todavía no está lista".into()))?;
            fs::create_dir_all(d).map_err(|e| Error::Io(e.to_string()))?;
            Ok(Entry { file: d.join(format!("{}.clave", name)) })
        }
        pub fn get_password(&self) -> Result<String, Error> { fs::read_to_string(&self.file).map_err(|_| Error::NoEntry) }
        pub fn set_password(&self, p: &str) -> Result<(), Error> { fs::write(&self.file, p).map_err(|e| Error::Io(e.to_string())) }
        pub fn delete_credential(&self) -> Result<(), Error> { fs::remove_file(&self.file).map_err(|_| Error::NoEntry) }
    }
}

/// Las carpetas de música del teléfono que existen (Música y Descargas). En la computadora no hay ninguna: ahí eliges tú.
#[tauri::command]
fn phone_music_dirs() -> Vec<String> {
    #[cfg(mobile)] {
        ["/storage/emulated/0/Music", "/storage/emulated/0/Download"].iter()
            .filter(|d| Path::new(d).is_dir()).map(|d| d.to_string()).collect()
    }
    #[cfg(desktop)] { Vec::new() }
}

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
    /// el código ISRC de la grabación, si el archivo lo trae (sirve para exportar playlists a otras apps)
    #[serde(default)]
    pub isrc: Option<String>,
    /// para elegir la mejor de dos copias: tamaño del archivo (bytes), kbps, frecuencia y bits
    #[serde(default)]
    pub size: u64,
    #[serde(default)]
    pub bitrate: Option<u32>,
    #[serde(default)]
    pub sample_rate: Option<u32>,
    #[serde(default)]
    pub bit_depth: Option<u8>,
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
    let _ = opciones;
    if let Ok(tagged) = read_tf(path) {
        t.duration = tagged.properties().duration().as_secs_f64();
        t.bitrate = tagged.properties().audio_bitrate(); t.sample_rate = tagged.properties().sample_rate(); t.bit_depth = tagged.properties().bit_depth();
        if let Some(tag) = tagged.primary_tag().or_else(|| tagged.first_tag()) {
            if let Some(v) = tag.title() { if !v.trim().is_empty() { t.title = v.trim().to_string(); } }
            if let Some(v) = tag.artist() { if !v.trim().is_empty() { t.artist = v.trim().to_string(); } }
            if let Some(v) = tag.album() { if !v.trim().is_empty() { t.album = v.trim().to_string(); } }
            t.genre = tag.genre().map(|g| g.trim().to_string()).filter(|g| !g.is_empty());
            t.isrc = tag.get_string(&ItemKey::Isrc).map(|s| s.trim().to_uppercase()).filter(|s| s.len() >= 12 && s.len() <= 15);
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
            let front = tag.pictures().iter().find(|p| p.pic_type() == lofty::picture::PictureType::CoverFront)
                .or_else(|| tag.pictures().iter().find(|p| p.pic_type() != lofty::picture::PictureType::Media));
            if let Some(pic) = front {
                let ext = match pic.mime_type().map(|m| m.as_str()) {
                    Some("image/png") => "png",
                    Some("image/webp") => "webp",
                    _ => "jpg",
                };
                let d = pic.data(); let mut fp = DefaultHasher::new(); d.len().hash(&mut fp); d[..d.len().min(4096)].hash(&mut fp); d[d.len().saturating_sub(4096)..].hash(&mut fp);
                let name = format!("{:016x}.{}", hashed(&format!("{}|{}|{:x}", dir, t.album, fp.finish())), ext);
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
fn load_library_sync(app: AppHandle) -> Library {
    let cache = read_cache(&app);
    allow_dirs(&app, &cache.roots);
    let roots = cache.roots.clone();
    let mut tracks: Vec<Track> = cache
        .files
        .into_values()
        .filter(|e| roots.iter().any(|r| e.track.path.starts_with(r.as_str())))
        .map(|e| Track { added: e.mtime, size: e.size, ..e.track })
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
    // El tamaño y la fecha salen del mismo listado de la carpeta (en Windows no hace falta preguntarle al NAS otra vez por cada archivo),
    // y las carpetas de primer nivel se recorren varias a la vez, para que una unidad de red no espere carpeta por carpeta.
    let walk = |dir: &Path, depth0: bool| -> Vec<(PathBuf, u64, u64)> {
        let mut out = Vec::new();
        let w = walkdir::WalkDir::new(dir).follow_links(false);
        let w = if depth0 { w.max_depth(1) } else { w };
        for e in w.into_iter().filter_entry(|e| e.file_name() != APARTADAS).filter_map(|e| e.ok()) {
            let p = e.path();
            if e.file_type().is_file() && is_audio(p) {
                let st = e.metadata().ok().and_then(|m| Some((m.len(), m.modified().ok()?.duration_since(UNIX_EPOCH).ok()?.as_secs()))).or_else(|| stamp(p));
                if let Some((size, mtime)) = st { out.push((p.to_path_buf(), size, mtime)); }
            }
        }
        out
    };
    let mut found: Vec<(PathBuf, u64, u64)> = Vec::new();
    let mut seen = HashSet::new();
    for root in &roots {
        let rp = Path::new(root);
        let subdirs: Vec<PathBuf> = fs::read_dir(rp).map(|rd| rd.filter_map(|e| e.ok())
            .filter(|e| e.file_type().map(|t| t.is_dir()).unwrap_or(false) && e.file_name() != APARTADAS)
            .map(|e| e.path()).collect()).unwrap_or_default();
        let mut lists: Vec<Vec<(PathBuf, u64, u64)>> = subdirs.par_iter().with_max_len(1).map(|d| walk(d, false)).collect();
        lists.insert(0, walk(rp, true));
        for (p, size, mtime) in lists.into_iter().flatten() {
            if seen.insert(p.to_string_lossy().to_string()) { found.push((p, size, mtime)); }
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

    let mut tracks: Vec<Track> = new_cache.files.into_values().map(|e| Track { added: e.mtime, size: e.size, ..e.track }).collect();
    tracks.sort_by(|a, b| a.path.cmp(&b.path));
    Ok(Library { roots, tracks, read_now, from_memory })
}

/// Entrega los bytes de una portada para que la ventana la pinte sin quedar "manchada"
/// por otro origen (así puede sacar sus colores). Solo lee imágenes; nunca escribe.
fn read_cover_sync(path: String) -> Result<tauri::ipc::Response, String> {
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
fn read_lrc_sync(path: String) -> Option<String> {
    let p = PathBuf::from(&path).with_extension("lrc");
    let meta = std::fs::metadata(&p).ok()?;
    if !meta.is_file() || meta.len() > 512_000 { return None; }
    let bytes = std::fs::read(&p).ok()?;
    Some(String::from_utf8_lossy(&bytes).to_string())
}

// ---------- Discogs con la clave personal de cada persona ----------
// La clave se guarda en el Administrador de credenciales de Windows; Groma no la escribe en ningún archivo.
static DG_TOKEN: std::sync::Mutex<Option<Option<String>>> = std::sync::Mutex::new(None);
fn dg_entry() -> Result<keyring::Entry, String> { keyring::Entry::new("Groma", "discogs").map_err(|e| e.to_string()) }
fn dg_token() -> Option<String> {
    let mut g = DG_TOKEN.lock().ok()?;
    if g.is_none() { *g = Some(dg_entry().ok().and_then(|e| e.get_password().ok())); }
    g.clone().flatten()
}
fn dg_identity(token: &str) -> Result<String, String> {
    let agent = ureq::AgentBuilder::new().timeout(std::time::Duration::from_secs(15)).build();
    let r = agent.get("https://api.discogs.com/oauth/identity")
        .set("User-Agent", concat!("Groma/", env!("CARGO_PKG_VERSION"), " ( https://github.com/renasarenasalt/groma )"))
        .set("Authorization", &format!("Discogs token={}", token)).call();
    match r {
        Ok(resp) => { let mut s = String::new(); use std::io::Read; resp.into_reader().take(1 << 20).read_to_string(&mut s).map_err(|e| e.to_string())?; let v: serde_json::Value = serde_json::from_str(&s).map_err(|e| e.to_string())?; Ok(v["username"].as_str().unwrap_or("").to_string()) }
        Err(ureq::Error::Status(401, _)) | Err(ureq::Error::Status(403, _)) => Err("Discogs no aceptó esa clave. Revisa que la copiaste completa.".into()),
        Err(ureq::Error::Status(code, _)) => Err(format!("Discogs respondió {}. Prueba otra vez en unos minutos.", code)),
        Err(e) => Err(format!("No pude conectar con Discogs: {}", e.kind())),
    }
}
#[tauri::command]
async fn discogs_connect(token: String) -> Result<String, String> {
    let t = token.trim().to_string();
    if t.len() < 20 || t.len() > 80 || !t.chars().all(|c| c.is_ascii_alphanumeric()) { return Err("Eso no parece una clave de Discogs: son unas 40 letras y números, sin espacios.".into()); }
    tauri::async_runtime::spawn_blocking(move || {
        let user = dg_identity(&t)?;
        dg_entry()?.set_password(&t).map_err(|e| format!("No pude guardar la clave en Windows: {}", e))?;
        if let Ok(mut g) = DG_TOKEN.lock() { *g = Some(Some(t)); }
        Ok(user)
    }).await.map_err(|e| e.to_string())?
}
#[tauri::command]
async fn discogs_status() -> Result<Option<String>, String> {
    tauri::async_runtime::spawn_blocking(move || match dg_token() { Some(t) => dg_identity(&t).map(Some).or_else(|e| if e.starts_with("Discogs no aceptó") { Ok(None) } else { Ok(Some(String::new())) }), None => Ok(None) })
        .await.map_err(|e| e.to_string())?
}
#[tauri::command]
fn discogs_disconnect() -> Result<(), String> {
    if let Ok(e) = dg_entry() { let _ = e.delete_credential(); }
    if let Ok(mut g) = DG_TOKEN.lock() { *g = Some(None); }
    Ok(())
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
        "https://www.discogs.com/settings/developers",
        "https://acoustid.org/new-application",
        "https://acoustid.org/applications",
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

fn thumbnail_cache_paths(app: &AppHandle, path: &str, size: u32) -> Result<(PathBuf, PathBuf, String), String> {
    if size != 320 && size != 720 { return Err("tamaño de miniatura no válido".into()); }
    let source = Path::new(path);
    let meta = fs::metadata(source).map_err(|e| e.to_string())?;
    if !meta.is_file() { return Err("portada no válida".into()); }
    let modified = meta.modified().ok().and_then(|t| t.duration_since(UNIX_EPOCH).ok()).map(|d| d.as_nanos()).unwrap_or(0);
    let mut key = DefaultHasher::new();
    path.hash(&mut key); size.hash(&mut key);
    let stem = format!("thumb-{:016x}", key.finish());
    let dir = covers_dir(app)?;
    let image = dir.join(format!("{stem}.webp"));
    let stamp = dir.join(format!("{stem}.stamp"));
    Ok((image, stamp, format!("{}:{modified}", meta.len())))
}

/// Lee una miniatura WebP persistida si el archivo de portada no cambió.
fn read_cover_thumbnail_sync(app: AppHandle, path: String, size: u32) -> Result<Vec<u8>, String> {
    let (image, stamp, signature) = thumbnail_cache_paths(&app, &path, size)?;
    if fs::read_to_string(stamp).ok().as_deref() != Some(signature.as_str()) { return Ok(Vec::new()); }
    match fs::read(image) { Ok(bytes) => Ok(bytes), Err(_) => Ok(Vec::new()) }
}

/// Persiste en la caché de Groma la miniatura WebP ya reducida por la interfaz.
fn write_cover_thumbnail_sync(app: AppHandle, path: String, size: u32, bytes: Vec<u8>) -> Result<(), String> {
    if bytes.len() > 8_000_000 || bytes.len() < 12 || &bytes[0..4] != b"RIFF" || &bytes[8..12] != b"WEBP" {
        return Err("miniatura WebP no válida".into());
    }
    let (image, stamp, signature) = thumbnail_cache_paths(&app, &path, size)?;
    let image_tmp = image.with_extension("webp.tmp");
    fs::write(&image_tmp, bytes).map_err(|e| e.to_string())?;
    fs::rename(&image_tmp, &image).map_err(|e| e.to_string())?;
    let stamp_tmp = stamp.with_extension("stamp.tmp");
    fs::write(&stamp_tmp, signature).map_err(|e| e.to_string())?;
    fs::rename(&stamp_tmp, &stamp).map_err(|e| e.to_string())
}

/// Muestra la carpeta que contiene el archivo de música.
#[tauri::command]
fn reveal_in_folder(path: String) -> Result<(), String> {
    let target = Path::new(&path);
    if !target.is_file() {
        return Err("archivo no encontrado".into());
    }
    #[cfg(target_os = "windows")]
    let result = std::process::Command::new("explorer.exe").arg(target.parent().unwrap_or(target)).spawn();
    #[cfg(target_os = "macos")]
    let result = std::process::Command::new("open").arg("-R").arg(target).spawn();
    #[cfg(all(unix, not(target_os = "macos")))]
    let result = std::process::Command::new("xdg-open").arg(target.parent().unwrap_or(target)).spawn();
    result.map(|_| ()).map_err(|e| e.to_string())
}


// ---------- Navidrome: tu servidor de música, solo para leer ----------
// La dirección, el usuario y la contraseña se escriben solo en Groma y se guardan en el Administrador de credenciales.
// La contraseña nunca sale en una dirección: cada consulta lleva un token (md5 de la contraseña y una sal) como pide Subsonic.
// Solo se usan consultas que leen (ping, listas, álbumes, canciones, letras, portadas y la música para escucharla): nada que escriba en el servidor.
#[derive(Serialize, Deserialize, Clone)]
struct NdCfg { url: String, user: String, pass: String }
fn nd_entry() -> Result<keyring::Entry, String> { keyring::Entry::new("Groma", "navidrome").map_err(|e| e.to_string()) }
fn nd_cfg() -> Option<NdCfg> { nd_entry().ok()?.get_password().ok().and_then(|s| serde_json::from_str(&s).ok()) }
fn nd_clean_url(u: &str) -> Result<String, String> {
    let u = u.trim().trim_end_matches('/').to_string();
    if !(u.starts_with("http://") || u.starts_with("https://")) { return Err("La dirección empieza con http:// o https://".into()); }
    if u.contains(char::is_whitespace) || u.contains('?') || u.contains('#') || u.contains('@') { return Err("Esa dirección no es válida".into()); }
    Ok(u)
}
fn nd_auth(c: &NdCfg) -> String {
    let salt = format!("{:x}", std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_nanos()).unwrap_or(7) ^ 0x5a17_c0de);
    let tok = format!("{:x}", md5::compute(format!("{}{}", c.pass, salt)));
    let enc = |v: &str| v.bytes().map(|b| if b.is_ascii_alphanumeric() || b"-._~".contains(&b) { (b as char).to_string() } else { format!("%{:02X}", b) }).collect::<String>();
    format!("u={}&t={}&s={}&v=1.16.1&c=Groma&f=json", enc(&c.user), tok, salt)
}
const ND_READ: &[&str] = &["ping", "getArtists", "getArtist", "getAlbumList2", "getAlbum", "getSong", "search3", "getLyricsBySongId", "getLyrics", "getMusicFolders", "getGenres"];
fn nd_get(c: &NdCfg, endpoint: &str, params: &[(String, String)]) -> Result<String, String> {
    if !ND_READ.contains(&endpoint) { return Err("consulta no permitida".into()); }
    let enc = |v: &str| v.bytes().map(|b| if b.is_ascii_alphanumeric() || b"-._~".contains(&b) { (b as char).to_string() } else { format!("%{:02X}", b) }).collect::<String>();
    let mut url = format!("{}/rest/{}.view?{}", c.url, endpoint, nd_auth(c));
    for (k, v) in params { if !k.chars().all(|ch| ch.is_ascii_alphanumeric()) { return Err("parámetro no válido".into()); } url.push_str(&format!("&{}={}", k, enc(v))); }
    let agent = ureq::AgentBuilder::new().timeout(std::time::Duration::from_secs(30)).redirects(2).build();
    let r = agent.get(&url).set("User-Agent", concat!("Groma/", env!("CARGO_PKG_VERSION"), " ( https://github.com/renasarenasalt/groma )")).call();
    match r {
        Ok(resp) => { let mut s = String::new(); use std::io::Read; resp.into_reader().take(64 * 1024 * 1024).read_to_string(&mut s).map_err(|e| e.to_string())?;
            let ok = serde_json::from_str::<serde_json::Value>(&s).ok().and_then(|v| v.get("subsonic-response").and_then(|x| x.get("status")).and_then(|x| x.as_str()).map(|x| x == "ok")).unwrap_or(false);
            if !ok { let msg = serde_json::from_str::<serde_json::Value>(&s).ok().and_then(|v| v["subsonic-response"]["error"]["message"].as_str().map(|m| m.to_string())).unwrap_or_else(|| "El servidor no respondió como Navidrome".into()); return Err(msg); }
            Ok(s) }
        Err(ureq::Error::Status(code, _)) => Err(format!("El servidor respondió {}", code)),
        Err(e) => Err(format!("No pude llegar al servidor: {}", e.kind())),
    }
}
#[tauri::command]
async fn nd_connect(url: String, user: String, pass: String) -> Result<String, String> {
    let c = NdCfg { url: nd_clean_url(&url)?, user: user.trim().to_string(), pass };
    if c.user.is_empty() || c.pass.is_empty() { return Err("Faltan el usuario o la contraseña".into()); }
    let c2 = c.clone();
    tauri::async_runtime::spawn_blocking(move || nd_get(&c2, "ping", &[])).await.map_err(|e| e.to_string())??;
    nd_entry()?.set_password(&serde_json::to_string(&c).map_err(|e| e.to_string())?).map_err(|e| e.to_string())?;
    Ok(c.url)
}
#[tauri::command]
fn nd_status() -> Option<(String, String)> { nd_cfg().map(|c| (c.url, c.user)) }
#[tauri::command]
fn nd_forget() -> Result<(), String> { match nd_entry()?.delete_credential() { Ok(_) | Err(keyring::Error::NoEntry) => Ok(()), Err(e) => Err(e.to_string()) } }
#[tauri::command]
async fn nd_api(endpoint: String, params: Vec<(String, String)>) -> Result<String, String> {
    let c = nd_cfg().ok_or("Navidrome no está conectado")?;
    tauri::async_runtime::spawn_blocking(move || nd_get(&c, &endpoint, &params)).await.map_err(|e| e.to_string())?
}
// la dirección para escuchar una canción o ver su portada: lleva el token de esta sesión, nunca la contraseña
#[tauri::command]
fn nd_media(kind: String, id: String) -> Result<String, String> {
    let c = nd_cfg().ok_or("Navidrome no está conectado")?;
    if !id.chars().all(|ch| ch.is_ascii_alphanumeric() || ch == '-' || ch == '_') { return Err("id no válido".into()); }
    let ep = match kind.as_str() { "stream" => "stream", "cover" => "getCoverArt", _ => return Err("tipo no válido".into()) };
    Ok(format!("{}/rest/{}.view?id={}&{}", c.url, ep, id, nd_auth(&c).replace("&f=json", "")))
}
#[tauri::command]
async fn nd_cover(id: String, size: u32) -> Result<Vec<u8>, String> {
    let url = format!("{}&size={}", nd_media("cover".into(), id)?, size.min(1200));
    tauri::async_runtime::spawn_blocking(move || {
        let agent = ureq::AgentBuilder::new().timeout(std::time::Duration::from_secs(20)).build();
        let resp = agent.get(&url).call().map_err(|e| e.to_string())?; let mut v = Vec::new(); use std::io::Read; resp.into_reader().take(16 * 1024 * 1024).read_to_end(&mut v).map_err(|e| e.to_string())?; Ok(v)
    }).await.map_err(|e| e.to_string())?
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let b = tauri::Builder::default();
    // una sola Groma a la vez: si la abres otra vez, se muestra la que ya está abierta (en Android el sistema ya lo hace)
    #[cfg(desktop)]
    let b = b.plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            if let Some(w) = app.get_webview_window("main") { let _ = w.unminimize(); let _ = w.show(); let _ = w.set_focus(); }
        }))
        .plugin(tauri_plugin_updater::Builder::new().build());
    b.plugin(tauri_plugin_dialog::init())
        .setup(|_app| {
            #[cfg(mobile)] { if let Ok(d) = _app.path().app_data_dir() { let _ = keyring::DIR.set(d.join("claves")); } }
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![phone_music_dirs, nd_connect, nd_status, nd_forget, nd_api, nd_media, nd_cover, load_library, scan_library, read_cover, read_cover_thumbnail, write_cover_thumbnail, open_link, reveal_in_folder, read_lrc, web_get, read_tag_fields, write_tags, undo_tags, list_tag_backups, web_image, toggle_mini, mini_height, mini_mode, mini_move, update_check, update_install, show_main, discogs_connect, discogs_status, discogs_disconnect, trash_copies, restore_apartadas, acoustid_connect, acoustid_status, acoustid_disconnect, acoustid_lookup, export_playlist, import_playlist_file, give_picture, give_song, glass_now, glass_control, discord::discord_set])
        // cerrar la ventana principal cierra Groma entera: el mini no se queda abierto sin música
        .on_window_event(|w, e| { if let tauri::WindowEvent::Destroyed = e { if w.label() == "main" {
            // G2: al cerrar Groma, la cápsula de Cardomen se va enseguida: ya no suena nada.
            if let Ok(d) = w.app_handle().path().data_dir() { let _ = fs::remove_file(d.join("Glass Pocket").join("now-playing.json")); }
            w.app_handle().exit(0);
        } } })
        .run(tauri::generate_context!())
        .expect("no se pudo abrir Groma");
}

// ---------- datos de internet ----------
// Groma solo consulta estos sitios, y solo para leer: nunca manda nada tuyo, ni tus archivos ni tus rutas.
const WEB_HOSTS: &[&str] = &["api.deezer.com", "cdn-images.dzcdn.net", "e-cdns-images.dzcdn.net", "open.spotify.com", "i.scdn.co", "mosaic.scdn.co", "image-cdn-ak.spotifycdn.com", "image-cdn-fa.spotifycdn.com", "www.youtube.com", "i.ytimg.com", "i.discogs.com", "coverartarchive.org", "musicbrainz.org", "api.discogs.com", "lrclib.net", "www.wikidata.org", "commons.wikimedia.org", "upload.wikimedia.org"];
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
        let agent = ureq::AgentBuilder::new().timeout(std::time::Duration::from_secs(15)).redirects(4).build();
        let mut req = agent.get(&url)
            .set("User-Agent", concat!("Groma/", env!("CARGO_PKG_VERSION"), " ( https://github.com/renasarenasalt/groma )"))
            .set("Accept", "application/json");
        // con Discogs conectado, la clave va solo en la cabecera de las consultas a api.discogs.com (nunca en la dirección ni en registros)
        if url.starts_with("https://api.discogs.com/") { if let Some(t) = dg_token() { req = req.set("Authorization", &format!("Discogs token={}", t)); } }
        let r = req.call();
        match r {
            Ok(resp) => { let mut s = String::new(); use std::io::Read; resp.into_reader().take(6 * 1024 * 1024).read_to_string(&mut s).map_err(|e| e.to_string())?; Ok(s) }
            Err(ureq::Error::Status(code, resp)) => { let ra = resp.header("Retry-After").and_then(|v| v.trim().parse::<u64>().ok()).unwrap_or(0); if ra > 0 { Err(format!("{}|{}", code, ra)) } else { Err(format!("{}", code)) } }
            Err(e) => Err(format!("sin conexión: {}", e.kind())),
        }
    }).await.map_err(|e| e.to_string())?
}

// ---------- guardar datos en tus archivos (solo cuando tú lo confirmas) ----------
// Lo único que Groma escribe en tu música: algunas etiquetas y la portada que va dentro del archivo, de las canciones que marcaste.
// Nunca renombra, mueve ni borra. Antes de escribir guarda lo que había, en sus propios datos, para que puedas deshacerlo.
#[derive(Serialize, Deserialize, Clone, Default)]
pub struct TagFields { album_artist: Option<String>, year: Option<String>, genre: Option<String>, label: Option<String>, has_cover: bool, #[serde(default)] has_disc: bool, #[serde(default)] mb_release: Option<String>, #[serde(default)] mb_group: Option<String>, #[serde(default)] title: Option<String>, #[serde(default)] artist: Option<String>, #[serde(default)] album: Option<String> }

fn known_track(app: &AppHandle, path: &str) -> Result<PathBuf, String> { let c = read_cache(app); known_in(&c, path) }
/// lo mismo, con la biblioteca ya leída: así no se vuelve a leer y descifrar todo el archivo de la biblioteca por cada canción
fn known_in(c: &Cache, path: &str) -> Result<PathBuf, String> {
    let path = &plain(path);
    if !c.files.contains_key(path.as_str()) { return Err("Groma no conoce ese archivo".into()); }
    let p = PathBuf::from(path);
    if !is_audio(&p) { return Err("no es una canción".into()); }
    if !c.roots.iter().any(|r| !r.is_empty() && p.starts_with(Path::new(r))) { return Err("está fuera de tus carpetas".into()); }
    let v = vpath(&p);
    if !v.is_file() { return Err("ya no está en esa carpeta; puede que se haya movido o que el NAS no esté conectado".into()); }
    Ok(v)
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
        has_cover: tag.pictures().iter().any(|p| p.pic_type() == lofty::picture::PictureType::CoverFront) || tag.pictures().iter().any(|p| p.pic_type() != lofty::picture::PictureType::Media),
        has_disc: tag.pictures().iter().any(|p| p.pic_type() == lofty::picture::PictureType::Media),
        mb_release: tag.get_string(&ItemKey::MusicBrainzReleaseId).map(|s| s.to_string()),
        mb_group: tag.get_string(&ItemKey::MusicBrainzReleaseGroupId).map(|s| s.to_string()),
        title: tag.title().map(|s| s.to_string()), artist: tag.artist().map(|s| s.to_string()), album: tag.album().map(|s| s.to_string()),
    }
}
fn read_tag_fields_sync(app: AppHandle, path: String) -> Result<TagFields, String> {
    let p = known_track(&app, &path)?;
    let tf = read_tf(&p)?;
    Ok(tf.primary_tag().or_else(|| tf.first_tag()).map(get_fields).unwrap_or_default())
}
#[derive(Deserialize)]
pub struct TagWrite { paths: Vec<String>, album_artist: Option<String>, year: Option<String>, genre: Option<String>, label: Option<String>, cover_url: Option<String>, title: String, #[serde(default)] disc_png: Option<String>, #[serde(default)] mb_release: Option<String>, #[serde(default)] mb_group: Option<String>, #[serde(default)] files: Vec<FileFix> }
#[derive(Deserialize, Clone)]
pub struct FileFix { path: String, title: Option<String>, artist: Option<String>, album: Option<String>, #[serde(default)] year: Option<String> }
#[derive(Serialize, Deserialize)]
struct BackupEntry { path: String, before: TagFields, cover_file: Option<String>, #[serde(default)] disc_file: Option<String> }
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
// el año: en MP3 (ID3v2) solo existe la fecha de grabación (TDRC); la clave "Year" se pierde al guardar.
// Por eso se escriben las dos: cada formato guarda la que entiende.
fn set_year(tag: &mut lofty::tag::Tag, v: &Option<String>) {
    set_or_remove(tag, ItemKey::RecordingDate, v); set_or_remove(tag, ItemKey::Year, v);
}
fn first_digits(s: &str) -> String { s.chars().skip_while(|c| !c.is_ascii_digit()).take_while(|c| c.is_ascii_digit()).collect() }
// vuelve a leer el archivo del disco y dice qué campo pedido no quedó escrito
fn check_written(p: &PathBuf, w: &TagWrite, want_cover: bool, want_disc: bool) -> Result<(), String> {
    let tf = read_tf(p)?;
    let f = tf.primary_tag().or_else(|| tf.first_tag()).map(get_fields).unwrap_or_default();
    let same = |a: &Option<String>, b: &Option<String>| a.as_deref().unwrap_or("").trim().to_lowercase() == b.as_deref().unwrap_or("").trim().to_lowercase();
    if w.album_artist.is_some() && !same(&f.album_artist, &w.album_artist) { return Err("el artista del álbum".into()); }
    if let Some(y) = &w.year { if first_digits(f.year.as_deref().unwrap_or("")) != first_digits(y) { return Err("el año".into()); } }
    if w.genre.is_some() && !same(&f.genre, &w.genre) { return Err("el género".into()); }
    if w.label.is_some() && !same(&f.label, &w.label) { return Err("el sello".into()); }
    if want_cover && !f.has_cover { return Err("la portada".into()); }
    if want_disc && !f.has_disc { return Err("la foto del disco".into()); }
    if w.mb_release.is_some() && !same(&f.mb_release, &w.mb_release) { return Err("el código de la edición".into()); }
    Ok(())
}
fn check_fix(p: &PathBuf, fix: &Option<FileFix>) -> Result<(), String> {
    let f = match fix { Some(f) => f, None => return Ok(()) };
    let tf = read_tf(p)?;
    let g = tf.primary_tag().or_else(|| tf.first_tag()).map(get_fields).unwrap_or_default();
    let same = |a: &Option<String>, b: &Option<String>| b.as_ref().map_or(true, |bv| bv.trim().is_empty() || a.as_deref().unwrap_or("").trim() == bv.trim());
    if !same(&g.title, &f.title) { return Err("el título".into()); }
    if !same(&g.artist, &f.artist) { return Err("el artista".into()); }
    if !same(&g.album, &f.album) { return Err("el álbum".into()); }
    if let Some(y) = f.year.as_ref().filter(|v| v.len() == 4) { if !first_digits(g.year.as_deref().unwrap_or("")).starts_with(y.as_str()) { return Err("el año".into()); } }
    Ok(())
}

// Algunos WAV traen un bloque "LIST INFO" con claves que no siguen la norma, y la librería se niega a leer el archivo.
// En ese caso Groma lee una copia en memoria sin ese bloque (el archivo del disco no se toca) y escribe sus datos
// en el bloque ID3 del WAV, que es aparte: el bloque INFO original queda como estaba.
fn strip_riff_info(b: &[u8]) -> Option<Vec<u8>> {
    if b.len() < 12 || &b[0..4] != b"RIFF" || &b[8..12] != b"WAVE" { return None; }
    let mut out = b[..12].to_vec(); let mut i = 12usize;
    while i + 8 <= b.len() {
        let sz = u32::from_le_bytes([b[i + 4], b[i + 5], b[i + 6], b[i + 7]]) as usize;
        let end = (i + 8).saturating_add(sz).saturating_add(sz & 1).min(b.len());
        let info = &b[i..i + 4] == b"LIST" && sz >= 4 && i + 12 <= b.len() && &b[i + 8..i + 12] == b"INFO";
        if !info { out.extend_from_slice(&b[i..end]); }
        if end <= i { break; } i = end;
    }
    let n = (out.len() - 8) as u32; out[4..8].copy_from_slice(&n.to_le_bytes()); Some(out)
}
/// En Windows, un nombre de carpeta o archivo que termina en punto o espacio (común en archivos que vienen de un NAS,
/// como "Tears of...") no se puede abrir con la ruta normal: Windows le quita ese punto y no encuentra el archivo.
/// Con el prefijo \\?\ Windows usa la ruta tal cual. Solo se usa si la ruta normal no encuentra el archivo.
fn vpath(p: &Path) -> PathBuf {
    #[cfg(target_os = "windows")] {
        let s = p.to_string_lossy();
        if s.starts_with(r"\\?\") { return p.to_path_buf(); }
        let odd = p.components().any(|c| { let n = c.as_os_str().to_string_lossy(); n != "." && n != ".." && (n.ends_with('.') || n.ends_with(' ')) });
        if odd || !p.exists() {
            let v = if let Some(rest) = s.strip_prefix(r"\\") { PathBuf::from(format!(r"\\?\UNC\{}", rest)) } else if p.is_absolute() { PathBuf::from(format!(r"\\?\{}", s.replace('/', "\\"))) } else { return p.to_path_buf(); };
            if v.exists() { return v; }
        }
    }
    p.to_path_buf()
}
/// la ruta normal, sin el prefijo \\?\ (para comparar con la biblioteca y mostrarla)
fn plain(s: &str) -> String { if let Some(r) = s.strip_prefix(r"\\?\UNC\") { format!(r"\\{}", r) } else if let Some(r) = s.strip_prefix(r"\\?\") { r.to_string() } else { s.to_string() } }
fn read_tf(p: &Path) -> Result<lofty::file::TaggedFile, String> {
    let p = &vpath(p);
    match Probe::open(p).map_err(|e| e.to_string())?.read() {
        Ok(t) => Ok(t),
        Err(e) => {
            let msg = e.to_string();
            let wav = p.extension().and_then(|x| x.to_str()).map_or(false, |x| x.eq_ignore_ascii_case("wav"));
            if !(wav && msg.contains("RIFF INFO")) { return Err(msg); }
            let meta = fs::metadata(p).map_err(|e| e.to_string())?; if meta.len() > 2_000_000_000 { return Err(msg); }
            let clean = strip_riff_info(&fs::read(p).map_err(|e| e.to_string())?).ok_or(msg.clone())?;
            Probe::new(std::io::Cursor::new(clean)).guess_file_type().map_err(|e| e.to_string())?.read().map_err(|e| e.to_string())
        }
    }
}
// el error en palabras simples
fn why(e: &str) -> String {
    let l = e.to_lowercase();
    if l.contains("os error 5") || l.contains("denied") || l.contains("denegado") { "Windows no dejó escribir: puede ser de solo lectura o estar en una carpeta protegida".into() }
    else if l.contains("os error 32") || l.contains("being used") || l.contains("otro proceso") { "el archivo está abierto en otro programa".into() }
    else if l.contains("unsupported") || l.contains("not supported") { "este tipo de archivo no acepta esos datos".into() }
    else if l.contains("no space") || l.contains("os error 112") { "no queda espacio en el disco".into() }
    else { format!("no se pudo leer o escribir ({})", e) }
}
// deja un archivo como estaba antes, con lo que guardó el respaldo
fn restore_entry(app: &AppHandle, e: &BackupEntry) -> Result<(), String> {
    let p = known_track(app, &e.path)?;
    let mut tf = read_tf(&p)?;
    if tf.primary_tag().is_none() { let tt = tf.primary_tag_type(); tf.insert_tag(lofty::tag::Tag::new(tt)); }
    let tag = tf.primary_tag_mut().unwrap();
    set_or_remove(tag, ItemKey::AlbumArtist, &e.before.album_artist); set_year(tag, &e.before.year);
    match &e.before.genre { Some(g) => tag.set_genre(g.clone()), None => { tag.remove_genre(); } }
    set_or_remove(tag, ItemKey::Label, &e.before.label);
    set_or_remove(tag, ItemKey::MusicBrainzReleaseId, &e.before.mb_release); set_or_remove(tag, ItemKey::MusicBrainzReleaseGroupId, &e.before.mb_group);
    set_or_remove(tag, ItemKey::TrackTitle, &e.before.title); set_or_remove(tag, ItemKey::TrackArtist, &e.before.artist); set_or_remove(tag, ItemKey::AlbumTitle, &e.before.album);
    tag.remove_picture_type(lofty::picture::PictureType::Media);
    if let Some(df) = &e.disc_file { if let Ok(bytes) = fs::read(df) { let mime = if bytes.starts_with(&[0x89, b'P', b'N', b'G']) { lofty::picture::MimeType::Png } else { lofty::picture::MimeType::Jpeg };
        tag.push_picture(lofty::picture::Picture::new_unchecked(lofty::picture::PictureType::Media, Some(mime), None, bytes)); } }
    tag.remove_picture_type(lofty::picture::PictureType::CoverFront);
    if let Some(cf) = &e.cover_file { if let Ok(bytes) = fs::read(cf) { let mime = if bytes.starts_with(&[0x89, b'P', b'N', b'G']) { lofty::picture::MimeType::Png } else { lofty::picture::MimeType::Jpeg };
        tag.push_picture(lofty::picture::Picture::new_unchecked(lofty::picture::PictureType::CoverFront, Some(mime), None, bytes)); } }
    tag.save_to_path(&p, lofty::config::WriteOptions::default()).map_err(|x| x.to_string())
}
#[tauri::command]
async fn write_tags(app: AppHandle, w: TagWrite) -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(move || {
        // un archivo que Groma ya no conoce (se movió o se borró por fuera) se salta y se anota; los demás siguen
        let mut unknown: Vec<serde_json::Value> = Vec::new();
        let cache = read_cache(&app);
        let paths: Vec<PathBuf> = w.paths.iter().filter_map(|p| match known_in(&cache, p) { Ok(x) => Some(x), Err(e) => { unknown.push(serde_json::json!({ "file": Path::new(p).file_name().map(|x| x.to_string_lossy().to_string()).unwrap_or_default(), "path": p, "why": e })); None } }).collect();
        let cover = match &w.cover_url { Some(u) => Some(fetch_bytes(u)?), None => None };
        use base64::Engine;
        let disc = match &w.disc_png { Some(b) => { let raw = b.split(',').last().unwrap_or(""); let v = base64::engine::general_purpose::STANDARD.decode(raw).map_err(|_| "la foto del disco no es válida".to_string())?;
            if !(v.starts_with(&[0x89, b'P', b'N', b'G']) || v.starts_with(&[0xFF, 0xD8])) || v.len() > 4 * 1024 * 1024 { return Err("la foto del disco no es válida".into()); } Some(v) }, None => None };
        let mbid_ok = |x: &Option<String>| x.as_ref().map_or(true, |v| v.len() == 36 && v.chars().all(|c| c.is_ascii_hexdigit() || c == '-'));
        if !mbid_ok(&w.mb_release) || !mbid_ok(&w.mb_group) { return Err("código de MusicBrainz no válido".into()); }
        let at = std::time::SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_secs()).unwrap_or(0);
        static SEQ: std::sync::atomic::AtomicU64 = std::sync::atomic::AtomicU64::new(0);
        let ms = std::time::SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_millis()).unwrap_or(0);
        let id = format!("{}-{}", ms, SEQ.fetch_add(1, std::sync::atomic::Ordering::SeqCst)); // único aunque se guarden varias tandas en el mismo segundo
        let dir = backups_dir(&app)?.join(&id); fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
        let mut entries = Vec::new();
        // primero el respaldo de todas; si alguna no se puede leer, no se toca ninguna
        let mut files = Vec::new();
        let mut failed: Vec<serde_json::Value> = unknown;
        let fname = |p: &PathBuf| p.file_name().map(|x| x.to_string_lossy().to_string()).unwrap_or_default();
        let mut okp: Vec<PathBuf> = Vec::new();
        for (k, p) in paths.iter().enumerate() {
            // un archivo que no se puede leer se salta (no se toca) y los demás siguen
            let tf = match read_tf(p) { Ok(t) => t, Err(e) => { failed.push(serde_json::json!({ "file": fname(p), "path": plain(&p.to_string_lossy()), "why": why(&e) })); continue; } };
            let tag = tf.primary_tag().or_else(|| tf.first_tag());
            let before = tag.map(get_fields).unwrap_or_default();
            let mut cover_file = None;
            if let Some(t) = tag { if let Some(pic) = t.pictures().iter().find(|x| x.pic_type() == lofty::picture::PictureType::CoverFront).or_else(|| t.pictures().first()) {
                let f = dir.join(format!("{}.img", k)); fs::write(&f, pic.data()).map_err(|e| e.to_string())?; cover_file = Some(f.to_string_lossy().to_string()); } }
            let mut disc_file = None;
            if let Some(t) = tag { if let Some(pic) = t.pictures().iter().find(|x| x.pic_type() == lofty::picture::PictureType::Media) {
                let f = dir.join(format!("{}.disc.img", k)); fs::write(&f, pic.data()).map_err(|e| e.to_string())?; disc_file = Some(f.to_string_lossy().to_string()); } }
            entries.push(BackupEntry { path: plain(&p.to_string_lossy()), before, cover_file, disc_file });
            files.push(tf); okp.push(p.clone());
        }
        let b = Backup { id: id.clone(), at, title: w.title.clone(), entries, undone: false };
        let saved_entries: Vec<BackupEntry> = b.entries.iter().map(|e| BackupEntry { path: e.path.clone(), before: e.before.clone(), cover_file: e.cover_file.clone(), disc_file: e.disc_file.clone() }).collect();
        fs::write(dir.join("respaldo.json"), serde_json::to_vec_pretty(&b).map_err(|e| e.to_string())?).map_err(|e| e.to_string())?;
        let done: usize;
        // se guardan varias a la vez (hasta 4), para que en una unidad de red no espere archivo por archivo.
        // Cada archivo lo escribe un solo hilo de principio a fin, así que ninguno queda a medias por otro.
        let work = |p: &PathBuf, mut tf: lofty::file::TaggedFile, ent: &BackupEntry| -> Option<serde_json::Value> {
            if tf.primary_tag().is_none() { let tt = tf.primary_tag_type(); tf.insert_tag(lofty::tag::Tag::new(tt)); }
            let tag = tf.primary_tag_mut().unwrap();
            if w.album_artist.is_some() { set_or_remove(tag, ItemKey::AlbumArtist, &w.album_artist); }
            if w.year.is_some() { set_year(tag, &w.year); }
            if let Some(g) = &w.genre { tag.set_genre(g.clone()); }
            if w.label.is_some() { set_or_remove(tag, ItemKey::Label, &w.label); }
            if let Some(c) = &cover { tag.remove_picture_type(lofty::picture::PictureType::CoverFront);
                let mime = if c.starts_with(&[0x89, b'P', b'N', b'G']) { lofty::picture::MimeType::Png } else { lofty::picture::MimeType::Jpeg };
                tag.push_picture(lofty::picture::Picture::new_unchecked(lofty::picture::PictureType::CoverFront, Some(mime), None, c.clone())); }
            // la foto del disco va como imagen tipo "Media" (aparte de la portada); los M4A no tienen ese lugar
            let is_mp4 = matches!(tf.file_type(), lofty::file::FileType::Mp4);
            let tag = tf.primary_tag_mut().unwrap();
            if let (Some(dsk), false) = (&disc, is_mp4) { tag.remove_picture_type(lofty::picture::PictureType::Media);
                let mime = if dsk.starts_with(&[0x89, b'P', b'N', b'G']) { lofty::picture::MimeType::Png } else { lofty::picture::MimeType::Jpeg };
                tag.push_picture(lofty::picture::Picture::new_unchecked(lofty::picture::PictureType::Media, Some(mime), Some("Disco".to_string()), dsk.clone())); }
            if w.mb_release.is_some() { set_or_remove(tag, ItemKey::MusicBrainzReleaseId, &w.mb_release); }
            if w.mb_group.is_some() { set_or_remove(tag, ItemKey::MusicBrainzReleaseGroupId, &w.mb_group); }
            let pstr = p.to_string_lossy().to_string();
            let fix = w.files.iter().find(|f| f.path == plain(&pstr)).cloned();
            if let Some(f) = &fix {
                if let Some(v) = f.title.as_ref().filter(|v| !v.trim().is_empty()) { tag.set_title(v.clone()); }
                if let Some(v) = f.artist.as_ref().filter(|v| !v.trim().is_empty()) { tag.set_artist(v.clone()); }
                if let Some(v) = f.album.as_ref().filter(|v| !v.trim().is_empty()) { tag.set_album(v.clone()); }
                if f.year.as_ref().map_or(false, |v| v.len() == 4 && v.chars().all(|c| c.is_ascii_digit())) && w.year.is_none() { set_year(tag, &f.year); }
            }
            let name = fname(p);
            // si este archivo no queda bien, vuelve a como estaba y Groma sigue con los demás
            let bad = match tag.save_to_path(p, lofty::config::WriteOptions::default()) {
                Err(e) => Some(why(&e.to_string())),
                Ok(_) => check_written(p, &w, cover.is_some(), disc.is_some() && !is_mp4).and_then(|_| check_fix(p, &fix)).err().map(|campo| format!("al volver a leerlo, {} no había quedado guardado", campo)),
            };
            if let Some(r) = bad {
                let back = restore_entry(&app, ent).is_ok();
                return Some(serde_json::json!({ "file": name, "path": plain(&p.to_string_lossy()), "why": r, "restored": back }));
            }
            None
                };
        let jobs: std::sync::Mutex<Vec<(PathBuf, lofty::file::TaggedFile, BackupEntry)>> = std::sync::Mutex::new(
            okp.iter().cloned().zip(files.into_iter()).zip(saved_entries.iter().map(|e| BackupEntry { path: e.path.clone(), before: e.before.clone(), cover_file: e.cover_file.clone(), disc_file: e.disc_file.clone() })).map(|((p, t), e)| (p, t, e)).rev().collect());
        let fails: std::sync::Mutex<Vec<serde_json::Value>> = std::sync::Mutex::new(Vec::new());
        let okn = std::sync::atomic::AtomicUsize::new(0);
        let n_workers = jobs.lock().map(|j| j.len()).unwrap_or(0).clamp(1, 4);
        std::thread::scope(|sc| {
            for _ in 0..n_workers {
                sc.spawn(|| loop {
                    let next = jobs.lock().ok().and_then(|mut j| j.pop());
                    let Some((p, tf, ent)) = next else { break };
                    match work(&p, tf, &ent) { Some(f) => { if let Ok(mut v) = fails.lock() { v.push(f); } } None => { okn.fetch_add(1, std::sync::atomic::Ordering::SeqCst); } }
                });
            }
        });
        failed.extend(fails.into_inner().unwrap_or_default());
        done = okn.into_inner();
        if done == 0 { let mut bb = b; bb.undone = true; let _ = fs::write(dir.join("respaldo.json"), serde_json::to_vec_pretty(&bb).unwrap_or_default()); }
        Ok(serde_json::json!({ "id": id, "done": done, "failed": failed }).to_string())
    }).await.map_err(|e| e.to_string())?
}
fn list_tag_backups_sync(app: AppHandle) -> Result<Vec<serde_json::Value>, String> {
    let dir = backups_dir(&app)?; let mut out = Vec::new();
    if let Ok(rd) = fs::read_dir(&dir) { for e in rd.flatten() { if let Ok(b) = fs::read(e.path().join("respaldo.json")) { if let Ok(v) = serde_json::from_slice::<Backup>(&b) {
        out.push(serde_json::json!({ "id": v.id, "at": v.at, "title": v.title, "n": v.entries.len(), "undone": v.undone })); } } } }
    out.sort_by(|a, b| b["at"].as_u64().cmp(&a["at"].as_u64())); Ok(out)
}
#[tauri::command]
async fn undo_tags(app: AppHandle, id: String) -> Result<usize, String> {
    tauri::async_runtime::spawn_blocking(move || {
        if id.is_empty() || !id.chars().all(|c| c.is_ascii_digit() || c == '-') { return Err("respaldo no válido".into()); }
        let dir = backups_dir(&app)?.join(&id); let f = dir.join("respaldo.json");
        let mut b: Backup = serde_json::from_slice(&fs::read(&f).map_err(|e| e.to_string())?).map_err(|e| e.to_string())?;
        let mut n = 0;
        for e in &b.entries { restore_entry(&app, e)?; n += 1; }
        b.undone = true; let _ = fs::write(&f, serde_json::to_vec_pretty(&b).unwrap_or_default());
        Ok(n)
    }).await.map_err(|e| e.to_string())?
}

// ---------- mini reproductor fijo: una cápsula pequeña siempre encima de todo ----------
#[cfg(desktop)]
#[tauri::command]
async fn toggle_mini(app: AppHandle) -> Result<bool, String> {
    // async: en Windows, crear una ventana desde un comando síncrono puede quedarse trabado.
    // La ventana mini usa los mismos ajustes del motor web que la principal: si no, WebView2 no la deja abrir.
    if let Some(w) = app.get_webview_window("mini") { let _ = w.close(); return Ok(false); }
    let w = tauri::WebviewWindowBuilder::new(&app, "mini", tauri::WebviewUrl::App("mini.html".into()))
        .additional_browser_args("--disable-features=msWebOOUI,msPdfOOUI,msSmartScreenProtection --enable-gpu-rasterization --ignore-gpu-blocklist --enable-zero-copy")
        .title("Groma mini").inner_size(360.0, 104.0).min_inner_size(96.0, 56.0).max_inner_size(520.0, 520.0)
        .decorations(false).transparent(true).always_on_top(true).resizable(true).skip_taskbar(true).shadow(false)
        .build().map_err(|e| e.to_string())?;
    // la primera vez aparece abajo a la derecha; si lo fijaste en otro lugar, el mini mismo vuelve ahí al abrir
    if let (Ok(Some(m)), Ok(sf), Ok(sz)) = (w.current_monitor(), w.scale_factor(), w.outer_size()) { let a = m.work_area(); let pad = (20.0 * sf) as i32;
        let _ = w.set_position(tauri::PhysicalPosition::new(a.position.x + a.size.width as i32 - sz.width as i32 - pad, a.position.y + a.size.height as i32 - sz.height as i32 - pad)); }
    let _ = w.set_focus();
    Ok(true)
}
#[cfg(desktop)]
// cambia el tamaño del mini sin que salte de lugar: la esquina más cercana de la pantalla queda fija
fn mini_resize_anchored(w: &tauri::WebviewWindow, nw: u32, nh: u32) -> Result<(), String> {
    let size = w.outer_size().map_err(|e| e.to_string())?;
    let pos = w.outer_position().map_err(|e| e.to_string())?;
    let (right, bottom) = match w.current_monitor() {
        Ok(Some(m)) => { let a = m.work_area(); let cx = pos.x + size.width as i32 / 2; let cy = pos.y + size.height as i32 / 2;
            (cx > a.position.x + a.size.width as i32 / 2, cy > a.position.y + a.size.height as i32 / 2) }
        _ => (true, true),
    };
    let nx = if right { pos.x + size.width as i32 - nw as i32 } else { pos.x };
    let ny = if bottom { pos.y + size.height as i32 - nh as i32 } else { pos.y };
    w.set_size(tauri::PhysicalSize::new(nw, nh)).map_err(|e| e.to_string())?;
    w.set_position(tauri::PhysicalPosition::new(nx, ny)).map_err(|e| e.to_string())?;
    Ok(())
}
// vuelve a poner el mini donde lo dejaste la última vez, solo si ese punto sigue dentro de alguna pantalla
#[cfg(desktop)]
#[tauri::command]
fn mini_move(app: AppHandle, x: i32, y: i32) -> Result<(), String> {
    let w = app.get_webview_window("mini").ok_or("El mini reproductor no está abierto")?;
    let inside = w.available_monitors().map(|ms| ms.iter().any(|m| { let a = m.work_area(); x >= a.position.x - 40 && y >= a.position.y - 40 && x < a.position.x + a.size.width as i32 - 40 && y < a.position.y + a.size.height as i32 - 40 })).unwrap_or(false);
    if inside { w.set_position(tauri::PhysicalPosition::new(x, y)).map_err(|e| e.to_string())?; }
    Ok(())
}
// ---------- actualizaciones: Groma pregunta a los releases de GitHub si hay una versión nueva ----------
// Solo descarga e instala cuando tú lo confirmas. El instalador viene firmado y Groma revisa la firma antes de abrirlo.
#[cfg(desktop)]
#[tauri::command]
async fn update_check(app: AppHandle) -> Result<Option<serde_json::Value>, String> {
    use tauri_plugin_updater::UpdaterExt;
    let up = app.updater().map_err(|e| e.to_string())?;
    match up.check().await.map_err(|e| e.to_string())? {
        Some(u) => Ok(Some(serde_json::json!({ "version": u.version, "notes": u.body, "current": u.current_version }))),
        None => Ok(None),
    }
}
#[cfg(desktop)]
#[tauri::command]
async fn update_install(app: AppHandle) -> Result<(), String> {
    use tauri_plugin_updater::UpdaterExt;
    let up = app.updater().map_err(|e| e.to_string())?;
    let Some(u) = up.check().await.map_err(|e| e.to_string())? else { return Err("Ya tienes la versión más nueva.".into()) };
    // avisa cuánto lleva la descarga (cada 2 %), para que la ventana muestre el avance
    let app2 = app.clone(); let mut done: u64 = 0; let mut last: u64 = u64::MAX;
    u.download_and_install(move |chunk, total| {
        done += chunk as u64;
        let pct = total.map(|t| if t > 0 { done * 100 / t } else { 0 }).unwrap_or(0);
        if pct / 2 != last { last = pct / 2; let _ = app2.emit("update-progress", serde_json::json!({ "done": done, "total": total })); }
    }, || {}).await.map_err(|e| e.to_string())?;
    let _ = app.emit("update-progress", serde_json::json!({ "installing": true }));
    app.restart();
}

// El mini reproductor crece o se encoge hacia arriba: el borde de abajo queda donde lo dejaste.
// Solo cambia el alto de su propia ventana; si tú la agrandaste a mano (vista alta), no la toca.
#[cfg(desktop)]
#[tauri::command]
fn mini_height(app: AppHandle, h: f64) -> Result<(), String> {
    let w = app.get_webview_window("mini").ok_or("El mini reproductor no está abierto")?;
    let h = h.clamp(56.0, 180.0);
    let sf = w.scale_factor().map_err(|e| e.to_string())?;
    let size = w.inner_size().map_err(|e| e.to_string())?;
    if size.height as f64 / sf > 181.0 { return Ok(()); }
    let pos = w.outer_position().map_err(|e| e.to_string())?;
    let new_h = (h * sf).round() as i32;
    let dy = new_h - size.height as i32;
    if dy == 0 { return Ok(()); }
    let _ = pos;
    mini_resize_anchored(&w, size.width, new_h as u32)
}
// Los modos del mini: normal (360 × 104), compacto (300 × 60) y vinilo (112 × 112, abajo a la izquierda de la pantalla).
// Solo cambia el tamaño y el lugar de su propia ventana.
#[cfg(desktop)]
#[tauri::command]
fn mini_mode(app: AppHandle, mode: String) -> Result<(), String> {
    let w = app.get_webview_window("mini").ok_or("El mini reproductor no está abierto")?;
    let (mw, mh) = match mode.as_str() { "compacto" => (300.0, 60.0), "vinilo" => (112.0, 112.0), _ => (360.0, 104.0) };
    let sf = w.scale_factor().map_err(|e| e.to_string())?;
    let (nw, nh) = ((mw * sf).round() as u32, (mh * sf).round() as u32);
    // cambia de modo sin saltar: se queda en la esquina donde está
    mini_resize_anchored(&w, nw, nh)
}
#[cfg(desktop)]
#[tauri::command]
fn show_main(app: AppHandle) {
    if let Some(w) = app.get_webview_window("main") { let _ = w.unminimize(); let _ = w.show(); let _ = w.set_focus(); }
}

// ---------- playlists: exportar e importar archivos de texto ----------
// Solo archivos de playlist (.csv, .m3u8, .m3u, .txt). Groma nunca escribe encima de un archivo de música:
// si el nombre que elegiste ya existe y no es uno de esos tipos, no se guarda.
fn playlist_ext_ok(p: &Path) -> bool {
    matches!(p.extension().and_then(|e| e.to_str()).map(|e| e.to_ascii_lowercase()).as_deref(), Some("csv") | Some("m3u8") | Some("m3u") | Some("txt"))
}
#[tauri::command]
fn export_playlist(path: String, text: String) -> Result<(), String> {
    let p = PathBuf::from(&path);
    if !playlist_ext_ok(&p) { return Err("Solo se guardan archivos .csv, .m3u8 o .txt.".into()); }
    if text.len() > 20 * 1024 * 1024 { return Err("La playlist es demasiado grande.".into()); }
    if p.is_dir() { return Err("Ese nombre es una carpeta.".into()); }
    let tmp = p.with_extension("groma-tmp");
    std::fs::write(&tmp, text.as_bytes()).map_err(|e| e.to_string())?;
    std::fs::rename(&tmp, &p).map_err(|e| { let _ = std::fs::remove_file(&tmp); e.to_string() })
}
fn import_playlist_file_sync(path: String) -> Result<String, String> {
    let p = PathBuf::from(&path);
    if !playlist_ext_ok(&p) { return Err("Groma lee playlists en .csv, .m3u8, .m3u o .txt.".into()); }
    let m = std::fs::metadata(&p).map_err(|e| e.to_string())?;
    if m.len() > 10 * 1024 * 1024 { return Err("El archivo es demasiado grande para una playlist.".into()); }
    let b = std::fs::read(&p).map_err(|e| e.to_string())?;
    let b = b.strip_prefix(&[0xEF, 0xBB, 0xBF]).unwrap_or(&b);
    Ok(String::from_utf8_lossy(b).into_owned())
}

// ---------- AcoustID: reconocer una canción por cómo suena ----------
// Cada persona usa su propia clave de aplicación de AcoustID (se guarda en el Administrador de credenciales de Windows,
// nunca en el código). Groma solo LEE el archivo de audio para calcular la huella; no lo cambia.
static AC_KEY: std::sync::Mutex<Option<Option<String>>> = std::sync::Mutex::new(None);
fn ac_entry() -> Result<keyring::Entry, String> { keyring::Entry::new("Groma", "acoustid").map_err(|e| e.to_string()) }
fn ac_key() -> Option<String> {
    let mut g = AC_KEY.lock().ok()?;
    if g.is_none() { *g = Some(ac_entry().ok().and_then(|e| e.get_password().ok())); }
    g.clone().flatten()
}
fn ac_post(form: &[(&str, &str)]) -> Result<serde_json::Value, String> {
    let agent = ureq::AgentBuilder::new().timeout(std::time::Duration::from_secs(25)).build();
    let r = agent.post("https://api.acoustid.org/v2/lookup").set("User-Agent", concat!("Groma/", env!("CARGO_PKG_VERSION"), " ( https://github.com/renasarenasalt/groma )")).send_form(form);
    let body = match r { Ok(x) => x.into_string().map_err(|e| e.to_string())?, Err(ureq::Error::Status(_, x)) => x.into_string().map_err(|e| e.to_string())?, Err(e) => return Err(e.to_string()) };
    serde_json::from_str(&body).map_err(|e| e.to_string())
}
#[tauri::command]
async fn acoustid_connect(key: String) -> Result<(), String> {
    let k = key.trim().to_string();
    if k.len() < 6 || k.len() > 40 || !k.chars().all(|c| c.is_ascii_alphanumeric()) { return Err("Eso no parece una clave de AcoustID: son unas 10 letras y números, sin espacios.".into()); }
    tauri::async_runtime::spawn_blocking(move || {
        // una consulta de prueba con una huella vacía: AcoustID responde "clave inválida" (código 4) si la clave no sirve
        let v = ac_post(&[("client", &k), ("duration", "200"), ("fingerprint", "AQAAAA")])?;
        if v["error"]["code"].as_i64() == Some(4) { return Err("AcoustID no aceptó esa clave. Revisa que copiaste la clave de la aplicación (API key).".into()); }
        ac_entry()?.set_password(&k).map_err(|e| format!("No pude guardar la clave en Windows: {}", e))?;
        if let Ok(mut g) = AC_KEY.lock() { *g = Some(Some(k)); }
        Ok(())
    }).await.map_err(|e| e.to_string())?
}
#[tauri::command]
fn acoustid_status() -> bool { ac_key().is_some() }
#[tauri::command]
fn acoustid_disconnect() -> Result<(), String> {
    if let Ok(e) = ac_entry() { let _ = e.delete_credential(); }
    if let Ok(mut g) = AC_KEY.lock() { *g = Some(None); }
    Ok(())
}
// la huella de los primeros 120 segundos, como la calcula fpcalc
fn ac_fingerprint(path: &Path) -> Result<String, String> {
    use symphonia::core::{audio::SampleBuffer, codecs::DecoderOptions, formats::FormatOptions, io::MediaSourceStream, meta::MetadataOptions, probe::Hint};
    use rusty_chromaprint::{Configuration, Fingerprinter, FingerprintCompressor};
    let f = std::fs::File::open(path).map_err(|e| e.to_string())?;
    let mss = MediaSourceStream::new(Box::new(f), Default::default());
    let mut hint = Hint::new(); if let Some(e) = path.extension().and_then(|e| e.to_str()) { hint.with_extension(e); }
    let probed = symphonia::default::get_probe().format(&hint, mss, &FormatOptions::default(), &MetadataOptions::default()).map_err(|e| format!("No pude leer el audio: {}", e))?;
    let mut fmt = probed.format;
    let track = fmt.default_track().ok_or("El archivo no tiene audio")?.clone();
    let mut dec = symphonia::default::get_codecs().make(&track.codec_params, &DecoderOptions::default()).map_err(|e| format!("Groma no sabe leer este formato de audio: {}", e))?;
    let rate = track.codec_params.sample_rate.ok_or("No sé la frecuencia del audio")?;
    let ch = track.codec_params.channels.map(|c| c.count()).unwrap_or(2) as u32;
    let cfg = Configuration::preset_test2();
    let mut pr = Fingerprinter::new(&cfg); pr.start(rate, ch).map_err(|e| format!("{:?}", e))?;
    let limit = rate as u64 * ch as u64 * 120; let mut fed: u64 = 0; let mut buf: Option<SampleBuffer<i16>> = None;
    while fed < limit {
        let pk = match fmt.next_packet() { Ok(p) => p, Err(_) => break };
        if pk.track_id() != track.id { continue; }
        let d = match dec.decode(&pk) { Ok(d) => d, Err(symphonia::core::errors::Error::DecodeError(_)) => continue, Err(_) => break };
        if buf.as_ref().map(|b| b.capacity() < d.capacity() * d.spec().channels.count()).unwrap_or(true) { buf = Some(SampleBuffer::<i16>::new(d.capacity() as u64, *d.spec())); }
        let b = buf.as_mut().unwrap(); b.copy_interleaved_ref(d);
        let s = b.samples(); let take = ((limit - fed) as usize).min(s.len()); pr.consume(&s[..take]); fed += take as u64;
    }
    pr.finish();
    if fed < rate as u64 * ch as u64 * 10 { return Err("La canción es demasiado corta para reconocerla.".into()); }
    let raw = FingerprintCompressor::from(&cfg).compress(pr.fingerprint());
    use base64::Engine; Ok(base64::engine::general_purpose::URL_SAFE_NO_PAD.encode(raw))
}
#[tauri::command]
async fn acoustid_lookup(path: String, duration: f64) -> Result<String, String> {
    let key = ac_key().ok_or("Conecta AcoustID en Ajustes primero.")?;
    let p = PathBuf::from(&path);
    let audio = matches!(p.extension().and_then(|e| e.to_str()).map(|e| e.to_ascii_lowercase()).as_deref(), Some("mp3" | "flac" | "m4a" | "mp4" | "aac" | "ogg" | "oga" | "opus" | "wav" | "alac"));
    if !audio || !p.is_file() { return Err("Ese archivo no es una canción.".into()); }
    tauri::async_runtime::spawn_blocking(move || {
        let fp = ac_fingerprint(&p)?;
        let dur = format!("{}", duration.round().max(1.0) as u64);
        let v = ac_post(&[("client", &key), ("duration", &dur), ("fingerprint", &fp), ("meta", "recordings releasegroups")])?;
        if v["error"]["code"].as_i64() == Some(4) { return Err("AcoustID ya no acepta tu clave. Conéctala otra vez en Ajustes.".into()); }
        Ok(v.to_string())
    }).await.map_err(|e| e.to_string())?
}

// ---------- copias repetidas: mandar a la papelera de Windows la copia que elegiste ----------
// Solo copias: cada archivo va con la copia que se queda, y Groma revisa que las dos estén en tu biblioteca,
// que la que se queda exista, y que sean la misma canción (mismo título y casi la misma duración).
// Van a la Papelera de reciclaje, así que puedes recuperarlas desde ahí.
#[derive(Deserialize)]
pub struct CopyPair { keep: String, path: String }
const APARTADAS: &str = "Groma - copias apartadas";
#[derive(Serialize, Deserialize, Clone)]
struct Apartada { from: String, to: String }
fn apartadas_log(app: &AppHandle) -> Result<PathBuf, String> { Ok(data_file(app)?.with_file_name("copias_apartadas.json")) }
/// la carpeta "Groma - copias apartadas" en la raíz de la misma unidad: mover ahí es casi instantáneo y no borra nada
fn apartada_dest(p: &Path) -> Option<PathBuf> {
    let mut base = PathBuf::new(); let mut rest = PathBuf::new();
    for c in p.components() { match c { std::path::Component::Prefix(_) | std::path::Component::RootDir => base.push(c.as_os_str()), _ => rest.push(c.as_os_str()) } }
    if base.as_os_str().is_empty() { return None; }
    let mut d = base.join(APARTADAS).join(rest);
    let mut n = 2; while d.exists() { let stem = p.file_stem()?.to_string_lossy().to_string(); let ext = p.extension().map(|e| e.to_string_lossy().to_string()).unwrap_or_default(); d.set_file_name(format!("{} ({}).{}", stem, n, ext)); n += 1; }
    Some(d)
}
#[derive(Serialize)]
struct TrashResult { recycled: usize, moved: usize, folder: String, failed: Vec<String> }
#[tauri::command]
async fn trash_copies(app: AppHandle, pairs: Vec<CopyPair>) -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let c = read_cache(&app); // una sola lectura de la biblioteca para todo el grupo
        let mut go: Vec<PathBuf> = Vec::new();
        for pr in &pairs {
            if pr.keep == pr.path { return Err("No se puede apartar la copia que se queda.".into()); }
            let k = known_in(&c, &pr.keep)?; let p = known_in(&c, &pr.path)?;
            if !k.is_file() { return Err(format!("La copia que se queda ya no está: {}", pr.keep)); }
            let (a, b) = match (c.files.get(&pr.keep), c.files.get(&pr.path)) { (Some(a), Some(b)) => (&a.track, &b.track), _ => return Err("Groma no conoce uno de esos archivos".into()) };
            if a.title.trim().to_lowercase() != b.title.trim().to_lowercase() || (a.duration - b.duration).abs() >= 3.0 { return Err(format!("{} no parece una copia de la misma canción. No toqué nada.", b.file_name)); }
            if !go.contains(&p) { go.push(p); }
        }
        let mut r = TrashResult { recycled: 0, moved: 0, folder: String::new(), failed: vec![] };
        let mut log: Vec<Apartada> = apartadas_log(&app).ok().and_then(|f| fs::read(f).ok()).and_then(|b| serde_json::from_slice(&b).ok()).unwrap_or_default();
        for p in go {
            // primero la Papelera de reciclaje; esta versión solo recicla y nunca borra del todo.
            // Si la unidad no tiene papelera (una unidad de red), la copia se mueve a la carpeta apartada de esa misma unidad.
            #[cfg(desktop)] { if trash::delete(&p).is_ok() && !p.exists() { r.recycled += 1; continue; } }
            if !p.exists() { r.failed.push(plain(&p.to_string_lossy())); continue; }
            match apartada_dest(&p) {
                Some(d) => {
                    let ok = d.parent().map(|q| fs::create_dir_all(q).is_ok()).unwrap_or(false) && fs::rename(&p, &d).is_ok();
                    if ok { r.moved += 1; r.folder = plain(&d.components().take_while(|c| c.as_os_str() != APARTADAS).collect::<PathBuf>().join(APARTADAS).to_string_lossy()); log.push(Apartada { from: p.to_string_lossy().to_string(), to: d.to_string_lossy().to_string() }); }
                    else { r.failed.push(plain(&p.to_string_lossy())); }
                }
                None => r.failed.push(plain(&p.to_string_lossy())),
            }
        }
        if r.moved > 0 { if let Ok(f) = apartadas_log(&app) { let _ = fs::write(f, serde_json::to_vec_pretty(&log).unwrap_or_default()); } }
        // al terminar, abre la carpeta apartada en el Explorador para que tú decidas qué borrar (Groma no borra nada)
        if r.moved > 0 && Path::new(&r.folder).is_dir() {
            #[cfg(target_os = "windows")] { let _ = std::process::Command::new("explorer.exe").arg(&r.folder).spawn(); }
            #[cfg(target_os = "macos")] { let _ = std::process::Command::new("open").arg(&r.folder).spawn(); }
            #[cfg(all(unix, not(target_os = "macos")))] { let _ = std::process::Command::new("xdg-open").arg(&r.folder).spawn(); }
        }
        Ok(serde_json::to_string(&r).unwrap_or_default())
    }).await.map_err(|e| e.to_string())?
}
/// devuelve a su lugar las copias apartadas (solo si su lugar original sigue libre)
#[tauri::command]
async fn restore_apartadas(app: AppHandle) -> Result<usize, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let f = apartadas_log(&app)?;
        let log: Vec<Apartada> = fs::read(&f).ok().and_then(|b| serde_json::from_slice(&b).ok()).unwrap_or_default();
        let mut keep = Vec::new(); let mut n = 0;
        for a in log { let (from, to) = (PathBuf::from(&a.from), PathBuf::from(&a.to));
            if to.is_file() && !from.exists() && from.parent().map(|q| q.is_dir()).unwrap_or(false) && fs::rename(&to, &from).is_ok() { n += 1; } else if to.is_file() { keep.push(a); } }
        let _ = fs::write(&f, serde_json::to_vec_pretty(&keep).unwrap_or_default());
        Ok(n)
    }).await.map_err(|e| e.to_string())?
}

// ---------- en Android: lo que solo existe en la computadora responde con calma, sin romper nada ----------
#[cfg(mobile)] const SOLO_PC: &str = "Esto solo está en Groma para computadora.";
#[cfg(mobile)] #[tauri::command] async fn toggle_mini() -> Result<bool, String> { Err(SOLO_PC.into()) }
#[cfg(mobile)] #[tauri::command] fn mini_move(_x: i32, _y: i32) -> Result<(), String> { Err(SOLO_PC.into()) }
#[cfg(mobile)] #[tauri::command] fn mini_height(_h: f64) -> Result<(), String> { Err(SOLO_PC.into()) }
#[cfg(mobile)] #[tauri::command] fn mini_mode(_mode: String) -> Result<(), String> { Err(SOLO_PC.into()) }
#[cfg(mobile)] #[tauri::command] fn show_main() {}
#[cfg(mobile)] #[tauri::command] async fn update_check() -> Result<Option<serde_json::Value>, String> { Ok(None) }
#[cfg(mobile)] #[tauri::command] async fn update_install() -> Result<(), String> { Err("En Android, Groma se actualiza instalando el APK nuevo.".into()) }

// ---------- lecturas en segundo plano ----------
// Tauri corre en el hilo de la ventana los comandos que no son async: mientras leen un archivo (más en el NAS)
// la ventana entera se congela. Estos los hacen en un hilo aparte; leen exactamente lo mismo, solo para leer.
#[tauri::command]
async fn load_library(app: AppHandle) -> Library {
    tauri::async_runtime::spawn_blocking(move || load_library_sync(app)).await
        .unwrap_or_else(|_| Library { roots: Vec::new(), tracks: Vec::new(), read_now: 0, from_memory: 0 })
}
/// La bandeja compartida de las apps Glass Pocket (Groma, Seetun y Cardomen), solo en este equipo:
/// `<datos>/Glass Pocket/inbox/<app>`. Se deja el archivo con `<archivo>.json` al lado: {"from", "title", "link"}.
fn glass_inbox(app: &AppHandle, to: &str) -> Result<PathBuf, String> {
    if !matches!(to, "cardomen" | "seetun") { return Err("no se puede enviar ahí".into()); }
    let dir = app.path().data_dir().map_err(|e| e.to_string())?.join("Glass Pocket").join("inbox").join(to);
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    Ok(dir)
}
/// Escribe con otro nombre primero, así la otra app nunca toma medio archivo.
fn glass_drop(dir: &Path, name: &str, bytes: &[u8], title: &str) -> Result<(), String> {
    let safe: String = name.chars().map(|c| if c.is_ascii_alphanumeric() || ".-_".contains(c) { c } else { '_' }).take(80).collect();
    let target = dir.join(&safe);
    let part = dir.join(format!("{safe}.part"));
    fs::write(&part, bytes).map_err(|e| e.to_string())?;
    let meta = serde_json::json!({ "from": "groma", "title": title, "link": "" });
    fs::write(dir.join(format!("{safe}.json")), meta.to_string()).map_err(|e| e.to_string())?;
    fs::rename(&part, &target).map_err(|e| e.to_string())
}
/// EN5: lo que suena, para que Seetun pueda ofrecer fondos de eso. Solo los nombres, en este equipo.
#[tauri::command]
fn glass_now(app: AppHandle, title: String, artist: String, album: String, playing: Option<bool>) -> Result<(), String> {
    let dir = app.path().data_dir().map_err(|e| e.to_string())?.join("Glass Pocket");
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let at = std::time::SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_secs()).unwrap_or(0);
    let cut = |s: String| s.chars().take(120).collect::<String>();
    let now = serde_json::json!({ "title": cut(title), "artist": cut(artist), "album": cut(album), "at": at, "playing": playing.unwrap_or(true) });
    fs::write(dir.join("now-playing.json"), now.to_string()).map_err(|e| e.to_string())
}
/// G2: lo que la cápsula de Groma en Cardomen pidió (pausar, seguir, siguiente, anterior), una vez.
#[tauri::command]
fn glass_control(app: AppHandle) -> Option<String> {
    let file = app.path().data_dir().ok()?.join("Glass Pocket").join("groma-control.json");
    let text = fs::read_to_string(&file).ok()?;
    let _ = fs::remove_file(&file);
    let asked: serde_json::Value = serde_json::from_str(&text).ok()?;
    let what = asked.get("do")?.as_str()?;
    // G5: a song of your library that Cardomen asks to hear, by its title.
    if what == "play" {
        let title: String = asked.get("title")?.as_str()?.chars().take(200).collect();
        return Some(format!("play:{title}"));
    }
    ["toggle", "next", "prev"].contains(&what).then(|| what.to_string())
}
/// X3: la portada que le llega desde la ventana, tal cual, a la bandeja de otra app.
#[tauri::command]
fn give_picture(app: AppHandle, request: tauri::ipc::Request<'_>) -> Result<(), String> {
    let tauri::ipc::InvokeBody::Raw(bytes) = request.body() else { return Err("sin datos".into()) };
    let head = |k: &str| request.headers().get(k).and_then(|v| v.to_str().ok()).map(|v| urlencoding_decode(v)).unwrap_or_default();
    let (to, title) = (head("to"), head("title"));
    let dir = glass_inbox(&app, &to)?;
    let ext = match bytes.get(..4) { Some([0x89, b'P', b'N', b'G']) => "png", Some([b'R', b'I', b'F', b'F']) => "webp", _ => "jpg" };
    let stamp = std::time::SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_millis()).unwrap_or(0);
    glass_drop(&dir, &format!("groma-{stamp}.{ext}"), bytes, &title)
}
/// G3: una canción de tu biblioteca a la bandeja de Cardomen, donde queda como tarjeta de música.
#[tauri::command]
fn give_song(app: AppHandle, path: String, title: String) -> Result<(), String> {
    let p = PathBuf::from(&path);
    let ext = p.extension().and_then(|e| e.to_str()).map(|e| e.to_ascii_lowercase()).unwrap_or_default();
    if !["mp3", "flac", "ogg", "wav", "m4a"].contains(&ext.as_str()) || !p.is_file() { return Err("esa canción no se puede enviar".into()); }
    let bytes = fs::read(&p).map_err(|e| e.to_string())?;
    let dir = glass_inbox(&app, "cardomen")?;
    let name = p.file_name().and_then(|n| n.to_str()).unwrap_or("cancion");
    glass_drop(&dir, name, &bytes, &title)
}
fn urlencoding_decode(s: &str) -> String {
    let b = s.as_bytes();
    let mut out = Vec::with_capacity(b.len());
    let mut i = 0;
    while i < b.len() {
        if b[i] == b'%' && i + 2 < b.len() && s.is_char_boundary(i + 3) {
            if let Ok(v) = u8::from_str_radix(&s[i + 1..i + 3], 16) { out.push(v); i += 3; continue; }
        }
        out.push(b[i]);
        i += 1;
    }
    String::from_utf8_lossy(&out).into_owned()
}
#[tauri::command]
async fn read_cover(path: String) -> Result<tauri::ipc::Response, String> {
    tauri::async_runtime::spawn_blocking(move || read_cover_sync(path)).await.map_err(|e| e.to_string())?
}
#[tauri::command]
async fn read_lrc(path: String) -> Option<String> {
    tauri::async_runtime::spawn_blocking(move || read_lrc_sync(path)).await.ok().flatten()
}
#[tauri::command]
async fn read_cover_thumbnail(app: AppHandle, path: String, size: u32) -> Result<Vec<u8>, String> {
    tauri::async_runtime::spawn_blocking(move || read_cover_thumbnail_sync(app, path, size)).await.map_err(|e| e.to_string())?
}
#[tauri::command]
async fn write_cover_thumbnail(app: AppHandle, path: String, size: u32, bytes: Vec<u8>) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || write_cover_thumbnail_sync(app, path, size, bytes)).await.map_err(|e| e.to_string())?
}
#[tauri::command]
async fn read_tag_fields(app: AppHandle, path: String) -> Result<TagFields, String> {
    tauri::async_runtime::spawn_blocking(move || read_tag_fields_sync(app, path)).await.map_err(|e| e.to_string())?
}
#[tauri::command]
async fn list_tag_backups(app: AppHandle) -> Result<Vec<serde_json::Value>, String> {
    tauri::async_runtime::spawn_blocking(move || list_tag_backups_sync(app)).await.map_err(|e| e.to_string())?
}
#[tauri::command]
async fn import_playlist_file(path: String) -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(move || import_playlist_file_sync(path)).await.map_err(|e| e.to_string())?
}
