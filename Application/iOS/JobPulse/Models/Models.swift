import Foundation

struct Job: Codable, Identifiable, Hashable {
    let id: String
    let title: String
    let company: String
    let platform: String
    let location: String
    let remote: Bool
    let type: String
    let salary: String
    let salarySort: Int
    let postedMins: Int
    let match: Int
    let tags: [String]
    let desc: String
    let category: String
    let applyUrl: String
    let sourceUrl: String
    let postedAt: String?
}

struct AlertItem: Codable, Identifiable, Hashable {
    let id: String
    var keyword: String
    var category: String
    var platform: String
    var jobType: String
    var minSalary: Int
    var frequency: String
    var deliveryMode: String // "per_posting" | "digest"
    var inAppEnabled: Bool
    var emailEnabled: Bool
    var paused: Bool
    var createdAt: String?
}

struct NotifItem: Identifiable, Hashable {
    let id: String
    let jobId: String
    let alertId: String?
    let matchedJobs: [Job]
    let title: String
    let company: String
    let platform: String
    let whenLabel: String
    let reason: String
    let kind: String
}

struct SourceStatus: Codable, Identifiable, Hashable {
    var id: String { name }
    let name: String
    let status: String
    let count: Int
    let error: String?
}

struct SavedEntry: Codable, Identifiable, Hashable {
    var id: String { job.id }
    let recordId: String
    let savedAt: String
    let job: Job
}

enum SoundTone: String, Codable, CaseIterable, Identifiable {
    case chime
    case ping
    case pulse

    var id: String { rawValue }
    var label: String {
        switch self {
        case .chime: return "Chime"
        case .ping: return "Ping"
        case .pulse: return "Pulse"
        }
    }
    var subtitle: String {
        switch self {
        case .chime: return "Gentle two-note bell"
        case .ping: return "Crisp single tone"
        case .pulse: return "Soft double tap"
        }
    }
}

struct Prefs: Codable {
    var platformsOff: [String] = []
    var bellIds: [String] = []
    var readIds: [String] = []
    var dismissedNotifIds: [String] = []
    var appliedIds: [String] = []
    var pushEnabled: Bool = true
    var soundEnabled: Bool = true
    var soundTone: SoundTone = .chime
    var soundVolume: Double = 65
    var backgroundRefreshEnabled: Bool = true
    var defaultSort: String = "newest"
    var profileName: String = ""
    var profileRole: String = ""
    var profileLocation: String = ""
}

struct SessionResponse: Codable {
    let authenticated: Bool?
    let authConfigured: Bool?
    let email: String?
    let sessionExpiresAt: Double?
    let code: String?
    let error: String?
}

struct HealthResponse: Codable {
    let ok: Bool
    let remoteOnly: Bool
    let sourcesCount: Int
    let authConfigured: Bool
    let emailConfigured: Bool
    let timestamp: String?
}

struct JobsResponse: Codable {
    let jobs: [Job]
    let sources: [SourceStatus]
    let updatedAt: String?
    let cachedForSeconds: Int?
    let remoteOnly: Bool?
    let stale: Bool?
    let error: String?
}

struct EmailAlertContext: Codable {
    let keyword: String?
    let category: String?
    let platform: String?
    let frequency: String?
    let deliveryMode: String?
}

struct EmailPreviewRequest: Codable {
    let jobs: [Job]
    let alert: EmailAlertContext?
    let dashboardUrl: String?
}

struct EmailPreviewResponse: Codable {
    let subject: String
    let html: String
    let text: String
    let emailConfigured: Bool
    let defaultRecipientConfigured: Bool?
    let error: String?
}

struct SendEmailRequest: Codable {
    let jobs: [Job]
    let alert: EmailAlertContext?
    let alertId: String?
    let to: String?
    let force: Bool
    let dashboardUrl: String?
}

struct SendEmailResponse: Codable {
    let sent: Int?
    let jobsIncluded: Int?
    let skipped: Int?
    let failed: Int?
    let deliveryMode: String?
    let message: String?
    let error: String?
}

enum JobPulseCatalog {
    static let categories: [String] = [
        "All", "Technology", "Data & Analytics", "Customer Support", "Digital Marketing",
        "Affiliate Marketing", "Email Marketing", "SEO", "Social Media", "Paid Ads / PPC",
        "Content Marketing", "CRM / Automation", "Influencer Marketing", "Sales",
        "Administration & Operations", "Human Resources", "Finance", "Design",
        "Writing", "Legal", "Education", "Healthcare", "Other",
    ]

