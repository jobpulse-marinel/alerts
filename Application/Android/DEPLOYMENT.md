# Android Deployment Guide (JobPulse)

This guide covers building, signing, and releasing **JobPulse for Android** to internal testing or Google Play while connected to your live unified Cloudflare Worker backend.

---

## 1. Verify the backend first

Open `<your-backend-url>/api/health` in a browser and confirm:
- `ok: true`
- `authConfigured: true` (all 4 auth secrets + `AUTH_KV` bound on Cloudflare Worker)
- `emailConfigured: true` (optional — required only for sending HTML alert emails)

Confirm your Turnstile widget allows the exact hostname configured in `JOBPULSE_BASE_URL` (for example `alerts-dzx.pages.dev` or your custom domain).

---

## 2. Configure the backend URL

By default, `app/build.gradle.kts` sets:

```kotlin
BuildConfig.JOBPULSE_BASE_URL = "https://jobpulse-alerts.jobpulse.workers.dev"
```

To target a different domain or staging deployment without editing source files, pass a Gradle property:

```bash
./gradlew bundleRelease -PJOBPULSE_BASE_URL=https://jobs.yourdomain.com
```

> Never put `ADMIN_PASSWORD`, `SESSION_SECRET`, `TURNSTILE_SECRET_KEY`, `SMTP_SERVER`, `SMTP_USERNAME`, or `SMTP_PASSWORD` inside `BuildConfig` or Gradle files.

---

## 3. Generate a release signing keystore (once)

Store the keystore outside Git (never commit `.jks` or `.keystore` files):

```bash
keytool -genkeypair -v \
  -keystore ~/jobpulse-upload.jks \
  -alias jobpulse \
  -keyalg RSA -keysize 2048 -validity 10000
```

Configure signing using environment variables (or Android Studio **Build → Generate Signed Bundle / APK**):

- `KEYSTORE_PATH`
- `KEYSTORE_PASSWORD`
- `KEY_ALIAS`
- `KEY_PASSWORD`

---

## 4. Build release APK or App Bundle (AAB)

```bash
cd Application/Android

# Google Play App Bundle (R8 shrinking enabled)
./gradlew bundleRelease -PJOBPULSE_BASE_URL=https://jobpulse-alerts.jobpulse.workers.dev

# Or standalone signed APK for direct testing
./gradlew assembleRelease -PJOBPULSE_BASE_URL=https://jobpulse-alerts.jobpulse.workers.dev
```

Outputs:
- AAB: `app/build/outputs/bundle/release/app-release.aab`
- APK: `app/build/outputs/apk/release/app-release.apk`

---

## 5. Google Play Console checklist

1. Create app **JobPulse** (`com.jobpulse.alerts`).
2. Complete **Data Safety**:
   - Declare email/session used solely for account sign-in (encrypted in transit over HTTPS, stored in Keystore).
   - No third-party ad tracking or analytics SDKs.
3. Upload `app-release.aab` to **Internal testing** first.
4. On a test device (Android 13+):
   - Sign in through the Cloudflare Turnstile WebView.
   - Verify **Settings → Allow notifications** triggers the OS permission dialog.
   - Toggle **Alert sound**, preview **Chime / Ping / Pulse**, and tap **Send test alert**.
   - Create an alert rule, preview its HTML email, and verify **Apply** opens the official HTTPS source site.
   - Confirm **Sign out** revokes the session and clears the encrypted cookie.
5. Promote from Internal testing → Closed testing → Production.

---

## 6. Troubleshooting

| Symptom | Cause | Fix |
| --- | --- | --- |
| App shows "Sign-in isn't ready yet" | Backend auth secrets or `AUTH_KV` missing on Cloudflare Worker | Check `<url>/api/health` and complete Cloudflare Worker setup (see root `DEPLOYMENT.md`). |
| No notifications appear on Android 13+ | `POST_NOTIFICATIONS` denied or channel muted | Tap **System settings** inside the app's **Settings** tab to enable notifications and sound. |
| Sound doesn't play on test alert | Device is in Silent/Vibrate mode or Alert channel is muted | Raise ringer volume or tap **Sound settings** to restore high importance on the **Job Alerts** channel. |
| Background alerts feel delayed | Android Doze / battery optimization throttling `WorkManager` | Android guarantees minimum 15-minute intervals and may defer under battery saver. |
| Release build fails on serialization | R8 stripped serializer metadata | Confirm `app/proguard-rules.pro` is included in the `release` build type. |
