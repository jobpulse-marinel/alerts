# JobPulse Native Mobile Applications

This folder contains the native **Android** and **iOS** companion apps for **JobPulse**. Both apps connect directly to the **exact same backend and API endpoints** as the web app (default: `https://alerts-dzx.pages.dev`, configurable per build) and follow the same minimalist design system, alert rules, and notification sound tones.

| Platform | Folder | Stack | Guides |
| --- | --- | --- | --- |
| **Android** | [`./Android/`](./Android/) | Kotlin, Jetpack Compose, Material 3, OkHttp, WorkManager, AndroidX Security Crypto | [README](./Android/README.md) · [Deployment](./Android/DEPLOYMENT.md) |
| **iOS** | [`./iOS/`](./iOS/) | Swift, SwiftUI (iOS 17+), URLSession, UserNotifications, AVFoundation, BackgroundTasks, Keychain | [README](./iOS/README.md) · [Deployment](./iOS/DEPLOYMENT.md) |

---

## Shared backend & API contract

Both mobile apps consume the exact same Cloudflare Pages Functions (or Express `server.ts`) API:

| Endpoint | Method | Auth | Purpose |
| --- | --- | --- | --- |
| `/api/health` | `GET` | No | Checks `ok`, `remoteOnly`, `sourcesCount`, `authConfigured`, `authReadiness`, `emailConfigured`, `emailReadiness`, `otpConfigured`, and `kvBound` |
| `/api/auth/session` | `GET` | Cookie | Verifies `__Host-jobpulse_session`, returns `authenticated`, `authConfigured`, `email`, and `sessionExpiresAt` (or `code`: `auth_not_configured` / `auth_unavailable`) |
| `/api/auth/login` | `POST` | Same-origin + Turnstile | Completed inside a scoped same-origin WebView/WKWebView so Cloudflare Turnstile (`action: "login"`, matching hostname) and `__Host-jobpulse_session` work identically to web with zero security bypass |
| `/api/auth/logout` | `POST` | Same-origin + Cookie | Revokes server-side KV session and clears local encrypted/Keychain cookie |
| `/api/auth/otp/request` | `POST` | Same-origin (Cookie for `verify`) | Sends a single-use 6-digit OTP code via SMTP (hashed in `AUTH_KV`, 10m TTL, rate-limited) |
| `/api/auth/otp/verify` | `POST` | Same-origin (Cookie for `verify`) | Constant-time verification of the 6-digit OTP code |
| `/api/jobs` | `GET` | Cookie | Aggregates the 8 remote-only job feeds with 15-minute KV caching |
| `/api/notifications/preview` | `POST` | Cookie | Renders escaped HTML + plain-text alert email for `per_posting` or `digest` mode |
| `/api/notifications/send` | `POST` | Same-origin + Cookie | Sends per-posting (up to 5) or digest (up to 20) email alerts via SMTP with 7-day KV deduplication |
| `/api/notifications/test` | `POST` | Same-origin + Cookie | Sends a styled test email over SMTP to verify delivery |

> **Security note:** No secrets, admin passwords, Turnstile secret keys, or SMTP credentials are ever shipped in the Android or iOS app binaries. Session cookies are stored in **Android EncryptedSharedPreferences (Keystore)** and **iOS Keychain**.

---

## Design system parity

Both native apps use the exact JobPulse palette and typography hierarchy:

| Token | Hex | Usage |
| --- | --- | --- |
| Background | `#FAFAFA` | Screen background |
| Surface | `#FFFFFF` | Cards, sheets, bottom bar |
| Surface Subtle | `#F4F4F5` | Secondary chips, pressed states |
| Hairline Border | `#E4E4E7` | Dividers, card outlines |
| Ink (Primary) | `#18181B` | Primary text, buttons, active tab |
| Muted | `#52525B` | Secondary copy |
| Faint | `#71717A` | Metadata, hints |
| Success | `#15803D` | Live indicator, verified state |
| Warning | `#B45309` | Pending permissions / stale cache |
| Danger | `#B91C1C` | Sign out, destructive actions, errors |

---

## Native permissions & capabilities

| Capability | Android | iOS |
| --- | --- | --- |
| **Push / Local Notifications** | Runtime `POST_NOTIFICATIONS` permission (Android 13+) + dedicated notification channels | `UNUserNotificationCenter.requestAuthorization` (`[.alert, .sound, .badge]`) + provisional quiet option |
| **Alert Sounds & Tones** | Synthesized `chime` (E5→B5), `ping` (A5), `pulse` (D5→F#5) via `AudioTrack` + per-tone channels & volume control | Synthesized `chime`, `ping`, `pulse` via `AVAudioEngine` + `AVAudioSession` & volume control |
| **Vibration / Haptics** | Channel vibration toggle respecting system Do Not Disturb | Native iOS notification sound/haptics respecting Silent & Focus modes |
| **Background Refresh** | `WorkManager` periodic sync (minimum 15-minute OS interval) | `BGAppRefreshTask` (`com.jobpulse.alerts.refresh`) |
| **System Settings Shortcuts** | Direct deep link to App Notification & Sound Settings | Direct deep link to `UIApplication.openSettingsURLString` / Notification Settings |
