import Foundation

enum APIError: LocalizedError {
    case authNotConfigured
    case authUnavailable
    case unauthorized
    case emailNotConfigured
    case network(String)

    var errorDescription: String? {
        switch self {
        case .authNotConfigured:
            return "Sign-in isn't ready yet for this deployment."
        case .authUnavailable:
            return "Sign-in is temporarily unavailable."
        case .unauthorized:
            return "Please sign in again to continue."
        case .emailNotConfigured:
            return "Email delivery is not configured yet."
        case .network(let message):
            return message
        }
    }
}

final class JobPulseAPI {
    static let sessionCookieName = "__Host-jobpulse_session"
    static let shared = JobPulseAPI()

    let origin: String
    private let session: URLSession
    private let store: KeychainStore

    init(store: KeychainStore = .shared) {
        self.store = store
        let configured = Bundle.main.object(forInfoDictionaryKey: "JOBPULSE_API_BASE_URL") as? String
        let trimmed = configured?.trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
        self.origin = (trimmed.isEmpty ? "https://jobpulse-alerts.jobpulse.workers.dev" : trimmed).trimmingCharacters(in: CharacterSet(charactersIn: "/"))

        let config = URLSessionConfiguration.ephemeral
        config.timeoutIntervalForRequest = 12
        config.timeoutIntervalForResource = 20
        self.session = URLSession(configuration: config)
    }

    private func makeRequest(path: String, method: String = "GET", body: Data? = nil, includeOrigin: Bool = false) throws -> URLRequest {
        guard let url = URL(string: "\(origin)\(path)") else {
            throw APIError.network("Couldn't reach JobPulse.")
        }
        var request = URLRequest(url: url)
        request.httpMethod = method
        request.setValue("no-store", forHTTPHeaderField: "Cache-Control")
        if let cookie = store.getSessionCookie(), !cookie.isEmpty {
            request.setValue(cookie, forHTTPHeaderField: "Cookie")
        }
        if includeOrigin {
            request.setValue(origin, forHTTPHeaderField: "Origin")
        }
        if let body {
            request.httpBody = body
            request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        }
        return request
    }

    func checkHealth() async throws -> HealthResponse {
        let req = try makeRequest(path: "/api/health")
        let (data, res) = try await session.data(for: req)
        guard let http = res as? HTTPURLResponse, (200...299).contains(http.statusCode) else {
            throw APIError.network("Please check your connection and try again.")
        }
        return try JSONDecoder().decode(HealthResponse.self, from: data)
    }

    func checkSession() async throws -> SessionResponse {
        let req = try makeRequest(path: "/api/auth/session")
        let (data, res) = try await session.data(for: req)
        guard let http = res as? HTTPURLResponse else {
            throw APIError.network("Please check your connection and try again.")
        }
        let contentType = http.value(forHTTPHeaderField: "Content-Type") ?? ""
        guard contentType.contains("application/json"),
              let parsed = try? JSONDecoder().decode(SessionResponse.self, from: data) else {
            throw APIError.network("Please check your connection and try again.")
        }
        if !(200...299).contains(http.statusCode) {
            if parsed.code == "auth_not_configured" || parsed.authConfigured == false {
                throw APIError.authNotConfigured
            }
            if parsed.code == "auth_unavailable" || http.statusCode >= 500 {
                throw APIError.authUnavailable
            }
            throw APIError.network("Please check your connection and try again.")
        }
        return parsed
    }

    func logout() async {
        defer { store.saveSessionCookie(nil) }
        guard let req = try? makeRequest(path: "/api/auth/logout", method: "POST", body: Data("{}".utf8), includeOrigin: true) else { return }
        _ = try? await session.data(for: req)
    }

    // force=true bypasses the shared feed cache for manual and foreground refreshes.
    func fetchJobs(force: Bool = false) async throws -> JobsResponse {
        let req = try makeRequest(path: force ? "/api/jobs?refresh=1" : "/api/jobs")
        let (data, res) = try await session.data(for: req)
        guard let http = res as? HTTPURLResponse else {
            throw APIError.network("Please check your connection and try again.")
        }
        if http.statusCode == 401 { throw APIError.unauthorized }
        let contentType = http.value(forHTTPHeaderField: "Content-Type") ?? ""
        guard contentType.contains("application/json"),
              let parsed = try? JSONDecoder().decode(JobsResponse.self, from: data) else {
            throw APIError.network("Couldn't refresh remote jobs right now.")
        }
        if !(200...299).contains(http.statusCode) {
            throw APIError.network(parsed.error ?? "Couldn't refresh remote jobs right now.")
        }
        return parsed
    }

    func previewEmail(_ payload: EmailPreviewRequest) async throws -> EmailPreviewResponse {
        let body = try JSONEncoder().encode(payload)
        let req = try makeRequest(path: "/api/notifications/preview", method: "POST", body: body, includeOrigin: true)
        let (data, res) = try await session.data(for: req)
        guard let http = res as? HTTPURLResponse else {
            throw APIError.network("Couldn't prepare email preview right now.")
        }
        if http.statusCode == 401 { throw APIError.unauthorized }
        guard (200...299).contains(http.statusCode) else {
            throw APIError.network("Couldn't prepare email preview right now.")
        }
        return try JSONDecoder().decode(EmailPreviewResponse.self, from: data)
    }

    func sendEmail(_ payload: SendEmailRequest) async throws -> SendEmailResponse {
        let body = try JSONEncoder().encode(payload)
        let req = try makeRequest(path: "/api/notifications/send", method: "POST", body: body, includeOrigin: true)
        let (data, res) = try await session.data(for: req)
        guard let http = res as? HTTPURLResponse else {
            throw APIError.network("Couldn't send the email right now.")
        }
        if http.statusCode == 401 { throw APIError.unauthorized }
        if http.statusCode == 503 { throw APIError.emailNotConfigured }
        let parsed = try? JSONDecoder().decode(SendEmailResponse.self, from: data)
        guard (200...299).contains(http.statusCode) else {
            throw APIError.network(parsed?.error ?? "Couldn't send the email right now.")
        }
        return parsed ?? SendEmailResponse(sent: 0, jobsIncluded: 0, skipped: 0, failed: 0, deliveryMode: nil, message: nil, error: nil)
    }
}
