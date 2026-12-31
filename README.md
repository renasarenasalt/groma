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

<h3 align="center">Tus MP3 de 2009 merecían algo mejor.</h3>

Groma es una app de música para la música que ya tienes. Sí, esa carpeta de 40 GB que llevas de disco en disco desde la secundaria. Groma la lee, la recuerda y la reproduce con cristal y gravedad. No sube nada a ninguna nube, no te pide cuenta y no tiene un algoritmo opinando sobre tus gustos. Tus gustos ya son bastante raros sin ayuda.

Hecho por [renas](https://github.com/renasarenasalt) con Tauri 2 y Rust. Para Windows, macOS y Linux.

## Así se ve

<p align="center">
  <img src="docs/images/showcase-inicio.jpg" alt="Inicio de Groma: sigue escuchando, los 12 mixes por ritmo y lo que suena a la derecha." width="100%">
</p>
<p align="center">
  <img src="docs/images/showcase-musgo.jpg" alt="Un mix por ritmo: Musgo terciopelo, con toda tu música de 0 a 80 BPM." width="100%">
</p>
<p align="center">
  <img src="docs/images/showcase-isla-de-letra.jpg" alt="La isla de letra sale de la cápsula, flota con cada verso y vuelve a caer en ella." width="100%">
</p>

## ¿Para quién es?

- **Para quien todavía tiene música en archivos.** MP3, FLAC, WAV, lo que sea, en tu disco, en un disco externo o en una carpeta compartida de la red.
- **Para quien se cansó de que le recomienden lo mismo que a todo el mundo.** Aquí nadie te recomienda nada. Tus mixes salen del ritmo de tus propias canciones.
- **Para quien quiere ordenar su biblioteca sin miedo.** Groma solo lee tus archivos. Si un día le pides guardar etiquetas, te pregunta primero y guarda un respaldo.
- **Para quien piensa que una app de música puede verse bonita.** Spoiler: puede.

No es para ti si quieres escuchar el top 50 de un país que no visitas. Para eso ya hay muchas apps.

<table>
  <tr>
    <td width="33%"><img src="docs/images/tocadiscos-frente.jpg" alt="La nube no aguantó el peso." width="100%"></td>
    <td width="33%"><img src="docs/images/tocadiscos-arriba.jpg" alt="Ninguna nube. Solo gravedad." width="100%"></td>
    <td width="33%"><img src="docs/images/tocadiscos-brazo.jpg" alt="Cero algoritmos. Tus gustos ya son bastante raros." width="100%"></td>
  </tr>
</table>

## Qué hace

**Tu biblioteca, con memoria**
- **De donde esté:** carpetas del equipo, discos externos y carpetas compartidas en la red (SMB).
- **Abre al instante:** recuerda lo que ya leyó y solo vuelve a leer lo nuevo o lo que cambió.
- **Etiquetas completas:** título, artista, álbum, género, año, pista, BPM, tono, letra y portada.
- **Canciones sin etiquetas:** las reconoce por el nombre del archivo, por MusicBrainz o por su huella de sonido con AcoustID, con tu propia clave.

**Escuchar**
- **12 mixes por ritmo:** cada musgo junta tu música de un rango de BPM, de lo más lento a lo más rápido. Se abre con un pellizco.
- **Isla de letra:** si la canción trae letra con tiempos, una gota del cristal sale de la cápsula y la letra avanza con la canción.
- **Sonando en grande:** la letra, la información de la canción, lo que sigue y el vinilo girando.
- **Mini reproductor:** una cápsula pequeña encima de todas las ventanas. Crece un poco si hay letra. Mantenlo presionado para cerrarlo.
- **Fundido entre canciones** y reproducción sin cortes.

**Vinilos de verdad**
- **El disco de tu edición:** busca en Discogs y MusicBrainz el vinilo de color de cada álbum y lo hace girar en la barra y en Sonando.
- **Tú eliges:** si no encuentra el tuyo, lo buscas a mano, y si hay una foto del disco real, Groma la recorta y la pone a girar.

**Ordenar sin romper nada**
- **Playlists que van y vienen:** trae playlists de Deezer o de archivos CSV, solo con las canciones que tienes, y exporta las tuyas en CSV y M3U8.
- **Copias repetidas:** te muestra cuál suena mejor y, si tú lo eliges, manda las otras a la papelera de Windows. Nunca borra para siempre.
- **Guardar etiquetas y portada:** solo cuando confirmas cada cambio, con respaldo para deshacerlo.

**Glass Pocket**
- **Cristal que dobla la luz:** la cápsula y los botones son cristal con los colores del álbum que suena, y lo que pasa por detrás se dobla como si tuviera gravedad.
- **Mantener presionado:** un agujero negro abre las opciones de álbumes, canciones, mixes y artistas.
- **Ajustes con calma:** menos movimiento, menos gravedad, más contraste, letras grandes y un modo ligero para equipos modestos.

## Lo que Groma no hace

- No sube tu música a ningún lado.
- No te pide cuenta, correo ni tarjeta.
- No renombra, no mueve y no borra tus archivos.
- No te recomienda lo que escucha otra gente. Ni siquiera sabe que existe otra gente.

<p align="center">
  <img src="docs/images/banner-ninguna-nube.jpg" alt="Ninguna nube. Solo gravedad." width="100%">
</p>

## Descargar

Cuando salga la primera versión publicada, los instaladores estarán en [Releases](https://github.com/renasarenasalt/groma/releases).

| Sistema | Archivo | Para quién |
|---|---|---|
| Windows 10 y 11 (64 bits) | `x64-setup.exe` | La opción recomendada para Windows |
| Windows 10 y 11 (64 bits) | `x64_en-US.msi` | Si prefieres un instalador MSI |
| macOS 11 o más nuevo | `universal.dmg` | Intel y Apple Silicon |
| Linux, casi cualquier distribución | `amd64.AppImage` | Se abre sin instalar |
| Linux Debian y Ubuntu | `amd64.deb` | Para instalar con apt |
| Linux Fedora y openSUSE | `x86_64.rpm` | Para instalar con dnf |

La app todavía no está firmada. En Windows, si SmartScreen avisa, toca "Más información" y luego "Ejecutar de todas formas". En macOS, la primera vez haz clic derecho en Groma, elige Abrir y confirma. Prometemos que no muerde.

## Compilar en tu equipo

Necesitas [Rust](https://rustup.rs), Node 20 y los [requisitos de Tauri](https://tauri.app/start/prerequisites/) de tu sistema.

```bash
npm ci
npm run dev     # abre Groma con recarga en vivo
npm run build   # crea los instaladores en src-tauri/target/release/bundle
```

| Carpeta | Qué hay |
|---|---|
| `ui/` | La interfaz: `index.html`, `groma.css`, `groma.js`, el mini reproductor y las fuentes |
| `src-tauri/` | El lado nativo en Rust: lectura de carpetas, etiquetas, respaldos y memoria de la biblioteca |
| `native-windows/` | Una versión nativa de Windows en WinUI 3, en pruebas |
| `.github/workflows/` | Compila los instaladores y crea el release al subir una etiqueta `v*` |

Para publicar una versión: cambia la versión en `package.json`, `src-tauri/tauri.conf.json` y `src-tauri/Cargo.toml`, actualiza `RELEASE_NOTES.md` y sube una etiqueta, por ejemplo `git tag v0.3.38 && git push origin v0.3.38`.

## Lo que viene

Navidrome y OpenSubsonic como fuente, Discord con lo que escuchas, el modo claro y la versión de Android.

<p align="center">
  <img src="docs/images/banner-tu-musica-es-tuya.jpg" alt="Tu música es tuya. Qué concepto tan raro." width="100%">
</p>

## Créditos

Fuentes Inter, Unbounded y Cinzel con licencia SIL Open Font License. Datos de música: MusicBrainz, Discogs, AcoustID, LRCLIB y Wikipedia.

Si Groma te alegró la biblioteca, puedes invitar un café en [Ko-fi](https://ko-fi.com/renasarenas).
