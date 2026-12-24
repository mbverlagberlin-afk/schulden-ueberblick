// Liest aus dem erkannten Text eines Schuldenbriefs die wichtigen Angaben heraus.
// Alles hier sind Vorschläge: Die App zeigt sie immer zur Kontrolle an.

const MONTHS = ['januar', 'februar', 'märz', 'april', 'mai', 'juni', 'juli', 'august', 'september', 'oktober', 'november', 'dezember'];
const pad = (n) => String(n).padStart(2, '0');

export function isoToday(d = new Date()) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
export function addDays(iso, days) {
  const [y, m, d] = iso.split('-').map(Number);
  return isoToday(new Date(y, m - 1, d + days));
}
function makeIso(d, m, y) {
  d = +d; m = +m; y = +y;
  if (y < 100) y += 2000;
  const t = new Date(y, m - 1, d);
  if (t.getMonth() !== m - 1 || t.getDate() !== d || y < 1990 || y > 2100) return null;
  return `${y}-${pad(m)}-${pad(d)}`;
}

/** "1.234,56" -> 123456 (Cent). Gibt null zurück, wenn es kein Betrag ist. */
export function toCents(str) {
  let s = String(str).replace(/[€\s]|EUR|Euro/gi, '');
  if (!s) return null;
  if (/^\d+\.\d{1,2}$/.test(s)) s = s.replace('.', ',');
  if (!/^\d{1,3}(\.\d{3})*(,\d{1,2})?$|^\d+(,\d{1,2})?$/.test(s)) return null;
  const [a, b = ''] = s.replace(/\./g, '').split(',');
  return Number(a) * 100 + Number(b.padEnd(2, '0'));
}

function cleanLines(text) {
  return text.replace(/\r/g, '').replace(/[|]/g, ' ').replace(/[ \t]+/g, ' ').split('\n').map((l) => l.trim()).filter(Boolean);
}

// ---------- Betrag ----------
const TOTAL = [
  [/noch (zu zahlen|offen|zu zahlender)|rest(forderung|betrag|schuld)|verbleibend/i, 14],
  [/gesamt ?-?(forderung|betrag|schuld|saldo|summe|rückstand)/i, 12],
  [/(offene|ausstehende|fällige|rückständige)[rnsm]? (gesamt|rest)?-?(betrag|forderung|summe|saldo)/i, 11],
  [/zu zahlen|zahlbetrag|zahlen sie|überweisen sie|zu überweisen|nachzahlung/i, 9],
  [/insgesamt|noch offen|restforderung|restbetrag|forderungshöhe|forderungsstand|forderungskonto|gesamt\b/i, 9],
  [/\b(saldo|rückstand|rechnungsbetrag|endbetrag|summe)\b/i, 7],
  [/betrag (von|in höhe)|in höhe von/i, 5],
  [/hauptforderung|forderung/i, 3],
];
const PART = /gebühr|zinsen|kosten|auslagen|pauschale|mwst|ust\b|umsatzsteuer|netto|rate\b|raten\b|ratenzahlung|monatlich|bereits gezahlt|zahlungseingang|gutschrift|abzüglich|vergütung|streitwert|gegenstandswert|vergleich|nachlass/i;

