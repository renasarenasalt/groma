<p align="center">
  <a href="https://github.com/renasarenasalt/cardomen"><img src="docs/images/app-cardomen.png" alt="Cardomen" width="64" height="64"></a>
&nbsp;&nbsp;
  <a href="https://github.com/renasarenasalt/groma"><img src="docs/images/app-groma.png" alt="Groma" width="64" height="64"></a>
&nbsp;&nbsp;
  <a href="https://github.com/renasarenasalt/seetun"><img src="docs/images/app-seetun.png" alt="Seetun" width="64" height="64"></a>
&nbsp;&nbsp;
  <a href="https://ko-fi.com/renasarenas"><img src="docs/images/app-kofi.png" alt="Ko-fi" width="64" height="64"></a>
</p>

<p align="center">
  <img src="docs/images/tocadiscos-agujero-negro.jpg" alt="Groma. Tus MP3 de 2009 merecían algo mejor." width="100%">
</p>

<table>
  <tr>
    <td width="33%"><img src="docs/images/tocadiscos-frente.jpg" alt="La nube no aguantó el peso." width="100%"></td>
    <td width="33%"><img src="docs/images/tocadiscos-arriba.jpg" alt="Ninguna nube. Solo gravedad." width="100%"></td>
    <td width="33%"><img src="docs/images/tocadiscos-brazo.jpg" alt="Cero algoritmos. Tus gustos ya son bastante raros." width="100%"></td>
  </tr>
</table>

Groma es una app de música para la biblioteca que ya tienes. Lee tus carpetas, recuerda lo que ya leyó y lo reproduce con el cristal y la gravedad de Gravity Pocket. Sin nube: tu música se queda en tu equipo.

Hecho por [renas](https://github.com/renasarenasalt). Hecho con Tauri 2 y Rust. Para Windows, macOS y Linux.

## Así se ve

<p align="center">
  <img src="docs/images/app-inicio.png" alt="Inicio de Groma: sigue escuchando, tus 12 mixes por ritmo y lo que suena a la derecha." width="100%">
</p>
<p align="center">
  <img src="docs/images/app-musgo.png" alt="Un mix por ritmo: Musgo terciopelo, con toda tu música de 0 a 80 BPM." width="100%">
</p>

## Tu música tiene peso

Groma no sube nada, no te recomienda lo que otros escuchan y no te pide una cuenta. Abre tus archivos donde estén y los trata con cuidado: cada álbum tiñe la interfaz con sus propios colores, y la luz se dobla hacia lo que tocas.

## Qué hace

- **Tu música, de donde esté:** carpetas del equipo, discos externos y carpetas compartidas en la red (SMB).
- **Memoria de la biblioteca:** al abrir, todo aparece al instante y solo se vuelve a leer lo nuevo o lo que cambió.
- **Etiquetas completas:** título, artista, álbum, género, año, pista, BPM, tono, letra y portada, del archivo o de la imagen de la carpeta.
- **Inicio que es tuyo:** sigue escuchando, tus mixes, lo más escuchado y tu biblioteca por favoritas, canciones, álbumes, artistas, géneros y carpetas.
- **Pocket Glass:** el reproductor y los botones son cristal que refracta, con los colores del álbum que suena.
- **Mantener presionado:** un agujero negro abre las opciones avanzadas de álbumes, canciones, mixes y artistas.
- **Sonando en grande:** lo que sigue, la letra guardada en el archivo y la información de la canción.
- **12 mixes por ritmo:** cada musgo junta tu música de un rango de BPM, de lo más lento a lo más rápido, y se abre con un pellizco.
- **Isla de letra:** si la canción trae letra con tiempos, una gota del cristal sale de la cápsula y la letra avanza con la canción.
- **Vinilos de tus álbumes:** busca en Discogs y MusicBrainz el disco de color de cada edición y lo hace girar en la barra y en Sonando.
- **Mini reproductor:** una cápsula pequeña encima de todas las ventanas, con la letra si la hay.
- **Playlists que van y vienen:** trae playlists de Deezer o de archivos CSV y exporta las tuyas en CSV y M3U8.
- **Ordenar con cuidado:** reconoce canciones sin etiquetas con AcoustID, guarda etiquetas y portada en tus archivos solo cuando confirmas, con respaldo, y manda copias repetidas a la papelera de Windows solo si tú lo eliges.
- **Ajustes con calma:** reducir movimiento, gravedad y cristal, más contraste, letras grandes y un modo ligero.

## Descargar

Los instaladores están en la [última versión](https://github.com/renasarenasalt/groma/releases/latest).

| Sistema | Archivo | Para quién |
|---|---|---|
| Windows 10 y 11 (64 bits) | `x64-setup.exe` | La opción recomendada para Windows |
| Windows 10 y 11 (64 bits) | `x64_en-US.msi` | Si prefieres un instalador MSI |
| macOS 11 o más nuevo | `universal.dmg` | Intel y Apple Silicon |
| Linux, casi cualquier distribución | `amd64.AppImage` | Se abre sin instalar |
| Linux Debian y Ubuntu | `amd64.deb` | Para instalar con apt |
| Linux Fedora y openSUSE | `x86_64.rpm` | Para instalar con dnf |

La app todavía no está firmada. En Windows, si SmartScreen avisa, toca "Más información" y luego "Ejecutar de todas formas". En macOS, la primera vez haz clic derecho en Groma, elige Abrir y confirma.

## Compilar en tu equipo

Necesitas [Rust](https://rustup.rs), Node 20 y los [requisitos de Tauri](https://tauri.app/start/prerequisites/) de tu sistema.

```bash
npm ci
npm run dev     # abre Groma con recarga en vivo
npm run build   # crea los instaladores en src-tauri/target/release/bundle
```

| Carpeta | Qué hay |
|---|---|
| `ui/` | La interfaz: `index.html`, `groma.css`, `groma.js` y las fuentes |
| `src-tauri/` | El lado nativo en Rust: lectura de carpetas, etiquetas y memoria de la biblioteca |
| `native-windows/` | Una versión nativa de Windows en WinUI 3, en pruebas |
| `.github/workflows/` | Compila los instaladores y crea el release al subir una etiqueta `v*` |

Para publicar una versión: cambia la versión en `package.json`, `src-tauri/tauri.conf.json` y `src-tauri/Cargo.toml`, actualiza `RELEASE_NOTES.md` y sube una etiqueta, por ejemplo `git tag v0.3.37 && git push origin v0.3.37`.

## Lo que viene

Navidrome y OpenSubsonic como fuente, Discord con lo que escuchas, el modo claro y la versión de Android.

## Créditos

Fuentes Inter, Unbounded y Cinzel con licencia SIL Open Font License. Datos de música: MusicBrainz, Discogs, AcoustID, LRCLIB y Wikipedia.

