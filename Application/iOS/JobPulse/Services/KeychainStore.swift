import Foundation
import Security

final class KeychainStore {
    static let shared = KeychainStore()

    private let service = "com.jobpulse.alerts.session"
    private let account = "session_cookie"
    private let defaults = UserDefaults.standard

    private enum Keys {
        static let saved = "jobpulse:saved:v1"
        static let alerts = "jobpulse:alerts:v1"
        static let prefs = "jobpulse:prefs:v1"
        static let seenJobs = "jobpulse:seen-jobs:v1"
        static let notifiedIds = "jobpulse:notified-ids:v1"
    }

    func getSessionCookie() -> String? {
        let query: [String: Any] = [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: service,
            kSecAttrAccount as String: account,
            kSecReturnData as String: true,
            kSecMatchLimit as String: kSecMatchLimitOne,
        ]
        var result: AnyObject?
        let status = SecItemCopyMatching(query as CFDictionary, &result)
        guard status == errSecSuccess, let data = result as? Data else { return nil }
        return String(data: data, encoding: .utf8)
    }

    func saveSessionCookie(_ cookie: String?) {
        let deleteQuery: [String: Any] = [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: service,
            kSecAttrAccount as String: account,
        ]
        SecItemDelete(deleteQuery as CFDictionary)

        guard let cookie, !cookie.isEmpty, let data = cookie.data(using: .utf8) else { return }
        let addQuery: [String: Any] = [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: service,
            kSecAttrAccount as String: account,
            kSecValueData as String: data,
            kSecAttrAccessible as String: kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly,
        ]
        SecItemAdd(addQuery as CFDictionary, nil)
    }

    func loadSaved() -> [String: SavedEntry] { read(Keys.saved, fallback: [:]) }
    func saveSaved(_ value: [String: SavedEntry]) { write(Keys.saved, value: value) }

    func loadAlerts() -> [AlertItem] { read(Keys.alerts, fallback: []) }
    func saveAlerts(_ value: [AlertItem]) { write(Keys.alerts, value: value) }

    func loadPrefs() -> Prefs { read(Keys.prefs, fallback: Prefs()) }
    func savePrefs(_ value: Prefs) { write(Keys.prefs, value: value) }

    func loadSeenJobIds() -> Set<String> { Set(read(Keys.seenJobs, fallback: [String]())) }
    func saveSeenJobIds(_ ids: [String]) { write(Keys.seenJobs, value: Array(ids.prefix(1200))) }

    func loadLastNotifiedIds() -> Set<String> { Set(read(Keys.notifiedIds, fallback: [String]())) }
    func saveLastNotifiedIds(_ ids: [String]) { write(Keys.notifiedIds, value: Array(ids.prefix(800))) }

    func clearWorkspaceData() {
        defaults.removeObject(forKey: Keys.saved)
        defaults.removeObject(forKey: Keys.alerts)
        defaults.removeObject(forKey: Keys.prefs)
        defaults.removeObject(forKey: Keys.seenJobs)
        defaults.removeObject(forKey: Keys.notifiedIds)
    }

    private func read<T: Decodable>(_ key: String, fallback: T) -> T {
        guard let data = defaults.data(forKey: key) else { return fallback }
        return (try? JSONDecoder().decode(T.self, from: data)) ?? fallback
    }

    private func write<T: Encodable>(_ key: String, value: T) {
        if let data = try? JSONEncoder().encode(value) {
            defaults.set(data, forKey: key)
        }
    }
}
