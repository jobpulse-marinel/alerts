import SwiftUI

@main
struct JobPulseApp: App {
    init() {
        _ = NotificationManager.shared
        BackgroundSyncManager.register()
        let prefs = KeychainStore.shared.loadPrefs()
        BackgroundSyncManager.schedule(enabled: prefs.backgroundRefreshEnabled)
    }

    var body: some Scene {
        WindowGroup {
            ContentView()
                .preferredColorScheme(.light)
        }
    }
}