export function findAmounts(lines) {
  const re = /(?:(€|EUR)\s*)?(?<![\d.,])(\d{1,3}(?:[. ]\d{3})+|\d{1,7})\s?,\s?(\d{2})(?![\d.,]\d|\d)\s*(€|EUR|Euro)?/gi;
  const found = [];
  lines.forEach((line, i) => {
    let last = 0;
    for (const m of line.matchAll(re)) {
      // "12,50 %" ist ein Zinssatz, kein Betrag
      if (/^\s*(%|prozent)/i.test(line.slice(m.index + m[0].length))) { last = m.index + m[0].length; continue; }
      const cents = toCents(m[2].replace(/ /g, '.') + ',' + m[3]);
      if (!cents) continue;
      const before = line.slice(last, m.index);
      const wraps = !/[a-zäöüß]{3}/i.test(before) || (before.length < 25 && last === 0);
      const context = (wraps && last === 0 && i ? lines[i - 1].slice(-60) + ' ' : '') + before;
      const own = before + ' ' + line.slice(m.index + m[0].length).slice(0, 25);
      let score = m[1] || m[4] ? 2 : 0;
      let hit = 0;
      for (const [k, w] of TOTAL) {
        if (k.test(before)) hit = Math.max(hit, w);
        else if (k.test(context)) hit = Math.max(hit, w - 2);
      }
      score += hit;
      if (PART.test(before)) score -= hit >= 9 ? 1 : 8;
      else if (!hit && PART.test(own)) score -= 4;
      found.push({ cents, score, hit, line: i });
      last = m.index + m[0].length;
    }
  });
  const best = new Map();
  for (const f of found) {
    const e = best.get(f.cents);
    if (!e) best.set(f.cents, { ...f });
    else { e.score = Math.max(e.score, f.score) + 1; e.hit = Math.max(e.hit, f.hit); }
  }
  const list = [...best.values()];
  const max = Math.max(0, ...list.map((f) => f.cents));
  for (const f of list) if (f.cents === max) f.score += 2;
  return list.sort((a, b) => b.score - a.score || b.cents - a.cents);
}

// ---------- Datum ----------
function findDates(text) {
  const out = [];
  const add = (m, d, mo, y) => {
    const iso = makeIso(d, mo, y);
    if (iso) out.push({ iso, index: m.index, before: text.slice(Math.max(0, m.index - 45), m.index).replace(/\s+/g, ' '), end: m.index + m[0].length });
  };
  for (const m of text.matchAll(/(?<![\d.])(\d{1,2})\s?\.\s?(\d{1,2})\s?\.\s?(20\d{2}|\d{2})(?!\d)/g)) add(m, m[1], m[2], m[3]);
  for (const m of text.matchAll(/(?<!\d)(\d{1,2})\.?\s?(januar|februar|märz|maerz|april|mai|juni|juli|august|september|oktober|november|dezember)\s+(20\d{2})/gi)) {
    add(m, m[1], MONTHS.indexOf(m[2].toLowerCase().replace('ae', 'ä')) + 1, m[3]);
  }
  return out.sort((a, b) => a.index - b.index);
}
const DUE_BEFORE = /(bis (spätestens )?(zum|am)?|spätestens( bis)?( zum| am)?|fällig(keit)?( am| zum)?:?|zahlungsziel:?|zahlbar bis|frist( bis)?( zum)?:?|zahlungseingang bis( zum)?)\s*$/i;

export function findLetterDate(text, today = isoToday()) {
  const list = findDates(text)
    .filter((d) => d.iso <= today && !DUE_BEFORE.test(d.before) && !/geb(oren|\.)?( am)?:? *$|geburtsdatum:? *$/i.test(d.before))
    .map((d, i) => {
      let score = -i;
      if (/(datum|briefdatum|stand|\bden|\bam)[:,]? *$/i.test(d.before) && !/rechnungsdatum:? *$/i.test(d.before)) score += 8;
      if (/datum:? *$/i.test(d.before)) score += 4;
      if (/\bvom *$|\bseit( dem)? *$|\bab( dem)? *$/i.test(d.before)) score -= 10;
      return { ...d, score };
    });
  list.sort((a, b) => b.score - a.score);
  return list[0]?.iso ?? null;
}

