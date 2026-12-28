// Test auf einem Android-Emulator: node test/android.mjs <alte.apk> <neue.apk>
// Mit nur einer APK: prüft, ob der echte Update-Server antwortet.
// Prüft Kamera, Auslesen, Zurück-Taste, Speichern nach Neustart und das Selbst-Update.
import { execFileSync } from 'node:child_process'; import { createServer } from 'node:http'; import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'; import assert from 'node:assert/strict'; import { _android } from 'playwright';
const [oldApk, newApk] = process.argv.slice(2), PKG = 'de.onemultimedia.schulden', out = 'test/out'; mkdirSync(out, { recursive: true });
const adb = (...a) => execFileSync('adb', a, { maxBuffer: 5e7, timeout: 9e4 }); const sh = (c) => adb('shell', c).toString().trim();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(what, fn, ms = 60000) { const end = Date.now() + ms; let last; while (Date.now() < end) { try { const v = await fn(); if (v) return v; } catch (e) { last = e; } await sleep(700); } throw new Error(`Zeit abgelaufen: ${what} ${last?.message ?? ''}`); }
const shot = (n) => writeFileSync(`${out}/${n}.png`, adb('exec-out', 'screencap', '-p'));
const focus = () => sh('dumpsys window | grep mCurrentFocus || true');
const version = () => sh(`dumpsys package ${PKG} | grep versionName`).split('=').pop().trim();
function tapOn(re) { // tippt ein Element der Android-Oberfläche an
  sh('uiautomator dump /sdcard/ui.xml >/dev/null 2>&1'); const xml = sh('cat /sdcard/ui.xml');
  const n = [...xml.matchAll(/<node [^>]*>/g)].map((m) => m[0]).find((x) => re.test(x)); if (!n) return false;
  const [, a, b, c, d] = n.match(/bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/).map(Number); sh(`input tap ${(a + c) >> 1} ${(b + d) >> 1}`); return true;
}
let device, popup = 0;
async function attach() {
  await device?.close().catch(() => {});
  [device] = await _android.devices(); device.setDefaultTimeout(60000);
  sh(`am start -n ${PKG}/.MainActivity`);
  const view = await device.webView({ pkg: PKG }); const p = await view.page();
  await p.waitForSelector('[data-cam]');
  if (!newApk || popup++) return p;
  // Beim ersten Start mit echter Werbung: Ein laufendes Werbefenster schließen wie ein Nutzer, mit Tippen auf das X. Danach ohne Werbung.
  if (await p.waitForSelector('.ad-window.on', { timeout: 25000 }).catch(() => null)) {
    await sleep(2500); shot('0-popup');
    await until('Werbefenster schließen', () => tapOn(/(text|content-desc)="Schließen"/) && sleep(800).then(() => p.locator('.ad-window.on').count()).then((n) => !n), 20000);
    ok('Werbefenster erscheint und lässt sich schließen');
  }
  await p.evaluate(() => localStorage.setItem('ohne-werbung', '1')); return p;
}
const ok = (t) => console.log('ok  ' + t);

