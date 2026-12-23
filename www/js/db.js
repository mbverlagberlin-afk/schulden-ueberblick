// Speicher nur auf diesem Gerät (IndexedDB).
let dbp;
function open() {
  return (dbp ??= new Promise((res, rej) => {
    const r = indexedDB.open('schulden', 1);
    r.onupgradeneeded = () => { r.result.createObjectStore('debts', { keyPath: 'id' }); r.result.createObjectStore('photos', { keyPath: 'id' }); };
    r.onsuccess = () => res(r.result);
    r.onerror = () => { dbp = null; rej(r.error); };
  }));
}
async function tx(stores, mode, fn) {
  const db = await open();
  return new Promise((res, rej) => {
    const t = db.transaction(stores, mode);
    const out = fn(t);
    t.oncomplete = () => res(out?.result);
    t.onerror = t.onabort = () => rej(t.error || new Error('Speichern fehlgeschlagen'));
  });
}
export const allDebts = () => tx(['debts'], 'readonly', (t) => t.objectStore('debts').getAll());
export const allPhotos = () => tx(['photos'], 'readonly', (t) => t.objectStore('photos').getAll());
export const getPhoto = (id) => tx(['photos'], 'readonly', (t) => t.objectStore('photos').get(id));
export const saveDebt = (debt, photos = []) => tx(['debts', 'photos'], 'readwrite', (t) => {
  for (const p of photos) t.objectStore('photos').put(p);
  t.objectStore('debts').put(debt);
});
export const removePhotos = (ids) => tx(['photos'], 'readwrite', (t) => { for (const i of ids) t.objectStore('photos').delete(i); });
export const deleteDebt = (debt) => tx(['debts', 'photos'], 'readwrite', (t) => {
  for (const e of debt.entries) for (const p of e.photos || []) t.objectStore('photos').delete(p);
  t.objectStore('debts').delete(debt.id);
});
export const replaceAll = (debts, photos) => tx(['debts', 'photos'], 'readwrite', (t) => {
  t.objectStore('debts').clear(); t.objectStore('photos').clear();
  for (const d of debts) t.objectStore('debts').put(d);
  for (const p of photos) t.objectStore('photos').put(p);
});
