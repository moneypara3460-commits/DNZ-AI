package com.ultron.phone

import android.app.Activity
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.PixelFormat
import android.hardware.display.DisplayManager
import android.hardware.display.VirtualDisplay
import android.media.ImageReader
import android.media.projection.MediaProjection
import android.media.projection.MediaProjectionManager
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.util.Base64
import android.view.WindowManager
import java.io.ByteArrayOutputStream

/**
 * One explicit Android consent session -> at most one in-memory image.
 * Never persists, uploads, runs gestures, or restarts a capture. Main-thread lifecycle.
 */
class ScreenCaptureService : Service() {
    companion object {
        private const val CHANNEL = "dnz_screen_capture"
        private const val NOTICE = 4732
        private const val STOP = "com.ultron.phone.STOP_SCREEN_CAPTURE"
        @Volatile private var result: ((String?) -> Unit)? = null
        @Synchronized fun reserve(callback: (String?) -> Unit): Boolean {
            if (result != null) return false
            result = callback
            return true
        }
        @Synchronized fun deliver(image: String?) {
            val cb = result
            result = null
            cb?.invoke(image)
        }
    }
    private val handler = Handler(Looper.getMainLooper())
    private var projection: MediaProjection? = null
    private var display: VirtualDisplay? = null
    private var reader: ImageReader? = null
    private var ended = false
    private var started = false
    private var captured = false
    private val callback = object : MediaProjection.Callback() {
        override fun onStop() { finish(null) }
    }
    override fun onBind(intent: Intent?): IBinder? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (intent?.action == STOP) {
            finish(null)
            return START_NOT_STICKY
        }
        if (started) return START_NOT_STICKY
        started = true
        try {
            if (Build.VERSION.SDK_INT < 29 || intent == null || result == null) {
                finish(null); return START_NOT_STICKY
            }
            val manager = getSystemService(NotificationManager::class.java) ?: throw IllegalStateException()
            manager.createNotificationChannel(NotificationChannel(CHANNEL, "DNZ ekran paylaşımı", NotificationManager.IMPORTANCE_LOW))
            val stop = PendingIntent.getService(this, 1, Intent(this, ScreenCaptureService::class.java).setAction(STOP), PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
            val notice = Notification.Builder(this, CHANNEL)
                .setContentTitle("DNZ AI ekran görüntüsü alıyor")
                .setContentText("Tek kare, cihazda analiz. Durdurabilirsin.")
                .setSmallIcon(android.R.drawable.ic_menu_camera)
                .setOngoing(true)
                .addAction(Notification.Action.Builder(android.R.drawable.ic_menu_close_clear_cancel, "Durdur", stop).build())
                .build()
            startForeground(NOTICE, notice, android.content.pm.ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PROJECTION)
            @Suppress("DEPRECATION")
            val consent = intent.getParcelableExtra<Intent>("consent") ?: throw IllegalArgumentException()
            val projectionManager = getSystemService(MediaProjectionManager::class.java) ?: throw IllegalStateException()
            val p = projectionManager.getMediaProjection(Activity.RESULT_OK, consent) ?: throw IllegalStateException()
            projection = p
            p.registerCallback(callback, handler)
            val wm = getSystemService(WindowManager::class.java) ?: throw IllegalStateException()
            @Suppress("DEPRECATION")
            val metrics = android.util.DisplayMetrics().also { wm.defaultDisplay.getRealMetrics(it) }
            val scale = minOf(1f, 1600f / maxOf(metrics.widthPixels, metrics.heightPixels).coerceAtLeast(1))
            val width = (metrics.widthPixels * scale).toInt().coerceAtLeast(1)
            val height = (metrics.heightPixels * scale).toInt().coerceAtLeast(1)
            val images = ImageReader.newInstance(width, height, PixelFormat.RGBA_8888, 2)
            reader = images
            display = p.createVirtualDisplay("DNZ one frame", width, height, metrics.densityDpi,
                DisplayManager.VIRTUAL_DISPLAY_FLAG_AUTO_MIRROR, images.surface, null, handler)
            // Drain preview frames; acquire a single frame after the share target becomes visible.
            val start = android.os.SystemClock.elapsedRealtime()
            images.setOnImageAvailableListener({ source ->
                if (!ended && !captured) {
                    try {
                        source.acquireLatestImage()?.use { frame ->
                            if (android.os.SystemClock.elapsedRealtime() - start >= 2500) {
                                val plane = frame.planes[0]
                                val paddedWidth = plane.rowStride / plane.pixelStride
                                val padded = Bitmap.createBitmap(paddedWidth, height, Bitmap.Config.ARGB_8888)
                                try {
                                    padded.copyPixelsFromBuffer(plane.buffer)
                                    val cropped = Bitmap.createBitmap(padded, 0, 0, width, height)
                                    try {
                                        val out = ByteArrayOutputStream()
                                        if (!cropped.compress(Bitmap.CompressFormat.JPEG, 82, out) || out.size() > 3_000_000) throw IllegalStateException()
                                        val encoded = Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP)
                                        captured = true
                                        // Do not close the reader while an acquired image is in use.
                                        handler.post { finish(encoded) }
                                    } finally { if (cropped !== padded) cropped.recycle() }
                                } finally { padded.recycle() }
                            }
                        }
                    } catch (_: Exception) { handler.post { finish(null) } }
                }
            }, handler)
            handler.postDelayed({ finish(null) }, 12000)
        } catch (_: Exception) { finish(null) }
        return START_NOT_STICKY
    }

    private fun finish(image: String?) {
        if (ended) return
        ended = true
        handler.removeCallbacksAndMessages(null)
        try { reader?.setOnImageAvailableListener(null, null) } catch (_: Exception) {}
        try { display?.release() } catch (_: Exception) {}
        try { reader?.close() } catch (_: Exception) {}
        try { projection?.unregisterCallback(callback); projection?.stop() } catch (_: Exception) {}
        display = null; reader = null; projection = null
        deliver(image)
        stopForeground(STOP_FOREGROUND_REMOVE)
        stopSelf()
    }

    override fun onDestroy() {
        finish(null)
        super.onDestroy()
    }
}
