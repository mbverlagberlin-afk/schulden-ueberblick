#!/usr/bin/env bash
# Baut und signiert die Store-Version und legt sie als Update bereit. Zusätzliche Gradle-Angaben werden durchgereicht.
set -euo pipefail
cd "$(dirname "$0")/.."
V=$(node scripts/version.mjs)
npx cap sync android >/dev/null
(cd android && ./gradlew "$@" -q assembleDirectRelease)
mkdir -p update; rm -f update/*.apk update/version.json
cp android/app/build/outputs/apk/direct/release/app-direct-release.apk "update/Schuldenblick-$V.apk"
"$(ls -d "$ANDROID_HOME"/build-tools/* | sort -V | tail -1)/apksigner" verify --print-certs "update/Schuldenblick-$V.apk" 2>/dev/null | grep -q "SHA-256 digest: $(cat android/signatur.sha256)" || { echo "Falscher Signaturschlüssel"; exit 1; }
node scripts/release-info.mjs "update/Schuldenblick-$V.apk" update/version.json
echo "Schuldenblick $V liegt in update/"