    static let platforms: [String] = [
        "Remote OK", "Jobicy", "We Work Remotely", "Remotive",
        "Arbeitnow", "Working Nomads", "Himalayas", "NoDesk",
    ]

    static let sourceHosts: [String: Set<String>] = [
        "Remote OK": ["remoteok.com", "www.remoteok.com"],
        "Jobicy": ["jobicy.com", "www.jobicy.com"],
        "We Work Remotely": ["weworkremotely.com", "www.weworkremotely.com"],
        "Remotive": ["remotive.com", "www.remotive.com", "remotive.io"],
        "Arbeitnow": ["arbeitnow.com", "www.arbeitnow.com"],
        "Working Nomads": ["workingnomads.com", "www.workingnomads.com"],
        "Himalayas": ["himalayas.app", "www.himalayas.app"],
        "NoDesk": ["nodesk.co", "www.nodesk.co"],
    ]

    static let platformDescriptions: [String: String] = [
        "Remote OK": "Global remote tech, product, design, and marketing roles.",
        "Jobicy": "Curated remote roles with salary and region tags.",
        "We Work Remotely": "Largest remote-first community job board.",
        "Remotive": "Vetted remote startup positions across engineering and ops.",
        "Arbeitnow": "European and global listings filtered strictly to remote.",
        "Working Nomads": "Remote listings curated for distributed digital professionals.",
        "Himalayas": "Remote companies with timezone and salary transparency.",
        "NoDesk": "Editorial selection of remote-only roles from distributed teams.",
    ]

    static let types: [String] = ["All types", "Full-time", "Part-time", "Contract", "Freelance", "Internship"]

    static let suggestedAlerts: [(keyword: String, category: String)] = [
        ("React", "Technology"),
        ("Customer Support", "Customer Support"),
        ("Marketing", "Digital Marketing"),
        ("Data", "Data & Analytics"),
        ("Design", "Design"),
        ("SEO", "SEO"),
    ]

    struct ExternalBoard: Identifiable {
        var id: String { name }
        let name: String
        let region: String
        let buildURL: (String) -> URL?
    }

