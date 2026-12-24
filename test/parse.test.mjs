import test from 'node:test'; import assert from 'node:assert/strict';
import { parseLetter, findMatch, toCents } from '../www/js/parse.js';
import { summary, totals, addMonths, rateFor, schedule, planStatus, simulate, legalRate, settle, rvgFee, collectionFees } from '../www/js/model.js';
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
test('Zinsen und Gebühren', () => {
  assert.equal(legalRate('2026-12-31').percent, 6.52); assert.equal(legalRate('2027-01-01').percent, 7.02); assert.equal(legalRate('2027-09-01').percent, 7.02);
  // Vergleich mit der Annuitätenformel: 1.200 €, 12 Monate, 7,02 %
  const i = 0.0702 / 12, formula = 120000 * i / (1 - (1 + i) ** -12), r = rateFor(120000, 12, { percent: 7.02 });
  assert.ok(Math.abs(r - formula) <= 1.5, `${r} / ${formula}`);
  for (const c of [{}, { percent: 7.02 }, { fee: 2500, perRate: 150 }, { percent: 12.5, fee: 5000, perRate: 300 }]) for (const n of [1, 3, 12, 60, 120]) {
    const rate = rateFor(98765, n, c), s = simulate(98765, rate, c);
    assert.ok(s.months <= n); assert.equal(rate * (s.months - 1) + s.last, s.total); assert.ok(!simulate(98765, rate - 1, c, n) || rate === Math.ceil(98765 / n));
  }
  assert.equal(simulate(100000, 500, { percent: 7.02 }), null, 'Rate deckt die Zinsen nicht');
});
test('Plan mit Kosten endet auf null und lässt sich sauber beenden', () => {
  const c = { percent: 7.02, fee: 2000, perRate: 100 }, rate = rateFor(120000, 12, c), s = simulate(120000, rate, c);
  const d = { plan: { rate, first: '2027-01-01', created: 5, ...c, base: 120000, costId: 'k' }, entries: [{ id: 'a', type: 'letter', amount: 120000, date: '2026-12-01', created: 1 }, { id: 'k', type: 'cost', amount: s.costs, date: '2026-12-23', created: 5 }] };
  assert.equal(summary(settle(d)).balance, 120000); assert.equal(planStatus(d).left, s.months);
  let n = 0; while (planStatus(d)) { d.entries.push({ type: 'payment', amount: planStatus(d).amount, date: '2027-01-01', created: 10 + n++ }); if (n === 3) { const b = summary(settle(d)).balance; assert.ok(b > 120000 - 3 * rate && b < summary(d).balance); } }
  assert.equal(n, s.months); assert.equal(summary(d).balance, 0);
});
test('Inkassokosten nach RVG', () => {
  // Vollständige Gebührentabelle, Anlage 2 zu § 13 RVG (BGBl. 2025 I Nr. 109)
  const table = '500 51.5 1000 93 1500 134.5 2000 176 3000 235.5 4000 295 5000 354.5 6000 414 7000 473.5 8000 533 9000 592.5 10000 652 13000 707 16000 762 19000 817 22000 872 25000 927 30000 1013 35000 1099 40000 1185 45000 1271 50000 1357 65000 1456.5 80000 1556 95000 1655.5 110000 1755 125000 1854.5 140000 1954 155000 2053.5 170000 2153 185000 2252.5 200000 2352 230000 2492 260000 2632 290000 2772 320000 2912 350000 3052 380000 3192 410000 3332 440000 3472 470000 3612 500000 3752'.split(' ').map(Number);
  for (let i = 0; i < table.length; i += 2) { assert.equal(rvgFee(table[i] * 100), table[i + 1] * 100, `bis ${table[i]}`); if (table[i + 3]) assert.equal(rvgFee(table[i] * 100 + 1), table[i + 3] * 100); }
  // 300 €: 46,35 + 36,05 + 16,48 Auslagen. Allein für die Vereinbarung: 36,05 + 7,21
  assert.deepEqual(collectionFees(30000), { settle: 4326, both: 9888 });
  // 1.200 €: 0,9 x 134,50 = 121,05, 0,7 x 93,00 = 65,10, Auslagen höchstens 20,00
  assert.deepEqual(collectionFees(120000), { settle: 6510, both: 20615 });
  assert.equal(collectionFees(5000).both, 2835 + 3605 + 1288);
});

test('Vorschläge: ohne Doppelte, gleiche Schreibweise wie beim Auslesen, sinnvolle Reihenfolge', async () => {
  const { suggest, COLLECTOR_NAMES, CREDITOR_NAMES } = await import('../www/js/names.js');
  const { knownNames } = await import('../www/js/parse.js');
  for (const [i, l] of [COLLECTOR_NAMES, CREDITOR_NAMES].entries()) {
    assert.equal(new Set(l.map((x) => x.toLowerCase())).size, l.length);
    assert.deepEqual(knownNames[i].filter((n) => !l.includes(n)), []);
  }
  for (const [q, n] of [['vod', 'Vodafone'], ['telefonica', 'Telefónica (o2)'], ['o2', 'Telefónica (o2)'], ['eon', 'E.ON']]) assert.equal(suggest(CREDITOR_NAMES, q)[0], n);
  assert.equal(suggest(COLLECTOR_NAMES, 'homburg')[0], 'Bad Homburger Inkasso');
  assert.deepEqual(suggest(CREDITOR_NAMES, 'Vodafone'), []);
  assert.deepEqual(suggest(['A', 'B'], '', ['B', 'C']), ['B', 'C', 'A']);
});
