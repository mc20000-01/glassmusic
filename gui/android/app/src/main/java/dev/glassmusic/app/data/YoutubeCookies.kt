package dev.glassmusic.app.data

/**
 * Converts cookies captured from the in-app YouTube Music sign-in WebView into
 * the Netscape cookies.txt format the server downloader reads. Pure Kotlin so
 * it is unit-tested on the JVM; cookie values never leave this object except
 * in the returned text, which callers upload directly and never log.
 */
object YoutubeCookies {
    const val SIGN_IN_URL = "https://music.youtube.com/"
    const val EXPIRY = 4102444800L // 2100-01-01; WebView hides per-cookie expiries.
    const val WEBVIEW_USER_AGENT =
        "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 " +
            "(KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36"

    data class Entry(
        val domain: String,
        val name: String,
        val value: String,
        val path: String = "/",
        val secure: Boolean = true,
    )

    private val AUTH_NAMES = setOf(
        "SID", "SSID", "HSID", "APISID", "SAPISID", "LOGIN_INFO",
        "__Secure-1PSID", "__Secure-3PSID",
        "__Secure-1PAPISID", "__Secure-3PAPISID",
    )

    /**
     * CookieManager.getCookie() returns "name=value; name2=value2". Split it,
     * drop malformed entries and anything that would corrupt a cookies.txt row.
     */
    fun parseHeader(header: String?, domain: String, path: String = "/"): List<Entry> {
        if (header.isNullOrBlank()) return emptyList()
        val normalized = normalizeDomain(domain) ?: return emptyList()
        val cleanPath = if (validPath(path)) path else "/"
        return header.split(';').mapNotNull { part ->
            val index = part.indexOf('=')
            if (index <= 0) return@mapNotNull null
            val name = part.substring(0, index).trim()
            val value = part.substring(index + 1).trim()
            if (!validName(name) || !validValue(value) || value.isEmpty()) return@mapNotNull null
            Entry(domain = normalized, name = name, value = value, path = cleanPath)
        }
    }

    /** Collects headers for one or more URLs, dedupes and sorts deterministically. */
    fun collect(headers: List<Pair<String, String?>>): List<Entry> {
        val unique = LinkedHashMap<String, Entry>()
        for ((domain, header) in headers) {
            for (entry in parseHeader(header, domain)) {
                unique["${entry.domain}\t${entry.path}\t${entry.name}"] = entry
            }
        }
        return unique.values.sortedWith(compareBy({ it.domain }, { it.name }, { it.path }))
    }

    /** True when the captured session includes a YouTube/Google sign-in cookie. */
    fun hasSession(entries: Collection<Entry>): Boolean =
        entries.any { it.name in AUTH_NAMES && it.value.isNotBlank() }

    /** Renders the Netscape cookies.txt text; returns empty when there is nothing usable. */
    fun render(entries: Collection<Entry>): String {
        val rows = normalize(entries)
        if (rows.isEmpty()) return ""
        return buildString {
            append("# Netscape HTTP Cookie File\n")
            for (entry in rows) {
                append(entry.domain)
                append('\t')
                append(if (entry.domain.startsWith(".")) "TRUE" else "FALSE")
                append('\t')
                append(entry.path)
                append('\t')
                append(if (entry.secure) "TRUE" else "FALSE")
                append('\t')
                append(EXPIRY)
                append('\t')
                append(entry.name)
                append('\t')
                append(entry.value)
                append('\n')
            }
        }
    }

    private fun normalize(entries: Collection<Entry>): List<Entry> {
        val unique = LinkedHashMap<String, Entry>()
        for (raw in entries) {
            val domain = normalizeDomain(raw.domain) ?: continue
            val path = if (validPath(raw.path)) raw.path else "/"
            if (!validName(raw.name) || !validValue(raw.value) || raw.value.isEmpty()) continue
            val entry = raw.copy(domain = domain, path = path)
            unique["${entry.domain}\t${entry.path}\t${entry.name}"] = entry
        }
        return unique.values.sortedWith(compareBy({ it.domain }, { it.name }, { it.path }))
    }

    private fun normalizeDomain(raw: String): String? {
        val domain = raw.trim().trimStart('.').lowercase()
        if (domain.isEmpty() || domain.any { it == '\t' || it == '\r' || it == '\n' || it == ' ' }) {
            return null
        }
        return when {
            domain == "youtube.com" -> ".youtube.com"
            domain.endsWith(".youtube.com") -> domain
            domain == "google.com" -> ".google.com"
            domain.endsWith(".google.com") -> domain
            else -> null
        }
    }

    private fun validName(value: String): Boolean =
        value.isNotEmpty() && value.none {
            it == '=' || it == ';' || it == ' ' || it == '\t' || it == '\r' || it == '\n'
        }

    private fun validValue(value: String): Boolean =
        value.none { it == '\t' || it == '\r' || it == '\n' || it == '\u0000' }

    private fun validPath(value: String): Boolean =
        value.startsWith("/") && value.none { it == '\t' || it == '\r' || it == '\n' || it == ' ' }
}
