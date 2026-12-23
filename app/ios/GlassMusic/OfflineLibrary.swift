import Foundation
import SwiftUI

/// One deliberately saved track. `id` matches the filename Player uses inside
/// its audio cache (`<id>.mp3`), so metadata and bytes can be reconciled.
struct OfflineEntry: Codable, Identifiable, Equatable, Sendable {
    var id: String
    var title: String
    var artist: String
    var album: String
    var folder: String
    var duration: Double
    var bytes: Int64
    var savedAt: Date
    var coverID: Int?

    enum CodingKeys: String, CodingKey {
        case id, title, artist, album, folder, duration, bytes, savedAt, coverID
    }

    init(id: String,
         title: String,
         artist: String = "",
         album: String = "",
         folder: String = "",
         duration: Double = 0,
         bytes: Int64 = 0,
         savedAt: Date = Date(),
         coverID: Int? = nil) {
        self.id = id
        self.title = title
        self.artist = artist
        self.album = album
        self.folder = folder
        self.duration = duration
        self.bytes = bytes
        self.savedAt = savedAt
        self.coverID = coverID
    }

    /// Older index files may lack fields added by later client versions.
    init(from decoder: Decoder) throws {
        let values = try decoder.container(keyedBy: CodingKeys.self)
        id = try values.decodeIfPresent(String.self, forKey: .id) ?? ""
        title = try values.decodeIfPresent(String.self, forKey: .title) ?? "Unknown"
        artist = try values.decodeIfPresent(String.self, forKey: .artist) ?? ""
        album = try values.decodeIfPresent(String.self, forKey: .album) ?? ""
        folder = try values.decodeIfPresent(String.self, forKey: .folder) ?? ""
        duration = try values.decodeIfPresent(Double.self, forKey: .duration) ?? 0
        bytes = try values.decodeIfPresent(Int64.self, forKey: .bytes) ?? 0
        savedAt = try values.decodeIfPresent(Date.self, forKey: .savedAt) ?? Date()
        coverID = try values.decodeIfPresent(Int.self, forKey: .coverID)
    }

    /// Enough metadata for the normal player path: a saved track joins the same
    /// queue and now-playing logic as any track from the server.
    var track: JSON {
        .object([
            "id": .string(id),
            "title": .string(title),
            "artist": .string(artist),
            "album": .string(album),
            "folder": .string(folder),
            "duration": .number(duration),
            "cover_id": coverID.map { JSON.number(Double($0)) } ?? .null
        ])
    }
}

/// Grouping choices shown on the Downloads screen, with the same labels as
/// Android and web.
enum OfflineGroupMode: String, CaseIterable, Identifiable {
    case folder
    case album
    case artist
    case song

    var id: String { rawValue }
    var label: String { rawValue.capitalized }
}

struct OfflineSection: Identifiable {
    let key: String
    let label: String
    let items: [OfflineEntry]

    var id: String { key }
}

/// Pure grouping helper: no disk access and no dependence on download order.
enum OfflineGrouping {
    static func group(_ entries: [OfflineEntry], by mode: OfflineGroupMode) -> [OfflineSection] {
        var labels: [String: String] = [:]
        var grouped: [String: [OfflineEntry]] = [:]
        for entry in entries {
            let label: String
            switch mode {
            case .folder:
                label = entry.folder.isEmpty ? "Unsorted" : entry.folder
            case .album:
                label = entry.album.isEmpty
                    ? (entry.title.isEmpty ? "Unknown album" : entry.title)
                    : entry.album
            case .artist:
                label = entry.artist.isEmpty ? "Unknown artist" : entry.artist
            case .song:
                label = entry.title.isEmpty ? "Unknown song" : entry.title
            }
            let key = label.lowercased()
            if labels[key] == nil { labels[key] = label }
            grouped[key, default: []].append(entry)
        }
        let keys = grouped.keys.sorted { lhs, rhs in
            lhs.localizedCaseInsensitiveCompare(rhs) == .orderedAscending
        }
        return keys.compactMap { key in
            guard let label = labels[key], let items = grouped[key] else { return nil }
            let ordered = items.sorted { lhs, rhs in
                let result = lhs.title.localizedCaseInsensitiveCompare(rhs.title)
                if result == .orderedSame { return lhs.id < rhs.id }
                return result == .orderedAscending
            }
            return OfflineSection(key: key, label: label, items: ordered)
        }
    }
}

