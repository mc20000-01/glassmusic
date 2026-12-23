import XCTest
@testable import GlassMusic

final class GlassMusicTests: XCTestCase {
    func testNormalizeAddsSchemeAndStripsTrailingSlash() {
        XCTAssertEqual(APIClient.normalize("example.com:8000/"), "https://example.com:8000")
        XCTAssertEqual(APIClient.normalize(" https://music.example.com "), "https://music.example.com")
    }

    func testNormalizeKeepsExplicitHttpForOlderServers() {
        XCTAssertEqual(APIClient.normalize("http://127.0.0.1:8000/api/"), "http://127.0.0.1:8000")
    }

    func testRelativePathsGoThroughTheApiPrefix() throws {
        let client = APIClient(baseURL: "https://music.example.com")
        let url = try client.absoluteURL("tracks/12/stream")
        XCTAssertEqual(url.absoluteString, "https://music.example.com/api/tracks/12/stream")
    }

    func testQueryIsPreserved() throws {
        let client = APIClient(baseURL: "https://music.example.com")
        let url = try client.absoluteURL("search", query: ["q": "hello world"])
        XCTAssertEqual(url.absoluteString, "https://music.example.com/api/search?q=hello%20world")
    }

    func testTolerantJSONParsing() throws {
        let data = Data(#"{"id":"42","title":"Song","liked":true,"extra":null}"#.utf8)
        let json = try JSON(data)
        XCTAssertEqual(json["id"]?.int, 42)
        XCTAssertEqual(json.title, "Song")
        XCTAssertEqual(json["liked"]?.bool, true)
        XCTAssertTrue(json["extra"]?.isNull ?? false)
        XCTAssertNil(json["missing"])
    }

    func testTrackHelpers() throws {
        let json = try JSON(Data(#"{"id":7,"title":"T","artist":"A","cover_id":9}"#.utf8))
        XCTAssertEqual(json.trackID, 7)
        XCTAssertEqual(json.title, "T")
        XCTAssertEqual(json.artistName, "A")
        XCTAssertEqual(json.coverID, 9)
    }

    func testCoverURLUsesTheTrackCoverEndpoint() throws {
        let client = APIClient(baseURL: "https://music.example.com")
        let url = try XCTUnwrap(client.coverURL(9))
        XCTAssertEqual(url.absoluteString, "https://music.example.com/api/tracks/9/cover")
    }

    func testOutboxQueuesAndClearsReplayableWrites() {
        let suite = "GlassMusicTests"
        let defaults = UserDefaults(suiteName: suite)!
        defaults.removePersistentDomain(forName: suite)
        let outbox = Outbox(defaults: defaults)
        outbox.enqueue("POST", "like/7", toggle: true)
        outbox.enqueue("PUT", "settings", json: ["theme": "dusk"])
        XCTAssertEqual(outbox.count, 2)
        XCTAssertEqual(Outbox(defaults: defaults).count, 2)
        outbox.clear()
        XCTAssertEqual(outbox.count, 0)
    }

    func testAbsoluteURLAcceptsServerBuildPaths() throws {
        let client = APIClient(baseURL: "https://music.example.com")
        let url = try XCTUnwrap(URL(string: client.baseURL + "/apps/macos/glassmusic-4.0.1.dmg"))
        XCTAssertEqual(url.host, "music.example.com")
    }

    func testIconStrokeSnapsToAllowedWidths() {
        XCTAssertEqual(Lucide.nearestStroke(0.2), 1)
        XCTAssertEqual(Lucide.nearestStroke(1.3), 1.5)
        XCTAssertEqual(Lucide.nearestStroke(1.8), 2)
    }

    func testIconStrokeWidthUsesLucideDefaultAt1x() {
        // Lucide's base stroke is `size * scale / 12`; 1x is its default 2-unit
        // stroke. The `size / 6` ceiling keeps 2x from crowding small icons.
        XCTAssertEqual(Lucide.strokeWidth(1, size: 20), 20.0 / 12)
        XCTAssertEqual(Lucide.strokeWidth(1.5, size: 20), 20.0 / 8)
        XCTAssertEqual(Lucide.strokeWidth(2, size: 32), 32.0 / 6)
        XCTAssertEqual(Lucide.strokeWidth(2, size: 52), 52.0 / 6)
        XCTAssertEqual(Lucide.strokeWidth(1, size: 48), 4)
    }

    func testOnlyCirclesAndRectsAreFillable() {
        XCTAssertTrue(Lucide.Primitive.circle(12, 12, 9).isFillable)
        XCTAssertTrue(Lucide.Primitive.rect(3, 4, 18, 13, 2).isFillable)
        XCTAssertFalse(Lucide.Primitive.path("M7 4.5 L19 12 L7 19.5 Z").isFillable)
    }

    func testEveryGeneratedBlobPathHasBoundsInsideTheCanvas() throws {
        XCTAssertFalse(BlobShapes.ids.isEmpty)
        for id in BlobShapes.ids {
            let box = try XCTUnwrap(BlobPathParser.bounds(for: id), "\(id) has no path")
            XCTAssertGreaterThan(box.width, 1, "\(id) width")
            XCTAssertGreaterThan(box.height, 1, "\(id) height")
            XCTAssertGreaterThanOrEqual(box.minX, -1, "\(id) minX")
            XCTAssertGreaterThanOrEqual(box.minY, -1, "\(id) minY")
            XCTAssertLessThanOrEqual(box.maxX, 101, "\(id) maxX")
            XCTAssertLessThanOrEqual(box.maxY, 101, "\(id) maxY")
        }
    }

    func testBlobIdIsDeterministicAndGenerated() {
        let seed = "album/17/song-3"
        let id = blobId(for: seed)
        XCTAssertEqual(id, blobId(for: seed))
        XCTAssertEqual(blobId(for: ""), blobId(for: ""))
        XCTAssertTrue(BlobShapes.ids.contains(id))
    }

    private func offlineEntry(_ id: String, title: String, artist: String = "",
                              album: String = "", folder: String = "") -> OfflineEntry {
        OfflineEntry(id: id, title: title, artist: artist, album: album, folder: folder,
                     duration: 120, bytes: 1024, savedAt: Date(timeIntervalSince1970: 1_700_000_000))
    }

    func testOfflineFolderGroupsSortAlphabeticallyWithUnsortedFallback() {
        let entries = [
            offlineEntry("1", title: "B", folder: "Playlists/Chill"),
            offlineEntry("2", title: "A"),
            offlineEntry("3", title: "C", folder: "Playlists/Chill")
        ]
        let groups = OfflineGrouping.group(entries, by: .folder)
        XCTAssertEqual(groups.map(\.label), ["Playlists/Chill", "Unsorted"])
        XCTAssertEqual(groups.map(\.items.count), [2, 1])
        XCTAssertEqual(groups[0].items.map(\.title), ["B", "C"])
        XCTAssertEqual(groups[1].items.map(\.id), ["2"])
    }

    func testOfflineAlbumAndArtistGroupsUseReadableFallbacks() {
        let entries = [
            offlineEntry("1", title: "Song"),
            offlineEntry("2", title: "Other", artist: "Artist", album: "Album")
        ]
        let albums = OfflineGrouping.group(entries, by: .album)
        XCTAssertEqual(albums.map(\.label), ["Album", "Song"])
        XCTAssertEqual(albums[1].items.map(\.id), ["1"])

        let artists = OfflineGrouping.group(entries, by: .artist)
        XCTAssertEqual(artists.map(\.label), ["Artist", "Unknown artist"])
        XCTAssertEqual(artists[1].items.map(\.id), ["1"])
    }

    func testOfflineSongGroupsUseTitleAndCaseInsensitiveOrder() {
        let entries = [
            offlineEntry("1", title: "", folder: "rock"),
            offlineEntry("2", title: "zebra", folder: "rock"),
            offlineEntry("3", title: "Jazz", folder: "Jazz")
        ]
        let songs = OfflineGrouping.group(entries, by: .song)
        XCTAssertEqual(songs.map(\.label), ["Jazz", "Unknown song", "zebra"])
        XCTAssertEqual(songs[1].items.map(\.id), ["1"])

        let folders = OfflineGrouping.group(entries, by: .folder)
        XCTAssertEqual(folders.map(\.label), ["Jazz", "rock"])
        XCTAssertEqual(folders[1].items.map(\.title), ["", "zebra"])
    }
}
