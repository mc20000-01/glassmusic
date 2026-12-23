package dev.glassmusic.app.ui.screens

import android.graphics.Color
import android.webkit.CookieManager
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.activity.compose.BackHandler
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.viewinterop.AndroidView
import dev.glassmusic.app.data.Api
import dev.glassmusic.app.data.YoutubeCookies
import dev.glassmusic.app.ui.ErrorLine
import dev.glassmusic.app.ui.GhostButton
import dev.glassmusic.app.ui.Muted
import dev.glassmusic.app.ui.PrimaryButton
import dev.glassmusic.app.ui.ScreenBack
import dev.glassmusic.app.ui.ScreenTitle
import dev.glassmusic.app.ui.design.LocalDesign
import dev.glassmusic.app.ui.design.mcSurface
import kotlinx.coroutines.launch

/**
 * Admin-only embedded YouTube Music sign-in. The user explicitly consents
 * before the WebView opens; tapping Save cookies uploads the captured
 * YouTube/Google session cookies to the server and clears the WebView store.
 * Cookie values are never shown back or logged.
 */
@Composable
fun YoutubeSignInScreen(onCancel: () -> Unit, onSaved: (Long) -> Unit) {
    val design = LocalDesign.current
    val scope = rememberCoroutineScope()
    var started by remember { mutableStateOf(false) }
    var busy by remember { mutableStateOf(false) }
    var loaded by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }
    val webViewHolder = remember { arrayOfNulls<WebView>(1) }

    BackHandler { onCancel() }

    DisposableEffect(Unit) {
        onDispose {
            webViewHolder[0]?.let { view ->
                view.stopLoading()
                view.loadUrl("about:blank")
                view.clearHistory()
                view.destroy()
            }
            val cookies = CookieManager.getInstance()
            cookies.removeAllCookies(null)
            cookies.flush()
        }
    }

    fun save() {
        if (busy) return
        error = null
        val cookies = CookieManager.getInstance()
        // Read on the main thread; only the relevant YouTube/Google cookies are kept.
        val entries = YoutubeCookies.collect(
            listOf(
                ".youtube.com" to cookies.getCookie("https://www.youtube.com"),
                ".youtube.com" to cookies.getCookie("https://music.youtube.com"),
                ".google.com" to cookies.getCookie("https://accounts.google.com"),
                ".google.com" to cookies.getCookie("https://www.google.com"),
            ),
        )
        if (!YoutubeCookies.hasSession(entries)) {
            error = "Sign in to YouTube Music first, then tap Save cookies."
            return
        }
        val text = YoutubeCookies.render(entries)
        busy = true
        scope.launch {
            Api.adminSaveYoutubeCookies(text).fold(
                onSuccess = { bytes ->
                    busy = false
                    onSaved(bytes)
                },
                onFailure = {
                    busy = false
                    error = it.message ?: "could not save YouTube cookies"
                },
            )
        }
    }

    Column(
        Modifier.fillMaxSize().padding(horizontal = design.screenPadding),
        verticalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        ScreenBack(onBack = onCancel)
        ScreenTitle("YouTube Music sign-in", "admin-only cookie handoff")
        error?.let { ErrorLine(it) }

        if (!started) {
            Column(
                Modifier.fillMaxWidth().mcSurface(RoundedCornerShape(design.cardRadius)).padding(14.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                Text(
                    "Explicit consent",
                    color = design.fg,
                    fontSize = 14.sp,
                    fontWeight = FontWeight.SemiBold,
                )
                Muted(
                    "You are about to open YouTube Music inside glassmusic. When you tap Save cookies, " +
                        "the YouTube and Google cookies from this sign-in session are sent to your server " +
                        "(admin only) and stored for the downloader. They are never shown back or logged. " +
                        "This webview's cookies are cleared when you leave this screen.",
                    size = 12,
                )
                PrimaryButton("Open YouTube Music sign-in", Modifier.fillMaxWidth()) {
                    started = true
                    error = null
                }
                GhostButton("Cancel") { onCancel() }
            }
        } else {
            Row(
                Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                Muted("Sign in, then tap Save cookies.", Modifier.weight(1f), size = 11)
                PrimaryButton("Save cookies", enabled = !busy && loaded) { save() }
            }
            AndroidView(
                modifier = Modifier.fillMaxWidth().weight(1f),
                factory = { context ->
                    WebView(context).apply {
                        settings.javaScriptEnabled = true
                        settings.domStorageEnabled = true
                        settings.databaseEnabled = true
                        settings.userAgentString = YoutubeCookies.WEBVIEW_USER_AGENT
                        setBackgroundColor(Color.TRANSPARENT)
                        val cookies = CookieManager.getInstance()
                        cookies.setAcceptCookie(true)
                        cookies.setAcceptThirdPartyCookies(this, true)
                        webChromeClient = WebChromeClient()
                        webViewClient = object : WebViewClient() {
                            override fun shouldOverrideUrlLoading(
                                view: WebView?,
                                request: WebResourceRequest?,
                            ): Boolean {
                                val scheme = request?.url?.scheme?.lowercase()
                                return scheme != "http" && scheme != "https"
                            }

                            override fun onPageFinished(view: WebView?, url: String?) {
                                loaded = true
                            }
                        }
                        webViewHolder[0] = this
                        loadUrl(YoutubeCookies.SIGN_IN_URL)
                    }
                },
            )
        }
    }
}