setTimeout(() => { console.log('FEHLER Zeitlimit von 6 Minuten erreicht'); process.exit(1); }, 36e4);
// Die Play-Dienste starten im frischen Emulator mehrmals neu. Android beendet dann jede App, deren WebView gerade
// eine Schrift von ihnen geladen hat. Das kann die App nicht verhindern, für den Test bleiben sie deshalb aus.
sh('settings put global verifier_verify_adb_installs 0'); sh('pm disable-user --user 0 com.google.android.gms');
if (!newApk) {
  const standing = () => !!sh(`pidof ${PKG} || true`) && focus().includes(PKG);
  const crashLog = () => adb('logcat', '-b', 'crash', '-d').toString().split('\n').filter((l) => l.includes(PKG)).join('\n');
  const report = (what) => {
    const log = adb('logcat', '-b', 'all', '-d').toString().split('\n').filter((l) => (l.includes(PKG) || /lmkd|lowmemorykiller|AndroidRuntime|am_kill|am_proc_died|wm_finish/i.test(l)) && !/dex2oat|artd/.test(l));
    console.log(`${what}, Prozess: ${sh(`pidof ${PKG} || true`) || 'keiner'}, ${focus()}\n${crashLog().slice(0, 3000)}\n${log.slice(-60).map((l) => l.slice(0, 260)).join('\n')}`);
  };
  // Neu installieren und sofort starten, danach Kaltstarts: Die App muss jedes Mal stehen bleiben
  let bad = 0;
  for (let i = 1; i <= 8; i++) {
    try { adb('uninstall', PKG); } catch { /* war nicht installiert */ }
    adb('install', oldApk); adb('logcat', '-b', 'all', '-c');
    sh(`am start -W -n ${PKG}/.MainActivity`); await sleep(2000);
    await sleep(3000);
    if (crashLog() || !standing()) { bad++; report(`FEHLER beim Start nach Installation ${i}`); }
  }
  for (let i = 1; i <= 10; i++) {
    sh(`am force-stop ${PKG}`); adb('logcat', '-b', 'all', '-c'); sh(`am start -W -n ${PKG}/.MainActivity`); await sleep(3000);
    if (crashLog() || !standing()) { bad++; report(`FEHLER beim Kaltstart ${i}`); }
  }
  if (bad) { console.log(`FEHLER ${bad} von 18 Starts`); process.exit(1); }
  ok('18 Starts ohne Absturz');
  for (let run = 1; ; run++) {
    try { const p = await attach(); await p.locator('[data-update]').waitFor({ timeout: 60000 }); ok('Echter Update-Server antwortet: ' + (await p.locator('.note b').textContent())); process.exit(0); }
    catch (e) {
      const log = adb('logcat', '-b', 'all', '-d').toString().split('\n').filter((l) => l.includes(PKG) && /died|kill|crash|FATAL|force.?stop|am_proc/i.test(l) || /AndroidRuntime.*(FATAL|Exception)|F DEBUG|F libc/.test(l));
      const crashed = adb('logcat', '-b', 'crash', '-d').toString().trim();
      console.log(`Versuch ${run}: ${e.message.split('\n')[0]}\n${log.slice(-25).join('\n')}\nAbsturzprotokoll: ${crashed.slice(0, 3000) || 'leer'}`);
      if (crashed || run === 2) { console.log('FEHLER'); process.exit(1); }
      device = null; await sleep(5000);
    }
  }
}

