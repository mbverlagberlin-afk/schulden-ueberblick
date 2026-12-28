// Durchlauf im Browser mit "fotografierten" Briefen: node test/e2e.mjs [Bilderordner]
import { createRequire } from 'node:module'; import { spawn } from 'node:child_process'; import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import assert from 'node:assert/strict'; import { letters } from './letters.mjs';
const { chromium, devices } = createRequire('/usr/')('playwright');
const out = process.argv[2] || 'test/out'; mkdirSync(out, { recursive: true });
const srv = spawn('node', ['scripts/serve.mjs'], { env: { ...process.env, PORT: 8099 } }); await new Promise((r) => srv.stdout.once('data', r));
const b = await chromium.launch(); let fails = 0;
try {
  const ph = await b.newPage({ viewport: { width: 1500, height: 2000 }, deviceScaleFactor: 1.6 });
  for (const [i, l] of letters.entries()) {
    const rows = l.text.split('\n').map((t) => { const m = t.match(/^(.*?) ([\d.]+,\d\d (?:€|EUR))$/); return m && m[1].length < 45 && !/\d,\d\d/.test(m[1].replace(/\(.*\)/, '')) ? `<div style="display:flex;justify-content:space-between;width:75%"><span>${m[1]}</span><span>${m[2]}</span></div>` : `<div>${t}</div>`; }).join('');
    await ph.setContent(`<body style="margin:0;background:#6b5b4a;height:2000px;overflow:hidden;perspective:3000px"><div style="position:absolute;left:130px;top:70px;width:1000px;height:1700px;padding:80px 110px;background:#f4f1ea;color:#222;font:${27 + (i % 2)}px/1.65 ${i % 2 ? 'serif' : 'sans-serif'};transform:rotate(${[1.5, -2, 1, -1.5, 2, 0.5][i]}deg) rotateX(${4 + i}deg)">${rows}</div><div style="position:absolute;inset:0;background:linear-gradient(${110 + i * 20}deg,rgb(0 0 0/.55),transparent 65%)"></div></body>`);
    await ph.screenshot({ path: `${out}/brief${i}.jpg`, type: 'jpeg', quality: 80 });
  }
  const ctx = await b.newContext({ ...devices['Pixel 7'], locale: 'de-DE', acceptDownloads: true }); const p = await ctx.newPage();
  const ad = { ad: 7, label: 'Eigenwerbung', title: 'Testbanner', url: 'https://oneberlinmedia.de/?zhk_klick=7', seite: 'https://oneberlinmedia.de/?zhk_live=7' }, win = { ad: 8, title: 'Aktion', url: 'https://oneberlinmedia.de/?zhk_klick=8', seite: 'https://oneberlinmedia.de/?zhk_live=8', art: 'popup', nach: 1, pause: 1440 }, hits = [];
  const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'content-type' };
  await ctx.route('https://oneberlinmedia.de/**', (r) => { const u = r.request().url(); if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 200, headers: cors });
    const live = u.match(/zhk_live=(\d)/)?.[1]; if (live) return r.fulfill({ contentType: 'text/html', body: `<body style="margin:0;background:#0b1f44;color:#fff">Banner ${live}<button id="zu" onclick="parent.postMessage({zhk:${live},zu:1},'*')">x</button><script>parent.postMessage({zhk:${live},hoehe:154},'*')</script>` });
    if (u.endsWith('/hit')) hits.push(r.request().postData()); return r.fulfill({ headers: cors, json: u.endsWith('/hit') ? {} : { banner: ad, fenster: win } }); });
  const ext = []; p.on('request', (r) => { if (!/^(http:\/\/localhost:8099|https:\/\/oneberlinmedia\.de\/(\?zhk_live=|wp-json\/)|data:|blob:)/.test(r.url())) ext.push(r.url()); });
  p.on('pageerror', (e) => { fails++; console.log('JS-FEHLER', e.message); }); p.on('console', (m) => { if (m.type() === 'error') { fails++; console.log('KONSOLE', m.text()); } });
  await p.goto('http://localhost:8099/'); await p.waitForSelector('[data-cam]'); await p.waitForFunction(() => document.querySelector('.ad iframe')?.offsetHeight === 154); await p.waitForTimeout(300); await p.screenshot({ path: `${out}/ui-leer.png` });
  assert.deepEqual(hits, ['{"kind":"view","id":7}'], 'Einblendung einmal gezählt');
  await p.waitForSelector('.ad-window.popup.on'); await p.screenshot({ path: `${out}/ui-popup.png` });
  await p.frameLocator('.ad-window iframe').locator('#zu').click(); await p.waitForSelector('.ad-window', { state: 'detached' });
  assert.equal(hits.length, 2, 'Popup einmal gezählt');
  await p.evaluate(() => navigator.serviceWorker.ready); await ctx.setOffline(true); // ab hier ohne Internet
  await p.reload(); await p.waitForSelector('[data-cam]');
  for (const [i, l] of letters.entries()) {
    const t = Date.now();
    await p.setInputFiles('#cam', `${out}/brief${i}.jpg`); await p.waitForSelector('#read');
    if (!i) await p.screenshot({ path: `${out}/ui-seiten.png` });
    await p.click('#read'); await p.waitForSelector('#f', { timeout: 90000 });
    const v = await p.evaluate(() => Object.fromEntries(new FormData(document.querySelector('#f'))));
    const got = { creditor: v.creditor, via: v.via, ref: v.ref, date: v.date, due: v.due || null, kind: v.kind, amount: Math.round(parseFloat(v.amount.replace(/\./g, '').replace(',', '.')) * 100) };
    const bad = Object.entries(l.expect).filter(([k, x]) => k in got && got[k] !== x).map(([k, x]) => `${k}: "${got[k]}" statt "${x}"`);
    fails += bad.length; console.log(bad.length ? 'ABWEICHUNG' : 'ok', l.name, `${Date.now() - t} ms`, bad.join('; '), v.target ? '[zugeordnet]' : '');
    if (bad.length) writeFileSync(`${out}/text${i}.txt`, await p.textContent('pre'));
    if (i === 1) { await p.screenshot({ path: `${out}/ui-pruefen.png`, fullPage: false }); assert.ok(v.target, 'Inkasso der bekannten Schuld zugeordnet'); }
    await p.click('button[type=submit]'); await p.waitForSelector('.hist'); if (i === 1) { await p.waitForSelector('.thumbs img'); await p.waitForTimeout(3600); await p.screenshot({ path: `${out}/ui-detail.png` }); }
    await p.goto('http://localhost:8099/#/'); await p.waitForSelector('.list');
  }
  await p.waitForTimeout(3600); await p.screenshot({ path: `${out}/ui-start.png`, fullPage: true });
  assert.equal(await p.locator('.list .item').count(), 5, 'fünf Schulden, Inkasso nicht doppelt');
  const sum = await p.textContent('.sum strong'); console.log('Summe', sum);
  // Zahlung, Sicherung, Löschen, Einspielen
  await p.click('.item >> nth=0'); await p.click('[data-pay]'); await p.fill('dialog [name=amount]', '84,50'); await p.click('dialog .main'); await p.waitForFunction(() => /1\.200,00/.test(document.querySelector('.sum strong').textContent));
  await p.goto('http://localhost:8099/#/mehr'); await p.screenshot({ path: `${out}/ui-mehr.png`, fullPage: true });
  const [dl] = await Promise.all([p.waitForEvent('download'), p.click('[data-exp]')]); await dl.saveAs(`${out}/sicherung.json`);
  const [c] = await Promise.all([p.waitForEvent('download'), p.click('[data-csv]')]); await c.saveAs(`${out}/liste.csv`); console.log(readFileSync(`${out}/liste.csv`, 'utf8'));
  await p.goto('http://localhost:8099/#/'); await p.click('.item >> nth=0'); await p.click('[data-del]'); await p.click('dialog [value=yes]'); await p.waitForFunction(() => document.querySelectorAll('.list .item').length === 4);
  await p.setInputFiles('#imp', `${out}/sicherung.json`); await p.click('dialog [value=yes]'); await p.waitForFunction(() => document.querySelectorAll('.list .item').length === 5);
  // Von Hand: neue Schuld, Pflichtfelder, Hinweis auf Doppeltes, dann neuer Stand aus der Einzelansicht
  await p.goto('http://localhost:8099/#/'); await p.click('[data-manual]'); await p.click('button[type=submit]'); await p.waitForSelector('#err:not([hidden])');
  await p.fill('[name=creditor]', 'telekom'); await p.fill('[name=amount]', '75'); assert.match(await p.textContent('#thint'), /schon einen Eintrag/); await p.screenshot({ path: `${out}/ui-hand.png` });
  await p.fill('[name=creditor]', 'Zahnarzt Dr. Beispiel'); await p.click('button[type=submit]'); await p.waitForSelector('.hist'); assert.match(await p.textContent('.sum strong'), /75,00/);
  await p.click('[data-manual]'); await p.waitForSelector('#f'); await p.waitForTimeout(300); assert.equal(await p.inputValue('[name=creditor]'), 'Zahnarzt Dr. Beispiel'); await p.fill('[name=amount]', '60,50'); await p.click('button[type=submit]'); await p.waitForFunction(() => /60,50/.test(document.querySelector('.sum strong')?.textContent));
  assert.equal(await p.locator('.hist li').count(), 2); await p.waitForTimeout(3600); await p.screenshot({ path: `${out}/ui-hand-detail.png` });
  await p.goto('http://localhost:8099/#/'); await p.waitForFunction(() => document.querySelectorAll('.list .item').length === 6); await p.screenshot({ path: `${out}/ui-start.png` });
  // Ratenplan: Laufzeit wählen, eigene Rate, speichern, Rate abhaken
  await p.click('.item >> nth=0'); await p.waitForSelector('.hist'); await p.waitForTimeout(3600); await p.click('[data-go^="/raten"]'); await p.waitForSelector('[data-term]');
  await p.click('button[type=submit]'); assert.match(await p.textContent('#result'), /Bitte eine Laufzeit/);
  await p.click('[data-term="36"]'); assert.equal(await p.inputValue('[name=rate]'), '33,34'); assert.match(await p.textContent('#result'), /letzte Rate beträgt 33,10/);
  await p.evaluate(() => scrollTo(0, 0)); await p.waitForTimeout(600); await p.evaluate(() => scrollTo(0, 0)); await p.screenshot({ path: `${out}/ui-raten.png` });
  await p.fill('[name=months]', '10'); assert.equal(await p.inputValue('[name=rate]'), '120,00'); await p.fill('[name=rate]', '100'); assert.equal(await p.inputValue('[name=months]'), '12');
  await p.click('button[type=submit]'); await p.waitForSelector('[data-rate]'); await p.click('[data-rate]'); await p.click('dialog [value=yes]'); await p.waitForFunction(() => /1\.100,00/.test(document.querySelector('.sum strong').textContent));
  assert.match(await p.textContent('.card'), /Noch 11 Raten/); await p.waitForTimeout(3600); await p.screenshot({ path: `${out}/ui-plan.png` });
  await p.goto('http://localhost:8099/#/'); await p.waitForSelector('.list'); assert.match(await p.textContent('.sum'), /100,00.*Raten im Monat/s); await p.screenshot({ path: `${out}/ui-start.png` });
  // Zinsen und Gebühren
  await p.click('.item >> nth=0'); await p.click('[data-go^="/raten"]'); await p.waitForSelector('[data-term]');
  assert.match(await p.textContent('#result'), /11 Monate lang 100,00/);
  await p.fill('[name=first]', '2027-01-01'); await p.selectOption('[name=mode]', 'legal'); assert.match(await p.textContent('[name=mode] option:checked'), /7,02 %/);
  await p.selectOption('[name=feeMode]', 'both'); await p.fill('[name=claim]', '300'); await p.click('[data-term="12"]'); assert.match(await p.textContent('#result'), /Gebühren 98,88/);
  await p.fill('[name=claim]', ''); assert.match(await p.textContent('#result'), /Bitte die ursprüngliche Forderung/); await p.fill('[name=claim]', '1000'); await p.waitForTimeout(600); await p.evaluate(() => scrollTo(0, 0)); await p.screenshot({ path: `${out}/ui-inkasso.png` });
  await p.selectOption('[name=feeMode]', 'own'); await p.fill('[name=fee]', '25'); await p.click('[data-term="12"]'); assert.match(await p.textContent('#result'), /Zinsen .*Gebühren 25,00.*Insgesamt/s); console.log((await p.textContent('#result')).replace(/\s+/g, ' '));
  await p.waitForTimeout(600); await p.evaluate(() => scrollTo(0, 0)); await p.screenshot({ path: `${out}/ui-zins.png` }); await p.evaluate(() => scrollTo(0, 9999)); await p.waitForTimeout(200); await p.screenshot({ path: `${out}/ui-zins2.png` });
  await p.selectOption('[name=mode]', 'own'); await p.fill('[name=percent]', 'abc'); assert.match(await p.textContent('#result'), /als Zahl/); await p.fill('[name=percent]', '5,5');
  await p.click('button[type=submit]'); await p.waitForSelector('[data-rate]'); assert.match(await p.textContent('.hist'), /Zinsen und Gebühren laut Ratenplan/); await p.waitForTimeout(3600); await p.evaluate(() => scrollTo(0, 250)); await p.screenshot({ path: `${out}/ui-zins3.png` });
  await p.click('[data-noplan]'); await p.click('dialog [value=yes]'); await p.waitForFunction(() => /1\.100,00/.test(document.querySelector('.sum strong').textContent));
  // Vorschläge für Firmen und Inkassobüros
  await p.goto('http://localhost:8099/#/'); await p.click('[data-manual]'); await p.waitForSelector('#f'); await p.click('[name=creditor]'); await p.locator('.sug button:visible').first().waitFor();
  await p.fill('[name=creditor]', 'zala'); await p.click('.sug button:has-text("Zalando")'); assert.equal(await p.inputValue('[name=creditor]'), 'Zalando'); assert.equal(await p.locator('.sug button:visible').count(), 0);
  await p.click('[name=via]'); await p.locator('.sug button:visible').first().waitFor(); await p.screenshot({ path: `${out}/ui-vorschlag.png` }); await p.fill('[name=via]', 'pair'); await p.click('.sug button:visible'); assert.equal(await p.inputValue('[name=via]'), 'PAIR Finance');
  await p.fill('[name=via]', 'Ganz anderes Büro'); assert.equal(await p.locator('.sug button:visible').count(), 0);
  // Hilfsangebote: von der Startseite und aus „Mehr“ erreichbar, nur https oder Telefon
  await p.goto('http://localhost:8099/#/mehr'); await p.click('[data-go="/hilfe"]'); await p.waitForSelector('a.item'); await p.goto('http://localhost:8099/#/'); await p.waitForSelector('.list');
  await p.locator('.helplink button').scrollIntoViewIfNeeded(); await p.screenshot({ path: `${out}/ui-unten.png` }); await p.click('.helplink button'); await p.waitForSelector('a.item');
  const links = await p.$$eval('a.item', (x) => x.map((a) => [a.href, a.target])); assert.equal(links.length, 7); for (const [h, t] of links) assert.ok(/^tel:\d+$/.test(h) || (h.startsWith('https://') && t === '_blank'), h);
  await p.screenshot({ path: `${out}/ui-hilfe.png`, fullPage: true });
  // Verborgene Startseite: weder Beträge noch Namen, auch nach Neuladen, auf Unterseiten und nach längerer Pause
  const veiled = async () => { await p.waitForSelector('[data-show]'); const t = await p.textContent('#app'); assert.doesNotMatch(t, /€|\d|GmbH|Stadtwerke|Telekom|Vodafone/); };
  await p.goto('http://localhost:8099/#/'); await p.waitForSelector('.list'); const sub = await p.getAttribute('.item', 'data-go'); await p.screenshot({ path: `${out}/ui-offen.png` });
  await p.click('[data-hide]'); await veiled(); await p.click('[data-manual]'); await p.click('[name=creditor]'); assert.doesNotMatch(await p.textContent('#f'), /\d €/); await p.goto('http://localhost:8099/#/'); await veiled(); await p.screenshot({ path: `${out}/ui-verborgen.png` });
  for (const h of [sub, sub.replace('schuld', 'raten')]) { await p.goto('http://localhost:8099/#' + h); await veiled(); }
  await p.reload(); await veiled(); await p.click('[data-show]'); await p.waitForSelector('[data-term]'); await p.goto('http://localhost:8099/#/'); await p.waitForSelector('.list');
  const away = (ms) => p.evaluate((ms) => { const real = Date.now; let h = true; Object.defineProperty(document, 'hidden', { configurable: true, get: () => h }); document.dispatchEvent(new Event('visibilitychange')); h = false; Date.now = () => real() + ms; document.dispatchEvent(new Event('visibilitychange')); Date.now = real; }, ms);
  await away(5000); assert.equal(await p.locator('.list').count() > 0, true); await away(31000); await veiled();
  assert.deepEqual(ext, [], 'keine Anfragen an fremde Server');
  await ctx.setOffline(false);
  const st = await ctx.storageState({ indexedDB: true });
  const w = await (await b.newContext({ viewport: { width: 1280, height: 800 }, colorScheme: 'dark', storageState: st })).newPage(); await w.goto('http://localhost:8099/'); await w.click('[data-show]'); await w.waitForSelector('.list'); await w.screenshot({ path: `${out}/ui-windows.png` });
} catch (e) { fails++; console.log(e.message); } finally { await b.close(); srv.kill(); }
console.log(fails ? `${fails} Fehler` : 'ALLES OK'); process.exit(fails ? 1 : 0);
