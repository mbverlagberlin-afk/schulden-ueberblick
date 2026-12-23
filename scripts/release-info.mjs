// Erzeugt version.json für die Update-Funktion: node scripts/release-info.mjs <apk> <Ziel>
import { createHash } from 'node:crypto'; import { basename } from 'node:path'; import { readFileSync, writeFileSync, statSync } from 'node:fs';
const [apk, out] = process.argv.slice(2);
const { version } = JSON.parse(readFileSync('package.json', 'utf8'));
const [a, b, c] = version.split('.').map(Number);
// Erster Abschnitt der CHANGELOG.md, muss zur Version gehören
const [head, ...rest] = readFileSync('CHANGELOG.md', 'utf8').split(/^## /m)[1].split('\n');
if (head.trim() !== version) throw new Error(`CHANGELOG.md beginnt mit ${head.trim()}, package.json steht auf ${version}`);
const notes = rest.map((l) => l.replace(/^- /, '').trim()).filter(Boolean).join(' ');
writeFileSync(out, JSON.stringify({ version, versionCode: a * 10000 + b * 100 + c, apk: basename(apk), size: statSync(apk).size, sha256: createHash('sha256').update(readFileSync(apk)).digest('hex'), notes }, null, 2));
