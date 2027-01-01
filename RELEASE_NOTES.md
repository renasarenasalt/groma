# Groma __VERSION__

Groma es una app de música para la música que ya tienes: lee tus carpetas, recuerda lo que ya leyó y la reproduce con el cristal y la gravedad de Glass Pocket. Sin nube, sin cuenta y sin algoritmo opinando sobre tus gustos.

Esta es una versión de prueba.

## Lo nuevo en esta versión

- **Play más rápido:** Groma prepara la canción al pasar el cursor y empieza a reproducir antes de repintar la lista. Se conserva el arranque gradual del tocadiscos.
- **Scroll más suave:** la rueda avanza con una desaceleración ligera en el contenido principal.


- **Miniaturas persistentes corregidas:** Groma convierte correctamente los bytes recuperados del caché y muestra las portadas guardadas al volver a abrir.


- **Portadas visibles sin esperar al caché:** Groma muestra la miniatura en cuanto la procesa y la guarda en segundo plano para los próximos inicios.


- **Miniaturas persistentes:** Groma conserva las portadas pequeñas en su caché local y las reutiliza al abrir. Si cambia una portada, vuelve a generar su miniatura.
- **Abrir en carpeta:** el menú contextual abre directamente la carpeta que contiene la canción.


- **Miniaturas que se conservan:** Groma guarda copias pequeñas de las portadas en su caché local y las reutiliza al abrir. Si cambia la imagen original, vuelve a generar la miniatura.


- **Abrir en carpeta corregido:** ahora abre directamente la carpeta que contiene la canción elegida desde el menú contextual.


- **Un clic para reproducir:** las canciones empiezan con un clic. Ctrl y Shift siguen disponibles para seleccionar varias.
- **Abrir en carpeta:** el menú contextual de canciones, álbumes y artistas puede mostrar el archivo en el explorador del sistema.

- **Reanudación más estable:** el arranque y el frenado del audio ya no dependen de la animación de pantalla, que puede pararse al minimizar Groma. Si el audio falla, ahora verás el error y el estado de carga.

- **El disco frena y arranca:** al pausar, la música baja de velocidad y de tono junto con el vinilo hasta quedarse quieta, como un tocadiscos. Al dar play arranca desde abajo hasta sonar normal. Solo cambia cómo Groma reproduce: tus archivos no se tocan.
- **Gira a 33 1/3:** el vinilo gira a la velocidad de un plato de verdad, así los discos especiales se ven como en el tocadiscos.
- **Se puede apagar:** Ajustes, Reproducción, El disco frena y arranca.

## Lo que trajo la 0.3.40

- **El ícono nuevo, también por dentro:** el menú, el botón de la cápsula y los botones Groma usan la cápsula sin vinilo.

## Lo que trajo la 0.3.39

- **Ícono nuevo:** la cápsula sin el vinilo, con el color difuminado abajo.
- **Se actualiza sola:** al abrir, Groma revisa si hay una versión nueva y te pregunta antes de instalarla. También puedes buscarla en Ajustes, Acerca de. Las actualizaciones vienen firmadas y Groma revisa la firma antes de instalar.
- **Acerca de:** Ko-fi, GitHub, Cardomen y Seetun como íconos con enlace, y los créditos como enlaces.
- **La isla de letra vuelve** al cerrar Sonando, sin tener que cambiar de canción.
- **Texto legible** sobre portadas de colores claros.

## Qué incluye

**Tu biblioteca**
- **De donde esté:** carpetas del equipo, discos externos y carpetas compartidas en la red (SMB). Las eliges en Ajustes, Biblioteca.
- **Abre al instante:** Groma recuerda lo que leyó y solo vuelve a leer lo nuevo o lo que cambió.
- **Etiquetas completas:** título, artista, álbum, género, año, pista, BPM, tono, letra y portada.
- **El ritmo de tu música:** Groma mide el BPM de las canciones que no lo traen, para llenar tus mixes. Solo escucha, no cambia tus archivos.
- **Canciones sin etiquetas:** las reconoce por el nombre del archivo, por MusicBrainz o por su huella de sonido con AcoustID, con tu propia clave.

**Escuchar**
- **12 mixes por ritmo:** cada musgo junta tu música de un rango de BPM y se abre con un pellizco en su propia página.
- **Isla de letra:** si la canción trae letra con tiempos, una gota del cristal sale de la cápsula y la letra avanza con la canción. Se apaga en Ajustes, Sonando.
- **Sonando en grande:** letra, información, lo que sigue y el vinilo girando.
- **Mini reproductor:** una cápsula encima de todas las ventanas, con la letra si la hay. Mantenla presionada para abrir Groma o cerrarla.
- **Una sola Groma:** si la abres otra vez, aparece la que ya estaba abierta.

**Vinilos**
- **El disco de tu edición:** Groma busca en Discogs y MusicBrainz el vinilo de cada álbum y lo hace girar. Con tu propia clave de Discogs, que solo se guarda en tu equipo.
- **Elegir vinilo:** si no encuentra el tuyo, lo buscas a mano desde el menú del álbum.

**Ordenar sin romper nada**
- **Playlists:** trae playlists de Deezer o de archivos CSV, solo con las canciones que tienes, y exporta las tuyas en CSV y M3U8.
- **Copias repetidas:** te muestra cuál suena mejor y manda las otras a la papelera de Windows solo si tú lo eliges.
- **Guardar etiquetas y portada:** solo cuando confirmas cada cambio, con respaldo para deshacerlo. Groma nunca renombra ni mueve tus archivos.

**Glass Pocket**
- **Cristal que dobla la luz:** la cápsula y los botones toman los colores del álbum, y lo de detrás se dobla como si tuviera gravedad.
- **Texto que se lee:** sobre portadas claras, el texto de apoyo y los botones de cristal suben de contraste.
- **Ajustes con calma:** menos movimiento, menos gravedad, más contraste, letras grandes y un modo ligero.

## Descargas

| Sistema | Archivo | Para quién |
|---|---|---|
| Windows 10 y 11 (64 bits) | `Groma___VERSION___x64-setup.exe` | La opción recomendada para Windows |
| Windows 10 y 11 (64 bits) | `Groma___VERSION___x64_en-US.msi` | Si prefieres un instalador MSI |
| macOS 11 o más nuevo (Intel y Apple Silicon) | `Groma___VERSION___universal.dmg` | Para cualquier Mac reciente |
| Linux (casi cualquier distribución) | `Groma___VERSION___amd64.AppImage` | Se abre sin instalar |
| Linux Debian y Ubuntu | `Groma___VERSION___amd64.deb` | Para instalar con apt |
| Linux Fedora y openSUSE | `Groma-__VERSION__-1.x86_64.rpm` | Para instalar con dnf |

## Antes de abrirla

- **Windows:** la app todavía no está firmada, así que SmartScreen puede avisar. Toca "Más información" y luego "Ejecutar de todas formas".
- **macOS:** tampoco está firmada. La primera vez, haz clic derecho en Groma, elige Abrir y confirma.
- **Mac y Linux:** se arman aquí mismo en GitHub, pero hasta ahora Groma se ha probado sobre todo en Windows.

## Lo que viene

- Navidrome y OpenSubsonic como fuente de música.
- Discord con lo que escuchas.
- El modo claro y la versión de Android.
