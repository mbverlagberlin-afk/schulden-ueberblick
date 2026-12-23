// Rechenregeln: Ein Brief setzt den Stand neu, eine Zahlung zieht ab, Zinsen und Gebühren eines Ratenplans kommen dazu.
export function sortEntries(entries) {
  return [...entries].sort((a, b) => a.date.localeCompare(b.date) || a.created - b.created);
}
export function summary(debt) {
  let balance = 0, asOf = null;
  for (const e of sortEntries(debt.entries)) {
    balance = e.type === 'payment' ? Math.max(0, balance - e.amount) : e.type === 'cost' ? balance + e.amount : e.amount;
    asOf = e.date;
  }
  const open = debt.closed ? 0 : balance;
  return { balance, open, asOf, done: !!debt.closed || balance === 0 };
}
export function daysBetween(a, b) {
  return Math.round((Date.parse(b + 'T12:00Z') - Date.parse(a + 'T12:00Z')) / 864e5);
}
export function totals(debts) {
  let open = 0, count = 0, lastUpdate = null;
  const creditors = new Set();
  for (const d of debts) {
    const s = summary(d);
    if (!s.done) { open += s.open; count++; creditors.add(d.creditor.trim().toLowerCase()); }
    if (!lastUpdate || d.updated > lastUpdate) lastUpdate = d.updated;
  }
  return { open, count, creditors: creditors.size, lastUpdate };
}

// ---------- Ratenzahlung ----------
export const TERMS = [3, 6, 9, 12, 18, 24, 36, 48, 60, 72, 84, 96, 120];
export function addMonths(iso, n) {
  const [y, m, d] = iso.split('-').map(Number);
  const last = new Date(Date.UTC(y, m + n, 0)).getUTCDate();
  return new Date(Date.UTC(y, m - 1 + n, Math.min(d, last))).toISOString().slice(0, 10);
}
// Basiszinssatz nach § 247 BGB laut Bundesbank, ändert sich jeweils am 1. Januar und 1. Juli. Neue Werte hier ergänzen.
export const BASE_RATES = [['2026-07-01', 1.52], ['2027-01-01', 2.02]];
/** Gesetzliche Verzugszinsen für Verbraucher: Basiszinssatz plus 5 Prozentpunkte (§ 288 BGB). */
export function legalRate(iso) {
  const [since, base] = BASE_RATES.findLast(([d]) => d <= iso) || BASE_RATES[0];
  return { since, percent: Math.round((base + 5) * 100) / 100 };
}
// Wertgebühren nach § 13 RVG in Cent: [Wert bis, je angefangene, plus]. Inkassodienste dürfen höchstens so viel ansetzen wie Anwälte (§ 13e RDG).
const RVG_STEPS = [[200000, 50000, 4150], [1000000, 100000, 5950], [2500000, 300000, 5500], [5000000, 500000, 8600], [20000000, 1500000, 9950], [50000000, 3000000, 14000], [Infinity, 5000000, 17500]];
export function rvgFee(value) {
  let fee = 5150, from = 50000;
  for (const [to, step, plus] of RVG_STEPS) {
    if (value <= from) break;
    fee += Math.ceil((Math.min(value, to) - from) / step) * plus; from = to;
  }
  return fee;
}
/**
 * Übliche gesetzliche Obergrenze der Inkassokosten in Cent für eine unbestrittene Forderung, ohne Umsatzsteuer.
 * collect: Geschäftsgebühr 0,9 (Nr. 2300 VV RVG). settle: Gebühr für die Ratenvereinbarung, 0,7 auf den halben Wert (Nr. 1000 VV, § 31b RVG).
 * Dazu die Pauschale für Auslagen von 20 %, höchstens 20 Euro (Nr. 7002 VV RVG), für beide zusammen nur einmal.
 */
