# JobPulse for Android

Native **Kotlin + Jetpack Compose + Material 3** Android app connected to the exact same JobPulse backend and API (`https://jobpulse-alerts.jobpulse.workers.dev` by default).

- **Deployment guide:** [`./DEPLOYMENT.md`](./DEPLOYMENT.md)
- **Shared API overview:** [`../README.md`](../README.md)

## Features

- **Same backend & authentication** — Verifies `__Host-jobpulse_session` against `GET /api/auth/session`, signs in through a scoped same-origin WebView using password verification and email OTP (`POST /api/auth/login`), and signs out cleanly via `POST /api/auth/logout`.
- **Persistent one-year session** — Stores the signed HttpOnly session cookie in **Android Keystore (`EncryptedSharedPreferences`)** across app restarts. The server enforces a fixed 365-day expiry; manual sign-out, revocation, or clearing/reinstalling app data requires a new login. Unencrypted backup remains disabled (`android:allowBackup="false"`).
- **Live remote job feed** — Fetches `GET /api/jobs` across the 8 remote-only sources with pull-to-refresh, search, category & job-type filters, Newest/Salary sort, saved bookmarks (All / To apply / Applied + Share export), applied tracking, and HTTPS host-validated Apply links.
- **Per-posting & digest alerts** — Create, edit, pause, resume, and delete full alert rules (keyword, category, source, job type, min salary, frequency, delivery mode, email toggle), tap quick presets, preview HTML email alerts via `POST /api/notifications/preview`, and send via `POST /api/notifications/send`.
- **Responsive phone, foldable & tablet UI** — Automatically switches from bottom `NavigationBar` on phones to a Material 3 `NavigationRail` + multi-column grid on tablets/foldables (`>= 600dp` / `>= 840dp`), with adaptive JobPulse vector/mipmap launcher icons, monochrome status bar icon, and HTTPS-only `network_security_config.xml`.
- **Native permissions & alert sounds** —
  - Runtime **`POST_NOTIFICATIONS`** permission prompt (Android 13+) with inline Allow banner + Settings toggle.
  - Separate **Job Alerts** (high importance, sound & vibration) and **Quiet Job Alerts** (silent) notification channels.
  - Synthesized **`Chime`**, **`Ping`**, and **`Pulse`** tones via `AudioTrack` matching the web app frequencies, plus volume slider and ringer-mode awareness.
  - Direct shortcuts to Android **App Notification Settings** and **Channel Sound Settings**.
  - **Background refresh** via `WorkManager` (minimum 15-minute OS interval) evaluating active alerts and notifying on new matches.
- **Minimalist Material 3 UI** — Uses the exact JobPulse palette (`#FAFAFA`, `#FFFFFF`, `#E4E4E7`, `#18181B`), external remote job board directory, swipe/dismiss notifications, local workspace reset, session expiry display, and clear error states (`Sign-in isn't ready yet`, `Sign-in is temporarily unavailable`, `Couldn't open JobPulse`).

## Permissions requested

| Permission | Reason | When requested |
| --- | --- | --- |
| `INTERNET` / `ACCESS_NETWORK_STATE` | Connect to your JobPulse API | Install time |
| `POST_NOTIFICATIONS` | Deliver matching job alerts (Android 13+) | User tap on **Allow** / **Notifications** toggle |
| `VIBRATE` | Subtle haptic pulse on incoming alert notifications | Install time (toggleable in Settings) |
| `RECEIVE_BOOT_COMPLETED` | Resume scheduled `WorkManager` background sync after restart | Install time (toggleable in Settings) |

## Requirements

- Android Studio **Ladybug (2024.2+)** or newer
- JDK **17**
- Android SDK **API 35** (minSdk **API 26** / Android 8.0+)

## Run locally

1. Open `/Application/Android/` in Android Studio and let Gradle sync.
2. Point to your production or preview backend (default is `https://jobpulse-alerts.jobpulse.workers.dev`):
   - In `gradle.properties`, or on the command line:
     ```bash
     ./gradlew assembleDebug -PJOBPULSE_BASE_URL=https://jobpulse-alerts.jobpulse.workers.dev
     ```
3. Run the `app` configuration on an emulator or physical device.

## Project structure

```text
Application/Android/
├── settings.gradle.kts
├── build.gradle.kts
├── gradle.properties
└── app/
    ├── build.gradle.kts
    ├── proguard-rules.pro
    └── src/main/
        ├── AndroidManifest.xml
        ├── res/values/{colors,strings,themes}.xml
        └── java/com/jobpulse/alerts/
            ├── JobPulseApplication.kt
            ├── MainActivity.kt
            ├── data/{Models,LocalStore,JobPulseApi}.kt
            ├── notifications/{NotificationHelper,SoundPlayer,JobSyncWorker}.kt
            └── ui/
                ├── JobPulseViewModel.kt
                ├── theme/Theme.kt
                └── screens/{LoginWebScreen,PermissionsSheet,JobPulseApp}.kt
```
