"""Ajusta el proyecto de Android que genera `tauri android init`.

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
)
if "READ_MEDIA_AUDIO" not in m:
    m = m.replace("    <application", perms + "    <application", 1)
m = re.sub(r'android:usesCleartextTraffic="[^"]*"', 'android:usesCleartextTraffic="true"', m)
if "usesCleartextTraffic" not in m:
    m = m.replace("<application", '<application\n        android:usesCleartextTraffic="true"', 1)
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
    a.write_text(k)
print("Manifest y MainActivity listos:", man, a)
print(m)
print(k)
