# Number Garden — Android (sideload)

Capacitor shell that wraps the web app in `../site/numbergarden` as a native Android app (`com.stoopidtv.numbergarden`) with its own launcher icon. Intended for installing on a family tablet (for example so iWawa can list it). **Not** published to Google Play from this repo.

## What’s bundled

- Current Number Garden web UI (including Coloring book / blank canvas, Fruit Drop, and tablet landscape behavior)
- Offline cache / content version from `site/numbergarden/update.json` (today: `number-garden-v7`)
- Full `voice/` pack so speech works without a network after install
- Overnight content updater (see below)

Web assets are copied into the Android project at build time via `npx cap sync android` (not committed).

## Overnight website updates

After this APK is installed once, later **website** content at `https://www.stoopidtv.com/numbergarden/` can reach the tablet without another sideload.

| | |
| --- | --- |
| Window | **1:00–5:00 AM America/Chicago** (targets **2:00 AM**) |
| Mechanism | Android **WorkManager** downloads in the background while the app is closed |
| Apply | Writes Capacitor’s persisted `serverBasePath` only — WebView switches on the **next app start**, never mid-play |
| Manifest | `https://www.stoopidtv.com/numbergarden/update.json` (file list + sha256) |
| Offline | Keeps last good local copy / APK bundle if download fails |
| Saves | `localStorage` key `number-garden-v1` (progress, settings, coloring) and Fruit Drop’s `fruitdrop-*` keys are untouched |

If the overnight job is missed (tablet off/offline), a **catch-up** download is enqueued when the app next opens or backgrounds, still applying only on a later launch.

### Parent “check for updates now”

On the home screen, a subtle content-version badge appears **only in the Android app**. Hold it for about **3 seconds** to open a grown-ups overlay that:

1. Shows the current content version
2. Runs `ContentUpdater` immediately (same download path as overnight; outside the 1–5 AM window)
3. Reports checking / downloading / already up to date / ready to apply / error
4. Offers **Restart to apply** when a new pack finished downloading (WebView `localStorage` for `number-garden-v1` and `fruitdrop-*` is kept)

The plain website hides the badge and no-ops if the native plugin is missing. Overnight + catch-up scheduling is unchanged.

Regenerate the manifest when web assets change:

```bash
npm run manifest
```

(`sw.js` `CACHE` value is the content version string.)

## Requirements

- Node.js **≥ 24**
- JDK 17+ (21 is fine)
- Android SDK with Platform **35+** / **37** compileSdk (see `android/variables.gradle`)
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

Output: `numbergarden-android/dist/NumberGarden-1.6.1.apk`

Optional: `NUMBERGARDEN_APK_OUT=/somewhere` to change the output folder.

Unit tests:

```bash
npm run test:android
```

## Install / upgrade on a tablet

1. Copy the APK to the tablet (USB, Drive, email, etc.).
2. Allow install from that source if prompted.
3. Open the APK and install **Number Garden** (upgrading over 1.5.0 keeps saves if the **same keystore** signed both).
4. In iWawa / Kids Mode, add the **Number Garden** app icon to the kids desktop.

Same keystore must be reused for APK upgrades. Website content updates after that do **not** need a new APK.

## CI

`.github/workflows/numbergarden-android.yml` runs unit tests, builds the APK, and uploads artifact `NumberGarden-1.6.1`.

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
| versionName | `1.6.1` |
| versionCode | `7` |
