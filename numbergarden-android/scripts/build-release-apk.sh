#!/usr/bin/env bash
# Build a signed Number Garden release APK for sideloading.
# Requires: Node >=24, Android SDK, JDK 17+, and a keystore via env vars
#   NUMBERGARDEN_KEYSTORE
#   NUMBERGARDEN_KEYSTORE_PASSWORD
#   NUMBERGARDEN_KEY_ALIAS          (default: numbergarden)
#   NUMBERGARDEN_KEY_PASSWORD       (default: same as keystore password)
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
REPO="$(cd "$ROOT/.." && pwd)"
ANDROID_HOME="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-}}"
if [[ -z "${ANDROID_HOME}" ]]; then
  echo "Set ANDROID_HOME to your Android SDK path." >&2
  exit 1
fi
export ANDROID_HOME ANDROID_SDK_ROOT="$ANDROID_HOME"

if [[ -z "${NUMBERGARDEN_KEYSTORE:-}" || -z "${NUMBERGARDEN_KEYSTORE_PASSWORD:-}" ]]; then
  echo "Set NUMBERGARDEN_KEYSTORE and NUMBERGARDEN_KEYSTORE_PASSWORD." >&2
  exit 1
fi

cd "$ROOT"
node scripts/generate-icons.js
npx cap sync android

cd "$ROOT/android"
chmod +x gradlew
./gradlew assembleRelease --no-daemon

APK_SRC="$ROOT/android/app/build/outputs/apk/release/app-release.apk"
if [[ ! -f "$APK_SRC" ]]; then
  echo "Expected APK missing: $APK_SRC" >&2
  exit 1
fi

OUT_DIR="${NUMBERGARDEN_APK_OUT:-$ROOT/dist}"
mkdir -p "$OUT_DIR"
OUT_APK="$OUT_DIR/NumberGarden-1.6.0.apk"
cp -f "$APK_SRC" "$OUT_APK"
sha256sum "$OUT_APK" | tee "$OUT_APK.sha256"

echo "Built: $OUT_APK"
ls -lh "$OUT_APK"
# Quick content checks (coloring + cache bump + voice pack + updater manifest)
unzip -l "$OUT_APK" | grep -E 'assets/public/(coloring\.js|sw\.js|update\.json)|ContentUpdater|NumberGardenApp' | head -30 || true
unzip -p "$OUT_APK" assets/public/sw.js | head -6 || true
unzip -p "$OUT_APK" assets/public/update.json | head -5 || true
