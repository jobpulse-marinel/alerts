# JobPulse for iOS

Native **Swift + SwiftUI (iOS 17+)** app for iPhone and iPad connected to the exact same JobPulse backend and API (`https://jobpulse-alerts.jobpulse.workers.dev` by default).

- **Deployment guide:** [`./DEPLOYMENT.md`](./DEPLOYMENT.md)
- **Shared API overview:** [`../README.md`](../README.md)

## Features

- **Same backend & authentication** — Checks `__Host-jobpulse_session` against `GET /api/auth/session`, signs in via a scoped same-origin `WKWebView` using password verification and email OTP (`POST /api/auth/login`), and signs out cleanly via `POST /api/auth/logout`.
- **Persistent one-year session** — Stores the signed HttpOnly session cookie securely in **iOS Keychain** (`kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly`) across app restarts. The server enforces a fixed 365-day expiry; manual sign-out, revocation, or clearing app data requires a new login.
- **Live remote job feed** — Pulls `GET /api/jobs` across the 8 remote-only sources with native `.searchable`, pull-to-refresh, category & job-type filters, Salary/Newest sort, saved bookmarks (All / To apply / Applied + `ShareLink` export), applied status, and HTTPS host-validated Apply links.
- **Per-posting & digest alerts** — Create, edit, pause, resume, and delete full alert rules (keyword, category, source, job type, min salary, frequency, delivery mode, email toggle), add quick presets, preview escaped HTML alert emails in a JavaScript-disabled `WKWebView`, and send via `POST /api/notifications/send`.
- **Adaptive iPhone & iPad UI** — Uses native `TabView` on compact iPhone screens and `NavigationSplitView` sidebar + adaptive multi-column `LazyVGrid` on iPad and landscape widths, with `Assets.xcassets` (`AppIcon` 1024×1024 RGB + `AccentColor`).
- **Native permissions & alert sounds** —
  - **`UNUserNotificationCenter`** permission request (`[.alert, .sound, .badge]`) plus **Deliver quietly** (`.provisional`) option, initialized at app launch so foreground alerts always display and chime.
  - Synthesized **`Chime`**, **`Ping`**, and **`Pulse`** tones via `AVAudioEngine` matching the web app frequencies, plus volume slider and preview button.
  - Direct shortcut to **iOS Notification Settings** (`UIApplication.openNotificationSettingsURLString`).
  - **Background App Refresh** via `BGAppRefreshTask` (`com.jobpulse.alerts.refresh`) checking for matching remote postings automatically.
- **Privacy manifest included** — Ships with `JobPulse/PrivacyInfo.xcprivacy` declaring `UserDefaults` (`CA92.1`) and zero tracking.
- **Minimalist SwiftUI HIG UI** — Matches the exact JobPulse monochrome palette (`#FAFAFA`, `#FFFFFF`, `#E4E4E7`, `#18181B`), external remote job board directory, swipe-to-dismiss notifications, session expiry display, and local workspace reset.

## Permissions & capabilities

| Capability | Usage | How users control it |
| --- | --- | --- |
| Notifications (`UNUserNotificationCenter`) | Deliver instant or digest job match alerts, badges, and banners | **Allow**, **Deliver quietly**, or **Settings** in the Settings tab |
| Audio (`AVAudioSession` / `AVAudioEngine`) | Play subtle `Chime`, `Ping`, or `Pulse` alert tones | **Alert sound** toggle, tone picker, volume slider, and **Preview tone** |
| Background Modes (`fetch`) | Periodically check `/api/jobs` for new alert matches | **Background refresh** toggle in Settings (and iOS General → Background App Refresh) |

## Requirements

- macOS with **Xcode 15.2+** (or Xcode 16+)
- **iOS 17.0+** simulator or device
- Optional: [XcodeGen](https://github.com/yonaskolb/XcodeGen) (`brew install xcodegen`) to generate `JobPulse.xcodeproj` from `project.yml`

## Run locally

```bash
cd Application/iOS
brew install xcodegen   # if not installed
xcodegen generate
open JobPulse.xcodeproj
```

1. Select your Apple Developer **Team** under **JobPulse → Signing & Capabilities**.
2. To change the backend URL, update `JOBPULSE_API_BASE_URL` in `JobPulse/Info.plist` (default: `https://jobpulse-alerts.jobpulse.workers.dev`).
3. Build and run on an iOS 17+ simulator or device.

## Project structure

```text
Application/iOS/
├── project.yml
├── README.md
├── DEPLOYMENT.md
└── JobPulse/
    ├── Info.plist
    ├── PrivacyInfo.xcprivacy
    ├── JobPulseApp.swift
    ├── Models/Models.swift
    ├── Services/{KeychainStore,JobPulseAPI,SoundPlayer,NotificationManager,BackgroundSyncManager}.swift
    ├── Theme/JobPulseTheme.swift
    ├── ViewModels/JobPulseViewModel.swift
    └── Views/{LoginWebView,PermissionsView,ContentView}.swift
```