export function findDue(text, letterDate) {
  for (const d of findDates(text)) {
    if (DUE_BEFORE.test(d.before) && (!letterDate || d.iso >= letterDate)) return { iso: d.iso, computed: false };
  }
  const words = { ein: 1, einer: 1, zwei: 2, drei: 3, vier: 4, sieben: 7, acht: 8, zehn: 10, vierzehn: 14 };
  const m = text.match(/(?:innerhalb|binnen)(?: von)?\s+(\d{1,2}|einer|zwei|drei|vier|sieben|acht|zehn|vierzehn)\s+(tag|woche|werktag)/i);
  if (m && letterDate) {
    const n = Number(m[1]) || words[m[1].toLowerCase()];
    return { iso: addDays(letterDate, n * (/woche/i.test(m[2]) ? 7 : 1)), computed: true };
  }
  return null;
}

// ---------- Aktenzeichen ----------
const REFS = [
  /(?:unser|mein)e?\s+(?:akten|geschäfts)?zeichen/, /akten-?\s?(?:zeichen|nummer|nr\.?)/, /\baz\b\.?/, /inkasso-?(?:nummer|nr\.?)/, /forderungs-?(?:nummer|nr\.?)/,
  /geschäfts-?(?:zeichen|nummer|nr\.?)/, /vorgangs-?(?:nummer|nr\.?)/, /beitragsnummer/, /kassenzeichen/, /steuernummer/, /vertrags-?(?:konto(?:nummer)?|nummer|nr\.?)/,
  /kunden-?\s?(?:nummer|nr\.?)/, /(?:versicherungs|mitglieds)-?(?:nummer|nr\.?)/, /rechnungs-?\s?(?:nummer|nr\.?)/, /referenz(?:nummer)?/, /verwendungszweck/,
];
export function findReference(lines) {
  for (const r of REFS) {
    const re = new RegExp(r.source + String.raw`\s*(?:\([^)]*\))?\s*[:.]?\s*([A-Z0-9][A-Z0-9/.\- ]*)`, 'i');
    for (const line of lines) {
      const m = line.match(re);
      if (!m) continue;
      // Nur Wortteile mit Ziffern behalten, damit "12345 Datum" nicht ganz übernommen wird
      const parts = [];
      for (const w of m[1].trim().split(' ')) {
        if (/\d/.test(w) || (/^[A-Z]{1,4}$/.test(w) && !/^(DATUM|VOM)$/.test(w))) parts.push(w); else break;
      }
      const v = parts.join(' ').replace(/[.\-/ ]+$/, '');
      if (v.replace(/\D/g, '').length >= 4 && !/^\d{1,2}\.\d{1,2}\.\d{2,4}$/.test(v)) return v;
    }
  }
  return '';
}
export const normRef = (s) => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '');

