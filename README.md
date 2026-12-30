# Groma

Una app de música para tu biblioteca local, con el lenguaje visual de Gravity Pocket: cristal que refracta, gravedad que jala la luz y los colores de cada álbum.

Corre en Windows, macOS y Linux con [Tauri 2](https://tauri.app). Android viene después.

## Qué hace

- Lee tus carpetas de música, discos externos y carpetas compartidas en la red (SMB).
- Recuerda la biblioteca en `library.json` y solo vuelve a leer lo que cambió.
- Lee las etiquetas con [lofty](https://crates.io/crates/lofty): título, artista, álbum, género, año, pista, BPM, tono, letra y portada.
- Reproduce los archivos directamente desde tu disco, sin copiarlos.

## Estructura

| Carpeta | Qué hay |
|---|---|
| `ui/` | La interfaz: `index.html`, `groma.css`, `groma.js`, fuentes y `vendor/` |
| `src-tauri/` | El lado nativo en Rust: lectura de carpetas, etiquetas y memoria de la biblioteca |
| `src-tauri/icons/` | El icono Peso de luz en todos los tamaños |
| `.github/workflows/release.yml` | Compila los instaladores y crea el release al subir una etiqueta `v*` |

La interfaz también abre sola en un navegador, con una biblioteca de ejemplo.

## Compilar en tu equipo

Necesitas [Rust](https://rustup.rs), Node 20 y los [requisitos de Tauri](https://tauri.app/start/prerequisites/) de tu sistema.

```bash
npm ci
npm run dev     # abre Groma con recarga en vivo
npm run build   # crea los instaladores en src-tauri/target/release/bundle
```

## Publicar una versión

1. Cambia la versión en `package.json`, `src-tauri/tauri.conf.json` y `src-tauri/Cargo.toml`.
2. Actualiza `RELEASE_NOTES.md`.
3. Sube una etiqueta: `git tag v0.1.1 && git push origin v0.1.1`.

El workflow arma los instaladores de Windows, macOS y Linux y los adjunta al release.

## Créditos

Fuentes Inter, Unbounded y Cinzel con licencia SIL Open Font License. Lector de etiquetas del navegador: jsmediatags (BSD-3). Datos de música: MusicBrainz.
