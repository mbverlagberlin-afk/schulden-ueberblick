// Kopiert die Texterkennung in www/vendor, damit die App ohne Internet und ohne CDN läuft.
import { mkdirSync, copyFileSync, readFileSync, writeFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
const root = new URL('..', import.meta.url).pathname;
const out = root + 'www/vendor/';
mkdirSync(out, { recursive: true });
copyFileSync(root + 'node_modules/tesseract.js/dist/tesseract.esm.min.js', out + 'tesseract.esm.min.js');
copyFileSync(root + 'node_modules/tesseract.js/dist/worker.min.js', out + 'worker.min.js');
copyFileSync(root + 'node_modules/tesseract.js-core/tesseract-core-simd-lstm.wasm.js', out + 'tesseract-core-simd-lstm.wasm.js');
// Entpackt ablegen: Androids Paketwerkzeug benennt .gz-Dateien sonst stillschweigend um.
writeFileSync(out + 'deu.traineddata', gunzipSync(readFileSync(root + 'node_modules/@tesseract.js-data/deu/4.0.0_best_int/deu.traineddata.gz')));
console.log('www/vendor ist bereit');
