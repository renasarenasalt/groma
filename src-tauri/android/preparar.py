"""Ajusta el proyecto de Android que genera `tauri android init`.

- Música en segundo plano: servicio GromaPlayback con MediaSession (notificación, pantalla
  bloqueada, botones de los audífonos; pausa al desconectarlos).

- Pide leer la música del teléfono (solo lectura): READ_MEDIA_AUDIO en Android 13+,
  READ_EXTERNAL_STORAGE en los anteriores.
- Deja sonar Navidrome por http en tu red de casa (usesCleartextTraffic).
- Al abrir Groma por primera vez, Android pregunta si la app puede leer tu música.
"""
import pathlib, re, sys

gen = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else "src-tauri/gen/android")
man = gen / "app/src/main/AndroidManifest.xml"
m = man.read_text()
perms = (
    '    <uses-permission android:name="android.permission.READ_MEDIA_AUDIO" />\n'
    '    <uses-permission android:name="android.permission.READ_EXTERNAL_STORAGE" android:maxSdkVersion="32" />\n'
    '    <uses-permission android:name="android.permission.FOREGROUND_SERVICE" />\n'
    '    <uses-permission android:name="android.permission.FOREGROUND_SERVICE_MEDIA_PLAYBACK" />\n'
)
if "READ_MEDIA_AUDIO" not in m:
    m = m.replace("    <application", perms + "    <application", 1)
m = re.sub(r'android:usesCleartextTraffic="[^"]*"', 'android:usesCleartextTraffic="true"', m)
if "usesCleartextTraffic" not in m:
    m = m.replace("<application", '<application\n        android:usesCleartextTraffic="true"', 1)
if "GromaPlayback" not in m:
    m = m.replace("</application>",
        '    <service android:name=".GromaPlayback" android:exported="false" android:foregroundServiceType="mediaPlayback" />\n    </application>', 1)
man.write_text(m)

acts = list((gen / "app/src/main").rglob("MainActivity.kt"))
if not acts:
    sys.exit("no encontré MainActivity.kt")
a = acts[0]
k = a.read_text()
if "READ_MEDIA_AUDIO" not in k:
    ask = (
        "super.onCreate(savedInstanceState)\n"
        "    // pedir permiso para leer tu música (solo lectura)\n"
        "    val perms = if (android.os.Build.VERSION.SDK_INT >= 33) arrayOf(\"android.permission.READ_MEDIA_AUDIO\")\n"
        "      else arrayOf(\"android.permission.READ_EXTERNAL_STORAGE\")\n"
        "    if (perms.any { checkSelfPermission(it) != android.content.pm.PackageManager.PERMISSION_GRANTED }) requestPermissions(perms, 7)"
    )
    if "super.onCreate(savedInstanceState)" not in k:
        # plantilla sin onCreate: se agrega uno
        k = re.sub(r"class MainActivity\s*:\s*TauriActivity\(\)\s*(\{\s*\})?",
                   "class MainActivity : TauriActivity() {\n  override fun onCreate(savedInstanceState: android.os.Bundle?) {\n    super.onCreate(savedInstanceState)\n  }\n}", k, count=1)
    k = k.replace("super.onCreate(savedInstanceState)", ask, 1)
if "GromaBridge" not in k:
    extra = (
        "\n  // la página de Groma cuenta qué suena; la notificación y los audífonos le devuelven los botones\n"
        "  override fun onWebViewCreate(webView: android.webkit.WebView) {\n"
        "    super.onWebViewCreate(webView)\n"
        "    GromaMedia.web = java.lang.ref.WeakReference(webView)\n"
        "    webView.addJavascriptInterface(GromaBridge(applicationContext), \"GromaAndroid\")\n"
        "  }\n\n"
        "  // con música sonando, la página sigue despierta aunque salgas de Groma o apagues la pantalla\n"
        "  override fun onPause() {\n"
        "    super.onPause()\n"
        "    if (GromaMedia.playing) GromaMedia.web?.get()?.onResume()\n"
        "  }\n"
    )
    i = k.rstrip().rfind("}")
    k = k[:i] + extra + "}\n"
a.write_text(k)

pkg = re.search(r"^package\s+([\w.]+)", k, re.M).group(1)
here = pathlib.Path(__file__).parent
for src in (here / "kotlin").glob("*.kt"):
    (a.parent / src.name).write_text(src.read_text().replace("package PAQUETE", "package " + pkg, 1))
for src in (here / "res").rglob("*.xml"):
    dst = gen / "app/src/main/res" / src.relative_to(here / "res")
    dst.parent.mkdir(parents=True, exist_ok=True)
    dst.write_text(src.read_text())
print("Manifest y MainActivity listos:", man, a)
print(m)
print(k)