    static func encoded(_ q: String) -> String {
        q.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed) ?? ""
    }

    static let externalJobBoards: [ExternalBoard] = [
        ExternalBoard(name: "LinkedIn", region: "Global · Remote") { URL(string: "https://www.linkedin.com/jobs/search/?f_WT=2&keywords=\(encoded($0))") },
        ExternalBoard(name: "Indeed", region: "Philippines · Remote") { URL(string: "https://ph.indeed.com/jobs?q=\(encoded("\($0) remote"))") },
        ExternalBoard(name: "JobStreet", region: "Philippines · Remote") { URL(string: "https://ph.jobstreet.com/jobs?keywords=\(encoded("\($0) remote"))") },
        ExternalBoard(name: "Wellfound", region: "Startups · Remote") { URL(string: "https://wellfound.com/jobs?query=\(encoded($0))") },
        ExternalBoard(name: "Upwork", region: "Freelance · Remote") { URL(string: "https://www.upwork.com/nx/search/jobs/?q=\(encoded($0))") },
        ExternalBoard(name: "OnlineJobs.ph", region: "Philippines · Remote") { URL(string: "https://www.onlinejobs.ph/jobseekers/jobsearch?jobkeyword=\(encoded($0))") },
        ExternalBoard(name: "Glassdoor", region: "Global · Remote") { URL(string: "https://www.glassdoor.com/Job/jobs.htm?sc.keyword=\(encoded("\($0) remote"))") },
        ExternalBoard(name: "Google Jobs", region: "Global · Remote") { URL(string: "https://www.google.com/search?q=\(encoded("\($0) remote jobs"))") },
    ]

    static func postedLabel(_ mins: Int) -> String {
        if mins < 2 { return "Just now" }
        if mins < 60 { return "\(mins)m ago" }
        if mins < 1440 { return "\(Int((Double(mins) / 60.0).rounded()))h ago" }
        return "\(Int((Double(mins) / 1440.0).rounded()))d ago"
    }

    static func safeExternalURL(_ urlString: String, platform: String) -> URL? {
        guard let url = URL(string: urlString), url.scheme?.lowercased() == "https",
              let host = url.host?.lowercased() else { return nil }
        if let allowed = sourceHosts[platform], !allowed.contains(host) { return nil }
        return url
    }

    static func jobMatchesAlert(_ job: Job, alert: AlertItem) -> Bool {
        if alert.platform != "All Platforms" && job.platform != alert.platform { return false }
        if alert.category != "All" && job.category != alert.category { return false }
        if alert.jobType != "All types" && !alert.jobType.isEmpty && job.type != alert.jobType { return false }
        if alert.minSalary > 0 && job.salarySort < alert.minSalary { return false }
        let kw = alert.keyword.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
        if kw.isEmpty { return true }
        let haystack = "\(job.title) \(job.company) \(job.category) \(job.tags.joined(separator: " ")) \(job.desc)".lowercased()
        return haystack.contains(kw)
    }

    static func buildNotifications(
        jobs: [Job],
        alerts: [AlertItem],
        prefs: Prefs,
        newJobIds: Set<String>
    ) -> [NotifItem] {
        let activeAlerts = alerts.filter { !$0.paused && $0.inAppEnabled }
        let off = Set(prefs.platformsOff)
        let dismissed = Set(prefs.dismissedNotifIds)
        let bellCategories = Set(jobs.filter { prefs.bellIds.contains($0.id) }.map(\.category))

        var results: [NotifItem] = []
        var seen = Set<String>()
        var matchedByAlert = Set<String>()

        for alert in activeAlerts where alert.deliveryMode == "digest" {
            let matches = jobs.filter { !off.contains($0.platform) && jobMatchesAlert($0, alert: alert) }
            guard let first = matches.first else { continue }
            let id = "digest:\(alert.id):\(matches.count):\(first.id)"
            matches.forEach { matchedByAlert.insert($0.id) }
            if seen.insert(id).inserted && !dismissed.contains(id) {
                let label = alert.keyword.trimmingCharacters(in: .whitespaces).isEmpty
                    ? (alert.category != "All" ? alert.category : "Remote jobs")
                    : alert.keyword.trimmingCharacters(in: .whitespaces)
                let sourcesCount = Set(matches.map(\.platform)).count
                results.append(NotifItem(
                    id: id,
                    jobId: first.id,
                    alertId: alert.id,
                    matchedJobs: Array(matches.prefix(20)),
                    title: "\(matches.count) remote \(matches.count == 1 ? "match" : "matches") for \(label)",
                    company: "\(sourcesCount) sources",
                    platform: first.platform,
                    whenLabel: postedLabel(first.postedMins),
                    reason: "Digest alert · \(alert.frequency)",
                    kind: "alert"
                ))
            }
        }

        for alert in activeAlerts where alert.deliveryMode != "digest" {
            let matches = jobs.filter { !off.contains($0.platform) && jobMatchesAlert($0, alert: alert) }
            for job in matches.prefix(12) {
                let id = "alert:\(alert.id):\(job.id)"
                matchedByAlert.insert(job.id)
                if seen.insert(id).inserted && !dismissed.contains(id) {
                    let label = alert.keyword.trimmingCharacters(in: .whitespaces).isEmpty ? alert.category : alert.keyword
                    results.append(NotifItem(
                        id: id,
                        jobId: job.id,
                        alertId: alert.id,
                        matchedJobs: [job],
                        title: job.title,
                        company: job.company,
                        platform: job.platform,
                        whenLabel: postedLabel(job.postedMins),
                        reason: "Alert: \(label)",
                        kind: "alert"
                    ))
                }
                if results.count >= 60 { break }
            }
            if results.count >= 60 { break }
        }

        for job in jobs {
            if results.count >= 60 { break }
            if off.contains(job.platform) || matchedByAlert.contains(job.id) { continue }
            if bellCategories.contains(job.category) && !prefs.bellIds.contains(job.id) && job.postedMins <= 1440 {
                let id = "similar:\(job.id)"
                if seen.insert(id).inserted && !dismissed.contains(id) {
                    results.append(NotifItem(
                        id: id, jobId: job.id, alertId: nil, matchedJobs: [job],
                        title: job.title, company: job.company, platform: job.platform,
                        whenLabel: postedLabel(job.postedMins),
                        reason: "Similar to watched \(job.category) role",
                        kind: "watched"
                    ))
                }
                continue
            }
            if newJobIds.contains(job.id) && job.postedMins <= 1440 {
                let id = "new:\(job.id)"
                if seen.insert(id).inserted && !dismissed.contains(id) {
                    results.append(NotifItem(
                        id: id, jobId: job.id, alertId: nil, matchedJobs: [job],
                        title: job.title, company: job.company, platform: job.platform,
                        whenLabel: postedLabel(job.postedMins),
                        reason: "New remote listing on \(job.platform)",
                        kind: "new"
                    ))
                }
            }
        }
        return results
    }
}