let goodHash = true;
const info = JSON.parse(readFileSync(`${out}/version.json`, 'utf8'));
const srv = createServer((q, r) => {
  if (q.url === '/version.json') r.end(JSON.stringify(goodHash ? info : { ...info, sha256: createHash('sha256').update('falsch').digest('hex') }));
  else if (q.url === '/' + info.apk) { const b = readFileSync(newApk); r.writeHead(200, { 'content-length': b.length }).end(b); } else r.writeHead(404).end();
}).listen(8098);
try {
  try { adb('uninstall', PKG); } catch { /* war nicht installiert */ }
  adb('install', oldApk); assert.equal(version(), '1.0.0');
  let p = await attach(); shot('1-start'); ok('App startet');

  await until('Update-Hinweis', () => p.locator('[data-update]').isVisible()); ok('Update wird beim Start gemeldet');

  // Kamera: echte Kamera-App öffnen, auslösen, übernehmen
  await p.locator('[data-cam]').click();
  await until('Kamera-App', () => /camera/i.test(focus()), 30000); ok('Kamera öffnet sich'); await sleep(4000);
  await until('Foto übernommen', async () => {
    if (await p.locator('#read').isVisible().catch(() => false)) return true;
    if (!/camera/i.test(focus()) && !/permission/i.test(focus())) return false;
    if (!tapOn(/text="(NEXT|Next|OK|While using the app|Only this time|Allow)"|resource-id="[^"]*(done_button|confirm_button|btn_done)"/)) sh('input keyevent 27');
    await sleep(2500); return false;
  }, 120000).catch((e) => { shot('fehler-kamera'); writeFileSync(`${out}/kamera.xml`, sh('cat /sdcard/ui.xml')); throw e; });
  shot('2-foto'); ok('Kamerafoto kommt in der App an');
  sh('input keyevent 4'); await until('zurück zur Übersicht', () => p.locator('[data-more], [data-go="/mehr"]').isVisible()); ok('Zurück-Taste führt zur Übersicht');

  // Auslesen
  await p.setInputFiles('#gal', { name: 'b.jpg', mimeType: 'image/jpeg', buffer: readFileSync('test/brief-inkasso.jpg') });
  await p.locator('#read').click(); await p.waitForSelector('#f', { timeout: 180000 });
  assert.equal(await p.inputValue('[name=amount]'), '249,89'); assert.equal(await p.inputValue('[name=creditor]'), 'Vodafone'); assert.equal(await p.inputValue('[name=ref]'), '26/4471-0983');
  shot('3-pruefen'); ok('Brief richtig ausgelesen');
  await p.locator('button[type=submit]').click(); await p.waitForSelector('.hist'); await sleep(1000); shot('4-gespeichert');
  sh('input keyevent 4'); await until('Übersicht', () => p.locator('.item').isVisible());
  sh('input keyevent 4'); await until('App im Hintergrund', () => !focus().includes(PKG)); ok('Zurück-Taste auf der Startseite verlässt die App');
  sh(`am force-stop ${PKG}`); p = await attach(); await p.waitForSelector('[data-show]'); assert.doesNotMatch(await p.textContent('#app'), /€|\d,\d\d/); shot('4-verborgen'); await p.locator('[data-show]').click(); await p.waitForSelector('.item'); ok('Nach dem Start verborgen, Daten sind nach Neustart noch da');

  // Hilfe-Links verlassen die App: Seite im Browser, Nummer im Telefon. Echtes Antippen auf dem Bildschirm und jedes Mal
  // ein frischer Start, denn Playwright verliert die Verbindung, sobald eine andere App vorn ist.
  for (const [text, target] of [['Online-Beratung der Caritas', 'com.android.chrome'], ['TelefonSeelsorge: 0800', 'dialer']]) {
    sh(`am force-stop ${PKG}`); p = await attach(); await p.locator('[data-go="/hilfe"]').click();
    await p.getByText(text).scrollIntoViewIfNeeded(); await sleep(500);
    await until(`${text} antippen`, () => tapOn(new RegExp(`(text|content-desc)="[^"]*${text}`)), 30000);
    await until(text, () => focus().includes(target), 30000);
  }
  sh('input keyevent 3'); sh(`am force-stop ${PKG}`); p = await attach(); await p.locator('[data-show]').click(); await p.waitForSelector('.item'); ok('Hilfe-Links öffnen Browser und Telefon');

  // Teilen
  await p.locator('[data-go="/mehr"]').click(); await p.locator('[data-exp]').click();
  await until('Teilen-Fenster', () => /chooser|resolver|intentresolver/i.test(focus()), 30000); shot('5-teilen'); ok('Sicherung lässt sich teilen');
  sh('input keyevent 4'); await until('zurück in der App', () => focus().includes(PKG)); 

  // Update mit falscher Prüfsumme muss scheitern
  sh(`appops set ${PKG} REQUEST_INSTALL_PACKAGES allow`);
  goodHash = false; await p.locator('[data-check]').click(); await p.locator('dialog [value=yes]').click();
  await until('Ablehnung', async () => /nicht geklappt/.test(await p.textContent('#toast'))); assert.equal(version(), '1.0.0'); ok('Verfälschtes Update wird abgelehnt');
  // Richtiges Update
  goodHash = true; await p.locator('[data-check]').click(); await p.locator('dialog [value=yes]').click();
  await until('Update installiert', async () => { if (version() === '1.0.1') return true; if (!focus().includes(PKG + '/')) { shot('6-update'); tapOn(/text="(Update|UPDATE|Install|Aktualisieren)"/); } return false; }, 120000);
  ok('Update auf 1.0.1 installiert'); await sleep(3000);
  p = await attach(); await p.locator('[data-show]').click(); await p.waitForSelector('.item'); assert.match(await p.textContent('.item'), /249,89/); assert.equal(await p.locator('[data-update]').count(), 0); shot('7-nach-update'); ok('Daten nach dem Update erhalten');
  console.log('ALLES OK');
} catch (e) { console.log('FEHLER', e.stack, '\nFokus:', focus()); try { shot('fehler'); sh('uiautomator dump /sdcard/ui.xml >/dev/null 2>&1'); console.log('Oberfläche:', [...sh('cat /sdcard/ui.xml').matchAll(/<node [^>]*>/g)].map((m) => m[0]).filter((x) => /clickable="true"/.test(x)).map((x) => (x.match(/ (text|resource-id|content-desc)="[^"]+"/g) || []).join('')).join(' | ').slice(0, 1500)); const log = adb('logcat', '-d', '-t', '4000').toString(); writeFileSync(`${out}/logcat.txt`, log); console.log(log.split('\n').filter((l) => /E AndroidRuntime|F DEBUG|F libc|Capacitor|W Updater|chromium|schulden.* died|Killing.*schulden/.test(l)).slice(-70).join('\n')); } catch { /* egal */ } process.exitCode = 1; }
finally { await device?.close().catch(() => {}); srv.close(); process.exit(); }
