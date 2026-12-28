// Werbebanner von oneberlinmedia.de, genau so wie dort angelegt: mit Bewegung, Video, Popup oder Leiste.
// Das Banner läuft in einem abgeschotteten Rahmen und sieht nichts aus der App. Gefragt wird höchstens alle 10 Minuten, übertragen werden keine Daten aus der App.
const HOME = 'https://oneberlinmedia.de/', API = HOME + 'wp-json/', KEEP = 10 * 60e3;
const counted = new Set(); let busy = null, windowFor = 0;
const post = (path, body) => fetch(API + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), credentials: 'omit', referrerPolicy: 'no-referrer' });
const read = (key) => { try { return JSON.parse(localStorage.getItem(key)); } catch { return null; } };
const good = (x) => (x && Number.isInteger(x.ad) && [x.seite, x.url].every((u) => String(u).startsWith(HOME)) ? x : null);
async function load() {
  if (localStorage.getItem('ohne-werbung')) return { at: 0 }; // nur für automatische Tests
  const old = read('werbung'); if (old && Date.now() - old.at < old.keep && Date.now() >= old.at) return old;
  const x = { at: Date.now(), keep: 5 * 60e3, ad: null, win: null };
  if (!navigator.onLine) return x;
  try {
    const r = await post('holdir-plus/v1/banner', { form: 'handy', live: true });
    if (r.ok) { const j = await r.json(); x.ad = good(j.banner); x.win = good(j.fenster); x.keep = KEEP; }
  } catch { /* ohne Netz kein Banner */ }
  localStorage.setItem('werbung', JSON.stringify(x));
  return x;
}
function seen(id) { if (counted.has(id)) return; counted.add(id); post('onestream/v1/hit', { kind: 'view', id }).catch(() => {}); }
function go(url) { const a = document.createElement('a'); a.href = url; a.target = '_blank'; a.rel = 'noopener noreferrer'; a.click(); }
/** Rahmen mit der Bannerseite. Sie meldet ihre Höhe, einen Klick und das Schließen. */
function frame(ad, height, close = () => {}) {
  const f = document.createElement('iframe');
  f.title = ad.title || 'Anzeige'; f.setAttribute('sandbox', 'allow-scripts allow-same-origin'); f.setAttribute('scrolling', 'no'); f.referrerPolicy = 'no-referrer'; f.className = 'ad-frame'; f.src = ad.seite;
  const on = (e) => {
    if (!f.isConnected) { removeEventListener('message', on); return; }
    if (e.source !== f.contentWindow || e.data?.zhk !== ad.ad) return;
    if (e.data.hoehe) height(Math.min(2000, Number(e.data.hoehe) || 0));
    if (e.data.klick) { go(ad.url); close(); }
    if (e.data.zu) close();
  };
  addEventListener('message', on);
  return f;
}
/** Popup, Einschub oder Leiste, zur angelegten Zeit und so oft wie dort eingestellt. */
function planWindow(x) {
  const w = x.win; if (!w || windowFor === x.at) return;
  windowFor = x.at;
  const last = (read('werbefenster') || {})[w.ad] || 0;
  const due = w.pause === 0 || (w.pause === -1 ? !counted.has(w.ad) : w.pause === -2 ? !last : Date.now() - last > w.pause * 60e3);
  if (!due) return;
  const start = (tries) => {
    // Nicht über offene Dialoge oder im Hintergrund.
    if (document.hidden || document.querySelector('dialog[open]')) { if (tries < 60) setTimeout(start, 2000, tries + 1); return; }
    const box = document.createElement('div'); box.className = `ad-window ${['popup', 'slide_in', 'sticky_top'].includes(w.art) ? w.art : 'sticky_bottom'}${w.seite_rechts ? '' : ' left'}`;
    box.style.pointerEvents = 'none'; // Wer gerade tippen wollte, trifft noch die App und nicht versehentlich die Werbung.
    const f = frame(w, (h) => {
      setTimeout(() => { box.style.pointerEvents = ''; }, 700);
      if (w.art !== 'popup') f.style.height = `${h}px`;
      box.classList.add('on'); seen(w.ad);
      localStorage.setItem('werbefenster', JSON.stringify({ ...(read('werbefenster') || {}), [w.ad]: Date.now() }));
    }, () => box.remove());
    if (w.art === 'slide_in') box.style.maxWidth = `${(w.breite || 340) + 32}px`;
    box.append(f); document.body.append(box);
    setTimeout(() => { if (!box.classList.contains('on')) box.remove(); }, 15000);
  };
  setTimeout(start, Math.max(1, w.nach || 1) * 1000, 0);
}
/** Füllt den Platz erst, wenn das Banner da ist. */
export async function showBanner(slot) {
  const x = await (busy ??= load().finally(() => { busy = null; }));
  planWindow(x);
  const ad = x.ad; if (!ad || !slot?.isConnected) return;
  const label = document.createElement('span'); label.className = 'soft small'; label.textContent = ad.label || 'Anzeige'; label.hidden = true;
  const f = frame(ad, (h) => { f.style.height = `${h}px`; label.hidden = false; seen(ad.ad); });
  slot.replaceChildren(label, f);
}
