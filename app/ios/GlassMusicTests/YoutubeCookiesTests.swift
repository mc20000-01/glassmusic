import XCTest
@testable import GlassMusic

final class YoutubeCookiesTests: XCTestCase {
    func testNetscapeFileIncludesYouTubeAndGoogleCookiesOnly() {
        let entries = [
            YoutubeCookies.makeEntry(domain: ".youtube.com", name: "SAPISID", value: "abc=def")!,
            YoutubeCookies.makeEntry(
                domain: "accounts.google.com",
                name: "__Secure-1PSID",
                value: "session",
                secure: true,
                httpOnly: true
            )!,
        ]
        XCTAssertNil(YoutubeCookies.makeEntry(domain: "example.com", name: "SID", value: "nope"))

        let rows = YoutubeCookies.normalize(entries)
        XCTAssertEqual(rows.map(\.name), ["SAPISID", "__Secure-1PSID"])
        XCTAssertTrue(YoutubeCookies.hasSession(rows))

        let text = YoutubeCookies.netscape(rows)
        XCTAssertTrue(text.hasPrefix("# Netscape HTTP Cookie File\n"))
        XCTAssertTrue(text.contains(".youtube.com\tTRUE\t/\tTRUE\t4102444800\tSAPISID\tabc=def\n"))
        XCTAssertTrue(text.contains(
            "#HttpOnly_accounts.google.com\tFALSE\t/\tTRUE\t4102444800\t__Secure-1PSID\tsession\n"
        ))
        XCTAssertFalse(text.contains("example.com"))
    }

    func testDuplicatesAreDedupedAndSortedDeterministically() {
        let entries = [
            YoutubeCookies.makeEntry(domain: ".youtube.com", name: "LOGIN_INFO", value: "old")!,
            YoutubeCookies.makeEntry(domain: "youtube.com", name: "LOGIN_INFO", value: "new")!,
            YoutubeCookies.makeEntry(domain: ".youtube.com", name: "SAPISID", value: "sapi")!,
            YoutubeCookies.makeEntry(domain: ".google.com", name: "SSID", value: "ssid")!,
        ]

        let rows = YoutubeCookies.normalize(entries)
        XCTAssertEqual(rows.map(\.name), ["SSID", "LOGIN_INFO", "SAPISID"])
        XCTAssertEqual(rows.first { $0.name == "LOGIN_INFO" }?.value, "new")
    }

    func testMalformedAndForeignCookiesAreDropped() {
        XCTAssertNil(YoutubeCookies.makeEntry(domain: ".youtube.com", name: "bad\nname", value: "x"))
        XCTAssertNil(YoutubeCookies.makeEntry(domain: ".youtube.com", name: "SID", value: "has\ttab"))
        XCTAssertNil(YoutubeCookies.makeEntry(domain: ".youtube.com", name: "SID", value: ""))
        XCTAssertNil(YoutubeCookies.makeEntry(domain: "example.com", name: "SID", value: "x"))
        XCTAssertEqual(YoutubeCookies.netscape([]), "")
    }

    func testSignInDetectionRecognisesLegacyAndSecureNames() {
        let sid = YoutubeCookies.makeEntry(domain: ".youtube.com", name: "SID", value: "x")!
        let secure = YoutubeCookies.makeEntry(domain: ".google.com", name: "__Secure-3PSID", value: "x")!
        let login = YoutubeCookies.makeEntry(domain: ".youtube.com", name: "LOGIN_INFO", value: "x")!
        let visitor = YoutubeCookies.makeEntry(domain: ".youtube.com", name: "VISITOR_INFO1_LIVE", value: "x")!
        let empty = YoutubeCookies.Entry(domain: ".youtube.com", name: "SID", value: "")

        XCTAssertTrue(YoutubeCookies.hasSession([sid]))
        XCTAssertTrue(YoutubeCookies.hasSession([secure]))
        XCTAssertTrue(YoutubeCookies.hasSession([login]))
        XCTAssertFalse(YoutubeCookies.hasSession([visitor]))
        XCTAssertFalse(YoutubeCookies.hasSession([empty]))
    }

    func testSessionCookiesGetAFutureExpiryForTheDownloader() {
        let row = YoutubeCookies.makeEntry(
            domain: ".youtube.com",
            name: "SAPISID",
            value: "value",
            expires: nil
        )!
        let text = YoutubeCookies.netscape([row])
        XCTAssertTrue(text.contains("\t4102444800\tSAPISID\tvalue\n"))

        let expired = YoutubeCookies.makeEntry(
            domain: ".youtube.com",
            name: "SAPISID",
            value: "value",
            expires: 0
        )!
        XCTAssertTrue(YoutubeCookies.netscape([expired]).contains("\t4102444800\tSAPISID\t"))
    }

    func testHTTPCookieConversionKeepsOnlyYouTubeAndGoogleDomains() {
        let youtube = HTTPCookie(properties: [
            .name: "SAPISID",
            .value: "sapi",
            .domain: ".youtube.com",
            .path: "/",
            .secure: "TRUE",
        ])!
        let server = HTTPCookie(properties: [
            .name: "session",
            .value: "server-cookie",
            .domain: "glassmusic.sdisk.us",
            .path: "/",
        ])!

        let entries = YoutubeCookies.entries(from: [youtube, server])
        XCTAssertEqual(entries.map(\.name), ["SAPISID"])
        XCTAssertEqual(entries.first?.domain, ".youtube.com")
        XCTAssertEqual(entries.first?.secure, true)
    }
}
