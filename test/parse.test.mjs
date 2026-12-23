import test from 'node:test'; import assert from 'node:assert/strict';
import { parseLetter, findMatch, toCents } from '../www/js/parse.js';
import { summary, totals, addMonths, rateFor, schedule, planStatus } from '../www/js/model.js';
import { letters } from './letters.mjs';
for (const l of letters) test('Brief: ' + l.name, () => {
  const p = parseLetter(l.text, '2026-12-23');
  for (const [k, v] of Object.entries(l.expect)) assert.equal(p[k], v, k);
});
test('Beträge', () => { assert.equal(toCents('1.234,56 €'), 123456); assert.equal(toCents('50'), 5000); assert.equal(toCents('12.50'), 1250); assert.equal(toCents('1.234'), 123400); assert.equal(toCents('abc'), null); assert.equal(toCents('-5'), null); });
test('Gläubigerwechsel wird über das alte Aktenzeichen erkannt', () => {
  const debts = [{ id: 'a', creditor: 'Vodafone', ref: '117 204 558', entries: [] }];
  const l = letters.find((x) => x.name === 'Inkasso');
  assert.deepEqual(findMatch(parseLetter(l.text), l.text, debts), { id: 'a', sure: true });
  assert.equal(findMatch({ creditor: 'vodafone gmbh', ref: '' }, '', debts).sure, false);
});
test('Zahlung zieht ab, neuer Brief ersetzt', () => {
  const e = [{ type: 'letter', amount: 10000, date: '2026-01-01', created: 1 }, { type: 'payment', amount: 3000, date: '2026-02-01', created: 2 }];
  assert.equal(summary({ entries: e }).open, 7000);
  assert.equal(summary({ entries: [...e, { type: 'letter', amount: 8000, date: '2026-03-01', created: 3 }] }).open, 8000);
  assert.equal(totals([{ creditor: 'A', updated: 1, entries: e }, { creditor: 'a', updated: 2, closed: true, entries: e }]).open, 7000);
});
test('Raten: Summe stimmt auf den Cent', () => {
  for (const c of [1, 999, 24989, 128450, 1000000]) for (const n of [3, 12, 36, 120]) { const r = rateFor(c, n), s = schedule(c, r); assert.equal(r * (s.months - 1) + s.last, c); assert.ok(s.months <= n && s.last > 0 && s.last <= r); }
  assert.equal(addMonths('2027-01-31', 1), '2027-02-28'); assert.equal(addMonths('2026-12-15', 13), '2028-01-15');
});
test('Ratenplan folgt den Zahlungen', () => {
  const d = { plan: { rate: 3000, first: '2027-01-31', created: 5 }, entries: [{ type: 'letter', amount: 10000, date: '2026-12-01', created: 1 }] };
  let p = planStatus(d); assert.deepEqual([p.left, p.next, p.end, p.amount], [4, '2027-01-31', '2027-04-30', 3000]);
  d.entries.push(...[6, 7, 8].map((created) => ({ type: 'payment', amount: 3000, date: '2027-02-01', created })));
  p = planStatus(d); assert.deepEqual([p.count, p.left, p.next, p.end, p.amount], [3, 1, '2027-04-30', '2027-04-30', 1000]);
  d.entries.push({ type: 'payment', amount: 1000, date: '2027-04-30', created: 9 }); assert.equal(planStatus(d), null);
});
