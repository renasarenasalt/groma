package PAQUETE

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.ServiceInfo
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.drawable.Icon
import android.media.AudioManager
import android.media.MediaMetadata
import android.media.session.MediaSession
import android.media.session.PlaybackState
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.util.Base64
import android.webkit.JavascriptInterface
import android.webkit.WebView
import org.json.JSONObject
import java.lang.ref.WeakReference

/** Lo que suena ahora, tal como lo cuenta la página de Groma. */
object GromaMedia {
    var web: WeakReference<WebView>? = null
    @Volatile var playing = false
    @Volatile var title = ""
    @Volatile var artist = ""
    @Volatile var album = ""
    @Volatile var pos = 0L
    @Volatile var dur = 0L
    @Volatile var art: Bitmap? = null
    val main = Handler(Looper.getMainLooper())

    /** Un botón de la notificación, de la pantalla bloqueada o de los audífonos: se lo pasa a la página. */
    fun send(action: String, value: Long = 0) {
        main.post { web?.get()?.evaluateJavascript("window.GROMA_MEDIA&&window.GROMA_MEDIA('$action',$value)", null) }
    }
}

/** La página llama a window.GromaAndroid.update(...) y .art(...) cada vez que cambia la canción o el estado. */
class GromaBridge(private val ctx: Context) {
    @JavascriptInterface
    fun update(json: String) {
        try {
            val o = JSONObject(json)
            GromaMedia.title = o.optString("title")
            GromaMedia.artist = o.optString("artist")
            GromaMedia.album = o.optString("album")
            GromaMedia.playing = o.optBoolean("playing")
            GromaMedia.pos = o.optLong("pos")
            GromaMedia.dur = o.optLong("dur")
        } catch (e: Exception) { return }
        GromaMedia.main.post {
            val s = GromaPlayback.instance
            if (s != null) s.refresh()
            else if (GromaMedia.playing) {
                val i = Intent(ctx, GromaPlayback::class.java)
                try { if (Build.VERSION.SDK_INT >= 26) ctx.startForegroundService(i) else ctx.startService(i) } catch (e: Exception) { }
            }
        }
    }

    @JavascriptInterface
    fun art(b64: String) {
        try {
            val b = Base64.decode(b64, Base64.DEFAULT)
            GromaMedia.art = BitmapFactory.decodeByteArray(b, 0, b.size)
        } catch (e: Exception) { GromaMedia.art = null }
        GromaMedia.main.post { GromaPlayback.instance?.refresh() }
    }
}

/** Mantiene la música sonando con Groma cerrada y pone los controles en la notificación, la pantalla bloqueada y los audífonos. */
class GromaPlayback : Service() {
    companion object {
        @Volatile var instance: GromaPlayback? = null
        const val CANAL = "groma_sonando"
        const val ID = 7
    }

    private lateinit var session: MediaSession
    private val noisy = object : BroadcastReceiver() {
        // si se desconectan los audífonos, la música se pausa en vez de salir por la bocina
        override fun onReceive(c: Context?, i: Intent?) { if (GromaMedia.playing) GromaMedia.send("pause") }
    }

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onCreate() {
        super.onCreate()
        instance = this
        if (Build.VERSION.SDK_INT >= 26) {
            val ch = NotificationChannel(CANAL, "Sonando", NotificationManager.IMPORTANCE_LOW)
            ch.setShowBadge(false)
            getSystemService(NotificationManager::class.java).createNotificationChannel(ch)
        }
        session = MediaSession(this, "Groma")
        session.setCallback(object : MediaSession.Callback() {
            override fun onPlay() { GromaMedia.send("play") }
            override fun onPause() { GromaMedia.send("pause") }
            override fun onSkipToNext() { GromaMedia.send("next") }
            override fun onSkipToPrevious() { GromaMedia.send("prev") }
            override fun onSeekTo(pos: Long) { GromaMedia.send("seek", pos) }
            override fun onStop() { GromaMedia.send("pause") }
        })
        session.isActive = true
        val f = IntentFilter(AudioManager.ACTION_AUDIO_BECOMING_NOISY)
        if (Build.VERSION.SDK_INT >= 33) registerReceiver(noisy, f, Context.RECEIVER_NOT_EXPORTED) else registerReceiver(noisy, f)
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        when (intent?.action) {
            "prev" -> GromaMedia.send("prev")
            "toggle" -> GromaMedia.send("toggle")
            "next" -> GromaMedia.send("next")
        }
        refresh()
        return START_NOT_STICKY
    }

