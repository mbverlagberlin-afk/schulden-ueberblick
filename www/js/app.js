import * as db from './db.js';
import { summary, totals, sortEntries, daysBetween, TERMS, addMonths, rateFor, planStatus, simulate, legalRate, settle, collectionFees } from './model.js';
import { suggest, COLLECTOR_NAMES, CREDITOR_NAMES } from './names.js';
import { VERSION } from './version.js';
import { parseLetter, findMatch, toCents, isoToday, KINDS, normRef } from './parse.js';
import { showBanner } from './banner.js';

const $ = (s, r = document) => r.querySelector(s);
const app = $('#app'), dlg = $('#dlg');
const cap = window.Capacitor?.isNativePlatform?.() ? window.Capacitor : null;
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const euro = (c) => new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR' }).format(c / 100);
const plain = (c) => (c == null ? '' : new Intl.NumberFormat('de-DE', { minimumFractionDigits: 2 }).format(c / 100));
const day = (iso) => (iso ? iso.slice(0, 10).split('-').reverse().join('.') : 'unbekannt');
const uid = () => crypto.randomUUID?.() ?? Date.now().toString(36) + Math.random().toString(36).slice(2);

let debts = [], draft = null, sort = localStorage.getItem('sort') || 'amount', busy = false;
let shown = false, leftAt = 0; // Beträge und Namen sind erst nach dem Antippen zu sehen
const byId = (id) => debts.find((d) => d.id === id);

function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.classList.add('on');
  clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('on'), 3500);
}
function go(hash, replace) { replace ? location.replace('#' + hash) : (location.hash = hash); if (location.hash === '#' + hash) render(); }
function ask(title, text, yes, danger) {
  return new Promise((res) => {
    dlg.className = '';
    dlg.innerHTML = `<form method="dialog"><h1>${esc(title)}</h1><p>${esc(text)}</p><div class="row"><button value="no">Abbrechen</button><button value="yes" class="${danger ? 'danger' : 'main'}">${esc(yes)}</button></div></form>`;
    dlg.returnValue = '';
    dlg.onclose = () => res(dlg.returnValue === 'yes');
    dlg.showModal();
  });
}
function showPhoto(url) {
  dlg.className = 'photo';
  dlg.innerHTML = `<button data-x>Schließen</button><div><img alt="Foto des Briefs, antippen zum Vergrößern" src="${url}"></div>`;
  $('[data-x]', dlg).onclick = () => dlg.close();
  $('img', dlg).onclick = (e) => e.target.classList.toggle('big');
  dlg.onclose = null;
  dlg.showModal();
}
async function reload() { debts = await db.allDebts(); }

