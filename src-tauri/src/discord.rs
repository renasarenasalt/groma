// Discord: muestra en tu perfil lo que suena en Groma (Rich Presence por el canal local de Discord).
// Solo habla con el Discord que tienes abierto en esta computadora; no se conecta a ningún servidor.
use serde_json::{json, Value};
use std::io::{Read, Write};
use std::sync::mpsc::{channel, Receiver, Sender};
use std::sync::{Mutex, OnceLock};
use std::time::Duration;

#[cfg(windows)]
type Pipe = std::fs::File;
#[cfg(unix)]
type Pipe = std::os::unix::net::UnixStream;

struct Msg { id: String, act: Option<Value> }
static TX: OnceLock<Mutex<Sender<Msg>>> = OnceLock::new();

fn open_pipe() -> Option<Pipe> {
    for n in 0..10 {
        #[cfg(windows)]
        { if let Ok(f) = std::fs::OpenOptions::new().read(true).write(true).open(format!(r"\\.\pipe\discord-ipc-{}", n)) { return Some(f); } }
        #[cfg(unix)]
        {
            let mut dirs: Vec<String> = ["XDG_RUNTIME_DIR", "TMPDIR", "TMP", "TEMP"].iter().filter_map(|k| std::env::var(k).ok()).collect();
            dirs.push("/tmp".into());
            for d in dirs { for sub in ["", "app/com.discordapp.Discord/", "snap.discord/"] {
                if let Ok(s) = Pipe::connect(format!("{}/{}discord-ipc-{}", d.trim_end_matches('/'), sub, n)) { let _ = s.set_read_timeout(Some(Duration::from_secs(3))); return Some(s); }
            } }
        }
    }
    None
}
fn send(p: &mut Pipe, op: u32, v: &Value) -> std::io::Result<Value> {
    let body = serde_json::to_vec(v).unwrap_or_default();
    let mut buf = Vec::with_capacity(8 + body.len());
    buf.extend_from_slice(&op.to_le_bytes()); buf.extend_from_slice(&(body.len() as u32).to_le_bytes()); buf.extend_from_slice(&body);
    p.write_all(&buf)?; p.flush()?;
    let mut head = [0u8; 8]; p.read_exact(&mut head)?;
    let len = u32::from_le_bytes([head[4], head[5], head[6], head[7]]) as usize;
    if len > 1 << 20 { return Err(std::io::Error::other("respuesta muy grande")); }
    let mut data = vec![0u8; len]; p.read_exact(&mut data)?;
    Ok(serde_json::from_slice(&data).unwrap_or(Value::Null))
}
// envía en un hilo aparte y espera la respuesta como mucho 3 s: en Windows la tubería de Discord no tiene tiempo límite propio,
// y si Discord se traba, Groma no se queda esperando para siempre
fn send_timed(mut p: Pipe, op: u32, v: Value) -> Option<Pipe> {
    let (tx, rx) = std::sync::mpsc::channel();
    std::thread::spawn(move || { let ok = send(&mut p, op, &v).is_ok(); let _ = tx.send((p, ok)); });
    match rx.recv_timeout(Duration::from_secs(3)) { Ok((p, true)) => Some(p), _ => None }
}
fn worker(rx: Receiver<Msg>) {
    let mut conn: Option<(Pipe, String)> = None; let mut nonce: u64 = 0;
    while let Ok(mut m) = rx.recv() {
        while let Ok(newer) = rx.try_recv() { m = newer; } // solo importa lo último que suena
        if conn.as_ref().map(|c| c.1 != m.id).unwrap_or(false) { conn = None; }
        if conn.is_none() {
            if m.act.is_none() { continue; }
            if let Some(p) = open_pipe() {
                if let Some(p) = send_timed(p, 0, json!({ "v": 1, "client_id": m.id })) { conn = Some((p, m.id.clone())); }
            }
        }
        if let Some((p, id)) = conn.take() {
            nonce += 1;
            let frame = json!({ "cmd": "SET_ACTIVITY", "args": { "pid": std::process::id(), "activity": m.act }, "nonce": nonce.to_string() });
            // si Discord se cerró o no contesta en 3 s, se suelta la conexión y se reintenta en el próximo aviso (cada 20 s o al cambiar de canción)
            if let Some(p) = send_timed(p, 1, frame) { conn = Some((p, id)); }
        }
    }
}
#[tauri::command]
pub fn discord_set(client_id: String, activity: Option<Value>) -> Result<(), String> {
    if client_id.is_empty() || !client_id.chars().all(|c| c.is_ascii_digit()) { return Err("falta la Application ID de Discord".into()); }
    let tx = TX.get_or_init(|| { let (tx, rx) = channel(); std::thread::spawn(move || worker(rx)); Mutex::new(tx) });
    tx.lock().map_err(|_| "ocupado".to_string())?.send(Msg { id: client_id, act: activity }).map_err(|e| e.to_string())
}
