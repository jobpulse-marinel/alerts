import Foundation
import SwiftUI

enum AuthStatus { case checking, signedOut, signedIn, error }
enum AuthErrorKind { case network, setup, unavailable }

@MainActor
final class JobPulseViewModel: ObservableObject {
    @Published var authStatus: AuthStatus = .checking
    @Published var authErrorKind: AuthErrorKind = .network
    @Published var accountEmail: String = ""
    @Published var sessionExpiresAt: Double?

    @Published var jobs: [Job] = []
    @Published var sources: [SourceStatus] = []
    @Published var feedLoading: Bool = false
    @Published var feedError: String?

    @Published var saved: [String: SavedEntry]
    @Published var alerts: [AlertItem]
    @Published var notifications: [NotifItem] = []
    @Published var prefs: Prefs

    @Published var search: String = ""
    @Published var selectedCategory: String = "All"
    @Published var selectedType: String = "All types"
    @Published var sortBySalary: Bool = false

    @Published var emailPreview: EmailPreviewResponse?
    @Published var emailPreviewAlert: AlertItem?
    @Published var emailPreviewJobs: [Job] = []
    @Published var emailBusy: Bool = false
    @Published var toastMessage: String?

    let store: KeychainStore
    let api: JobPulseAPI
    private var lastNewIds: Set<String> = []
    private var lastSuccessfulFeedRefreshAt: Date?

    var unreadCount: Int {
        let read = Set(prefs.readIds)
        return notifications.filter { !read.contains($0.id) }.count
    }

    var filteredJobs: [Job] {
        let q = search.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
        let off = Set(prefs.platformsOff)
        let matching = jobs.filter { job in
            if off.contains(job.platform) { return false }
            if selectedCategory != "All" && job.category != selectedCategory { return false }
            if selectedType != "All types" && job.type != selectedType { return false }
            if q.isEmpty { return true }
            return "\(job.title) \(job.company) \(job.category) \(job.tags.joined(separator: " ")) \(job.desc)"
                .lowercased()
                .contains(q)
        }
        return sortBySalary
            ? matching.sorted { $0.salarySort > $1.salarySort }
            : matching.sorted { $0.postedMins < $1.postedMins }
    }

    init(store: KeychainStore = .shared, api: JobPulseAPI = .shared) {
        self.store = store
        self.api = api
        self.saved = store.loadSaved()
        self.alerts = store.loadAlerts()
        self.prefs = store.loadPrefs()
        Task {
            await NotificationManager.shared.refreshStatus()
            await checkSession()
        }
    }

    func checkSession() async {
        authStatus = .checking
        authErrorKind = .network
        do {
            let res = try await api.checkSession()
            if res.authenticated == true {
                accountEmail = res.email ?? ""
                sessionExpiresAt = res.sessionExpiresAt
                authStatus = .signedIn
                await refreshJobs(silent: false)
            } else {
                accountEmail = ""
                sessionExpiresAt = nil
                authStatus = .signedOut
            }
        } catch APIError.authNotConfigured {
            authErrorKind = .setup
            authStatus = .error
        } catch APIError.authUnavailable {
            authErrorKind = .unavailable
            authStatus = .error
        } catch {
            authErrorKind = .network
            authStatus = .error
        }
    }

    func onSessionCaptured(_ cookieHeader: String) {
        store.saveSessionCookie(cookieHeader)
        Task { await checkSession() }
    }

    func signOut() async {
        await api.logout()
        accountEmail = ""
        sessionExpiresAt = nil
        jobs = []
        notifications = []
        authStatus = .signedOut
        showToast("Signed out.")
    }

    func refreshIfStale() {
        guard authStatus == .signedIn else { return }
        guard Date().timeIntervalSince(lastSuccessfulFeedRefreshAt ?? .distantPast) >= 5 * 60 else { return }
        Task { await refreshJobs(silent: true, force: true) }
    }