// ---------- Übersicht ----------
function dueText(d) {
  const plan = planStatus(d);
  if (plan) {
    const n = daysBetween(isoToday(), plan.next), txt = `Rate ${euro(plan.amount)}`;
    return n < 0 ? `<span class="late">${txt} war am ${day(plan.next)}</span>` : n <= 7 ? `<span class="late">${txt} ${n === 0 ? 'heute' : n === 1 ? 'morgen' : `in ${n} Tagen`}</span>` : `${txt} am ${day(plan.next)}`;
  }
  if (!d.due) return '';
  const n = daysBetween(isoToday(), d.due);
  if (n < 0) return `<span class="late">Frist war am ${day(d.due)}</span>`;
  if (n <= 7) return `<span class="late">Frist ${n === 0 ? 'heute' : n === 1 ? 'morgen' : `in ${n} Tagen`}</span>`;
  return `Frist ${day(d.due)}`;
}
function item(d) {
  const s = summary(d), age = daysBetween(s.asOf, isoToday());
  const meta = [d.via && 'über ' + esc(d.via), `Stand ${day(s.asOf)}`, s.done ? '' : dueText(d), !s.done && age > 180 ? 'älter als 6 Monate' : ''].filter(Boolean).join(' · ');
  return `<li><button class="item" data-go="/schuld/${d.id}"><b>${esc(d.creditor)}</b><b class="num">${s.done ? 'erledigt' : euro(s.open)}</b><span class="meta">${meta}</span></button></li>`;
}
const EYE = '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.600-7 10-7 10 7 10 7-3.600 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>';
const FOOT = '<div class="foot three"><div><button class="main" data-cam>Brief fotografieren</button><button data-manual>Von Hand eintragen</button><button data-gal>Bild wählen</button></div></div>';
const BRAND = '<img class="logo" src="icons/icon-192.png" alt=""><h1 class="brand">Schulden<span>blick</span></h1>';
function wireHome() { showBanner($('.ad')); onClick('[data-manual]', () => manual()); onClick('[data-update]', installUpdate); wirePick(null); }
/** Neutrale Startseite: Wer mit aufs Handy schaut, sieht weder Beträge noch Namen. */
function cover() {
  app.innerHTML = `
    <div class="bar">${BRAND}<button class="plain" data-go="/mehr">Mehr</button></div>
    ${updateNote()}
    <div class="cover"><span class="covereye">${EYE}<path d="M4 20 20 4"/></svg></span><h2>Ihre Daten sind verborgen</h2><button data-show>Daten anzeigen</button><p><button class="plain" data-go="/hilfe">Hilfe bei Schulden</button></p></div>
    <div class="ad"></div>
    ${FOOT}`;
  onClick('[data-show]', () => { shown = true; render(); });
  wireHome();
}
function home() {
  const t = totals(debts), open = debts.filter((d) => !summary(d).done), done = debts.filter((d) => summary(d).done);
  const cmp = { amount: (a, b) => summary(b).open - summary(a).open, due: (a, b) => (planStatus(a)?.next || a.due || '9').localeCompare(planStatus(b)?.next || b.due || '9'), age: (a, b) => summary(a).asOf.localeCompare(summary(b).asOf), name: (a, b) => a.creditor.localeCompare(b.creditor, 'de') }[sort];
  open.sort(cmp);
  const plans = open.map(planStatus).filter(Boolean), monthly = plans.reduce((x, y) => x + y.amount, 0);
  const court = open.filter((d) => ['mahnbescheid', 'vollstreckung'].includes(d.kind) && daysBetween(d.entries.reduce((m, e) => (e.date > m ? e.date : m), ''), isoToday()) <= 21);
  app.innerHTML = `
    <div class="bar">${BRAND}${debts.length ? `<button class="plain eye" data-hide aria-label="Daten verbergen">${EYE}</svg></button>` : ''}<button class="plain" data-go="/mehr">Mehr</button></div>
    ${updateNote()}
    ${debts.length ? `
      <div class="sum"><span class="soft">Offen insgesamt</span><strong class="num">${euro(t.open)}</strong>
        <span class="soft">bei ${t.creditors} ${t.creditors === 1 ? 'Gläubiger' : 'Gläubigern'}. Zuletzt aktualisiert am ${day(isoToday(new Date(t.lastUpdate)))}</span>
        ${monthly ? `<p><b class="num">${euro(monthly)}</b> Raten im Monat (${plans.length} ${plans.length === 1 ? 'Ratenplan' : 'Ratenpläne'})</p>` : ''}</div>
      <div class="ad"></div>
      ${court.map((d) => `<div class="note warn"><p><b>${esc(KINDS[d.kind])}: ${esc(d.creditor)}</b></p><p>Ab der Zustellung haben Sie nur zwei Wochen für einen ${d.kind === 'mahnbescheid' ? 'Widerspruch' : 'Einspruch'}. Maßgeblich ist das Datum auf dem gelben Umschlag.</p><button data-go="/hilfe">Hilfe finden</button></div>`).join('')}
      ${open.length ? `<div class="listhead"><h2>Offene Schulden</h2><select id="sort" aria-label="Sortieren">
        ${[['amount', 'Höchster Betrag'], ['due', 'Nächste Frist'], ['age', 'Ältester Stand'], ['name', 'Name']].map(([v, l]) => `<option value="${v}" ${v === sort ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
        <ul class="list">${open.map(item).join('')}</ul>` : '<div class="note ok">Alle eingetragenen Schulden sind erledigt.</div>'}
      ${done.length ? `<details><summary>Erledigt (${done.length})</summary><ul class="list done">${done.map(item).join('')}</ul></details>` : ''}`
    : `<div class="sum"><strong>Noch nichts eingetragen</strong></div>
      <p>Fotografieren Sie einen Brief, und die App liest Gläubiger, Betrag, Datum und Aktenzeichen aus. Oder tragen Sie alles von Hand ein.</p>
      <p class="soft">Fotos und Daten bleiben auf diesem Gerät. Es wird nichts hochgeladen.</p><div class="ad"></div>`}
    <p class="helplink"><button class="plain" data-go="/hilfe">Hilfe bei Schulden</button></p>
    ${FOOT}`;
  $('#sort')?.addEventListener('change', (e) => { sort = e.target.value; localStorage.setItem('sort', sort); home(); });
  onClick('[data-hide]', () => { shown = false; render(); });
  wireHome();
}

function onClick(sel, fn) { app.querySelectorAll(sel).forEach((b) => (b.onclick = () => fn(b))); }
function wirePick(debtId, keep) {
  const start = (id) => { if (!keep) draft = { pages: [], debtId }; $(id).value = ''; $(id).click(); };
  onClick('[data-cam]', () => start('#cam'));
  onClick('[data-gal]', () => start('#gal'));
}
function manual(d) {
  draft = { pages: [], text: '', manual: true, debtId: d?.id, p: { creditor: d?.creditor || '', via: d?.via || '', ref: d?.ref || '', kind: d?.kind || 'rechnung', date: isoToday(), due: null, amount: null, amounts: [], amountSure: true } };
  go('/pruefen');
}

// ---------- Fotos ----------
async function addFiles(files) {
  draft ??= { pages: [] };
  const { loadPhoto } = await import('./ocr.js');
  for (const f of files) {
    try { draft.pages.push({ id: uid(), blob: f, turns: 0, url: (await loadPhoto(f, 0, 700, 0.7)).url }); }
    catch { toast('Dieses Bild konnte nicht geöffnet werden.'); }
  }
  if (draft.pages.length) go('/seiten');
}
for (const id of ['#cam', '#gal']) $(id).onchange = (e) => { if (e.target.files.length) addFiles([...e.target.files]); };

function pages() {
  if (!draft?.pages.length) return go('/', true);
  app.innerHTML = `
    <div class="bar"><button class="plain back" data-back aria-label="Zurück">‹</button><h1>Seiten des Briefs</h1></div>
    <p class="soft">Ist die Schrift scharf und steht der Text aufrecht? Hat der Brief mehrere Seiten, fügen Sie sie hier hinzu.</p>
    <div class="pages">${draft.pages.map((p, i) => `<figure><img src="${p.url}" alt="Seite ${i + 1}"><figcaption><button class="plain" data-turn="${i}">Drehen</button><button class="plain danger" data-del="${i}">Entfernen</button></figcaption></figure>`).join('')}</div>
    <div class="row"><button data-cam>Weitere Seite fotografieren</button><button data-gal>Weiteres Bild wählen</button></div>
    <div id="prog" hidden aria-live="polite"><p id="ptext"></p><progress max="1" value="0" aria-label="Fortschritt"></progress></div>
    <div class="foot"><div><button class="main" id="read">Brief auslesen</button></div></div>`;
  wirePick(null, true);
  onClick('[data-turn]', async (b) => {
    const p = draft.pages[b.dataset.turn]; p.turns = (p.turns + 1) % 4;
    p.url = (await (await import('./ocr.js')).loadPhoto(p.blob, p.turns, 700, 0.7)).url; pages();
  });
  onClick('[data-del]', (b) => { draft.pages.splice(b.dataset.del, 1); draft.pages.length ? pages() : history.back(); });
  $('#read').onclick = read;
}
async function read() {
  if (busy) return;
  busy = true;
  const mine = draft, alive = () => draft === mine && location.hash === '#/seiten';
  app.querySelectorAll('button:not([data-back])').forEach((b) => (b.disabled = true));
  $('#prog').hidden = false; $('#prog').scrollIntoView({ block: 'center' });
  let text = '', conf = 100;
  try {
    const { loadPhoto, recognize } = await import('./ocr.js');
    for (const [i, p] of mine.pages.entries()) {
      if (alive()) $('#ptext').textContent = `Seite ${i + 1} von ${mine.pages.length} wird gelesen …`;
      const full = await loadPhoto(p.blob, p.turns);
      const r = await recognize(full.canvas, (v) => { if (alive()) $('#prog progress').value = (i + v) / mine.pages.length; });
      p.full = (await loadPhoto(p.blob, p.turns, 1800, 0.7)).url;
      text += r.text + '\n'; conf = Math.min(conf, r.confidence);
    }
    mine.text = text; mine.conf = conf; mine.p = parseLetter(text);
    mine.manual = false;
  } catch (e) {
    console.error(e);
    if (alive()) { toast('Das Auslesen hat nicht geklappt. Bitte noch einmal versuchen.'); busy = false; pages(); }
    return;
  } finally { busy = false; }
  if (alive()) go('/pruefen', true);
}

// ---------- Prüfen und speichern ----------
/** Vorschlagsliste unter einem Textfeld. Frei eintippen geht immer. */
function combo(input, names, own) {
  const box = document.createElement('div'); box.className = 'sug'; box.hidden = true;
  input.closest('.combo').append(box);
  const show = () => {
    const hits = suggest(names, input.value, own);
    box.innerHTML = hits.map((n) => `<button type="button" tabindex="-1">${esc(n)}</button>`).join('');
    box.style.top = input.offsetTop + input.offsetHeight + 4 + 'px'; box.hidden = !hits.length;
  };
  input.addEventListener('focus', () => {
    if (!input.value) show();
    // Wenn die Tastatur offen ist: Feld nach oben holen, falls die Liste sonst verdeckt wäre
    setTimeout(() => {
      const room = (window.visualViewport?.height || innerHeight) - input.getBoundingClientRect().bottom;
      if (document.activeElement === input && room < 300) input.closest('.combo').scrollIntoView({ block: 'start' });
    }, 400);
  });
  input.addEventListener('input', show);
  input.addEventListener('blur', () => { box.hidden = true; });
  box.onpointerdown = box.onmousedown = (e) => e.preventDefault(); // Feld behält den Fokus, bis die Auswahl übernommen ist
  box.onclick = (e) => {
    const b = e.target.closest('button'); if (!b) return;
    input.value = b.textContent; input.classList.remove('check'); box.hidden = true; input.dispatchEvent(new Event('change'));
  };
}
function review() {
  if (!draft?.p) return go('/', true);
  const { p, text } = draft;
  const forced = draft.debtId && byId(draft.debtId);
  const match = forced ? { id: forced.id, sure: true } : draft.manual ? null : findMatch(p, text, debts);
  // Gleicher Name allein reicht nicht zum Zusammenlegen: dann wählt der Mensch.
  let target = match?.sure ? match.id : '';
  let m = match && byId(match.id);
  const empty = !draft.manual && !p.creditor && !p.amount;
  const amountField = `<label class="amount">Offener Gesamtbetrag in Euro<input name="amount" inputmode="decimal" autocomplete="off" value="${plain(p.amount)}" class="${!draft.manual && !p.amountSure ? 'check' : ''}"></label>
      ${p.amounts.length > 1 ? `<p class="small soft" style="margin-top:-.6rem">Beträge im Brief, zum Übernehmen antippen:</p><div class="chips" style="margin-top:.4rem">${p.amounts.map((a) => `<button type="button" class="num" data-amt="${a}" aria-pressed="${a === p.amount}">${euro(a)}</button>`).join('')}</div>` : ''}`;
  const creditorField = `<div class="combo"><label>Gläubiger<input name="creditor" autocomplete="off" value="${esc(p.creditor || (forced ? forced.creditor : ''))}" class="${!draft.manual && !p.creditor && !forced ? 'check' : ''}"><span class="hint">Bei wem die Schuld entstanden ist</span></label></div>`;
  app.innerHTML = `
    <div class="bar"><button class="plain back" data-back aria-label="Zurück">‹</button><h1>${draft.manual ? 'Schuld eintragen' : 'Angaben prüfen'}</h1></div>
    ${draft.pages.length ? `<div class="thumbs">${draft.pages.map((x, i) => `<button data-show="${i}" aria-label="Seite ${i + 1} ansehen"><img src="${x.url}" alt=""></button>`).join('')}</div>` : ''}
    ${draft.manual ? '' : empty || draft.conf < 45 ? `<div class="note warn">Der Text war schwer lesbar. Ein neues Foto bei gutem Licht und direkt von oben hilft, oder Sie füllen die Felder selbst aus.</div>`
      : `<p class="soft">Bitte mit dem Brief vergleichen, vor allem den Betrag. Rot umrandete Felder sind unsicher oder leer.</p>`}
    <form id="f" novalidate>
      ${debts.length ? `<label>Gehört zu<select name="target"><option value="">Neue Schuld</option>${debts.map((d) => `<option value="${d.id}" ${d.id === target ? 'selected' : ''}>${esc(d.creditor)}${d.via ? ' über ' + esc(d.via) : ''}${shown ? ', ' + euro(summary(d).open) : ''}</option>`).join('')}</select>
        <span class="hint" id="thint"></span></label>` : ''}
      ${draft.manual ? creditorField + amountField : amountField + creditorField}
      <div class="combo"><label>Inkassobüro oder Anwalt<input name="via" autocomplete="off" value="${esc(p.via)}"><span class="hint">Leer lassen, wenn der Gläubiger selbst schreibt</span></label></div>
      <div class="two">
        <label>${draft.manual ? 'Stand vom' : 'Datum des Briefs'}<input type="date" name="date" max="${isoToday()}" value="${p.date || ''}" class="${p.date ? '' : 'check'}"></label>
        <label>Zahlungsfrist<input type="date" name="due" value="${p.due || ''}">${p.dueComputed ? '<span class="hint">Aus dem Briefdatum berechnet</span>' : ''}</label>
      </div>
      <label>Aktenzeichen oder Kundennummer${draft.manual ? ' (freiwillig)' : ''}<input name="ref" autocomplete="off" value="${esc(p.ref)}"></label>
      <label>Art des Schreibens<select name="kind">${Object.entries(KINDS).map(([k, l]) => `<option value="${k}" ${k === p.kind ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
      <label>Notiz<textarea name="note"></textarea></label>
      ${text ? `<details><summary>Erkannter Text</summary><pre>${esc(text)}</pre></details>` : ''}
      <div class="note warn" id="err" role="alert" hidden></div>
      <div class="foot"><div><button class="main" type="submit">Speichern</button></div></div>
    </form>`;
  const f = $('#f');
  const hint = () => {
    if (!f.target_) return;
    const d = byId(f.target_.value);
    $('#thint').textContent = d ? `${shown ? `Bisher ${euro(summary(d).open)}, Stand ${day(summary(d).asOf)}. ` : ''}Der Betrag wird ersetzt, nicht addiert.`
      : m ? `Bei ${m.creditor} gibt es schon einen Eintrag. Geht es um dieselbe Schuld, wählen Sie ihn hier aus, sonst zählt sie doppelt.`
        : 'Hat ein Inkassobüro eine bekannte Schuld übernommen? Dann hier den alten Eintrag auswählen.';
  };
  f.target_ = f.elements.namedItem('target');
  if (f.target_) f.target_.onchange = hint;
  // Beim Eintippen auf vorhandene Einträge desselben Gläubigers hinweisen
  if (f.target_ && draft.manual) f.creditor.addEventListener('change', () => { const x = findMatch({ creditor: f.creditor.value, ref: '' }, '', debts); m = x && byId(x.id); hint(); });
  hint();
  // Eigene Namen nur vorschlagen, wenn die Daten gerade sichtbar sind
  const used = (k) => (shown ? [...debts].sort((a, b) => b.updated - a.updated).map((d) => d[k]).slice(0, 3) : []);
  combo(f.creditor, CREDITOR_NAMES, used('creditor')); combo(f.via, COLLECTOR_NAMES, used('via'));
  onClick('[data-show]', (b) => { const x = draft.pages[b.dataset.show]; showPhoto(x.full || x.url); });
  onClick('[data-amt]', (b) => { f.amount.value = plain(+b.dataset.amt); app.querySelectorAll('[data-amt]').forEach((x) => x.setAttribute('aria-pressed', x === b)); });
  f.oninput = (e) => e.target.classList.remove('check');
  f.onsubmit = async (e) => {
    e.preventDefault();
    if (busy) return;
    const v = Object.fromEntries(new FormData(f)), amount = toCents(v.amount);
    const problem = amount == null ? ['amount', 'Bitte den Betrag eintragen, zum Beispiel 1.234,56.'] : !v.creditor.trim() ? ['creditor', 'Bitte den Gläubiger eintragen.']
      : !v.date ? ['date', 'Bitte das Datum eintragen.'] : v.date > isoToday() ? ['date', 'Das Datum liegt in der Zukunft.'] : null;
    if (problem) { $('#err').textContent = problem[1]; $('#err').hidden = false; f[problem[0]].classList.add('check'); f[problem[0]].focus(); return; }
    busy = true;
    try { const id = await store(v, amount); draft = null; shown = true; go('/schuld/' + id, true); toast('Gespeichert'); }
    catch (err) { console.error(err); toast('Speichern fehlgeschlagen. Ist der Speicher des Geräts voll?'); }
    finally { busy = false; }
  };
}
async function store(v, amount) {
  const now = Date.now();
  const photos = draft.pages.map((p) => ({ id: p.id, data: p.full || p.url }));
  const entry = { id: uid(), type: 'letter', kind: v.kind, date: v.date, amount, note: v.note.trim(), created: now, photos: photos.map((p) => p.id), sender: v.via.trim() || v.creditor.trim() };
  const old = byId(v.target);
  const d = old ? structuredClone(old) : { id: uid(), entries: [], oldRefs: [], created: now };
  const newest = !old || old.entries.every((e) => e.type !== 'letter' || e.date <= v.date);
  d.entries.push(entry); d.updated = now;
  const ref = v.ref.trim();
  if (newest) {
    if (old?.ref && ref && normRef(old.ref) !== normRef(ref)) d.oldRefs = [...new Set([...(d.oldRefs || []), old.ref])];
    Object.assign(d, { creditor: v.creditor.trim(), via: v.via.trim(), ref: ref || d.ref || '', due: v.due || null, kind: v.kind, closed: false });
  } else if (ref && normRef(ref) !== normRef(d.ref)) d.oldRefs = [...new Set([...(d.oldRefs || []), ref])];
  await db.saveDebt(d, photos);
  navigator.storage?.persist?.();
  await reload();
  return d.id;
}

// ---------- Einzelne Schuld ----------
async function detail(id) {
  const d = byId(id);
  if (!d) return go('/', true);
  const s = summary(d), letters = d.entries.filter((e) => e.type === 'letter').length;
  app.innerHTML = `
    <div class="bar"><button class="plain back" data-back aria-label="Zurück">‹</button><h1>${esc(d.creditor)}</h1><button class="plain" data-edit>Ändern</button></div>
    <div class="sum"><span class="soft">${s.done ? 'Erledigt' : 'Offen'}</span><strong class="num">${euro(s.open)}</strong><span class="soft">Stand ${day(s.asOf)}</span></div>
    <dl>${[['Fordert jetzt', esc(d.via)], ['Aktenzeichen', esc(d.ref)], ['Frühere Zeichen', esc((d.oldRefs || []).join(', '))], ['Letztes Schreiben', KINDS[d.kind]], ['Zahlungsfrist', s.done || d.plan ? '' : d.due && day(d.due) + (d.due < isoToday() ? ' (abgelaufen)' : '')], ['Eingetragen am', day(isoToday(new Date(d.updated)))]]
      .filter(([, v]) => v).map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl>
    <div class="row"><button data-pay ${s.done ? 'hidden' : ''}>Zahlung eintragen</button><button data-close>${d.closed ? 'Wieder öffnen' : 'Als erledigt markieren'}</button></div>
    ${s.done ? '' : planBox(d)}
    <h2>Verlauf</h2>
    <ul class="list hist">${sortEntries(d.entries).reverse().map((e) => `<li><div class="line"><b>${e.type === 'payment' ? 'Zahlung' : e.type === 'cost' ? 'Zinsen und Gebühren laut Ratenplan' : esc(KINDS[e.kind])}</b><b class="num">${e.type === 'payment' ? '−' : e.type === 'cost' ? '+' : ''}${euro(e.amount)}</b></div>
      <div class="soft small">${day(e.date)}${e.sender ? ' · ' + esc(e.sender) : ''}</div>${e.note ? `<p>${esc(e.note)}</p>` : ''}
      ${e.photos?.length ? `<div class="thumbs">${e.photos.map((p, i) => `<button data-photo="${p}" aria-label="Seite ${i + 1} ansehen"></button>`).join('')}</div>` : ''}
      ${e.type === 'payment' || (e.type === 'letter' && letters > 1) ? `<button class="plain danger small" data-rm="${e.id}" style="margin-left:-1rem">Eintrag löschen</button>` : ''}</li>`).join('')}</ul>
    <p><button class="plain danger" data-del style="margin-left:-1rem">Diese Schuld löschen</button></p>
    <div class="foot three"><div><button class="main" data-cam>Neuen Brief fotografieren</button><button data-manual>Von Hand eintragen</button><button data-gal>Bild wählen</button></div></div>`;
  wirePick(id);
  onClick('[data-manual]', () => manual(d));
  onClick('[data-pay]', () => payment(d));
  onClick('[data-rate]', async () => {
    const { amount } = planStatus(d);
    if (await ask('Rate bezahlt?', `${euro(amount)} werden mit dem heutigen Datum als Zahlung eingetragen.`, 'Eintragen')) save({ ...d, entries: [...d.entries, { id: uid(), type: 'payment', amount, date: isoToday(), created: Date.now() }] });
  });
  onClick('[data-noplan]', async () => { if (await ask('Ratenplan beenden?', d.plan.costId ? 'Die eingetragenen Zahlungen bleiben erhalten. Künftige Zinsen und Gebühren aus dem Plan werden wieder abgezogen.' : 'Die eingetragenen Zahlungen bleiben erhalten.', 'Beenden', true)) save(settle(d)); });
  onClick('[data-edit]', () => edit(d));
  onClick('[data-close]', () => save({ ...d, closed: !d.closed }));
  onClick('[data-rm]', async (b) => {
    if (!(await ask('Eintrag löschen?', 'Auch das Foto dazu wird gelöscht.', 'Löschen', true))) return;
    const e = d.entries.find((x) => x.id === b.dataset.rm);
    await save({ ...d, entries: d.entries.filter((x) => x !== e) });
    await db.removePhotos(e.photos || []);
  });
  onClick('[data-del]', async () => {
    if (!(await ask('Schuld löschen?', `${d.creditor} wird mit allen Fotos gelöscht. Das lässt sich nicht rückgängig machen.`, 'Löschen', true))) return;
    await db.deleteDebt(d); await reload(); go('/', true);
  });
  for (const b of app.querySelectorAll('[data-photo]')) {
    const p = await db.getPhoto(b.dataset.photo);
    if (p) { b.innerHTML = `<img alt="" src="${p.data}">`; b.onclick = () => showPhoto(p.data); } else b.remove();
  }
}
async function save(d) {
  try { await db.saveDebt({ ...d, updated: Date.now() }); } catch { return toast('Speichern fehlgeschlagen.'); }
  await reload(); render();
}
function form(title, fields, check) {
  dlg.className = '';
  dlg.innerHTML = `<form novalidate><h1 style="margin-bottom:1rem">${title}</h1>${fields}<div class="note warn" hidden role="alert"></div><div class="row"><button type="button" data-x>Abbrechen</button><button class="main">Speichern</button></div></form>`;
  dlg.onclose = null;
  $('[data-x]', dlg).onclick = () => dlg.close();
  $('form', dlg).onsubmit = (e) => {
    e.preventDefault();
    const err = check(Object.fromEntries(new FormData(e.target)));
    if (err) { $('.note', dlg).textContent = err; $('.note', dlg).hidden = false; } else dlg.close();
  };
  dlg.showModal();
}
function payment(d) {
  const last = summary(d).asOf;
  form('Zahlung eintragen', `<label>Betrag in Euro<input name="amount" inputmode="decimal" autocomplete="off"></label><label>Bezahlt am<input type="date" name="date" value="${isoToday()}" max="${isoToday()}"><span class="hint">Ein späterer Brief ersetzt den Stand wieder.</span></label>`, (v) => {
    const amount = toCents(v.amount);
    if (!amount) return 'Bitte einen Betrag eintragen, zum Beispiel 50,00.';
    if (!v.date || v.date > isoToday()) return 'Bitte ein gültiges Datum wählen.';
    save({ ...d, entries: [...d.entries, { id: uid(), type: 'payment', amount, date: v.date, created: Date.now() }] });
    if (v.date < last) toast(`Die Zahlung liegt vor dem Stand vom ${day(last)} und ändert ihn nicht.`);
  });
}
function edit(d) {
  form('Angaben ändern', `<div class="combo"><label>Gläubiger<input name="creditor" autocomplete="off" value="${esc(d.creditor)}"></label></div><div class="combo"><label>Inkassobüro oder Anwalt<input name="via" autocomplete="off" value="${esc(d.via)}"></label></div><label>Aktenzeichen<input name="ref" value="${esc(d.ref)}"></label><label>Offener Betrag in Euro<input name="amount" inputmode="decimal" value="${plain(summary(d).balance)}"></label><label>Zahlungsfrist<input type="date" name="due" value="${d.due || ''}"></label>`, (v) => {
    const amount = toCents(v.amount);
    if (!v.creditor.trim()) return 'Bitte den Gläubiger eintragen.';
    if (amount == null) return 'Bitte den Betrag eintragen, zum Beispiel 1.234,56.';
    const entries = amount === summary(d).balance ? d.entries : [...d.entries, { id: uid(), type: 'letter', kind: 'sonstiges', date: isoToday(), amount, note: 'Betrag von Hand geändert', created: Date.now(), photos: [] }];
    save({ ...d, entries, creditor: v.creditor.trim(), via: v.via.trim(), ref: v.ref.trim(), due: v.due || null });
  });
  combo($('[name=creditor]', dlg), CREDITOR_NAMES, []); combo($('[name=via]', dlg), COLLECTOR_NAMES, []);
}

// ---------- Ratenzahlung ----------
const monthsText = (n) => `${n} ${n === 1 ? 'Monat' : 'Monate'}`;
function planBox(d) {
  const p = planStatus(d);
  if (!p) return `<h2>Ratenzahlung</h2><button data-go="/raten/${d.id}" style="width:100%">Raten berechnen</button>`;
  const late = p.next < isoToday(), cost = d.entries.find((e) => e.id === d.plan.costId);
  return `<h2>Ratenzahlung</h2><div class="card">
    <div class="line"><b>${late ? 'Offene Rate vom' : 'Nächste Rate am'} ${day(p.next)}</b><b class="num ${late ? 'late' : ''}">${euro(p.amount)}</b></div>
    <progress max="1" value="${p.share}" aria-label="Bezahlter Anteil"></progress>
    <p class="soft">${euro(p.paid)} bezahlt. Noch ${p.left} ${p.left === 1 ? 'Rate' : 'Raten'}, fertig am ${day(p.end)}.</p>
    ${cost ? `<p class="soft">Im offenen Betrag sind ${euro(cost.amount)} Zinsen und Gebühren für die ganze Laufzeit eingerechnet.</p>` : ''}
    <div class="row"><button class="main" data-rate>Rate bezahlt</button><button data-go="/raten/${d.id}">Plan ändern</button></div>
    <button class="plain danger small" data-noplan style="margin-left:-1rem">Ratenplan beenden</button></div>`;
}
const percentText = (n) => `${String(n).replace('.', ',')} %`;
function rates(id) {
  const d = byId(id);
  if (!d || summary(d).done) return go('/', true);
  const old = d.plan && planStatus(d), clean = settle(d), total = summary(clean).balance;
  const was = old && d.plan.costId ? d.plan : null;
  let rate = 0, months = 0, sim = null;
  app.innerHTML = `
    <div class="bar"><button class="plain back" data-back aria-label="Zurück">‹</button><h1>Raten für ${esc(d.creditor)}</h1></div>
    <div class="sum"><span class="soft">Offen ohne künftige Zinsen</span><strong class="num">${euro(total)}</strong></div>
    <form id="rf" novalidate>
      <h2>Zinsen und Gebühren</h2>
      <label>Zinsen<select name="mode"><option value="none">Keine Zinsen</option><option value="legal"></option><option value="own">Eigener Zinssatz</option></select></label>
      <label id="own" hidden>Zinssatz im Jahr in Prozent<input name="percent" inputmode="decimal" autocomplete="off" value="${was?.percent ? String(was.percent).replace('.', ',') : ''}"></label>
      <label>Gebühren<select name="feeMode"><option value="none">Keine Gebühren</option><option value="settle"></option><option value="both"></option><option value="own">Eigene Gebühr</option></select></label>
      <label id="claim" hidden>Ursprüngliche Forderung in Euro<input name="claim" inputmode="decimal" autocomplete="off" value="${plain(was?.claim || total)}"><span class="hint">Ohne Zinsen und Kosten, steht meist als Hauptforderung im Brief</span></label>
      <p class="note" id="feeNote" hidden></p>
      <div class="two" id="ownFee" hidden>
        <label>Einmalig in Euro<input name="fee" inputmode="decimal" autocomplete="off" value="${was?.fee && !old.count ? plain(was.fee) : ''}"></label>
        <label>Je Rate in Euro<input name="perRate" inputmode="decimal" autocomplete="off" value="${was?.perRate ? plain(was.perRate) : ''}"></label></div>
      <h2>Laufzeit wählen</h2>
      <ul class="list" id="terms"></ul>
      <h2>Oder selbst festlegen</h2>
      <div class="two">
        <label>Rate im Monat in Euro<input name="rate" inputmode="decimal" autocomplete="off"></label>
        <label>Anzahl Monate<input name="months" inputmode="numeric" autocomplete="off"></label></div>
      <label>Erste Rate am<input type="date" name="first" value="${old?.next || addMonths(isoToday().slice(0, 8) + '01', 1)}"></label>
      <div class="note" id="result" role="status"></div>
      <p class="soft small">Die Berechnung nimmt an, dass der Zinssatz gleich bleibt und Sie jeden Monat pünktlich zahlen. Der gesetzliche Zinssatz gilt für Verbraucher im Verzug und ändert sich zum 1. Januar und 1. Juli. Die Inkassokosten sind nach dem Rechtsanwaltsvergütungsgesetz für unbestrittene Forderungen berechnet, ohne Umsatzsteuer. In schwierigen Fällen kann mehr erlaubt sein, oft wird weniger verlangt. Es gilt, was im Schreiben steht. Eine Ratenzahlung gilt erst, wenn der Gläubiger zustimmt.</p>
      <div class="foot"><div><button class="main" type="submit">Ratenplan speichern</button></div></div></form>`;
  const f = $('#rf');
  f.mode.value = was?.percent ? 'own' : 'none';
  // Kommt der Brief vom Inkassodienst, stecken dessen Kosten schon im Betrag. Neu ist nur die Gebühr für die Ratenvereinbarung.
  f.feeMode.value = !old ? (d.via ? 'settle' : 'none') : old.count ? (was?.perRate ? 'own' : 'none') : was?.feeMode || (was?.fee || was?.perRate ? 'own' : 'none');
  const money = (v) => (v.trim() ? toCents(v) : 0);
  const readCosts = () => {
    const legal = legalRate(f.first.value || isoToday());
    f.mode.options[1].textContent = `Gesetzliche Verzugszinsen, ${percentText(legal.percent)}`;
    $('#own').hidden = f.mode.value !== 'own';
    const raw = f.percent.value.trim().replace(/\s*%$/, '').replace(',', '.');
    const percent = f.mode.value === 'legal' ? legal.percent : f.mode.value === 'none' ? 0 : /^\d{1,2}(\.\d{1,3})?$/.test(raw) ? +raw : null;
    const m = f.feeMode.value, own = m === 'own', law = m === 'settle' || m === 'both', claim = toCents(f.claim.value), fees = claim > 0 ? collectionFees(claim) : null;
    f.feeMode.options[1].textContent = `Inkasso: nur Ratenvereinbarung${fees ? `, ${euro(fees.settle)}` : ''}`;
    f.feeMode.options[2].textContent = `Inkasso: alle Kosten${fees ? `, ${euro(fees.both)}` : ''}`;
    $('#ownFee').hidden = !own; $('#claim').hidden = $('#feeNote').hidden = !law;
    $('#feeNote').textContent = m === 'settle' ? 'Üblicher gesetzlicher Höchstbetrag, wenn die Inkassokosten schon im offenen Betrag stecken.' : 'Üblicher gesetzlicher Höchstbetrag. Nur wählen, wenn im offenen Betrag noch keine Inkassokosten stecken.';
    return { percent, fee: law ? fees && fees[m] : own ? money(f.fee.value) : 0, perRate: own ? money(f.perRate.value) : 0, feeMode: m, claim: law ? claim : null };
  };
  // Zuletzt gewählt wurde entweder eine Laufzeit (months) oder eine Rate (rate), das andere ergibt sich daraus
  const show = (from) => {
    const c = readCosts(), bad = c.percent == null ? 'Bitte den Zinssatz als Zahl eingeben, zum Beispiel 5,5.' : c.fee == null && c.feeMode !== 'own' ? 'Bitte die ursprüngliche Forderung als Betrag eingeben, zum Beispiel 300,00.' : c.fee == null || c.perRate == null ? 'Bitte die Gebühr als Betrag eingeben, zum Beispiel 25,00.' : '';
    const terms = bad ? [] : TERMS.filter((n) => n <= 3 || total / n >= 500).map((n) => [n, rateFor(total, n, c)]); // Raten unter 5 Euro sind nicht üblich
    if (months && !bad) rate = rateFor(total, months, c);
    sim = !bad && rate > 0 ? simulate(total, rate, c) : null;
    $('#terms').innerHTML = terms.map(([n, r]) => `<li><button type="button" class="item term" data-term="${n}" aria-pressed="${!!sim && r === rate}"><b>${monthsText(n)}</b><span><b class="num">${euro(r)}</b> im Monat</span></button></li>`).join('');
    onClick('[data-term]', (b) => { months = +b.dataset.term; show(); $('#result').scrollIntoView({ block: 'center', behavior: 'smooth' }); });
    if (from !== 'rate') f.rate.value = rate && !bad ? plain(rate) : '';
    if (from !== 'months') f.months.value = sim ? sim.months : '';
    const box = $('#result'); box.className = bad || (rate && !sim) ? 'note warn' : 'note';
    box.innerHTML = bad || (!rate ? 'Wählen Sie eine Laufzeit oder geben Sie eine Rate ein.' : !sim ? 'Diese Rate ist zu niedrig. Damit wird die Schuld in 50 Jahren nicht fertig bezahlt.'
      : `<p><b>${monthsText(sim.months)} lang ${euro(Math.min(rate, sim.total))}</b>${sim.last < rate && sim.months > 1 ? `, die letzte Rate beträgt ${euro(sim.last)}` : ''}.${f.first.value ? ` Fertig am ${day(addMonths(f.first.value, sim.months - 1))}.` : ''}</p>
        ${sim.costs ? `<p>${[sim.interest && `Zinsen ${euro(sim.interest)}`, sim.fees && `Gebühren ${euro(sim.fees)}`].filter(Boolean).join(', ')}. Insgesamt zahlen Sie <b>${euro(sim.total)}</b>.</p>` : ''}`);
    return { c, bad };
  };
  f.rate.oninput = () => { months = 0; rate = toCents(f.rate.value) || 0; show('rate'); };
  f.months.oninput = () => { months = /^\d{1,3}$/.test(f.months.value.trim()) && +f.months.value <= 600 ? +f.months.value : 0; rate = 0; show('months'); };
  for (const x of [f.percent, f.fee, f.perRate, f.claim]) x.oninput = () => show();
  f.mode.onchange = f.feeMode.onchange = f.first.onchange = () => show();
  if (old) rate = old.rate;
  show();
  f.onsubmit = async (e) => {
    e.preventDefault();
    const { c, bad } = show('rate');
    const err = bad || (!sim ? 'Bitte eine Laufzeit wählen oder eine ausreichende Rate eingeben.' : !f.first.value ? 'Bitte das Datum der ersten Rate eintragen.' : '');
    if (err) { $('#result').className = 'note warn'; $('#result').textContent = err; $('#result').scrollIntoView({ block: 'center' }); return; }
    const now = Date.now(), plan = { rate: Math.min(rate, sim.total), first: f.first.value, created: now, ...c, base: total, costId: sim.costs ? uid() : null };
    const entries = sim.costs ? [...clean.entries, { id: plan.costId, type: 'cost', amount: sim.costs, interest: sim.interest, date: isoToday(), created: now }] : clean.entries;
    try { await db.saveDebt({ ...clean, entries, plan, updated: now }); } catch { return toast('Speichern fehlgeschlagen.'); }
    await reload(); toast('Ratenplan gespeichert'); history.back();
  };
}

// ---------- Update ----------
// Im Play Store lädt und installiert Google, die Fassung aus dem eigenen Store macht es selbst
const googlePlay = !!cap?.isPluginAvailable?.('PlayUpdater'), plugin = googlePlay ? 'PlayUpdater' : 'Updater';
const updater = googlePlay || cap?.isPluginAvailable?.('Updater') ? (m) => cap.nativePromise(plugin, m, {}) : null;
let update = null, updating = false;
async function checkUpdate(manual) {
  if (!updater || updating) return;
  if (!manual && (localStorage.getItem('autoUpdate') === 'off' || Date.now() - (+localStorage.getItem('updateCheck') || 0) < 864e5)) return;
  try {
    const u = await updater('check');
    localStorage.setItem('updateCheck', u.newer ? 0 : Date.now());
    update = u.newer ? u : null;
    if (update && manual) installUpdate();
    else if (manual) toast('Sie haben die neueste Version.');
    else if (update && ['', '#/', '#'].includes(location.hash)) render();
  } catch { if (manual) toast('Der Update-Server ist nicht erreichbar. Bitte später noch einmal versuchen.'); }
}
const updateNote = () => (update ? `<div class="note"><p><b>Version ${esc(update.version)} ist da</b></p>${update.notes ? `<p>${esc(update.notes)}</p>` : ''}<button data-update style="margin-top:.4rem">Jetzt aktualisieren</button></div>` : '');
async function installUpdate() {
  if (googlePlay) { try { await updater('install'); } catch (e) { console.error(e); toast('Google Play konnte das Update nicht starten. Bitte später noch einmal versuchen.'); } return; }
  if (updating || !(await ask(`Auf Version ${update.version} aktualisieren?`, `${update.notes ? update.notes + ' ' : ''}Download etwa ${Math.max(1, Math.round(update.size / 1048576))} MB. Ihre Daten bleiben erhalten. Die App schließt sich danach, bitte wieder öffnen.`, 'Aktualisieren'))) return;
  updating = true;
  try {
    if (!(await updater('install')).started) { toast('Bitte einmalig erlauben und danach noch einmal auf Aktualisieren tippen.'); return; }
    dlg.className = ''; dlg.onclose = null;
    dlg.innerHTML = '<h1>Update wird geladen</h1><p id="ustate" role="status">Bitte kurz warten.</p><progress max="100" value="0" aria-label="Fortschritt"></progress>';
    dlg.showModal();
    for (;;) {
      await new Promise((r) => setTimeout(r, 400));
      const { state, percent } = await updater('status');
      if (state === 'laden') { if ($('progress', dlg)) $('progress', dlg).value = percent; continue; }
      if (state === 'installieren') { if ($('#ustate', dlg)) $('#ustate', dlg).textContent = 'Wird installiert …'; continue; }
      if (dlg.open) dlg.close();
      toast({ abgebrochen: 'Update abgebrochen.', speicher: 'Für das Update ist zu wenig Speicher frei.' }[state] || 'Das Update hat nicht geklappt. Ihre Version läuft weiter.');
      break;
    }
  } catch (e) { console.error(e); toast('Das Update hat nicht geklappt. Ihre Version läuft weiter.'); } finally { updating = false; }
}

// ---------- Datenschutz ----------
// Nur gemeinnützige oder staatliche Angebote, keine Kreditvermittler oder bezahlten Schuldenregulierer
const HELP = [
  ['Beratung', [
    ['https://www.meine-schulden.de/beratungsstellen', 'Beratungsstelle in der Nähe finden', 'Suche nach Postleitzahl, von der Bundesarbeitsgemeinschaft Schuldnerberatung. Die meisten Stellen beraten kostenlos.'],
    ['https://www.caritas.de/hilfeundberatung/onlineberatung/schuldnerberatung/start', 'Online-Beratung der Caritas', 'Kostenlos und anonym.'],
  ]],
  ['Inkasso prüfen', [
    ['https://www.verbraucherzentrale.de/inkasso-check-start', 'Inkasso-Check der Verbraucherzentrale', 'Zeigt, ob Sie zahlen müssen und ob die Kosten stimmen.'],
    ['https://www.verbraucherzentrale.de/schwarzliste-inkasso', 'Gefälschte Inkasso-Schreiben erkennen', 'Liste der Verbraucherzentrale mit bekannten Betrugsschreiben.'],
  ]],
  ['Post vom Gericht', [
    ['https://www.verbraucherzentrale.de/infothek/mahnbescheid-bekommen', 'Mahnbescheid bekommen: was tun?', 'Erklärung der Verbraucherzentrale.'],
    ['https://service.justiz.de/beratungshilfe/beratungshilfeschein', 'Beratungshilfe beantragen', 'Anwaltliche Beratung bei geringem Einkommen, Antrag beim Amtsgericht.'],
  ]],
  ['Wenn alles zu viel wird', [
    ['tel:08001110111', 'TelefonSeelsorge: 0800 1110111', 'Kostenlos, anonym und rund um die Uhr. Auch unter 0800 1110222 und 116123.'],
  ]],
];
function help() {
  app.innerHTML = `
    <div class="bar"><button class="plain back" data-back aria-label="Zurück">‹</button><h1>Hilfe bei Schulden</h1></div>
    ${HELP.map(([title, links]) => `<h2>${title}</h2><ul class="list">${links.map(([url, name, text]) => `<li><a class="item" href="${url}" ${url.startsWith('tel:') ? '' : 'target="_blank" rel="noopener"'}><b>${name}</b><b aria-hidden="true">${url.startsWith('tel:') ? '✆' : '↗'}</b><span class="meta">${text}</span></a></li>`).join('')}</ul>`).join('')}
    <p class="soft small" style="margin-top:1.25rem">Die Links öffnen Seiten anderer Anbieter im Browser. Ihre Daten aus der App werden dabei nicht übertragen.</p>`;
}
function privacy() {
  app.innerHTML = `
    <div class="bar"><button class="plain back" data-back aria-label="Zurück">‹</button><h1>Datenschutz</h1></div>
    <p>Verantwortlich ist OneBerlinMedia. Anschrift: <a href="https://oneberlinmedia.de/impressum/" target="_blank" rel="noopener">Impressum</a>, E-Mail: kontakt@oneberlinmedia.de.</p>
    <h2>Ihre Briefe und Beträge</h2><p>Fotos, erkannter Text und alle Einträge werden nur auf diesem Gerät gespeichert und verarbeitet. Auch die Texterkennung läuft auf dem Gerät. Wir erhalten nichts davon. Es gibt kein Konto und keine Auswertung Ihrer Nutzung.</p>
    <h2>Werbung</h2><p>Auf der Startseite steht ein Werbebanner für unsere eigenen Angebote, für Firmen, die direkt bei uns gebucht haben, oder mit Empfehlungslinks zu anderen Anbietern. Dafür können wir eine Vergütung oder einen Vorteil erhalten. Die App lädt es von oneberlinmedia.de. Dabei wird technisch bedingt Ihre IP-Adresse übertragen, aber keine Daten aus der App. Das Banner wird zufällig ausgewählt, Werbenetzwerke sind nicht beteiligt. Wir zählen nur, wie oft ein Banner gezeigt und angetippt wird.</p>
    <h2>Kamera</h2><p>Die App öffnet die Kamera-App Ihres Geräts, wenn Sie einen Brief fotografieren, und verwendet nur dieses Foto.</p>
    ${googlePlay ? '<h2>Updates</h2><p>Die App fragt höchstens einmal am Tag bei Google Play nach einer neuen Version. Für Download und Updates gilt die Datenschutzerklärung von Google. Die automatische Suche können Sie unter „Mehr“ abschalten.</p>' : updater ? '<h2>Updates</h2><p>Die App fragt höchstens einmal am Tag bei GitHub (GitHub Inc., USA) nach einer neuen Version. Dabei wird technisch bedingt Ihre IP-Adresse übertragen, aber keine Daten aus der App. Die automatische Suche können Sie unter „Mehr“ abschalten.</p>' : ''}
    <h2>Weitergeben und Löschen</h2><p>Listen und Sicherungen verlassen das Gerät nur, wenn Sie sie selbst teilen. Einträge können Sie jederzeit löschen. Mit der App werden alle Daten entfernt.</p>`;
}

// ---------- Mehr ----------
async function deliver(name, text, type) {
  if (cap) {
    const { uri } = await cap.nativePromise('Filesystem', 'writeFile', { path: name, data: text, directory: 'CACHE', encoding: 'utf8' });
    try { await cap.nativePromise('Share', 'share', { title: name, files: [uri] }); } catch { /* Teilen abgebrochen */ }
    return;
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}
export function csv(list) {
  // Führende =,+,-,@ entschärfen, damit Excel sie nicht als Formel ausführt
  const q = (v) => `"${String(v ?? '').replace(/^[=+\-@]/, "'$&").replace(/"/g, '""')}"`;
  const rows = list.map((d) => { const s = summary(d), r = planStatus(d); return [d.creditor, d.via, d.ref, plain(s.open), day(s.asOf), d.due ? day(d.due) : '', KINDS[d.kind], s.done ? 'erledigt' : 'offen', r ? plain(r.amount) : '', r ? day(r.next) : '', r ? r.left : '']; });
  return '\ufeff' + [['Gläubiger', 'Inkasso/Anwalt', 'Aktenzeichen', 'Offen in Euro', 'Stand', 'Frist', 'Letztes Schreiben', 'Status', 'Monatsrate in Euro', 'Nächste Rate', 'Raten übrig'], ...rows].map((r) => r.map(q).join(';')).join('\r\n');
}
function more() {
  app.innerHTML = `
    <div class="bar"><button class="plain back" data-back aria-label="Zurück">‹</button><h1>Mehr</h1></div>
    <h2>Liste weitergeben</h2><p class="soft">Eine Tabelle für Excel, zum Beispiel für die Schuldnerberatung.</p><button data-csv style="width:100%" ${debts.length ? '' : 'disabled'}>Liste als Tabelle (CSV)</button>
    <h2>Sicherung</h2><p class="soft">Alle Daten liegen nur auf diesem Gerät. Geht es verloren, hilft nur eine Sicherung. Die Datei ist nicht verschlüsselt, bewahren Sie sie gut auf.</p>
    <div class="row"><button data-exp ${debts.length ? '' : 'disabled'}>Sicherung erstellen</button><button data-imp>Sicherung einspielen</button></div>
    <h2>Kostenlose Hilfe</h2><p>Schuldnerberatung gibt es kostenlos bei Caritas, Diakonie, AWO, Verbraucherzentralen und vielen Städten. Bei Post vom Gericht oder Gerichtsvollzieher sollten Sie sich sofort melden.</p><button data-go="/hilfe" style="width:100%">Hilfsangebote ansehen</button>
    ${updater ? `<h2>Updates</h2><label class="tick"><input type="checkbox" id="auto" ${localStorage.getItem('autoUpdate') === 'off' ? '' : 'checked'}>Täglich nach Updates suchen</label><button data-check style="width:100%">Jetzt nach Updates suchen</button>` : ''}
    <h2>Über die App</h2><p>Schuldenblick ${esc(VERSION)} von OneBerlinMedia</p>
    <div class="row"><button data-go="/datenschutz">Datenschutz</button><button data-imprint>Impressum</button></div>
    <p class="soft small">Die App ist ein Hilfsmittel und keine Rechtsberatung. Automatisch erkannte Angaben können falsch sein, es gilt immer der Brief.</p>`;
  onClick('[data-check]', () => checkUpdate(true));
  onClick('[data-imprint]', () => open('https://oneberlinmedia.de/impressum/', '_blank', 'noopener'));
  $('#auto')?.addEventListener('change', (e) => localStorage.setItem('autoUpdate', e.target.checked ? 'on' : 'off'));
  const safe = (fn) => async () => { try { await fn(); } catch (e) { console.error(e); toast('Die Datei konnte nicht erstellt werden.'); } };
  onClick('[data-csv]', safe(() => deliver(`Schulden-${isoToday()}.csv`, csv(debts), 'text/csv')));
  onClick('[data-exp]', safe(async () => deliver(`Schulden-Sicherung-${isoToday()}.json`, JSON.stringify({ app: 'schulden-ueberblick', version: 1, debts, photos: await db.allPhotos() }), 'application/json')));
  onClick('[data-imp]', () => { $('#imp').value = ''; $('#imp').click(); });
}
const validId = (x) => typeof x === 'string' && /^[\w-]{1,64}$/.test(x);
const isDate = (x) => /^\d{4}-\d\d-\d\d$/.test(x);
export function validBackup(b) {
  return b?.app === 'schulden-ueberblick' && b.version === 1 && Array.isArray(b.debts) && Array.isArray(b.photos)
    && b.debts.every((d) => validId(d.id) && typeof d.creditor === 'string' && Number.isFinite(d.updated) && (!d.due || isDate(d.due))
      && (!d.plan || (Number.isInteger(d.plan.rate) && d.plan.rate > 0 && isDate(d.plan.first) && Number.isFinite(d.plan.created)
        && (!d.plan.costId || (validId(d.plan.costId) && [d.plan.percent, d.plan.fee, d.plan.perRate, d.plan.base].every(Number.isFinite))))) && Array.isArray(d.entries) && d.entries.length
      && d.entries.every((e) => validId(e.id) && Number.isFinite(e.amount) && isDate(e.date) && (e.photos || []).every(validId)))
    && b.photos.every((p) => validId(p.id) && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(p.data));
}
$('#imp').onchange = async (e) => {
  let b; try { b = JSON.parse(await e.target.files[0].text()); } catch { /* unten gemeldet */ }
  if (!validBackup(b)) return toast('Das ist keine gültige Sicherung dieser App.');
  if (debts.length && !(await ask('Daten ersetzen?', `Die ${debts.length} vorhandenen Einträge werden durch die Sicherung mit ${b.debts.length} Einträgen ersetzt.`, 'Ersetzen', true))) return;
  try { await db.replaceAll(b.debts, b.photos); await reload(); go('/', true); toast('Sicherung eingespielt'); } catch { toast('Die Sicherung konnte nicht gespeichert werden.'); }
};

// ---------- Navigation ----------
function render() {
  if (dlg.open) dlg.close();
  const [, page, id] = location.hash.slice(1).split('/');
  const secret = !['seiten', 'pruefen', 'mehr', 'hilfe', 'datenschutz'].includes(page);
  if (secret && !shown && debts.length) cover(); else ({ seiten: pages, pruefen: review, schuld: () => detail(id), mehr: more, raten: () => rates(id), datenschutz: privacy, hilfe: help }[page] || home)();
  onClick('[data-go]', (b) => go(b.dataset.go));
  onClick('[data-back]', () => (history.length > 1 ? history.back() : go('/', true)));
}
// Nach einer halben Minute in einer anderen App ist wieder alles verborgen
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { leftAt = Date.now(); return; }
  if (shown && leftAt && Date.now() - leftAt > 30000) { shown = false; if (!/^#\/(seiten|pruefen|mehr|hilfe|datenschutz)/.test(location.hash)) render(); }
});
window.addEventListener('hashchange', () => { render(); scrollTo(0, 0); app.focus({ preventScroll: true }); });
reload().then(render).then(() => checkUpdate(false)).catch((e) => { console.error(e); app.innerHTML = '<div class="note warn">Der Speicher dieses Browsers ist gesperrt. Im privaten Modus funktioniert die App nicht.</div>'; });
if (!cap && 'serviceWorker' in navigator && isSecureContext) navigator.serviceWorker.register('sw.js').catch(() => {});
