import Foundation

/// Converts cookies captured from the in-app YouTube Music sign-in browser into
/// the Netscape cookies.txt format the server downloader reads. Pure value
/// helpers so they can be unit-tested; cookie values are never logged here.
enum YoutubeCookies {
    static let expiry = 4_102_444_800 // 2100-01-01; WKWebView hides some expiries.
    static let signInURL = URL(string: "https://music.youtube.com/")!

    struct Entry: Equatable {
        let domain: String
        let name: String
        let value: String
        let path: String
        let secure: Bool
        let httpOnly: Bool
        let expires: Int?

        init(
            domain: String,
            name: String,
            value: String,
            path: String = "/",
            secure: Bool = true,
            httpOnly: Bool = false,
            expires: Int? = nil
        ) {
            self.domain = domain
            self.name = name
            self.value = value
            self.path = path
            self.secure = secure
            self.httpOnly = httpOnly
            self.expires = expires
        }
    }

    private static let authNames: Set<String> = [
        "SID", "SSID", "HSID", "APISID", "SAPISID", "LOGIN_INFO",
        "__Secure-1PSID", "__Secure-3PSID",
        "__Secure-1PAPISID", "__Secure-3PAPISID",
    ]

    /// True for a YouTube or Google cookie domain (including subdomains).
    static func isRelevant(domain: String) -> Bool {
        guard let clean = normalizedDomain(domain) else { return false }
        return clean == "youtube.com" || clean.hasSuffix(".youtube.com")
            || clean == "google.com" || clean.hasSuffix(".google.com")
    }

    /// Validates and normalizes one cookie for Netscape output.
    static func makeEntry(
        domain: String,
        name: String,
        value: String,
        path: String = "/",
        secure: Bool = true,
        httpOnly: Bool = false,
        expires: Int? = nil
    ) -> Entry? {
        guard let netscapeDomain = netscapeDomain(domain),
              validName(name), validValue(value), !value.isEmpty else { return nil }
        let cleanPath = validPath(path) ? path : "/"
        return Entry(
            domain: netscapeDomain,
            name: name,
            value: value,
            path: cleanPath,
            secure: secure,
            httpOnly: httpOnly,
            expires: expires
        )
    }

    /// Converts WKWebView cookies, dropping unrelated domains and malformed rows.
    static func entries(from cookies: [HTTPCookie]) -> [Entry] {
        let mapped: [Entry] = cookies.compactMap { cookie in
            guard isRelevant(domain: cookie.domain) else { return nil }
            return makeEntry(
                domain: cookie.domain,
                name: cookie.name,
                value: cookie.value,
                path: cookie.path.isEmpty ? "/" : cookie.path,
                secure: cookie.isSecure,
                httpOnly: cookie.isHTTPOnly,
                expires: cookie.expiresDate.map { Int($0.timeIntervalSince1970) }
            )
        }
        return normalize(mapped)
    }

    /// Deduplicates by domain/path/name (last wins) and sorts deterministically.
    static func normalize(_ entries: [Entry]) -> [Entry] {
        var unique: [String: Entry] = [:]
        for raw in entries {
            guard let entry = makeEntry(
                domain: raw.domain,
                name: raw.name,
                value: raw.value,
                path: raw.path,
                secure: raw.secure,
                httpOnly: raw.httpOnly,
                expires: raw.expires
            ) else { continue }
            unique["\(entry.domain)\t\(entry.path)\t\(entry.name)"] = entry
        }
        return unique.values.sorted {
            if $0.domain != $1.domain { return $0.domain < $1.domain }
            if $0.name != $1.name { return $0.name < $1.name }
            return $0.path < $1.path
        }
    }

    /// True when the captured session includes a YouTube/Google sign-in cookie.
    static func hasSession(_ entries: [Entry]) -> Bool {
        entries.contains { authNames.contains($0.name) && !$0.value.isEmpty }
    }

    /// Renders the Netscape cookies.txt text; returns empty when nothing is usable.
    static func netscape(_ entries: [Entry]) -> String {
        let rows = normalize(entries)
        guard !rows.isEmpty else { return "" }
        var lines = ["# Netscape HTTP Cookie File"]
        for entry in rows {
            let prefix = entry.httpOnly ? "#HttpOnly_" : ""
            let includeSubdomains = entry.domain.hasPrefix(".") ? "TRUE" : "FALSE"
            let secure = entry.secure ? "TRUE" : "FALSE"
            let expiryValue = entry.expires.flatMap { $0 > 0 ? $0 : nil } ?? expiry
            lines.append(
                "\(prefix)\(entry.domain)\t\(includeSubdomains)\t\(entry.path)\t\(secure)\t\(expiryValue)\t\(entry.name)\t\(entry.value)"
            )
        }
        return lines.joined(separator: "\n") + "\n"
    }

    private static func normalizedDomain(_ raw: String) -> String? {
        let clean = raw
            .trimmingCharacters(in: .whitespacesAndNewlines)
            .trimmingCharacters(in: CharacterSet(charactersIn: "."))
            .lowercased()
        guard !clean.isEmpty else { return nil }
        if clean.contains(" ") || clean.contains("\t") || clean.contains("\n") || clean.contains("\r") {
            return nil
        }
        return clean
    }

    private static func netscapeDomain(_ raw: String) -> String? {
        guard let clean = normalizedDomain(raw), isRelevant(domain: clean) else { return nil }
        if clean == "youtube.com" || clean == "google.com" { return "." + clean }
        return clean
    }

    private static func validName(_ value: String) -> Bool {
        guard !value.isEmpty else { return false }
        return !value.contains("=") && !value.contains(";") && !value.contains(" ")
            && !value.contains("\t") && !value.contains("\r") && !value.contains("\n")
    }

    private static func validValue(_ value: String) -> Bool {
        !value.contains("\t") && !value.contains("\r") && !value.contains("\n") && !value.contains("\0")
    }

    private static func validPath(_ value: String) -> Bool {
        value.hasPrefix("/") && !value.contains("\t") && !value.contains("\r")
            && !value.contains("\n") && !value.contains(" ")
    }
}
