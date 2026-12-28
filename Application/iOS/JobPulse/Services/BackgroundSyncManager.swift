import BackgroundTasks
import Foundation

enum BackgroundSyncManager {
    static let taskIdentifier = "com.jobpulse.alerts.refresh"

    static func register() {
        BGTaskScheduler.shared.register(forTaskWithIdentifier: taskIdentifier, using: nil) { task in
            guard let refreshTask = task as? BGAppRefreshTask else {
                task.setTaskCompleted(success: false)
                return
            }
            handle(task: refreshTask)
        }
    }

    static func schedule(enabled: Bool) {
        BGTaskScheduler.shared.cancel(taskRequestWithIdentifier: taskIdentifier)
        guard enabled else { return }
        let request = BGAppRefreshTaskRequest(identifier: taskIdentifier)
        request.earliestBeginDate = Date(timeIntervalSinceNow: 15 * 60)
        try? BGTaskScheduler.shared.submit(request)
    }

    private static func handle(task: BGAppRefreshTask) {
        let store = KeychainStore.shared
        let prefs = store.loadPrefs()
        schedule(enabled: prefs.backgroundRefreshEnabled)

        guard prefs.backgroundRefreshEnabled, prefs.pushEnabled,
              let cookie = store.getSessionCookie(), !cookie.isEmpty else {
            task.setTaskCompleted(success: true)
            return
        }

        let work = Task {
            do {
                let response = try await JobPulseAPI.shared.fetchJobs(force: true)
                let prevSeen = store.loadSeenJobIds()
                let newIds = prevSeen.isEmpty
                    ? Set<String>()
                    : Set(response.jobs.filter { !prevSeen.contains($0.id) }.map(\.id))

                let alerts = store.loadAlerts()
                let notifs = JobPulseCatalog.buildNotifications(jobs: response.jobs, alerts: alerts, prefs: prefs, newJobIds: newIds)
                let already = store.loadLastNotifiedIds()
                let fresh = notifs.filter { !already.contains($0.id) && !prefs.readIds.contains($0.id) }

                if !fresh.isEmpty {
                    await NotificationManager.shared.refreshStatus()
                    await MainActor.run {
                        NotificationManager.shared.notifyNewMatches(fresh, prefs: prefs)
                    }
                    store.saveLastNotifiedIds(Array(already) + fresh.map(\.id))
                }
                store.saveSeenJobIds(response.jobs.map(\.id) + Array(prevSeen))
                task.setTaskCompleted(success: true)
            } catch {
                task.setTaskCompleted(success: false)
            }
        }

        task.expirationHandler = {
            work.cancel()
            task.setTaskCompleted(success: false)
        }
    }
}
