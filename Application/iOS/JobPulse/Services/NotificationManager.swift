import Foundation
import UIKit
import UserNotifications

@MainActor
final class NotificationManager: NSObject, ObservableObject, UNUserNotificationCenterDelegate {
    static let shared = NotificationManager()

    @Published var authorizationStatus: UNAuthorizationStatus = .notDetermined
    @Published var soundSetting: UNNotificationSetting = .enabled
    @Published var badgeSetting: UNNotificationSetting = .enabled

    override private init() {
        super.init()
        UNUserNotificationCenter.current().delegate = self
    }

    func refreshStatus() async {
        let settings = await UNUserNotificationCenter.current().notificationSettings()
        authorizationStatus = settings.authorizationStatus
        soundSetting = settings.soundSetting
        badgeSetting = settings.badgeSetting
    }

    func requestPermission(provisional: Bool = false) async -> Bool {
        var options: UNAuthorizationOptions = [.alert, .sound, .badge]
        if provisional {
            options.insert(.provisional)
        }
        let granted = (try? await UNUserNotificationCenter.current().requestAuthorization(options: options)) ?? false
        await refreshStatus()
        return granted
    }

    func openSystemSettings() {
        guard let url = URL(string: UIApplication.openNotificationSettingsURLString) else { return }
        UIApplication.shared.open(url)
    }

    func clearBadge() {
        Task {
            try? await UNUserNotificationCenter.current().setBadgeCount(0)
        }
    }

    func sendLocalNotification(id: String, title: String, body: String, playSound: Bool, soundTone: SoundTone, volume: Double, jobId: String? = nil) {
        let content = UNMutableNotificationContent()
        content.title = title
        content.body = body
        if playSound {
            content.sound = .default
        }
        if let jobId {
            content.userInfo["jobId"] = jobId
            content.userInfo["notificationId"] = id
        }
        let request = UNNotificationRequest(identifier: id, content: content, trigger: nil)
        UNUserNotificationCenter.current().add(request)
        if playSound {
            SoundPlayer.shared.play(tone: soundTone, volumePercent: volume)
        }
    }

    func notifyNewMatches(_ items: [NotifItem], prefs: Prefs) {
        guard prefs.pushEnabled, !items.isEmpty else { return }
        guard authorizationStatus == .authorized || authorizationStatus == .provisional else { return }
        for item in items.prefix(5) {
            sendLocalNotification(
                id: item.id,
                title: item.title,
                body: "\(item.company) · \(item.platform) — \(item.reason)",
                playSound: prefs.soundEnabled,
                soundTone: prefs.soundTone,
                volume: prefs.soundVolume,
                jobId: item.jobId
            )
        }
    }

    func sendTestNotification(prefs: Prefs) {
        sendLocalNotification(
            id: "jobpulse-test-\(UUID().uuidString)",
            title: "JobPulse alert preview",
            body: "Notifications and alert sounds are active on this device.",
            playSound: prefs.soundEnabled,
            soundTone: prefs.soundTone,
            volume: prefs.soundVolume
        )
    }

    nonisolated func userNotificationCenter(
        _ center: UNUserNotificationCenter,
        willPresent notification: UNNotification
    ) async -> UNNotificationPresentationOptions {
        return [.banner, .sound, .badge]
    }

    nonisolated func userNotificationCenter(
        _ center: UNUserNotificationCenter,
        didReceive response: UNNotificationResponse
    ) async {
        let info = response.notification.request.content.userInfo
        guard let jobId = info["jobId"] as? String else { return }
        let notificationId = info["notificationId"] as? String ?? response.notification.request.identifier
        await MainActor.run {
            NotificationCenter.default.post(
                name: .jobPulseOpenJob,
                object: nil,
                userInfo: ["jobId": jobId, "notificationId": notificationId]
            )
        }
    }
}

extension Notification.Name {
    static let jobPulseOpenJob = Notification.Name("JobPulseOpenJob")
}