/// Index of tracks kept on this device. The index lives in Application Support
/// (never in Player.cacheDir) so audioCacheBytes() and clearAudioCache() only
/// see audio files; loading reconciles the index with those files.
final class OfflineLibrary: ObservableObject {
    static let shared = OfflineLibrary()

    /// Canonical audio directory, shared with Player so both sides agree on
    /// where `<id>.mp3` files live.
    static let audioDirectory: URL = {
        let url = FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask)[0]
            .appendingPathComponent("glassmusic-audio", isDirectory: true)
        try? FileManager.default.createDirectory(at: url, withIntermediateDirectories: true)
        return url
    }()

    static let indexURL: URL = {
        let base = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
        let directory = base.appendingPathComponent("glassmusic-offline", isDirectory: true)
        try? FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
        return directory.appendingPathComponent("index.json")
    }()

    @Published private(set) var entries: [OfflineEntry] = []

    private let storeURL: URL
    private let audioURL: URL

    init(storeURL: URL = OfflineLibrary.indexURL, audioURL: URL = OfflineLibrary.audioDirectory) {
        self.storeURL = storeURL
        self.audioURL = audioURL
    }

    /// Drop index rows without a file, and describe files without a row using
    /// their id as a fallback title (e.g. audio cached by an older build).
    func load() {
        var saved: [OfflineEntry] = []
        if let data = try? Data(contentsOf: storeURL),
           let decoded = try? JSONDecoder().decode([OfflineEntry].self, from: data) {
            saved = decoded
        }
        var byID: [String: OfflineEntry] = [:]
        for entry in saved { byID[entry.id] = entry }

        let keys: Set<URLResourceKey> = [.fileSizeKey, .contentModificationDateKey]
        let files = (try? FileManager.default.contentsOfDirectory(
            at: audioURL, includingPropertiesForKeys: Array(keys)
        )) ?? []
        var reconciled: [OfflineEntry] = []
        for file in files where file.pathExtension == "mp3" {
            let id = file.deletingPathExtension().lastPathComponent
            guard !id.isEmpty else { continue }
            let values = try? file.resourceValues(forKeys: keys)
            let size = Int64(values?.fileSize ?? 0)
            var entry = byID[id] ?? OfflineEntry(
                id: id,
                title: id,
                duration: 0,
                bytes: size,
                savedAt: values?.contentModificationDate ?? Date(),
                coverID: nil
            )
            entry.bytes = size
            reconciled.append(entry)
        }
        entries = reconciled.sorted { lhs, rhs in
            let result = lhs.title.localizedCaseInsensitiveCompare(rhs.title)
            return result == .orderedSame ? lhs.id < rhs.id : result == .orderedAscending
        }
        persist()
    }

    func contains(id: String) -> Bool { entries.contains { $0.id == id } }

    func add(_ entry: OfflineEntry) {
        entries.removeAll { $0.id == entry.id }
        entries.append(entry)
        entries.sort { lhs, rhs in
            let result = lhs.title.localizedCaseInsensitiveCompare(rhs.title)
            return result == .orderedSame ? lhs.id < rhs.id : result == .orderedAscending
        }
        persist()
    }

    func remove(id: String) {
        let before = entries.count
        entries.removeAll { $0.id == id }
        if entries.count != before { persist() }
    }

    /// Clears the index only; Player.clearAudioCache() deletes the audio files.
    func clear() {
        entries = []
        persist()
    }

    func sections(by mode: OfflineGroupMode) -> [OfflineSection] {
        OfflineGrouping.group(entries, by: mode)
    }

    private func persist() {
        guard let data = try? JSONEncoder().encode(entries) else { return }
        try? data.write(to: storeURL, options: .atomic)
    }
}
