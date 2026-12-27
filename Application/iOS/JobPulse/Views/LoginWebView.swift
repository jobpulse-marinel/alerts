import SwiftUI
import WebKit

struct LoginContainerView: View {
    let authStatus: AuthStatus
    let authErrorKind: AuthErrorKind
    let origin: String
    let onRetry: () -> Void
    let onSessionCaptured: (String) -> Void

    var body: some View {
        ZStack {
            JpTheme.bg.ignoresSafeArea()
            switch authStatus {
            case .checking:
                VStack(spacing: 10) {
                    Text("JobPulse")
                        .font(.system(size: 22, weight: .semibold))
                        .foregroundStyle(JpTheme.ink)
                    Text("Remote job feed & alerts")
                        .font(.system(size: 13))
                        .foregroundStyle(JpTheme.faint)
                    ProgressView()
                        .tint(JpTheme.ink)
                        .padding(.top, 18)
                    Text("Loading JobPulse...")
                        .font(.system(size: 13))
                        .foregroundStyle(JpTheme.muted)
                }

            case .error:
                let copy: (String, String) = {
                    switch authErrorKind {
                    case .setup:
                        return ("Sign-in isn't ready yet", "Finish setting up access for this deployment, then try again.")
                    case .unavailable:
                        return ("Sign-in is temporarily unavailable", "Please wait a moment and try again.")
                    case .network:
                        return ("Couldn't open JobPulse", "Please check your connection and try again.")
                    }
                }()
                VStack(spacing: 18) {
                    VStack(spacing: 4) {
                        Text("JobPulse")
                            .font(.system(size: 20, weight: .semibold))
                            .foregroundStyle(JpTheme.ink)
                        Text("Remote job feed & alerts")
                            .font(.system(size: 13))
                            .foregroundStyle(JpTheme.faint)
                    }
                    VStack(spacing: 12) {
                        Image(systemName: "exclamationmark.triangle")
                            .font(.system(size: 20))
                            .foregroundStyle(JpTheme.muted)
                            .frame(width: 40, height: 40)
                            .background(JpTheme.surfaceSubtle)
                            .clipShape(RoundedRectangle(cornerRadius: 10, style: .continuous))
                            .overlay(RoundedRectangle(cornerRadius: 10, style: .continuous).stroke(JpTheme.line, lineWidth: 1))
                        Text(copy.0)
                            .font(.system(size: 17, weight: .semibold))
                            .foregroundStyle(JpTheme.ink)
                            .multilineTextAlignment(.center)
                        Text(copy.1)
                            .font(.system(size: 13))
                            .foregroundStyle(JpTheme.muted)
                            .multilineTextAlignment(.center)
                        Button(action: onRetry) {
                            Label("Try again", systemImage: "arrow.clockwise")
                                .font(.system(size: 14, weight: .medium))
                                .frame(maxWidth: .infinity)
                                .frame(height: 42)
                                .background(JpTheme.ink)
                                .foregroundStyle(.white)
                                .clipShape(RoundedRectangle(cornerRadius: 10, style: .continuous))
                        }
                        .padding(.top, 4)
                    }
                    .padding(24)
                    .jpCard()
                    .padding(.horizontal, 24)
                }

            default:
                LoginWKWebView(origin: origin, onSessionCaptured: onSessionCaptured)
                    .ignoresSafeArea(edges: .bottom)
            }
        }
    }
}

/// Scoped same-origin WKWebView so Cloudflare Turnstile verification and
/// __Host-jobpulse_session cookies work identically to the web deployment.
struct LoginWKWebView: UIViewRepresentable {
    let origin: String
    let onSessionCaptured: (String) -> Void

    func makeCoordinator() -> Coordinator {
        Coordinator(origin: origin, onSessionCaptured: onSessionCaptured)
    }

    func makeUIView(context: Context) -> WKWebView {
        let config = WKWebViewConfiguration()
        config.websiteDataStore = .default()
        let webView = WKWebView(frame: .zero, configuration: config)
        webView.navigationDelegate = context.coordinator
        webView.backgroundColor = UIColor(red: 0xFA / 255, green: 0xFA / 255, blue: 0xFA / 255, alpha: 1)
        if let url = URL(string: origin) {
            webView.load(URLRequest(url: url))
        }
        return webView
    }

    func updateUIView(_ uiView: WKWebView, context: Context) {}

    final class Coordinator: NSObject, WKNavigationDelegate {
        let origin: String
        let allowedHost: String?
        let onSessionCaptured: (String) -> Void

        init(origin: String, onSessionCaptured: @escaping (String) -> Void) {
            self.origin = origin
            self.allowedHost = URL(string: origin)?.host?.lowercased()
            self.onSessionCaptured = onSessionCaptured
        }

        func webView(_ webView: WKWebView, decidePolicyFor navigationAction: WKNavigationAction) async -> WKNavigationActionPolicy {
            guard let url = navigationAction.request.url else { return .cancel }
            let scheme = url.scheme?.lowercased() ?? ""
            if scheme == "about" || scheme == "data" || scheme == "blob" {
                return .allow
            }
            guard scheme == "https", let host = url.host?.lowercased() else { return .cancel }
            if host == allowedHost || host == "challenges.cloudflare.com" || host.hasSuffix(".challenges.cloudflare.com") {
                return .allow
            }
            return .cancel
        }

        func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
            webView.configuration.websiteDataStore.httpCookieStore.getAllCookies { cookies in
                let matched = cookies.filter { $0.domain.trimmingCharacters(in: CharacterSet(charactersIn: ".")).lowercased() == self.allowedHost }
                guard matched.contains(where: { $0.name == JobPulseAPI.sessionCookieName }) else { return }
                let header = matched.map { "\($0.name)=\($0.value)" }.joined(separator: "; ")
                Task { @MainActor in
                    self.onSessionCaptured(header)
                }
            }
        }
    }
}
