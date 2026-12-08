import SwiftUI

struct WrappedView: View {
    @EnvironmentObject private var app: AppState
    @Environment(\.mcTokens) private var tokens
    @State private var wrapped: JSON?
    @State private var loading = true
    @State private var selectedID: Int?
    @State private var detail: JSON?
    @State private var detailLoading = false
    @State private var busy = false

    var body: some View {
        NavigationStack {
            Group {
                if loading {
                    ProgressView("Loading recaps…").foregroundStyle(tokens.dim).frame(maxWidth: .infinity)
                } else if let wrapped {
                    ScrollView {
                        VStack(alignment: .leading, spacing: M3Shape.lg) {
                            Toggle(isOn: Binding(
                                get: { wrapped["enabled"]?.bool ?? false },
                                set: { setEnabled($0) }
                            )) {
                                VStack(alignment: .leading, spacing: 2) {
                                    Text("Wrapped").font(M3Type.label)
                                    Text("Build a private recap at the end of each month and year.")
                                        .font(.caption).foregroundStyle(tokens.dim)
                                }
                            }
                            .padding()
                            .background(RoundedRectangle(cornerRadius: M3Shape.card).fill(tokens.surfaceContainerLow))

                            Text("Recaps use \(wrapped["timezone"]?.string ?? "server time"). The current recap and the two before it are kept.")
                                .font(.caption).foregroundStyle(tokens.dim)

                            if selectedID == nil {
                                let snapshots = wrapped["snapshots"]?.array ?? []
                                if snapshots.isEmpty {
                                    StateView(text: (wrapped["enabled"]?.bool ?? false) ? "No recap yet" : "Wrapped is off",
                                              icon: "sparkles")
                                } else {
                                    ForEach(snapshots, id: \.id) { snap in
                                        Button { open(snap) } label: {
                                            VStack(alignment: .leading, spacing: 4) {
                                                HStack {
                                                    Text(snap["label"]?.string ?? snap["period_key"]?.string ?? "Recap")
                                                        .font(M3Type.label)
                                                    Spacer()
                                                    Text((snap["kind"]?.string ?? "").uppercased())
                                                        .font(.caption2).foregroundStyle(tokens.accent)
                                                }
                                                Text("\(snap["totals"]?["minutes"]?.int ?? 0) minutes · \(snap["totals"]?["plays"]?.int ?? 0) plays · \(snap["totals"]?["artists"]?.int ?? 0) artists")
                                                    .font(.caption).foregroundStyle(tokens.dim)
                                                if let title = snap["persona"]?["title"]?.string, !title.isEmpty {
                                                    Text(title).font(.caption).foregroundStyle(tokens.accent)
                                                }
                                            }
                                            .padding()
                                            .frame(maxWidth: .infinity, alignment: .leading)
                                            .background(RoundedRectangle(cornerRadius: M3Shape.card).fill(tokens.surfaceContainerLow))
                                        }
                                        .buttonStyle(.plain)
                                    }
                                }
                            } else {
                                HStack {
                                    Button("All recaps") { selectedID = nil; detail = nil }
                                    Spacer()
                                    if let snap = selectedSnapshot {
                                        Button(snap["shared"]?.bool == true ? "Stop sharing" : "Share") {
                                            Task { await share(snap, share: !(snap["shared"]?.bool ?? false)) }
                                        }
                                    }
                                }
                                if detailLoading {
                                    ProgressView("Opening recap…")
                                } else if let detail {
                                    Text(detail["data"]?["persona"]?["title"]?.string ?? "Listener")
                                        .font(M3Type.headline).foregroundStyle(tokens.accent)
                                    if let blurb = detail["data"]?["persona"]?["blurb"]?.string, !blurb.isEmpty {
                                        Text(blurb).font(.caption).foregroundStyle(tokens.dim)
                                    }
                                    let tracks = detail["data"]?["top_tracks"]?.array ?? []
                                    if !tracks.isEmpty {
                                        Text("Top tracks").font(M3Type.label)
                                        ForEach(Array(tracks.enumerated()), id: \.offset) { _, t in
                                            HStack {
                                                VStack(alignment: .leading) {
                                                    Text(t["title"]?.string ?? "").font(M3Type.label)
                                                    Text(t["artist"]?.string ?? "").font(.caption).foregroundStyle(tokens.dim)
                                                }
                                                Spacer()
                                                Text("\(t["plays"]?.int ?? 0) plays").font(.caption).foregroundStyle(tokens.dim)
                                                Button { Task { await app.player.play(track: t, from: tracks) } } label: {
                                                    LucideIcon(name: "play", size: 18, color: tokens.accent)
                                                }.buttonStyle(.plain)
                                            }
                                            .padding(.vertical, 4)
                                        }
                                    }
                                    let artists = detail["data"]?["top_artists"]?.array ?? []
                                    if !artists.isEmpty {
                                        Text("Top artists").font(M3Type.label)
                                        ForEach(artists, id: \.id) { a in
                                            HStack {
                                                Text(a["name"]?.string ?? "").font(M3Type.label)
                                                Spacer()
                                                Text("\(a["plays"]?.int ?? 0) plays · \(a["tracks"]?.int ?? 0) tracks")
                                                    .font(.caption).foregroundStyle(tokens.dim)
                                            }
                                            .padding(.vertical, 4)
                                        }
                                    }
                                    if let url = detail["share_url"]?.string, !url.isEmpty {
                                        Text(url).font(.caption).foregroundStyle(tokens.accent).textSelection(.enabled)
                                    }
                                }
                            }
                        }
                        .padding()
                    }
                } else {
                    StateView(text: "Could not load Wrapped", icon: "wifi-off") { Task { await load() } }
                }
            }
            .navigationTitle("Wrapped")
            .refreshable { await load() }
        }
        .task { await load() }
    }

    private var selectedSnapshot: JSON? {
        guard let id = selectedID else { return nil }
        return (wrapped?["snapshots"]?.array ?? []).first { $0["id"]?.int == id }
    }

    private func load() async {
        loading = true
        defer { loading = false }
        do { wrapped = try await app.client.wrapped() }
        catch { app.show(error) }
    }

    private func setEnabled(_ enabled: Bool) {
        Task {
            busy = true
            defer { busy = false }
            do {
                wrapped = try await app.client.setWrapped(enabled)
            } catch { app.show(error) }
        }
    }

    private func open(_ snap: JSON) {
        guard let id = snap["id"]?.int else { return }
        selectedID = id
        detail = nil
        detailLoading = true
        Task {
            defer { detailLoading = false }
            do { detail = try await app.client.wrappedDetail(id) }
            catch { app.show(error) }
        }
    }

    private func share(_ snap: JSON, share: Bool) async {
        guard let id = snap["id"]?.int else { return }
        busy = true
        defer { busy = false }
        do {
            let url = try await app.client.shareWrapped(id, share: share)
            // reload to reflect shared state
            wrapped = try await app.client.wrapped()
            detail = try await app.client.wrappedDetail(id)
        } catch { app.show(error) }
    }
}
