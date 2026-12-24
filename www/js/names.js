// Vorschläge beim Eintragen von Hand. Die ersten Namen erscheinen schon vor dem Tippen.
// Kein Verzeichnis und keine Empfehlung: Jeder andere Name lässt sich frei eintragen.
const list = (s) => s.split('|').map((x) => x.trim()).filter(Boolean);

export const COLLECTOR_NAMES = list(`EOS Deutscher Inkasso-Dienst|Riverty|PAIR Finance|coeo Inkasso|Creditreform|Lowell|Intrum|infoscore|
KSP Rechtsanwälte|UNIVERSUM Inkasso|REAL Solution Inkasso|Tesch Inkasso|Sirius Inkasso|mediafinanz|BID Inkasso|Bad Homburger Inkasso|PRA Group|Troy|Diagonal Inkasso|
accredis Inkasso|ACONTO Inkasso|AKKURAT Inkasso|AKTIVA Kreditorenschutz|Alektum|Ammersee Forderungsmanagement|Amper-Inkasso|Atradius Collections|Bremer Inkasso|breco-Inkasso|
CL Inkasso|Coface|Collectia|Condor Inkasso|Culpa Inkasso|DaH-Inkasso|Data-Med Rheine|Debitor-Inkasso|debitplus|Debtist|DIRECT Inkasso|Direkt Inkasso Glasmeyer|DMI Deutsches Mittelstand Inkasso|dohr Inkasso|
EOS KSI Inkasso|Euro-Invest-Inkasso|Europa Inkasso Service|Eurosolvent|forte Inkasso|Freche's Inkasso|Germania Inkasso-Dienst|GSG Inkasso|HANSA Inkasso|Hanseatische Print & Medien Inkasso|HB Payment|HmcS Forderungsmanagement|HW-Inkasso|
IFA Inkasso und Factoring|IGP Inkasso|IHD Kredit- und Forderungsmanagement|IKA Inkasso|Inkasso 24|Inkasso Becker Wuppertal|Inkasso Kodat|Inkasso Kromer|Inkasso Sieber|Intecredo Inkasso|Jedermann Inkasso|JurCapital|Jusperta|
Kampmann Inkasso|Königs Inkasso|KRUK Deutschland|Lambertus Inkasso|LIQUIDA Inkasso|LIQUIDO Inkasso|LZI Langzeitinkasso|Monitas Inkasso|Paigo|paywise|Plöckl Inkasso|RM Inkasso|Synergie Inkasso|UNIVERSAL Inkasso|WHI-Inkasso|
Rechtsanwalt|Rechtsanwälte|Gerichtsvollzieher`);

export const CREDITOR_NAMES = list(`Telekom|Vodafone|Telefónica (o2)|1&1|Klarna|PayPal|Amazon|OTTO|Beitragsservice (ARD ZDF Deutschlandradio)|
congstar|freenet|mobilcom-debitel|klarmobil|winSIM|simplytel|ALDI TALK|Lidl Connect|ja! mobil|Blau|PŸUR|NetCologne|EWE|M-net|Deutsche Glasfaser|sipgate|STRATO|IONOS|Sky|Netflix|Spotify|DAZN|Disney+|Apple|Google|Microsoft|
Zalando|BAUR|bonprix|Witt Weiden|Schwab|Heine|Klingel|Lidl|Kaufland|ALDI|REWE|EDEKA|Penny|Netto|MediaMarkt|SATURN|eBay|Kleinanzeigen|H&M|ABOUT YOU|C&A|IKEA|OBI|Hornbach|BAUHAUS|toom|Tchibo|QVC|HSE|Temu|SHEIN|AliExpress|Westwing|Home24|XXXLutz|Höffner|Roller|POCO|JYSK|Douglas|dm|Rossmann|Thalia|Weltbild|Deichmann|Conrad|NOTEBOOKSBILLIGER|Lieferando|HelloFresh|
E.ON|Vattenfall|EnBW|RWE|EWE Vertrieb|Yello|eprimo|LichtBlick|Octopus Energy|Tibber|N-ERGIE|MVV Energie|Mainova|RheinEnergie|Süwag|lekker Energie|GASAG|Berliner Stadtwerke|Berliner Wasserbetriebe|BSR|Hamburg Energie|SWM Stadtwerke München|Stadtwerke|Techem|ista|
Sparkasse|Volksbank|Deutsche Bank|Postbank|Commerzbank|comdirect|ING|DKB|N26|TARGOBANK|Santander|Consors Finanz|SWK Bank|Norisbank|HypoVereinsbank|Barclays|Advanzia Bank|American Express|Hanseatic Bank|TeamBank (easyCredit)|Creditplus Bank|BMW Bank|Volkswagen Bank|Mercedes-Benz Bank|Bank11|Bank of Scotland|auxmoney|smava|Ferratum|Vexcash|Cashper|Ratepay|Unzer|Billpay|
AOK|Techniker Krankenkasse|BARMER|DAK-Gesundheit|IKK classic|KKH|KNAPPSCHAFT|hkk|SBK|mhplus|VIACTIV|Mobil Krankenkasse|Allianz|AXA|ERGO|HUK-COBURG|HUK24|Generali|CosmosDirekt|R+V Versicherung|DEVK|Debeka|LVM|VHV|Gothaer|SIGNAL IDUNA|Zurich|HDI|Württembergische|Provinzial|ARAG|ADAC|
Deutsche Bahn|BVG|S-Bahn Berlin|HVV|MVG|KVB|Rheinbahn|FlixBus|SIXT|Europcar|SHARE NOW|MILES|Lime|TIER|Bolt|Uber|Contipark|APCOA|fair parken|Parkdepot|
McFIT|FitX|clever fit|Fitness First|Urban Sports Club|EASYFITNESS|John Reed|INJOY|Parship|ElitePartner|LOVOO|
Finanzamt|Hauptzollamt|Stadtkasse|Gemeindekasse|Landeskasse|Justizkasse|Gerichtskasse|Jobcenter|Bundesagentur für Arbeit|Familienkasse|Unterhaltsvorschusskasse|Bußgeldstelle|Ordnungsamt|Bundesverwaltungsamt (BAföG)|KfW|Studierendenwerk|Rentenversicherung|
Vonovia|Deutsche Wohnen|LEG|degewo|GESOBAU|Gewobag|HOWOGE|STADT UND LAND|WBM|SAGA|Hausverwaltung|Vermieter|Zahnarzt|Arzt|Krankenhaus|Apotheke|Werkstatt|Handwerker|Privatperson`);

const key = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9&+]+/g, ' ').trim();
/** Treffer am Namensanfang zuerst, dann am Wortanfang, dann mitten im Wort. `own` sind schon benutzte Namen. */
export function suggest(names, text, own = [], max = 6) {
  const all = [...new Set([...own.filter(Boolean), ...names])], q = key(text), tight = q.replace(/ /g, '');
  if (!q) return all.slice(0, max);
  const score = (n) => { const k = key(n); return k === q ? 9 : k.startsWith(q) || k.replace(/ /g, '').startsWith(tight) ? 0 : (' ' + k).includes(' ' + q) ? 1 : q.length > 2 && k.includes(q) ? 2 : 9; };
  return all.map((n) => [score(n), n]).filter(([s]) => s < 9).sort((a, b) => a[0] - b[0]).slice(0, max).map(([, n]) => n);
}
