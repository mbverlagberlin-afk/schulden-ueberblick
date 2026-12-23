// Texterkennung direkt auf dem Gerät. Es wird nichts hochgeladen.
import T from '../vendor/tesseract.esm.min.js';
const base = new URL('../vendor/', import.meta.url).href;
let workerP, onProgress = () => {};

function worker() {
  return (workerP ??= T.createWorker('deu', 1, {
    workerPath: base + 'worker.min.js', corePath: base + 'tesseract-core-simd-lstm.wasm.js', langPath: base.replace(/\/$/, ''),
    workerBlobURL: false, gzip: false, cacheMethod: 'none',
    logger: (m) => { if (m.status === 'recognizing text') onProgress(m.progress); },
  }).then(async (w) => { await w.setParameters({ preserve_interword_spaces: '0', user_defined_dpi: '250' }); return w; })
    .catch((e) => { workerP = null; throw e; }));
}

function canvasFrom(src, w, h, turns = 0) {
  const c = document.createElement('canvas');
  const swap = turns % 2;
  c.width = swap ? h : w; c.height = swap ? w : h;
  const x = c.getContext('2d', { willReadFrequently: true });
  x.imageSmoothingQuality = 'high';
  x.translate(c.width / 2, c.height / 2); x.rotate(turns * Math.PI / 2);
  x.drawImage(src, -w / 2, -h / 2, w, h);
  return c;
}

/** Foto laden, drehen und verkleinern. Liefert das Archivbild als JPEG-Data-URL. */
export async function loadPhoto(blob, turns = 0, maxSide = 2400, quality = 0.8) {
  const img = await createImageBitmap(blob, { imageOrientation: 'from-image' });
  const k = Math.min(1, maxSide / Math.max(img.width, img.height));
  const c = canvasFrom(img, Math.round(img.width * k), Math.round(img.height * k), turns);
  img.close();
  return { canvas: c, url: c.toDataURL('image/jpeg', quality) };
}

/** Schatten und Papierfarbe herausrechnen: Helligkeit durch den örtlichen Hintergrund teilen. */
export function flatten(canvas) {
  const w = canvas.width, h = canvas.height;
  const img = canvas.getContext('2d').getImageData(0, 0, w, h), d = img.data;
  const cell = Math.max(16, Math.round(Math.max(w, h) / 60)), gw = Math.ceil(w / cell), gh = Math.ceil(h / cell);
  const bg = new Float32Array(gw * gh);
  const g = new Uint8ClampedArray(w * h);
  for (let i = 0, j = 0; j < g.length; i += 4, j++) g[j] = d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11;
  // Hintergrund je Kachel = 85. Perzentil
  const hist = new Uint32Array(256);
  for (let cy = 0; cy < gh; cy++) for (let cx = 0; cx < gw; cx++) {
    hist.fill(0); let n = 0;
    for (let y = cy * cell; y < Math.min(h, (cy + 1) * cell); y += 2) for (let x = cx * cell; x < Math.min(w, (cx + 1) * cell); x += 2) { hist[g[y * w + x]]++; n++; }
    let acc = 0, v = 255;
    for (; v > 0; v--) { acc += hist[v]; if (acc >= n * 0.15) break; }
    bg[cy * gw + cx] = Math.max(40, v);
  }
  for (let y = 0; y < h; y++) {
    const fy = Math.min(gh - 1, Math.max(0, y / cell - 0.5)), y0 = Math.floor(fy), y1 = Math.min(gh - 1, y0 + 1), ty = fy - y0;
    for (let x = 0; x < w; x++) {
      const fx = Math.min(gw - 1, Math.max(0, x / cell - 0.5)), x0 = Math.floor(fx), x1 = Math.min(gw - 1, x0 + 1), tx = fx - x0;
      const b = (bg[y0 * gw + x0] * (1 - tx) + bg[y0 * gw + x1] * tx) * (1 - ty) + (bg[y1 * gw + x0] * (1 - tx) + bg[y1 * gw + x1] * tx) * ty;
      const p = Math.max(0, Math.min(255, (g[y * w + x] / b) * 270 - 15)), i = (y * w + x) * 4;
      d[i] = d[i + 1] = d[i + 2] = p;
    }
  }
  const out = document.createElement('canvas');
  out.width = w; out.height = h;
  out.getContext('2d').putImageData(img, 0, 0);
  return out;
}

export async function recognize(canvas, progress) {
  onProgress = progress || (() => {});
  const w = await worker();
  const { data } = await w.recognize(flatten(canvas), { rotateAuto: true });
  return { text: data.text, confidence: data.confidence };
}
