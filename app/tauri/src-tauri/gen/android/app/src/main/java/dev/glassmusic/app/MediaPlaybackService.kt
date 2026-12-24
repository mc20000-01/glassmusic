package dev.glassmusic.app

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.media.AudioManager
import android.media.session.MediaSession
import android.os.Build
import android.os.IBinder
import android.view.KeyEvent

/**
 * Foreground media-playback service for the WebView audio player.
 *
 * Android may stop or throttle a backgrounded WebView. A `mediaPlayback`
 * foreground service keeps the process alive while music is playing and gives
 * the lock screen/notification standard transport controls. Button presses are
 * dispatched as hardware media key events so Chromium's Web MediaSession and
 * the JS player handle them (the same path as headset and lock-screen keys).
 */
class MediaPlaybackService : Service() {
  companion object {
    private const val CHANNEL_ID = "glassmusic-playback"
    private const val NOTIFICATION_ID = 2026
    private const val ACTION_KEY = "dev.glassmusic.app.MEDIA_KEY"
    private const val EXTRA_KEYCODE = "keycode"

    private fun keyIntent(context: Context, code: Int): PendingIntent {
      val intent = Intent(context, MediaPlaybackService::class.java).apply {
        action = ACTION_KEY
        putExtra(EXTRA_KEYCODE, code)
      }
      val flags = PendingIntent.FLAG_UPDATE_CURRENT or
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) PendingIntent.FLAG_IMMUTABLE else 0
      return PendingIntent.getService(context, code, intent, flags)
    }

    private fun dispatchKey(context: Context, code: Int) {
      val audio = context.getSystemService(Context.AUDIO_SERVICE) as? AudioManager ?: return
      audio.dispatchMediaKeyEvent(KeyEvent(KeyEvent.ACTION_DOWN, code))
      audio.dispatchMediaKeyEvent(KeyEvent(KeyEvent.ACTION_UP, code))
    }
  }

  private var session: MediaSession? = null

  override fun onBind(intent: Intent?): IBinder? = null

  override fun onCreate() {
    super.onCreate()
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      val channel = NotificationChannel(
        CHANNEL_ID,
        "Music playback",
        NotificationManager.IMPORTANCE_LOW,
      ).apply {
        description = "Keeps glassmusic playing in the background"
        setShowBadge(false)
      }
      getSystemService(NotificationManager::class.java)?.createNotificationChannel(channel)
    }
    // Keep the session inactive so dispatched media keys go to Chromium's
    // WebView MediaSession (and the JS player), not back into this service.
    session = MediaSession(this, "glassmusic")
    session?.isActive = false
  }

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    if (intent?.action == ACTION_KEY) {
      val code = intent.getIntExtra(EXTRA_KEYCODE, KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE)
      dispatchKey(this, code)
      return START_STICKY
    }
    val notification = buildNotification()
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
      startForeground(NOTIFICATION_ID, notification, android.content.pm.ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK)
    } else {
      startForeground(NOTIFICATION_ID, notification)
    }
    return START_STICKY
  }

  private fun buildNotification(): Notification {
    val builder = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      Notification.Builder(this, CHANNEL_ID)
    } else {
      @Suppress("DEPRECATION")
      Notification.Builder(this)
    }
    val playPause = keyIntent(this, KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE)
    val prev = keyIntent(this, KeyEvent.KEYCODE_MEDIA_PREVIOUS)
    val next = keyIntent(this, KeyEvent.KEYCODE_MEDIA_NEXT)
    val stop = keyIntent(this, KeyEvent.KEYCODE_MEDIA_STOP)
    return builder
      .setContentTitle("glassmusic")
      .setContentText("Playing in the background")
      .setSmallIcon(android.R.drawable.ic_media_play)
      .setOngoing(true)
      .setOnlyAlertOnce(true)
      .setCategory(Notification.CATEGORY_SERVICE)
      .addAction(android.R.drawable.ic_media_previous, "Previous", prev)
      .addAction(android.R.drawable.ic_media_pause, "Play/Pause", playPause)
      .addAction(android.R.drawable.ic_media_next, "Next", next)
      .addAction(android.R.drawable.ic_delete, "Stop", stop)
      .setStyle(Notification.MediaStyle().setMediaSession(session?.sessionToken))
      .build()
  }

  override fun onDestroy() {
    session?.isActive = false
    session?.release()
    session = null
    super.onDestroy()
  }
}
