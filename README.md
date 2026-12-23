# Schuldenüberblick

Schuldenbriefe mit der Handykamera erfassen und sehen, wie viel bei wem offen ist und von wann der Stand ist.
Texterkennung und Daten bleiben auf dem Gerät. Es gibt keinen Server und kein Konto.

- **Android:** APK aus demselben Code (Capacitor)
- **Windows:** Web-Version in Edge oder Chrome öffnen und „App installieren“ wählen
- Handy und PC gleichen sich nicht automatisch ab. Übertragen geht über Mehr → Sicherung.

## Entwickeln

    npm install
    npm start              # http://localhost:8080
    npm test               # Auslese-Regeln
    node test/e2e.mjs      # ganzer Ablauf im Browser (braucht Playwright)

`www/` ist die ganze App. `www/js/parse.js` enthält die Regeln für Betrag, Gläubiger, Datum und Aktenzeichen.
Nach Änderungen die Versionsnummer in `www/sw.js` erhöhen, sonst zeigt die Web-Version den alten Stand.

## Android bauen

Braucht Node 24, Java 21 und das Android SDK 37.

    npx cap sync android
    cd android && ./gradlew assembleRelease bundleRelease

Für jede neue Version `versionCode` in `android/app/build.gradle` erhöhen.
Der Signaturschlüssel gehört nicht ins Repository. Erwartet wird `signatur/keystore.properties` neben dem Projektordner
oder der Pfad in `SCHULDEN_KEYSTORE_PROPERTIES`. Ohne denselben Schlüssel lassen sich installierte Apps nicht aktualisieren.
