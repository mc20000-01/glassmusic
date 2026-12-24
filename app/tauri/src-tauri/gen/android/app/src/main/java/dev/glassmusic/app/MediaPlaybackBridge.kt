package dev.glassmusic.app

import android.content.Context
import android.content.Intent
import java.util.concurrent.atomic.AtomicBoolean

/** Bridge between the Rust `set_background_playback` command and Android playback. */
object MediaPlaybackBridge {
  private val playing = AtomicBoolean(false)

  @JvmStatic
  fun isPlaying(): Boolean = playing.get()

  @JvmStatic
  fun setPlaybackActive(context: Context, active: Boolean) {
    playing.set(active)
    val intent = Intent(context, MediaPlaybackService::class.java)
    if (active) {
      context.startForegroundService(intent)
    } else {
      context.stopService(intent)
    }
  }
}