    func refreshJobs(silent: Bool = false, force: Bool = true) async {
        if !silent {
            feedLoading = true
            feedError = nil
        }
        do {
            let res = try await api.fetchJobs(force: force)
            let prevSeen = store.loadSeenJobIds()
            let newIds = prevSeen.isEmpty
                ? Set<String>()
                : Set(res.jobs.filter { !prevSeen.contains($0.id) }.map(\.id))
            lastNewIds = newIds
            store.saveSeenJobIds(res.jobs.map(\.id) + Array(prevSeen))

            let built = JobPulseCatalog.buildNotifications(jobs: res.jobs, alerts: alerts, prefs: prefs, newJobIds: newIds)
            if !newIds.isEmpty {
                let already = store.loadLastNotifiedIds()
                let read = Set(prefs.readIds)
                let fresh = built.filter { !already.contains($0.id) && !read.contains($0.id) }
                if !fresh.isEmpty {
                    NotificationManager.shared.notifyNewMatches(fresh, prefs: prefs)
                    store.saveLastNotifiedIds(Array(already) + fresh.map(\.id))
                }
            }

            lastSuccessfulFeedRefreshAt = Date()
            jobs = res.jobs
            sources = res.sources
            notifications = built
            feedLoading = false
            feedError = nil
        } catch APIError.unauthorized {
            store.saveSessionCookie(nil)
            feedLoading = false
            authStatus = .signedOut
            showToast("Session expired. Please sign in again.")
        } catch {
            feedLoading = false
            feedError = error.localizedDescription
        }
    }

    func toggleSaved(_ job: Job) {
        if saved[job.id] != nil {
            saved.removeValue(forKey: job.id)
            showToast("Removed from saved.")
        } else {
            saved[job.id] = SavedEntry(recordId: UUID().uuidString, savedAt: ISO8601DateFormatter().string(from: Date()), job: job)
            showToast("Saved \(job.title).")
        }
        store.saveSaved(saved)
    }

    func toggleApplied(_ jobId: String) {
        if let idx = prefs.appliedIds.firstIndex(of: jobId) {
            prefs.appliedIds.remove(at: idx)
        } else {
            prefs.appliedIds.append(jobId)
        }
        persistPrefs()
    }

    func createAlert(
        keyword: String,
        category: String,
        platform: String = "All Platforms",
        jobType: String = "All types",
        minSalary: Int = 0,
        frequency: String = "Instant",
        deliveryMode: String = "per_posting",
        emailEnabled: Bool = true
    ) {
        let item = AlertItem(
            id: UUID().uuidString,
            keyword: keyword.trimmingCharacters(in: .whitespacesAndNewlines),
            category: category,
            platform: platform,
            jobType: jobType,
            minSalary: minSalary,
            frequency: frequency,
            deliveryMode: deliveryMode,
            inAppEnabled: true,
            emailEnabled: emailEnabled,
            paused: false,
            createdAt: ISO8601DateFormatter().string(from: Date())
        )
        alerts.insert(item, at: 0)
        store.saveAlerts(alerts)
        rebuildNotifications()
        showToast("Alert saved.")
    }

    func updateAlert(
        id: String,
        keyword: String,
        category: String,
        platform: String,
        jobType: String,
        minSalary: Int,
        frequency: String,
        deliveryMode: String,
        emailEnabled: Bool
    ) {
        guard let idx = alerts.firstIndex(where: { $0.id == id }) else { return }
        alerts[idx].keyword = keyword.trimmingCharacters(in: .whitespacesAndNewlines)
        alerts[idx].category = category
        alerts[idx].platform = platform
        alerts[idx].jobType = jobType
        alerts[idx].minSalary = minSalary
        alerts[idx].frequency = frequency
        alerts[idx].deliveryMode = deliveryMode
        alerts[idx].emailEnabled = emailEnabled
        store.saveAlerts(alerts)
        rebuildNotifications()
        showToast("Alert updated.")
    }

    func dismissNotif(_ id: String) {
        if !prefs.dismissedNotifIds.contains(id) {
            prefs.dismissedNotifIds.append(id)
            if prefs.dismissedNotifIds.count > 500 {
                prefs.dismissedNotifIds = Array(prefs.dismissedNotifIds.suffix(500))
            }
            persistPrefs()
        }
    }

    func resetLocalData() {
        store.clearWorkspaceData()
        saved = [:]
        alerts = []
        prefs = Prefs()
        notifications = []
        showToast("Local data cleared.")
    }

    func exportSavedText() -> String {
        let items = saved.values.sorted { $0.savedAt > $1.savedAt }
        let applied = Set(prefs.appliedIds)
        var lines = ["JobPulse Saved Remote Jobs", ""]
        for entry in items {
            let j = entry.job
            let status = applied.contains(j.id) ? " [Applied]" : ""
            lines.append("\(j.title) — \(j.company) (\(j.platform))\(status)")
            lines.append("\(j.salary) · \(j.type) · \(j.location)")
            lines.append(j.applyUrl)
            lines.append("")
        }
        return lines.joined(separator: "\n").trimmingCharacters(in: .whitespacesAndNewlines)
    }