// ---------- Absender ----------
const COLLECTORS = [
  ['EOS Deutscher Inkasso-Dienst', /\bEOS\b/], ['Riverty', /riverty|arvato/i], ['PAIR Finance', /pair\s?finance/i], ['coeo Inkasso', /\bcoeo\b/i],
  ['Creditreform', /creditreform/i], ['REAL Solution Inkasso', /real\s?solution/i], ['KSP Rechtsanwälte', /\bKSP\b/], ['infoscore', /infoscore/i], ['Lowell', /\blowell\b/i],
  ['Intrum', /\bintrum\b/i], ['UNIVERSUM Inkasso', /universum\s+(inkasso|group)/i], ['Tesch Inkasso', /tesch\s+(inkasso|mediafinanz)/i], ['Sirius Inkasso', /sirius\s+inkasso/i],
  ['mediafinanz', /mediafinanz/i], ['Troy', /troy\s?(gmbh|inkasso)/i], ['Diagonal Inkasso', /diagonal\s+(inkasso|gruppe)/i], ['BID Inkasso', /bayerischer inkasso|\bBID\b/],
];
const CREDITORS = [
  ['Beitragsservice (ARD ZDF Deutschlandradio)', /beitragsservice|rundfunkbeitrag/i], ['Klarna', /\bklarna\b/i], ['PayPal', /\bpaypal\b/i], ['Vodafone', /\bvodafone\b/i],
  ['Telekom', /\btelekom\b/i], ['Telefónica (o2)', /telef[oó]nica|\bo2\b/i], ['1&1', /\b1\s?&\s?1\b/], ['OTTO', /\bOTTO\b(?! \w+stra)/], ['Zalando', /zalando/i], ['Amazon', /\bamazon\b/i],
  ['Vattenfall', /vattenfall/i], ['E.ON', /\bE\.ON\b/], ['AOK', /\bAOK\b/], ['Techniker Krankenkasse', /techniker krankenkasse/i], ['BARMER', /\bBARMER\b/i], ['DAK-Gesundheit', /\bDAK\b/],
  ['Deutsche Bahn', /deutsche bahn|db fernverkehr|db vertrieb/i], ['TARGOBANK', /targobank/i], ['Santander', /santander/i], ['Consors Finanz', /consors\s?finanz/i], ['BAUR', /\bBAUR\b/],
];
export const knownNames = [COLLECTORS, CREDITORS].map((l) => l.map(([n]) => n));
const COLLECT_WORD = /inkasso|rechtsanw[aä]lt|kanzlei|forderungsmanagement|receivables/i;
const ORG = /\b(gmbh|mbh|ag|se|kg|kgaa|ohg|ug|e\.? ?g|e\. ?v\.?|bank|sparkasse|stadtwerke|krankenkasse|versicherung|finanzamt|hauptzollamt|jobcenter|familienkasse|stadtkasse|landeskasse|gemeindekasse|justizkasse|amtsgericht|bundesagentur|gerichtsvollzieher(?:in)?)\b|inkasso|rechtsanw[aä]lt|stadtwerke|kasse\b|bezirksamt|studierendenwerk|hausverwaltung/i;

function tidyOrg(s) {
  s = s.split(/\s[·•*–—-]\s|\s·|•|,\s|\s{2,}|\s(?=Postfach|Tel\b|Telefon)/)[0];
  return s.replace(/^(firma|fa\.|die|der|den|das)\s+/i, '').replace(/^[^A-Za-zÄÖÜäöü0-9]+|[^A-Za-zÄÖÜäöüß0-9.)]+$/g, '').trim();
}
const known = (list, s) => list.find(([, re]) => re.test(s))?.[0] || '';

export function findParties(lines) {
  // Bei Inkasso steht der eigentliche Gläubiger hinter Wörtern wie "Auftraggeber"
  let client = '';
  const text = lines.join('\n');
  const flat = lines.join(' ');
  const cm = text.match(/(?:auftraggeber(?:in)?|antragsteller(?:in)?|(?:ur|ursprüngliche[rn]? )?gl[aä]ubiger(?:in)?|mandant(?:in|schaft)?|forderung der(?: firma)?)\s*(?:ist)?\s*[:,]?\s*((?:die|der|firma|fa\.)\s+)*([A-ZÄÖÜ0-9][^\n]{2,70})/i);
  if (cm) {
    client = known(CREDITORS, cm[2]);
    if (!client) {
      const org = cm[2].match(/^(.{2,55}?\b(?:GmbH(?: ?& ?Co\.? ?KG)?|mbH|AG|SE|KG|OHG|UG|eG|e\. ?V\.|Bank|Sparkasse))(?=\W|$)/);
      if (org) client = tidyOrg(org[1]);
      else if (/^(auftraggeber|antragsteller|gl)/i.test(cm[0]) && cm[0].includes(':')) client = tidyOrg(cm[2]);
    }
  }
  const head = lines.slice(0, 14);
  let sender = '';
  for (const l of head) { sender = known(COLLECTORS, l); if (sender) break; }
  if (!sender) {
    let top = 0;
    head.forEach((l, i) => {
      const o = l.match(ORG);
      if (!o || /@|www\.|bankverbindung|IBAN|geehrte/i.test(l)) return;
      const score = 20 - i + (COLLECT_WORD.test(l) ? 6 : 0) - (l.length > 60 ? 4 : 0);
      if (score > top) { top = score; sender = known(CREDITORS, l) || tidyOrg(l); }
    });
  }
  if (!sender) sender = known(CREDITORS, head.join(' ')) || known(COLLECTORS, flat);
  // Gericht und Gerichtsvollzieher stellen nur zu, geschuldet wird dem Antragsteller
  if (client && /gericht/i.test(sender)) return { creditor: client, via: '' };
  const isCollector = !!sender && (COLLECT_WORD.test(sender) || COLLECTORS.some(([n]) => n === sender));
  if (isCollector) {
    if (client && client !== sender) return { creditor: client, via: sender };
    const k = known(CREDITORS, lines.slice(3).join(' '));
    return k ? { creditor: k, via: sender } : { creditor: '', via: sender };
  }
  return { creditor: sender || client || known(CREDITORS, flat), via: '' };
}

