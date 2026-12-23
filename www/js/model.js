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
