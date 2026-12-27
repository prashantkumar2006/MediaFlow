# MediaFlow — Android & Google Play Release Guide

`apps/android` wraps MediaFlow with **Capacitor 6** (`com.mediaflow.app`).

## 1. Prerequisites
- Android Studio (with Android SDK 35 & JDK 17)
- Node.js 22+ and pnpm 9+
- Deployed production HTTPS origin (`https://app.yourdomain.com`)

## 2. Build & Sync

```bash
cd mediaflow/apps/android
pnpm install
MEDIAFLOW_ANDROID_SERVER_URL=https://app.yourdomain.com pnpm cap:sync
pnpm cap:open
```

Update `android:host` in `apps/android/android/app/src/main/AndroidManifest.xml` to match your custom domain, and host `/.well-known/assetlinks.json` on your domain with your release SHA-256 certificate fingerprint.

## 3. Generate Release Keystore & Signed AAB

Never commit keystores or `key.properties`!

```bash
keytool -genkey -v -keystore mediaflow-upload.jks -keyalg RSA -keysize 2048 -validity 10000 -alias mediaflow-upload
```

Create `apps/android/android/key.properties` locally:
```properties
storeFile=/absolute/path/to/mediaflow-upload.jks
storePassword=YOUR_STORE_PASSWORD
keyAlias=mediaflow-upload
keyPassword=YOUR_KEY_PASSWORD
```

Build the signed Android App Bundle:
```bash
pnpm android:bundle
# Output: apps/android/android/app/build/outputs/bundle/release/app-release.aab
```

## 4. Google Play Billing Requirement
If digital subscriptions (Pro / Premium) are sold **inside** the Play Store Android app, Google Play policy requires using **Google Play Billing** (not Razorpay Web checkout). Wire the Play Billing plugin to call `POST /api/v1/payments/google-play/verify` with the purchase token and configure `GOOGLE_PLAY_SERVICE_ACCOUNT_JSON_BASE64` on the API server.

## 5. Play Store Submission Checklist
- [ ] Replace placeholder launcher icons and splash assets with final 512×512 PNG icon & 1024×500 feature graphic.
- [ ] Capture real phone/tablet screenshots (light & dark mode).
- [ ] Verify Privacy Policy URL (`https://app.yourdomain.com/legal/privacy`) and Account Deletion path (`Settings → Delete account` — required by Play policy).
- [ ] Complete Data Safety form (declare email, name, user files processed transiently, payment history, IP for security logs).
- [ ] Complete Content Rating questionnaire & minimal permissions review (`INTERNET`, `ACCESS_NETWORK_STATE` only).
- [ ] Run Internal Testing track on real Android devices (back button, offline screen, upload/download flow, OAuth links).
