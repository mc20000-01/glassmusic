package dev.glassmusic.app

import android.os.Bundle
import android.webkit.WebView
import androidx.activity.enableEdgeToEdge

class MainActivity : TauriActivity() {
  override fun onCreate(savedInstanceState: Bundle?) {
    enableEdgeToEdge()
    super.onCreate(savedInstanceState)
  }

  override fun onPause() {
    val playing = MediaPlaybackBridge.isPlaying()
    super.onPause()
    // WryActivity.onPause() suspends the WebView, which stops HTML5 audio.
    // While the JS player reports active playback, resume it right away so
    // music continues with the foreground media service backing the process.
    if (playing) resumeWebView()
  }

  private fun resumeWebView() {
    try {
      var cls: Class<*>? = javaClass
      while (cls != null) {
        val field = runCatching { cls.getDeclaredField("mWebView") }.getOrNull()
        if (field != null) {
          field.isAccessible = true
          (field.get(this) as? WebView)?.onResume()
          return
        }
        cls = cls.superclass
      }
    } catch (_: Throwable) { /* WebView will resume when the activity returns */ }
  }
}
