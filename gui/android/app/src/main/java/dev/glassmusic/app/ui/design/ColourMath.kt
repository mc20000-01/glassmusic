package dev.glassmusic.app.ui.design

import com.materialkolor.hct.Hct

/**
 * Blend two ARGB seeds in HCT — the same math the web client runs.
 *
 * The cover shifts the family's hue along the shortest arc and pulls in its
 * chroma while the family's tone is kept. The result seeds one tonal-spot
 * scheme, so every role comes from a single sandUI palette instead of being
 * averaged with a second one.
 */
internal fun mixSeedsHct(base: Int, cover: Int, weight: Double = 0.5): Int {
    val from = Hct.fromInt(base)
    val to = Hct.fromInt(cover)
    val w = weight.coerceIn(0.0, 1.0)
    // Shortest arc around the wheel, so blue -> red blends toward magenta.
    val delta = ((to.hue - from.hue + 540.0) % 360.0) - 180.0
    val hue = (from.hue + delta * w + 360.0) % 360.0
    val chroma = from.chroma + (to.chroma - from.chroma) * w
    return Hct.from(hue, chroma, from.tone).toInt()
}
