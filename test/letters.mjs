// Erfundene Briefe mit typischem Aufbau
export const letters = [
{ name: 'Mahnung', text: `Vodafone GmbH · Ferdinand-Braun-Platz 1 · 40549 Düsseldorf
Herrn
Max Muster
Beispielweg 7
12345 Musterstadt
Kundennummer: 117 204 558
Rechnungsnummer: 900123456
Datum: 14.08.2026
2. Mahnung
Sehr geehrter Herr Muster,
trotz unserer Zahlungserinnerung vom 21.07.2026 konnten wir keinen Zahlungseingang feststellen.
Rechnung vom 02.06.2026 184,97 €
Mahngebühren 5,00 €
Rücklastschriftkosten 4,00 €
Offener Gesamtbetrag 193,97 €
Bitte überweisen Sie den Betrag bis zum 28.08.2026 auf unser Konto.
IBAN DE12 3456 7890 1234 5678 90`,
expect: { creditor: 'Vodafone', via: '', amount: 19397, date: '2026-08-14', due: '2026-08-28', ref: '117 204 558', kind: 'mahnung', amountSure: true } },
{ name: 'Inkasso', text: `EOS Deutscher Inkasso-Dienst GmbH
Steindamm 71, 20099 Hamburg
Herrn Max Muster
Beispielweg 7
12345 Musterstadt
Aktenzeichen: 26/4471-0983
Hamburg, den 12. November 2026
Forderung der Vodafone GmbH, Kundennummer 117204558
Sehr geehrter Herr Muster,
unsere Auftraggeberin hat uns mit dem Einzug der Forderung beauftragt.
Hauptforderung 184,97 EUR
Zinsen (5,00 % über Basiszinssatz) 3,12 EUR
Inkassokosten 51,50 EUR
Auslagen 10,30 EUR
Gesamtforderung 249,89 EUR
Zahlen Sie bis spätestens 26.11.2026. Alternativ bieten wir eine monatliche Rate von 25,00 EUR an.
Andernfalls werden wir einen gerichtlichen Mahnbescheid beantragen und danach die Pfändung betreiben.`,
expect: { creditor: 'Vodafone', via: 'EOS Deutscher Inkasso-Dienst', amount: 24989, date: '2026-11-12', due: '2026-11-26', ref: '26/4471-0983', kind: 'inkasso' } },
{ name: 'Stadtwerke mit Frist in Tagen', text: `Stadtwerke Musterstadt GmbH
Kundenservice
Frau Erika Muster
Vertragskonto: 4000 338 217
Musterstadt, 03.12.2026
Zahlungserinnerung
Auf Ihrem Konto besteht ein Rückstand in Höhe von
1.284,50 Euro. Bitte begleichen Sie ihn innerhalb von 14 Tagen.
Der monatliche Abschlag beträgt 142,00 Euro.`,
expect: { creditor: 'Stadtwerke Musterstadt GmbH', amount: 128450, date: '2026-12-03', due: '2026-12-17', dueComputed: true, ref: '4000 338 217', kind: 'mahnung' } },
{ name: 'Anwalt mit Mandantin', text: `Kanzlei Berg & Tal Rechtsanwälte
Marktplatz 3, 50667 Köln
Frau Erika Muster
Unser Zeichen: 2026-00812-MB
Datum 01.10.2026
Gläubigerin: Fitnesspark Rheinland GmbH & Co. KG
Sehr geehrte Frau Muster,
Hauptforderung 598,00 €
Zinsen 14,22 €
Rechtsanwaltsvergütung 88,40 €
Summe 700,62 €
abzüglich Zahlung vom 02.09.2026 100,00 €
noch zu zahlen 600,62 €
Zahlbar bis 15.10.2026`,
expect: { creditor: 'Fitnesspark Rheinland GmbH & Co. KG', via: 'Kanzlei Berg & Tal Rechtsanwälte', amount: 60062, date: '2026-10-01', due: '2026-10-15', ref: '2026-00812-MB', kind: 'inkasso' } },
{ name: 'Mahnbescheid', text: `Amtsgericht Wedding
Mahnbescheid
Geschäftsnummer: 26-1234567-0-8
vom 20.11.2026
Antragsteller: Telekom Deutschland GmbH
Hauptforderung 412,10 EUR
Verfahrenskosten 36,00 EUR
Zinsen 9,80 EUR
Gesamtsumme 457,90 EUR`,
expect: { amount: 45790, ref: '26-1234567-0-8', kind: 'mahnbescheid', creditor: 'Telekom', date: '2026-11-20' } },
{ name: 'Beitragsservice', text: `ARD ZDF Deutschlandradio Beitragsservice
50656 Köln
Beitragsnummer 512 334 871
Datum 02.09.2026
Zahlungserinnerung
Ihr Beitragskonto weist einen offenen Betrag in Höhe von 110,16 EUR auf.
Säumniszuschlag 8,00 EUR`,
expect: { creditor: 'Beitragsservice (ARD ZDF Deutschlandradio)', amount: 11016, ref: '512 334 871', date: '2026-09-02', due: null } },
];