    func toggleAlertPaused(_ alertId: String) {
        if let idx = alerts.firstIndex(where: { $0.id == alertId }) {
            alerts[idx].paused.toggle()
            store.saveAlerts(alerts)
            rebuildNotifications()
        }
    }

    func deleteAlert(_ alertId: String) {
        alerts.removeAll { $0.id == alertId }
        store.saveAlerts(alerts)
        rebuildNotifications()
        showToast("Alert deleted.")
    }

    func togglePlatform(_ name: String) {
        if let idx = prefs.platformsOff.firstIndex(of: name) {
            prefs.platformsOff.remove(at: idx)
        } else {
            prefs.platformsOff.append(name)
        }
        persistPrefs()
    }

    func markRead(_ id: String) {
        if !prefs.readIds.contains(id) {
            prefs.readIds.append(id)
            if prefs.readIds.count > 500 {
                prefs.readIds = Array(prefs.readIds.suffix(500))
            }
            persistPrefs()
        }
    }

    func markAllRead() {
        let merged = Set(prefs.readIds).union(notifications.map(\.id))
        prefs.readIds = Array(merged.prefix(500))
        persistPrefs()
        NotificationManager.shared.clearBadge()
    }

    func saveProfile(name: String, role: String, location: String) {
        prefs.profileName = String(name.trimmingCharacters(in: .whitespacesAndNewlines).prefix(80))
        prefs.profileRole = String(role.trimmingCharacters(in: .whitespacesAndNewlines).prefix(80))
        prefs.profileLocation = String(location.trimmingCharacters(in: .whitespacesAndNewlines).prefix(80))
        persistPrefs()
        showToast("Profile updated.")
    }

    func setBackgroundRefresh(_ enabled: Bool) {
        prefs.backgroundRefreshEnabled = enabled
        persistPrefs()
        BackgroundSyncManager.schedule(enabled: enabled)
    }

    func persistPrefs() {
        store.savePrefs(prefs)
        rebuildNotifications()
    }

    func previewEmail(for alert: AlertItem) async {
        let off = Set(prefs.platformsOff)
        let matched = Array(jobs.filter { !off.contains($0.platform) && JobPulseCatalog.jobMatchesAlert($0, alert: alert) }.prefix(20))
        guard !matched.isEmpty else {
            showToast("No matching jobs yet for this alert.")
            return
        }
        emailBusy = true
        emailPreviewAlert = alert
        emailPreviewJobs = matched
        do {
            emailPreview = try await api.previewEmail(EmailPreviewRequest(
                jobs: matched,
                alert: EmailAlertContext(keyword: alert.keyword, category: alert.category, platform: alert.platform, frequency: alert.frequency, deliveryMode: alert.deliveryMode),
                dashboardUrl: api.origin
            ))
        } catch {
            showToast(error.localizedDescription)
        }
        emailBusy = false
    }

    func sendPreviewEmail(to recipient: String) async {
        guard let alert = emailPreviewAlert, !emailPreviewJobs.isEmpty else { return }
        emailBusy = true
        do {
            let res = try await api.sendEmail(SendEmailRequest(
                jobs: emailPreviewJobs,
                alert: EmailAlertContext(keyword: alert.keyword, category: alert.category, platform: alert.platform, frequency: alert.frequency, deliveryMode: alert.deliveryMode),
                alertId: alert.id,
                to: recipient.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty ? nil : recipient.trimmingCharacters(in: .whitespacesAndNewlines),
                force: false,
                dashboardUrl: api.origin
            ))
            let count = res.jobsIncluded ?? 0
            showToast(res.message ?? "Sent \(count) matching \(count == 1 ? "posting" : "postings").")
        } catch {
            showToast(error.localizedDescription)
        }
        emailBusy = false
    }

    func closeEmailPreview() {
        emailPreview = nil
        emailPreviewAlert = nil
        emailPreviewJobs = []
    }

    func showToast(_ message: String) {
        toastMessage = message
        Task {
            try? await Task.sleep(for: .seconds(3))
            if toastMessage == message {
                toastMessage = nil
            }
        }
    }

    private func rebuildNotifications() {
        notifications = JobPulseCatalog.buildNotifications(jobs: jobs, alerts: alerts, prefs: prefs, newJobIds: lastNewIds)
    }
}
