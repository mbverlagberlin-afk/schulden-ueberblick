# Schuldenblick

Schuldenbriefe mit der Handykamera erfassen und sehen, wie viel bei wem offen ist und von wann der Stand ist.
Texterkennung und Daten bleiben auf dem Gerät. Es gibt keinen Server und kein Konto.

Von [OneBerlinMedia](https://oneberlinmedia.de/app-store/).

## Zwei Ausgaben aus einem Code

| | OneAppStore (`direct`) | Google Play (`play`) |
|---|---|---|
| Kennung | `de.onemultimedia.schulden` | `de.onemultimedia.schulden` |
| Datei | APK aus `update/` | AAB aus `./gradlew bundlePlayRelease` |
| Updates | App prüft täglich und aktualisiert sich selbst | App prüft täglich, Google Play lädt und installiert |

## Neue Version veröffentlichen

1. `version` in `package.json` erhöhen und oben in `CHANGELOG.md` einen Abschnitt mit derselben Nummer schreiben.
2. `scripts/veroeffentlichen.sh` baut und signiert die APK und legt sie in `update/` ab. Danach committen und pushen.

GitHub prüft Signatur und Prüfsumme und stellt das Update online. Installierte Apps finden es bei der nächsten Suche.
Download-Adresse für den Store, immer die neueste Version: https://mbverlagberlin-afk.github.io/schulden-ueberblick/update/Schuldenblick.apk

## Google Play
`npx cap sync android && cd android && ./gradlew bundlePlayRelease` baut die Fassung für den Play Store. Sie kann dasselbe wie die Fassung von der Webseite, nur Updates lädt und installiert dort Google (`android/app/src/play`).
Zum Hochladen gehört der Schlüssel aus `android/play-key.properties`, der nie ins Repository kommt. Texte, Bilder und Antworten für die Play Console: [`store/play/ANLEITUNG.md`](store/play/ANLEITUNG.md).

## Signaturschlüssel

Liegt nur beim Unternehmen (`signatur/` neben dem Projektordner), nie im Repository.
Ohne genau diesen Schlüssel lassen sich installierte Apps nicht mehr aktualisieren. `android/signatur.sha256` ist sein öffentlicher Fingerabdruck.

## Entwickeln

    npm install
    npm start              # http://localhost:8080
    npm test               # Auslese-Regeln
    node test/e2e.mjs      # Ablauf im Browser (braucht Playwright)
    npx cap sync android && cd android && ./gradlew assembleDirectDebug

Braucht Node 24, Java 21 und das Android SDK 37. `www/` ist die App, `www/js/parse.js` enthält die Regeln für Betrag, Gläubiger, Datum und Aktenzeichen.