export function collectionFees(claim) {
  const collect = Math.round((claim <= 5000 ? 3150 : rvgFee(claim)) * 0.9), settle = Math.round(rvgFee(claim / 2) * 0.7);
  const flat = (x) => Math.min(2000, Math.round(x * 0.2));
  // Sind die Inkassokosten schon berechnet, kommt für die Vereinbarung nur der Rest der Pauschale dazu
  return { settle: settle + flat(collect + settle) - flat(collect), both: collect + settle + flat(collect + settle) };
}
/**
 * Rechnet einen Ratenplan Monat für Monat durch. Jede Rate deckt zuerst Gebühren, dann Zinsen, dann die Schuld (§ 367 BGB).
 * Zinsen fallen nur auf die Schuld an, nicht auf Zinsen oder Gebühren. Gibt null zurück, wenn die Rate nie reicht.
 */
export function simulate(principal, rate, { percent = 0, fee = 0, perRate = 0 } = {}, limit = 600) {
  let left = principal, extra = fee, interest = 0, sumInterest = 0, fees = fee, months = 0, last = 0;
  while (left + extra + interest > 0) {
    if (months >= limit) return null;
    const i = Math.round((left * percent) / 1200);
    interest += i; sumInterest += i; extra += perRate; fees += perRate; months++;
    last = Math.min(rate, left + extra + interest);
    let pay = last;
    for (const part of ['extra', 'interest', 'left']) {
      const v = part === 'extra' ? extra : part === 'interest' ? interest : left, p = Math.min(v, pay);
      pay -= p;
      if (part === 'extra') extra -= p; else if (part === 'interest') interest -= p; else left -= p;
    }
  }
  return { months, last, interest: sumInterest, fees, costs: sumInterest + fees, total: principal + sumInterest + fees };
}
/** Kleinste Rate in Cent, mit der die Schuld samt Zinsen und Gebühren in der Laufzeit bezahlt ist. */
export function rateFor(cents, months, costs = {}) {
  let lo = Math.ceil(cents / months), hi = cents + (costs.fee || 0) + (costs.perRate || 0) * months + Math.ceil((cents * (costs.percent || 0) * months) / 1200) + months;
  while (lo < hi) { const mid = (lo + hi) >> 1; if (simulate(cents, mid, costs, months)) hi = mid; else lo = mid + 1; }
  return lo;
}
/** Beendet den Plan: Von den vorab eingerechneten Kosten bleibt nur, was bis zur letzten bezahlten Rate angefallen ist. */
export function settle(debt) {
  const { plan } = debt;
  if (!plan?.costId) return { ...debt, plan: null };
  const count = planStatus(debt)?.count || 0;
  let accrued = 0;
  if (count) {
    let left = plan.base, open = plan.fee; accrued = plan.fee;
    for (let k = 0; k < count && left > 0; k++) { const c = Math.round((left * plan.percent) / 1200) + plan.perRate; accrued += c; open += c; const p = Math.min(open, plan.rate); open -= p; left -= Math.min(left, plan.rate - p); }
  }
  const entries = debt.entries.map((e) => (e.id === plan.costId ? { ...e, amount: Math.min(e.amount, accrued) } : e)).filter((e) => e.id !== plan.costId || e.amount > 0);
  return { ...debt, plan: null, entries };
}
export function schedule(cents, rate) {
  const months = Math.ceil(cents / rate);
  return { months, last: cents - rate * (months - 1) };
}
/** Stand eines Ratenplans, immer aus den eingetragenen Zahlungen berechnet. */
export function planStatus(debt) {
  const { balance, done } = summary(debt);
  if (!debt.plan || done) return null;
  const { rate, first, created } = debt.plan;
  const paid = debt.entries.filter((e) => e.type === 'payment' && e.created > created).reduce((s, e) => s + e.amount, 0);
  const count = Math.floor(paid / rate), left = schedule(balance, rate).months;
  return { rate, paid, count, left, next: addMonths(first, count), amount: Math.min(rate, balance), end: addMonths(first, count + left - 1), share: paid / (paid + balance) };
}