// ---------- Art des Schreibens ----------
export const KINDS = {
  rechnung: 'Rechnung', mahnung: 'Mahnung', inkasso: 'Inkasso-Schreiben', mahnbescheid: 'Gerichtlicher Mahnbescheid',
  vollstreckung: 'Vollstreckungsbescheid', pfaendung: 'Pfändung / Gerichtsvollzieher', raten: 'Ratenvereinbarung', sonstiges: 'Sonstiges Schreiben',
};
export function findKind(lines, via) {
  // Der Kopf des Briefs zählt; im Fließtext wird oft nur mit weiteren Schritten gedroht.
  const head = lines.slice(0, 18).filter((l) => l.length < 75).join('\n');
  if (/vollstreckungsbescheid/i.test(head)) return 'vollstreckung';
  if (/mahnbescheid/i.test(head)) return 'mahnbescheid';
  if (/pfändung|gerichtsvollzieher|vollstreckungsankündigung|vermögensauskunft/i.test(head)) return 'pfaendung';
  if (/ratenzahlungsvereinbarung|ratenvereinbarung/i.test(head)) return 'raten';
  if (via) return 'inkasso';
  if (/mahnung|zahlungserinnerung|zahlungsaufforderung|zahlungsverzug/i.test(lines.join(' '))) return 'mahnung';
  if (/rechnung/i.test(head)) return 'rechnung';
  return 'sonstiges';
}

export function parseLetter(text, today = isoToday()) {
  const lines = cleanLines(text);
  const clean = lines.join('\n');
  const amounts = findAmounts(lines);
  const { creditor, via } = findParties(lines);
  const date = findLetterDate(clean, today);
  const due = findDue(clean, date);
  return {
    creditor, via, ref: findReference(lines), kind: findKind(lines, via), date,
    due: due?.iso ?? null, dueComputed: due?.computed ?? false,
    amount: amounts[0]?.cents ?? null, amountSure: (amounts[0]?.hit ?? 0) >= 7,
    amounts: amounts.slice(0, 6).map((a) => a.cents),
  };
}

const normName = (s) => String(s || '').toLowerCase().replace(/\b(gmbh|ag|se|kg|co|mbh|ug|eg|ev|deutschland|inkasso)\b/g, '').replace(/[^a-zäöüß0-9]/g, '');

/** Sucht eine vorhandene Schuld, zu der der Brief gehört. Verhindert doppelte Summen nach einem Gläubigerwechsel. */
export function findMatch(parsed, text, debts) {
  const flat = normRef(text);
  for (const d of debts) {
    for (const r of [d.ref, ...(d.oldRefs || [])]) {
      const n = normRef(r);
      if (n.length >= 6 && (n === normRef(parsed.ref) || flat.includes(n))) return { id: d.id, sure: true };
    }
  }
  const c = normName(parsed.creditor);
  if (c.length < 2) return null;
  const same = debts.filter((d) => normName(d.creditor) === c);
  return same.length ? { id: same[0].id, sure: false } : null;
}
