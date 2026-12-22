# Number Garden — Android (sideload)

Capacitor shell that wraps the web app in `../site/numbergarden` as a native Android app (`com.stoopidtv.numbergarden`) with its own launcher icon. Intended for installing on a family tablet (for example so iWawa can list it). **Not** published to Google Play from this repo.

## What’s bundled

- Current Number Garden web UI (including Coloring book / blank canvas and tablet landscape behavior)
- Offline cache `number-garden-v5`
- Full `voice/` pack so speech works without a network after install

Web assets are copied into the Android project at build time via `npx cap sync android` (not committed).

## Requirements

- Node.js **≥ 24**
- JDK 17+ (21 is fine)
- Android SDK with Platform **35** and Build-Tools **35.0.0**
- A release keystore (keep it **out of git**)

## One-time keystore (sideload signing)

```bash
mkdir -p ~/.numbergarden-signing
keytool -genkeypair -v \
  -keystore ~/.numbergarden-signing/numbergarden-release.keystore \
  -alias numbergarden \
  -keyalg RSA -keysize 2048 -validity 10000 \
  -storepass 'YOUR_PASSWORD' -keypass 'YOUR_PASSWORD' \
  -dname 'CN=Number Garden, OU=STOOPID, O=THE STOOPID SHOW, L=Local, ST=NA, C=US'
```

## Build a signed APK

```bash
export ANDROID_HOME=/path/to/android-sdk
export NUMBERGARDEN_KEYSTORE=$HOME/.numbergarden-signing/numbergarden-release.keystore
export NUMBERGARDEN_KEYSTORE_PASSWORD='YOUR_PASSWORD'
export NUMBERGARDEN_KEY_ALIAS=numbergarden

cd numbergarden-android
npm install
npm run build:apk
```

Output: `numbergarden-android/dist/NumberGarden-1.5.0.apk`

Optional: `NUMBERGARDEN_APK_OUT=/somewhere` to change the output folder.

## Install on a tablet

1. Copy the APK to the tablet (USB, Drive, email, etc.).
2. Allow install from that source if prompted.
3. Open the APK and install **Number Garden**.
4. In iWawa / Kids Mode, add the **Number Garden** app icon to the kids desktop.

Same keystore must be reused for later updates if you want Android to treat them as upgrades.

## CI

`.github/workflows/numbergarden-android.yml` builds the APK and uploads it as a workflow artifact named `NumberGarden-1.5.0`.

Optional repository secrets (reuse the same keystore as local sideload builds):

| Secret | Purpose |
| --- | --- |
| `NUMBERGARDEN_KEYSTORE_BASE64` | `base64 -w0` of the `.keystore` file |
| `NUMBERGARDEN_KEYSTORE_PASSWORD` | Keystore password |
| `NUMBERGARDEN_KEY_ALIAS` | Key alias (default `numbergarden`) |

Without those secrets, CI signs with a disposable debug key (fine for a one-off test install; not for long-lived upgrades).

## Version

| Field | Value |
| --- | --- |
| applicationId | `com.stoopidtv.numbergarden` |
| versionName | `1.5.0` |
| versionCode | `5` (aligned with web cache v5) |
