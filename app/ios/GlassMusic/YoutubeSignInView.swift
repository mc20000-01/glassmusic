import SwiftUI
import WebKit

/// Admin-only YouTube Music sign-in sheet. Signing in happens in a dedicated
/// WKWebView; only when the user taps Save cookies are the YouTube/Google
/// cookies read and uploaded to the server. Values are never shown or logged.
struct YoutubeSignInView: View {
    @EnvironmentObject private var app: AppState
    @Environment(\.mcTokens) private var tokens
    @Environment(\.dismiss) private var dismiss

    @State private var started = false
    @State private var loaded = false
    @State private var busy = false
    @State private var error: String?

    var body: some View {
        NavigationStack {
            Group {
                if started {
                    YoutubeSignInBrowser(
                        url: YoutubeCookies.signInURL,
                        onLoaded: { loaded = true }
                    )
                    .ignoresSafeArea(edges: .bottom)
                } else {
                    consentView
                }
            }
            .navigationTitle("YouTube Music sign-in")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Cancel") { cancel() }
                }
                if started {
                    ToolbarItem(placement: .confirmationAction) {
                        Button(busy ? "Saving…" : "Save cookies") { saveCookies() }
                            .disabled(busy || !loaded)
                    }
                }
            }
            .safeAreaInset(edge: .bottom) {
                if let error {
                    Text(error)
                        .font(.caption)
                        .foregroundStyle(tokens.error)
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .padding(12)
                        .background(.thinMaterial)
                }
            }
        }
        .interactiveDismissDisabled()
    }

    private var consentView: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 14) {
                Text("Explicit consent")
                    .font(.headline)
                Text(
                    "You are about to open YouTube Music inside glassmusic. When you tap Save cookies, "
                    + "the YouTube and Google cookies from this sign-in session are sent to your server "
                    + "(admin only) and stored for the downloader. They are never shown back or logged. "
                    + "YouTube/Google cookies are cleared from this app when you leave this sheet."
                )
                .font(.subheadline)
                .foregroundStyle(tokens.dim)
                Button("Open YouTube Music sign-in") {
                    error = nil
                    started = true
                }
                .buttonStyle(.borderedProminent)
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding()
        }
    }

    private func saveCookies() {
        guard !busy else { return }
        busy = true
        error = nil
        WKWebsiteDataStore.default().httpCookieStore.getAllCookies { cookies in
            DispatchQueue.main.async {
                finish(cookies)
            }
        }
    }

    private func finish(_ cookies: [HTTPCookie]) {
        let entries = YoutubeCookies.entries(from: cookies)
        guard YoutubeCookies.hasSession(entries) else {
            busy = false
            error = "Sign in to YouTube Music first, then tap Save cookies."
            return
        }
        let text = YoutubeCookies.netscape(entries)
        Task {
            do {
                _ = try await app.client.saveYoutubeCookies(text)
                clearSessionCookies(from: cookies)
                app.show("YouTube cookies saved on the server.")
                dismiss()
            } catch {
                busy = false
                self.error = error.localizedDescription
            }
        }
    }

    private func cancel() {
        WKWebsiteDataStore.default().httpCookieStore.getAllCookies { cookies in
            let store = WKWebsiteDataStore.default().httpCookieStore
            for cookie in cookies where YoutubeCookies.isRelevant(domain: cookie.domain) {
                store.delete(cookie) { }
            }
        }
        dismiss()
    }

    /// Clears only YouTube/Google cookies; the app's server session lives in
    /// HTTPCookieStorage and must not be touched.
    private func clearSessionCookies(from cookies: [HTTPCookie]) {
        let store = WKWebsiteDataStore.default().httpCookieStore
        for cookie in cookies where YoutubeCookies.isRelevant(domain: cookie.domain) {
            store.delete(cookie) { }
        }
    }
}

private struct YoutubeSignInBrowser: UIViewRepresentable {
    let url: URL
    let onLoaded: () -> Void

    func makeCoordinator() -> Coordinator { Coordinator(onLoaded: onLoaded) }

    func makeUIView(context: Context) -> WKWebView {
        let configuration = WKWebViewConfiguration()
        configuration.websiteDataStore = .default()
        configuration.defaultWebpagePreferences.allowsContentJavaScript = true
        let view = WKWebView(frame: .zero, configuration: configuration)
        // A Safari-like UA avoids Google rejecting the embedded browser.
        view.customUserAgent = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) "
            + "AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1"
        view.navigationDelegate = context.coordinator
        view.allowsBackForwardNavigationGestures = true
        view.load(URLRequest(url: url))
        return view
    }

    func updateUIView(_ uiView: WKWebView, context: Context) {}

    final class Coordinator: NSObject, WKNavigationDelegate {
        let onLoaded: () -> Void
        init(onLoaded: @escaping () -> Void) { self.onLoaded = onLoaded }

        func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
            onLoaded()
        }
    }
}
