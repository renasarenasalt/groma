# Groma nativa para Windows (prueba)

Una segunda versión de Groma hecha solo para Windows, con WinUI 3 y C#, para comparar con la de Tauri.

- **Ventana:** Mica real de Windows en la barra lateral, sin barra de título del sistema y con la cápsula de minimizar, agrandar y cerrar.
- **Biblioteca:** las mismas fuentes que la versión Tauri: carpetas, discos externos y carpetas de red SMB como `\\SERVIDOR\Musica`. Lee las etiquetas con TagLib# y recuerda lo leído en `%LOCALAPPDATA%\Groma\library.json`.
- **Reproductor:** una cápsula de acrílico que flota abajo, con anterior, reproducir, siguiente, barra de tiempo y Groma.

Todavía no tiene el cristal con refracción de la versión Tauri, los mixes ni la pantalla completa.

## Compilar

Necesitas Windows 10 u 11 y el SDK de .NET 8.

```powershell
dotnet publish native-windows/Groma.Windows/Groma.Windows.csproj -c Release -r win-x64 -p:Platform=x64 -o out
```

El workflow `native-windows.yml` hace lo mismo en GitHub y deja un .zip listo para abrir `Groma.exe`.
