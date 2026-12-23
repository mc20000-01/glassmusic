import SwiftUI

struct FollowsView: View {
    @EnvironmentObject private var app: AppState
    @Environment(\.mcTokens) private var tokens
    @State private var follows: [JSON] = []
    @State private var updates: [JSON] = []
    @State private var unseen = 0
    @State private var playlists: [JSON] = []
    @State private var artist = ""
    @State private var link = ""
    @State private var loading = true

    var body: some View {
        NavigationStack {
            Group {
                if loading {
                    ProgressView("Loading follows…").foregroundStyle(tokens.dim).frame(maxWidth: .infinity)
                } else {
                    List {
                        if !updates.isEmpty {
                            Section {
                                ForEach(updates, id: \.id) { u in
                                    HStack {
                                        VStack(alignment: .leading) {
                                            Text(u["title"]?.string ?? u["follow"]?.string ?? "New item")
                                                .font(M3Type.label)
                                            Text(u["artist"]?.string ?? "from \(u["follow"]?.string ?? "")")
                                                .font(.caption).foregroundStyle(tokens.dim)
                                        }
                                        Spacer()
                                        if let trackID = u["track_id"]?.int, trackID > 0 {
                                            Button { Task { await playUpdate(u) } } label: {
                                                LucideIcon(name: "play", size: 18, color: tokens.accent)
                                            }.buttonStyle(.plain)
                                        } else if let url = u["url"]?.string, !url.isEmpty, let linkURL = URL(string: url) {
                                            Link(destination: linkURL) {
                                                LucideIcon(name: "link", size: 18, color: tokens.accent)
                                            }
                                        }
                                    }
                                }
                                if unseen > 0 {
                                    Button("Mark all read") { Task { await markRead() } }
                                }
                            } header: { Text("New") }
                        }

                        Section("Follow an artist") {
                            TextField("Artist name", text: $artist)
                                .mcTextField()
                            Button("Follow artist") { Task { await followArtist() } }
                                .disabled(artist.trimmingCharacters(in: .whitespaces).isEmpty)
                            Text("The artist must already have a track in this library.")
                                .font(.caption).foregroundStyle(tokens.dim)
                        }

                        Section("Follow a playlist") {
                            if playlists.isEmpty {
                                Text("No playlists yet. Create one in Playlists first.")
                                    .font(.caption).foregroundStyle(tokens.dim)
                            } else {
                                ForEach(playlists, id: \.id) { p in
                                    HStack {
                                        VStack(alignment: .leading) {
                                            Text(p["name"]?.string ?? "Playlist").font(M3Type.label)
                                            Text("\(p["n"]?.int ?? p["count"]?.int ?? 0) tracks")
                                                .font(.caption).foregroundStyle(tokens.dim)
                                        }
                                        Spacer()
                                        Button("Follow") { Task { await followPlaylist(p) } }
                                            .buttonStyle(.bordered)
                                    }
                                }
                            }
                            TextField("YouTube playlist link", text: $link)
                                .mcTextField()
                                .textInputAutocapitalization(.never)
                                .keyboardType(.URL)
                            Button("Follow link") { Task { await followLink() } }
                                .disabled(link.trimmingCharacters(in: .whitespaces).isEmpty)
                            Text("YouTube playlists are checked without downloading.")
                                .font(.caption).foregroundStyle(tokens.dim)
                        }

                        Section("Your follows") {
                            if follows.isEmpty {
                                StateView(text: "Nothing followed", icon: "inbox")
                            } else {
                                ForEach(follows, id: \.id) { f in
                                    HStack {
                                        VStack(alignment: .leading) {
                                            Text(f["target"]?.string ?? "").font(M3Type.label)
                                            Text("\(f["kind"]?.string ?? "") · \(ago(f["last_checked"]?.double ?? 0))" +
                                                ((f["unseen"]?.int ?? 0) > 0 ? " · \(f["unseen"]!.int!) new" : ""))
                                                .font(.caption).foregroundStyle(tokens.dim)
                                            if let err = f["last_error"]?.string, !err.isEmpty {
                                                Text(err).font(.caption2).foregroundStyle(.red)
                                            }
                                        }
                                        Spacer()
                                        Button(role: .destructive) { Task { await unfollow(f) } } label: {
                                            LucideIcon(name: "x", size: 18, color: tokens.dim)
                                        }.buttonStyle(.plain)
                                    }
                                }
                            }
                        }
                    }
                }
            }
            .navigationTitle("Following")
            .refreshable { await load() }
        }
        .task { await load() }
    }

    private func load() async {
        loading = true
        defer { loading = false }
        do {
            let json = try await app.client.follows()
            follows = json["follows"]?.array ?? []
            unseen = json["unseen"]?.int ?? 0
            let updatesJSON = try await app.client.followUpdates()
            updates = updatesJSON["updates"]?.array ?? []
            unseen = updatesJSON["unseen"]?.int ?? unseen
            playlists = try await app.client.playlists()
        } catch { app.show(error) }
    }

    private func followArtist() async {
        let name = artist.trimmingCharacters(in: .whitespaces)
        guard !name.isEmpty else { return }
        do {
            _ = try await app.client.followArtist(name)
            artist = ""
            app.show("Following \(name)")
            await load()
        } catch { app.show(error) }
    }

    private func followPlaylist(_ p: JSON) async {
        guard let id = p["id"]?.int else { return }
        do {
            _ = try await app.client.followPlaylist(id)
            app.show("Following \(p["name"]?.string ?? "")")
            await load()
        } catch { app.show(error) }
    }

    private func followLink() async {
        let url = link.trimmingCharacters(in: .whitespaces)
        guard !url.isEmpty else { return }
        do {
            _ = try await app.client.followPlaylistURL(url)
            link = ""
            app.show("Following that YouTube playlist")
            await load()
        } catch { app.show(error) }
    }

    private func unfollow(_ f: JSON) async {
        guard let id = f["id"]?.int else { return }
        do {
            try await app.client.unfollow(id)
            app.show("Unfollowed \(f["target"]?.string ?? "")")
            await load()
        } catch { app.show(error) }
    }

    private func markRead() async {
        do {
            try await app.client.markFollowUpdatesRead()
            await load()
        } catch { app.show(error) }
    }

    private func playUpdate(_ u: JSON) async {
        guard let trackID = u["track_id"]?.int, trackID > 0 else { return }
        let t = JSON([
            "id": trackID,
            "title": u["title"]?.string ?? "",
            "artist": u["artist"]?.string ?? "",
        ])
        await app.player.play(track: t, from: [t])
    }

    private func ago(_ seconds: Double) -> String {
        guard seconds > 0 else { return "not checked yet" }
        let ms = seconds * 1000
        let delta = (Date().timeIntervalSince1970 * 1000 - ms) / 1000
        if delta < 90 { return "checked just now" }
        if delta < 3600 { return "checked \(Int(delta/60))m ago" }
        if delta < 86400 { return "checked \(Int(delta/3600))h ago" }
        return "checked \(Int(delta/86400))d ago"
    }
}
