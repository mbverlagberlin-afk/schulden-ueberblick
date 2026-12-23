// Rechenregeln: Ein Brief setzt den Stand neu, eine Zahlung zieht ab.
export function sortEntries(entries) {
  return [...entries].sort((a, b) => a.date.localeCompare(b.date) || a.created - b.created);
}
export function summary(debt) {
  let balance = 0, asOf = null;
  for (const e of sortEntries(debt.entries)) {
    balance = e.type === 'payment' ? Math.max(0, balance - e.amount) : e.amount;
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
/** Rate in Cent, aufgerundet. Die letzte Rate ist entsprechend kleiner. */
export const rateFor = (cents, months) => Math.ceil(cents / months);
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
