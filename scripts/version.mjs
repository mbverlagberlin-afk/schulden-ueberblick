// Überträgt die Version aus package.json in die App
import { readFileSync, writeFileSync } from 'node:fs';
const { version } = JSON.parse(readFileSync('package.json', 'utf8'));
writeFileSync('www/js/version.js', `export const VERSION = '${version}';\n`);
writeFileSync('www/sw.js', readFileSync('www/sw.js', 'utf8').replace(/const CACHE = '.*';/, `const CACHE = 'schulden-${version}';`));
console.log(version);
