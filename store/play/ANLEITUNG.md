# Schuldenblick in die Google Play Console bringen

Alles zum Ausfüllen, Schritt für Schritt. Diese Seite kann auch ein Helfer im Browser abarbeiten.
An der App wird nichts geändert: Alle Funktionen und Zugriffe bleiben. Die Zustimmung zu Googles Verträgen und Erklärungen gibt der Besitzer des Kontos selbst.

| | |
|---|---|
| App-Name | Schuldenblick: Schulden ordnen |
| Paketname | `de.onemultimedia.schulden` |
| Version | 1.8.0 (Versionscode 10800) |
| Datei | [Schuldenblick-1.8.0-play.aab](https://raw.githubusercontent.com/mbverlagberlin-afk/eigener-app-store-auf-webseite/app-dateien/Schuldenblick-1.8.0-play.aab) |
| Sprache | Deutsch – de-DE |
| Art | App, kostenlos |
| Kategorie | Finanzen |
| E-Mail | kontakt@oneberlinmedia.de |
| Website | https://oneberlinmedia.de/app-store/ |
| Datenschutzerklärung | https://oneberlinmedia.de/app-store/schuldenblick-datenschutz/ |

## Store-Eintrag

**Kurze Beschreibung**

```
Briefe fotografieren, offene Beträge sehen, Raten planen. Bleibt auf dem Handy.
```

**Vollständige Beschreibung**

```
Schuldenblick bringt Ordnung in Rechnungen, Mahnungen und Inkasso-Schreiben. Sie sehen, wie viel bei wem offen ist und von wann der Stand ist.

BRIEF FOTOGRAFIEREN
• Die App liest Gläubiger, Betrag, Datum und Aktenzeichen aus
• Sie prüfen die Angaben und speichern sie
• Alles lässt sich auch von Hand eintragen

ALLES IM BLICK
• Offener Gesamtbetrag und Betrag je Gläubiger
• Fristen und letzter Stand
• Mehrere Schreiben zur gleichen Schuld gehören zusammen
• Zahlungen eintragen und Erledigtes abhaken

RATEN PLANEN
• Monatsraten für verschiedene Laufzeiten berechnen
• Auf Wunsch mit Zinsen und Gebühren
• Bezahlte Raten abhaken und die nächste Rate sehen

HILFE FINDEN
• Links zu kostenloser Schuldnerberatung und zum Inkasso-Check der Verbraucherzentrale
• Hinweise bei Post vom Gericht

IHRE DATEN BLEIBEN BEI IHNEN
• Fotos, Beträge und Texterkennung bleiben auf dem Gerät
• Kein Konto, keine Auswertung, kein Werbenetzwerk
• Beträge sind beim Öffnen verborgen
• Liste als Tabelle oder Sicherung nur, wenn Sie sie selbst weitergeben

Schuldenblick ist ein Hilfsmittel und keine Rechts- oder Finanzberatung. Die App vergibt oder vermittelt keine Kredite und führt keine Zahlungen aus. Automatisch erkannte Angaben können falsch sein, es gilt immer der Brief. Die App steht in keiner Verbindung zu Behörden, Gerichten oder den verlinkten Beratungsstellen.

Eine App von OneBerlinMedia aus Berlin.
```

**Bilder** (in diesem Ordner)

- App-Symbol: [symbol.png](https://raw.githubusercontent.com/mbverlagberlin-afk/schulden-ueberblick/main/store/play/symbol.png)
- Vorstellungsgrafik: [titelbild.png](https://raw.githubusercontent.com/mbverlagberlin-afk/schulden-ueberblick/main/store/play/titelbild.png)
- Screenshots in dieser Reihenfolge: [1-start](https://raw.githubusercontent.com/mbverlagberlin-afk/schulden-ueberblick/main/store/play/1-start.png), [2-detail](https://raw.githubusercontent.com/mbverlagberlin-afk/schulden-ueberblick/main/store/play/2-detail.png), [3-raten](https://raw.githubusercontent.com/mbverlagberlin-afk/schulden-ueberblick/main/store/play/3-raten.png), [4-verborgen](https://raw.githubusercontent.com/mbverlagberlin-afk/schulden-ueberblick/main/store/play/4-verborgen.png), [5-hilfe](https://raw.githubusercontent.com/mbverlagberlin-afk/schulden-ueberblick/main/store/play/5-hilfe.png)

## App-Inhalte

| Frage | Antwort |
|---|---|
| Werbung | Ja (eigenes Banner auf der Startseite, ohne Werbenetzwerk) |
| App-Zugriff | Alle Funktionen sind ohne besonderen Zugang nutzbar |
| Zielgruppe | Nur „18 Jahre und älter“ |
| Werbe-ID | Nein |
| Nachrichten-App, Behörden-App | Nein |
| Finanzfunktionen | Keine Kredite, keine Kreditvermittlung, kein Bankgeschäft, keine Zahlungen, kein Kauf von Forderungen. Die App ordnet nur eigene Einträge. Wird eine Kategorie für Haushaltsbuch oder persönliche Finanzübersicht angeboten, passt diese, sonst „Keine Finanzfunktionen“. |
| Gesundheit | Keine Gesundheitsfunktionen |

**Altersfreigabe:** Kategorie „Alle anderen App-Typen“. Alle Fragen Nein.

**Datensicherheit:**

- Daten erhoben oder weitergegeben: **Nein**. Briefe, Beträge und Texterkennung bleiben auf dem Gerät.
- Konto: Die App bietet keine Konten an

## Test und Veröffentlichung

1. „Testen“ → „Geschlossener Test“ → Länder Deutschland, Österreich, Schweiz.
2. Tester: E-Mail-Liste „AppVorkoster Schuldenblick“ mit der CSV aus AppVorkoster (WordPress). Rückmeldungen an kontakt@oneberlinmedia.de.
3. Release erstellen, bei der App-Signatur Googles Vorschlag annehmen und die AAB hochladen.
4. Versionshinweise eintragen und zur Überprüfung senden:

```
<de-DE>
Erste Fassung im Play Store. Danke fürs Ausprobieren!
</de-DE>
```

Bei einem privaten Entwicklerkonto, das nach dem 13. November 2023 erstellt wurde, verlangt Google 12 Tester über 14 Tage. Danach lässt sich der Zugriff auf die Produktion beantragen.

## Gut zu wissen

- **Updates:** Die App sucht selbst nach neuen Fassungen. In der Play-Fassung lädt und installiert Google, in der Fassung von der Webseite macht es die App selbst.
- Nur die AAB hochladen, nie die APK von der Webseite.
- Wer die App schon von der Webseite hat, muss sie vor der Play-Fassung entfernen, weil Google anders signiert. Daten in der App gehen dabei verloren, wenn es keine eigene Sicherung gibt.
