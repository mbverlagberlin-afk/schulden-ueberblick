// Update-Suche der Fassung für den Play Store, mit nachgestelltem Google Play: node test/play.mjs
import { createRequire } from 'node:module'; import { spawn } from 'node:child_process'; import assert from 'node:assert/strict';
const { chromium } = createRequire('/usr/')('playwright');
const srv = spawn('node', ['scripts/serve.mjs'], { env: { ...process.env, PORT: 8097 } }); await new Promise((r) => srv.stdout.once('data', r));
const b = await chromium.launch();
try {
  const p = await b.newPage({ viewport: { width: 412, height: 900 } }); const err = []; p.on('pageerror', (e) => err.push(e.message));
  await p.addInitScript(() => {
    window.calls = [];
    window.Capacitor = {
      isPluginAvailable: (n) => n === 'PlayUpdater', isNativePlatform: () => true,
      nativePromise: async (plugin, m) => { window.calls.push(`${plugin}.${m}`); return m === 'check' ? { newer: true, version: '9.9.9', notes: '', size: 0 } : { started: true }; },
    };
  });
  await p.goto('http://localhost:8097/#/mehr'); await p.click('[data-check]');
  await p.goto('http://localhost:8097/#/'); await p.waitForSelector('[data-update]'); assert.match(await p.textContent('.note'), /9\.9\.9/);
  await p.click('[data-update]'); await p.waitForFunction(() => window.calls.includes('PlayUpdater.install'));
  await p.goto('http://localhost:8097/#/datenschutz'); await p.waitForSelector('h1'); const t = await p.textContent('body');
  assert.match(t, /Google Play/); assert.doesNotMatch(t, /GitHub/); assert.deepEqual(err, []);
  console.log('Play-Fassung: Update-Suche in Ordnung');
} finally { await b.close(); srv.kill(); }
