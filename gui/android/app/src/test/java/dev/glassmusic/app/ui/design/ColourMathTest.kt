package dev.glassmusic.app.ui.design

import com.materialkolor.hct.Hct
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

/** Cover seeds must blend inside one HCT scheme, not average two palettes. */
class ColourMathTest {
    private val accent = 0xFFC22887.toInt() // Sand light accent (magenta)
    private val cover = 0xFF1D976C.toInt() // a green sleeve

    private fun hueOf(argb: Int): Double = Hct.fromInt(argb).hue

    /** Signed shortest-arc distance between two hues, in degrees. */
    private fun hueDistance(a: Double, b: Double): Double =
        Math.abs(((a - b + 540.0) % 360.0) - 180.0)

    @Test
    fun `an identical seed keeps the family hue and tone`() {
        val mixed = mixSeedsHct(accent, accent)
        assertEquals(hueOf(accent), hueOf(mixed), 0.5)
        assertEquals(Hct.fromInt(accent).tone, Hct.fromInt(mixed).tone, 0.5)
    }

    @Test
    fun `a cover seed pulls the hue toward its own`() {
        val mixed = mixSeedsHct(accent, cover)
        val after = hueDistance(hueOf(mixed), hueOf(cover))
        val before = hueDistance(hueOf(accent), hueOf(cover))
        assertTrue("mixed hue is closer to the cover", after < before)
        // Half-way stays chromatic; averaging sRGB bytes would grey it out.
        assertTrue("keeps chroma", Hct.fromInt(mixed).chroma > 10.0)
    }

    @Test
    fun `weight zero leaves the family seed alone`() {
        val mixed = mixSeedsHct(accent, cover, 0.0)
        assertEquals(hueOf(accent), hueOf(mixed), 0.5)
        assertEquals(Hct.fromInt(accent).tone, Hct.fromInt(mixed).tone, 0.5)
    }
}
