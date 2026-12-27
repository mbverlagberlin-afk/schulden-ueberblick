// Werbebanner von oneberlinmedia.de. Gefragt wird höchstens alle 30 Minuten, übertragen werden keine Daten aus der App.
const API = 'https://oneberlinmedia.de/wp-json/', KEEP = 30 * 60e3;
let counted = 0, busy = null;
const post = (path, body) => fetch(API + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), credentials: 'omit', referrerPolicy: 'no-referrer' });
function known() { try { const x = JSON.parse(localStorage.getItem('banner')); return x && Date.now() - x.at < x.keep && Date.now() >= x.at ? x : null; } catch { return null; } }
async function load() {
  const old = known(); if (old) return old.ad;
  if (!navigator.onLine) return null;
  let ad = null, keep = 5 * 60e3;
  try {
    const r = await post('holdir-plus/v1/banner', { form: 'handy' });
    if (r.ok) { ad = (await r.json()).banner; keep = KEEP; }
  } catch { /* ohne Netz kein Banner */ }
  if (ad && !(/^https:\/\/oneberlinmedia\.de\//.test(ad.image) && /^https:\/\//.test(ad.url))) ad = null;
  localStorage.setItem('banner', JSON.stringify({ at: Date.now(), keep, ad }));
  return ad;
}
/** Füllt den Platz erst, wenn das Bild da ist. */
export async function showBanner(slot) {
  const ad = await (busy ??= load().finally(() => { busy = null; }));
  if (!ad || !slot?.isConnected) return;
  const img = new Image(); img.alt = ad.title || 'Anzeige';
  img.onload = () => {
    if (!slot.isConnected) return;
    const label = document.createElement('span'); label.className = 'soft small'; label.textContent = ad.label || 'Anzeige';
    const a = document.createElement('a'); a.href = ad.url; a.target = '_blank'; a.rel = 'noopener noreferrer'; a.append(img);
    slot.replaceChildren(label, a);
    if (counted !== ad.ad) { counted = ad.ad; post('onestream/v1/hit', { kind: 'view', id: ad.ad }).catch(() => {}); }
  };
  img.src = ad.image;
}
