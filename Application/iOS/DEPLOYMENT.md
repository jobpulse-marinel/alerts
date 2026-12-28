# iOS Deployment Guide (JobPulse)

This guide covers signing, archiving, and distributing **JobPulse for iOS** through **TestFlight** and the **App Store** while connected to your live unified Cloudflare Worker backend.

---

## 1. Verify the backend first

Open `<your-backend-url>/api/health` and confirm:
- `ok: true`
- `authConfigured: true` (all 4 required secrets + `AUTH_KV` bound on Cloudflare Worker)
- `emailConfigured: true` (optional — required only to send HTML alert emails)

Confirm your Cloudflare Turnstile widget allowlists the exact hostname set in `JOBPULSE_API_BASE_URL`.

---

## 2. Generate the Xcode project & configure signing

```bash
cd Application/iOS
xcodegen generate
open JobPulse.xcodeproj
```

In Xcode:
1. Select the **JobPulse** target → **Signing & Capabilities**.
2. Choose your Apple Developer **Team** and confirm bundle identifier `com.jobpulse.alerts` (or replace with your own unique reverse-DNS ID).
3. Under **Background Modes**, confirm **Background fetch** is enabled (matches `UIBackgroundModes` and `BGTaskSchedulerPermittedIdentifiers` in `Info.plist`).
4. Verify `JobPulse/Info.plist` → `JOBPULSE_API_BASE_URL` points to your production HTTPS origin (default: `https://jobpulse-alerts.jobpulse.workers.dev`).
5. Verify `JobPulse/PrivacyInfo.xcprivacy` is included in **Build Phases → Copy Bundle Resources**.

> Never embed `ADMIN_PASSWORD`, `SESSION_SECRET`, `TURNSTILE_SECRET_KEY`, `SMTP_SERVER`, `SMTP_USERNAME`, or `SMTP_PASSWORD` inside the iOS bundle.

---

## 3. Archive & upload to TestFlight

1. Select **Any iOS Device (arm64)** as the run destination.
2. Increment `MARKETING_VERSION` / `CURRENT_PROJECT_VERSION` in `project.yml` (or Xcode **General** tab).
3. Choose **Product → Archive**.
4. In the Organizer window, select **Distribute App → TestFlight & App Store → Upload**.
5. Or from CI/CLI with an App Store Connect API key:
   ```bash
   xcodebuild -project JobPulse.xcodeproj \
     -scheme JobPulse \
     -configuration Release \
     -destination 'generic/platform=iOS' \
     -archivePath build/JobPulse.xcarchive \
     archive
   ```

---

## 4. TestFlight & App Store Connect checklist

1. Confirm **App Privacy** matches `PrivacyInfo.xcprivacy`:
   - Data Not Used to Track You.
   - Email/session stored only for sign-in via Keychain.
2. Install from TestFlight on a physical iPhone (iOS 17+):
   - Sign in through the Turnstile `WKWebView`.
   - Open **Settings → Allow** to verify the iOS notification permission prompt (and test **Deliver quietly** if desired).
   - Preview **Chime**, **Ping**, and **Pulse**, adjust volume, and tap **Send test alert**.
   - Create an alert rule, preview its HTML email, and verify **Apply** opens the official HTTPS source site.
   - Verify **Sign out** revokes the server session and clears the Keychain cookie.
3. Submit for App Review once TestFlight verification passes.

---

## 5. Troubleshooting

| Symptom | Cause | Fix |
| --- | --- | --- |
| App shows "Sign-in isn't ready yet" | Backend auth secrets or `AUTH_KV` missing on Cloudflare Worker | Check `<url>/api/health` and complete Cloudflare Worker setup (see root `DEPLOYMENT.md`). |
| Turnstile challenge fails to load | Hostname not allowlisted on Turnstile widget | Add `alerts-dzx.pages.dev` (or your custom domain) to the Turnstile widget settings. |
| Notification sound doesn't play | iPhone Silent switch is on, Focus mode active, or Sounds disabled in iOS Settings | Tap **Settings** inside the app's **Settings** tab and enable **Sounds**; note that **Preview tone** plays regardless of silent switch. |
| Background refresh rarely triggers | iOS schedules `BGAppRefreshTask` opportunistically based on battery and usage | Keep **Background refresh** enabled in both app Settings and iOS Settings → General → Background App Refresh. |
| App Store Connect privacy warning | Missing `PrivacyInfo.xcprivacy` in target resources | Re-run `xcodegen generate` and confirm the privacy manifest is copied into the bundle. |