    private fun boton(accion: String, n: Int): PendingIntent =
        PendingIntent.getService(this, n, Intent(this, GromaPlayback::class.java).setAction(accion),
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)

    fun refresh() {
        val m = GromaMedia
        val md = MediaMetadata.Builder()
            .putString(MediaMetadata.METADATA_KEY_TITLE, m.title)
            .putString(MediaMetadata.METADATA_KEY_ARTIST, m.artist)
            .putString(MediaMetadata.METADATA_KEY_ALBUM, m.album)
            .putLong(MediaMetadata.METADATA_KEY_DURATION, m.dur)
        m.art?.let { md.putBitmap(MediaMetadata.METADATA_KEY_ALBUM_ART, it) }
        session.setMetadata(md.build())
        val acts = PlaybackState.ACTION_PLAY or PlaybackState.ACTION_PAUSE or PlaybackState.ACTION_PLAY_PAUSE or
            PlaybackState.ACTION_SKIP_TO_NEXT or PlaybackState.ACTION_SKIP_TO_PREVIOUS or PlaybackState.ACTION_SEEK_TO
        session.setPlaybackState(PlaybackState.Builder().setActions(acts)
            .setState(if (m.playing) PlaybackState.STATE_PLAYING else PlaybackState.STATE_PAUSED, m.pos, if (m.playing) 1f else 0f)
            .build())

        val launch = packageManager.getLaunchIntentForPackage(packageName)
        val open = PendingIntent.getActivity(this, 0, launch, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
        val b = if (Build.VERSION.SDK_INT >= 26) Notification.Builder(this, CANAL) else Notification.Builder(this)
        val icono = resources.getIdentifier("ic_groma_sonando", "drawable", packageName).takeIf { it != 0 } ?: applicationInfo.icon
        b.setSmallIcon(icono)
            .setContentTitle(m.title)
            .setContentText(m.artist)
            .setContentIntent(open)
            .setVisibility(Notification.VISIBILITY_PUBLIC)
            .setShowWhen(false)
            .setOngoing(m.playing)
            .addAction(Notification.Action.Builder(Icon.createWithResource(this, android.R.drawable.ic_media_previous), "Anterior", boton("prev", 1)).build())
            .addAction(Notification.Action.Builder(Icon.createWithResource(this, if (m.playing) android.R.drawable.ic_media_pause else android.R.drawable.ic_media_play), if (m.playing) "Pausar" else "Tocar", boton("toggle", 2)).build())
            .addAction(Notification.Action.Builder(Icon.createWithResource(this, android.R.drawable.ic_media_next), "Siguiente", boton("next", 3)).build())
            .setStyle(Notification.MediaStyle().setMediaSession(session.sessionToken).setShowActionsInCompactView(0, 1, 2))
        m.art?.let { b.setLargeIcon(it) }
        val n = b.build()
        try {
            if (Build.VERSION.SDK_INT >= 29) startForeground(ID, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK) else startForeground(ID, n)
        } catch (e: Exception) {
            getSystemService(NotificationManager::class.java).notify(ID, n)
        }
    }

    override fun onTaskRemoved(rootIntent: Intent?) {
        // si quitas Groma de las apps recientes sin música sonando, se va también la notificación
        if (!GromaMedia.playing) stopSelf()
        super.onTaskRemoved(rootIntent)
    }

    override fun onDestroy() {
        instance = null
        try { unregisterReceiver(noisy) } catch (e: Exception) { }
        session.release()
        super.onDestroy()
    }
}
