import { createRequire } from 'node:module'; import { readFileSync } from 'node:fs';
const { chromium } = createRequire('/usr/')('playwright');
const svg = readFileSync('www/icons/icon.svg', 'utf8'); const b = await chromium.launch();
for (const s of [192, 512]) { const p = await b.newPage({ viewport: { width: s, height: s } }); await p.setContent(`<style>*{margin:0}svg{display:block;width:${s}px}</style>${svg}`); await p.screenshot({ path: `www/icons/icon-${s}.png` }); }
await b.close();
