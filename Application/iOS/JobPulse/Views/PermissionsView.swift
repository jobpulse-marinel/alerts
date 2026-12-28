import SwiftUI
import UserNotifications

struct PermissionsSectionView: View {
    @ObservedObject var viewModel: JobPulseViewModel
    @ObservedObject var notifications = NotificationManager.shared

    private var isAuthorized: Bool {
        notifications.authorizationStatus == .authorized || notifications.authorizationStatus == .provisional
    }

    private var statusText: String {
        switch notifications.authorizationStatus {
        case .authorized: return "Allowed on this device."
        case .provisional: return "Quiet delivery enabled."
        case .denied: return "Blocked in iOS Settings."
        default: return "Allow JobPulse to alert you when matching roles arrive."
        }
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            // Notifications permission
            VStack(alignment: .leading, spacing: 10) {
                Toggle(isOn: Binding(
                    get: { viewModel.prefs.pushEnabled && isAuthorized },
                    set: { enabled in
                        if enabled && !isAuthorized {
                            Task {
                                let granted = await notifications.requestPermission()
                                viewModel.prefs.pushEnabled = granted
                                viewModel.persistPrefs()
                                if !granted {
                                    viewModel.showToast("Notifications were not enabled. Check iOS Settings to allow them.")
                                }
                            }
                        } else {
                            viewModel.prefs.pushEnabled = enabled
                            viewModel.persistPrefs()
                        }
                    }
                )) {
                    VStack(alignment: .leading, spacing: 2) {
                        Text("Notifications")
                            .font(.system(size: 14, weight: .semibold))
                            .foregroundStyle(JpTheme.ink)
                        Text(statusText)
                            .font(.system(size: 12))
                            .foregroundStyle(notifications.authorizationStatus == .denied ? JpTheme.warn : JpTheme.muted)
                    }
                }
                .tint(JpTheme.ink)

                HStack(spacing: 8) {
                    if !isAuthorized {
                        Button {
                            Task {
                                let granted = await notifications.requestPermission()
                                viewModel.prefs.pushEnabled = granted
                                viewModel.persistPrefs()
                                if !granted {
                                    viewModel.showToast("Notifications were not enabled. Check iOS Settings to allow them.")
                                }
                            }
                        } label: {
                            Label("Allow", systemImage: "bell.badge")
                                .font(.system(size: 12.5, weight: .medium))
                                .padding(.horizontal, 12)
                                .padding(.vertical, 8)
                                .background(JpTheme.ink)
                                .foregroundStyle(.white)
                                .clipShape(RoundedRectangle(cornerRadius: 8, style: .continuous))
                        }

                        Button {
                            Task {
                                let granted = await notifications.requestPermission(provisional: true)
                                viewModel.prefs.pushEnabled = granted
                                viewModel.persistPrefs()
                                if !granted {
                                    viewModel.showToast("Quiet notifications could not be enabled.")
                                }
                            }
                        } label: {
                            Text("Deliver quietly")
                                .font(.system(size: 12.5, weight: .medium))
                                .padding(.horizontal, 12)
                                .padding(.vertical, 8)
                                .background(JpTheme.surfaceSubtle)
                                .foregroundStyle(JpTheme.ink)
                                .clipShape(RoundedRectangle(cornerRadius: 8, style: .continuous))
                        }
                    } else {
                        Button {
                            notifications.sendTestNotification(prefs: viewModel.prefs)
                            viewModel.showToast("Test alert sent.")
                        } label: {
                            Text("Send test alert")
                                .font(.system(size: 12.5, weight: .medium))
                                .padding(.horizontal, 12)
                                .padding(.vertical, 8)
                                .overlay(RoundedRectangle(cornerRadius: 8, style: .continuous).stroke(JpTheme.line, lineWidth: 1))
                                .foregroundStyle(JpTheme.ink)
                        }
                    }

                    Button {
                        notifications.openSystemSettings()
                    } label: {
                        Label("Settings", systemImage: "gear")
                            .font(.system(size: 12.5, weight: .medium))
                            .padding(.horizontal, 12)
                            .padding(.vertical, 8)
                            .overlay(RoundedRectangle(cornerRadius: 8, style: .continuous).stroke(JpTheme.line, lineWidth: 1))
                            .foregroundStyle(JpTheme.ink)
                    }
                }
            }
            .padding(16)

            Divider().background(JpTheme.line)

            // Sound & tone controls
            VStack(alignment: .leading, spacing: 10) {
                Toggle(isOn: Binding(
                    get: { viewModel.prefs.soundEnabled },
                    set: {
                        viewModel.prefs.soundEnabled = $0
                        viewModel.persistPrefs()
                    }
                )) {
                    VStack(alignment: .leading, spacing: 2) {
                        Text("Alert sound")
                            .font(.system(size: 14, weight: .semibold))
                            .foregroundStyle(JpTheme.ink)
                        Text(notifications.soundSetting == .disabled
                             ? "Sounds are turned off in iOS Notification Settings."
                             : "Play a minimalist chime when new matches arrive.")
                            .font(.system(size: 12))
                            .foregroundStyle(notifications.soundSetting == .disabled ? JpTheme.warn : JpTheme.muted)
                    }
                }
                .tint(JpTheme.ink)

                if viewModel.prefs.soundEnabled {
                    HStack(spacing: 8) {
                        ForEach(SoundTone.allCases) { tone in
                            let active = viewModel.prefs.soundTone == tone
                            Button {
                                viewModel.prefs.soundTone = tone
                                viewModel.persistPrefs()
                                SoundPlayer.shared.play(tone: tone, volumePercent: viewModel.prefs.soundVolume, ignoreSilentSwitch: true)
                            } label: {
                                Text(tone.label)
                                    .font(.system(size: 12.5, weight: .medium))
                                    .frame(maxWidth: .infinity)
                                    .padding(.vertical, 8)
                                    .background(active ? JpTheme.ink : JpTheme.surfaceSubtle)
                                    .foregroundStyle(active ? .white : JpTheme.ink)
                                    .clipShape(RoundedRectangle(cornerRadius: 8, style: .continuous))
                            }
                        }
                    }

                    HStack(spacing: 10) {
                        Text("Volume")
                            .font(.system(size: 12))
                            .foregroundStyle(JpTheme.muted)
                        Slider(
                            value: Binding(
                                get: { viewModel.prefs.soundVolume },
                                set: {
                                    viewModel.prefs.soundVolume = $0
                                    viewModel.persistPrefs()
                                }
                            ),
                            in: 0...100
                        )
                        .tint(JpTheme.ink)
                        Text("\(Int(viewModel.prefs.soundVolume))%")
                            .font(.system(size: 12, design: .monospaced))
                            .foregroundStyle(JpTheme.ink)
                    }

                    Button {
                        SoundPlayer.shared.play(tone: viewModel.prefs.soundTone, volumePercent: viewModel.prefs.soundVolume, ignoreSilentSwitch: true)
                    } label: {
                        Label("Preview tone", systemImage: "speaker.wave.2")
                            .font(.system(size: 12.5, weight: .medium))
                            .padding(.horizontal, 12)
                            .padding(.vertical, 8)
                            .overlay(RoundedRectangle(cornerRadius: 8, style: .continuous).stroke(JpTheme.line, lineWidth: 1))
                            .foregroundStyle(JpTheme.ink)
                    }
                }
            }
            .padding(16)

            Divider().background(JpTheme.line)

            // Background App Refresh
            VStack(alignment: .leading, spacing: 4) {
                Toggle(isOn: Binding(
                    get: { viewModel.prefs.backgroundRefreshEnabled },
                    set: { viewModel.setBackgroundRefresh($0) }
                )) {
                    VStack(alignment: .leading, spacing: 2) {
                        Text("Background refresh")
                            .font(.system(size: 14, weight: .medium))
                            .foregroundStyle(JpTheme.ink)
                        Text("Check for matching remote postings automatically.")
                            .font(.system(size: 12))
                            .foregroundStyle(JpTheme.muted)
                    }
                }
                .tint(JpTheme.ink)
            }
            .padding(16)
        }
        .jpCard()
        .task {
            await notifications.refreshStatus()
        }
    }
}
