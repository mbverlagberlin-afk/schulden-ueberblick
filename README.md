# Schuldenüberblick

Schuldenbriefe mit der Handykamera erfassen und sehen, wie viel bei wem offen ist und von wann der Stand ist.
Texterkennung und Daten bleiben auf dem Gerät. Es gibt keinen Server und kein Konto.

Von [OneBerlinMedia](https://oneberlinmedia.de/app-store/).

## Zwei Ausgaben aus einem Code

| | OneAppStore (`direct`) | Google Play (`play`) |
|---|---|---|
| Kennung | `de.onemultimedia.schulden` | `de.onemultimedia.schulden.play` |
| Datei | APK aus dem GitHub-Release | AAB aus dem Build „google-play“ |
| Updates | App prüft täglich und aktualisiert sich selbst | macht Google Play |

## Neue Version veröffentlichen

1. `version` in `package.json` erhöhen und oben in `CHANGELOG.md` einen Abschnitt mit derselben Nummer schreiben.
2. Actions → Android-App → Run workflow → „Diese Version veröffentlichen“.

Vor der Veröffentlichung läuft ein Test auf Android: Kamera, Auslesen, Zurück-Taste, Teilen und Selbst-Update. Schlägt etwas fehl, erscheint kein Release.
Download-Adresse für den Store, immer die neueste Version:
`https://github.com/mbverlagberlin-afk/schulden-ueberblick/releases/latest/download/Schuldenueberblick.apk`

## Signaturschlüssel

Liegt nur in den Repository-Secrets `KEYSTORE_BASE64` und `KEYSTORE_PASSWORD` und als Sicherung beim Unternehmen, nie im Repository.
Ohne genau diesen Schlüssel lassen sich installierte Apps nicht mehr aktualisieren. `android/signatur.sha256` ist sein öffentlicher Fingerabdruck.

## Entwickeln

    npm install
    npm start              # http://localhost:8080
    npm test               # Auslese-Regeln
    node test/e2e.mjs      # Ablauf im Browser (braucht Playwright)
    npx cap sync android && cd android && ./gradlew assembleDirectDebug

Braucht Node 24, Java 21 und das Android SDK 37. `www/` ist die App, `www/js/parse.js` enthält die Regeln für Betrag, Gläubiger, Datum und Aktenzeichen.
