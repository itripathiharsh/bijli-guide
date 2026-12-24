// Saves rooms on this phone/computer only (IndexedDB). Falls back to memory if the browser refuses.
let db; const mem = new Map();
export let saved = true;
const open = () => db ??= new Promise(ok => {
  try {
    const q = indexedDB.open('bijli-app', 1);
    q.onupgradeneeded = () => q.result.createObjectStore('kv');
    q.onsuccess = () => ok(q.result); q.onerror = q.onblocked = () => { saved = false; ok(null); };
  } catch { saved = false; ok(null); }
});
async function tx(mode, fn) {
  const d = await open(); if (!d) return undefined;
  return new Promise((ok, no) => { const t = d.transaction('kv', mode), q = fn(t.objectStore('kv')); t.oncomplete = () => ok(q.result); t.onerror = t.onabort = () => no(t.error); });
}
export async function put(k, v) { mem.set(k, v); try { await tx('readwrite', s => s.put(JSON.parse(JSON.stringify(v)), k)); return saved; } catch { return false; } }
export async function del(k) { mem.delete(k); await tx('readwrite', s => s.delete(k)); }
export async function all() {
  try { const ks = await tx('readonly', s => s.getAllKeys()), vs = await tx('readonly', s => s.getAll()); if (ks) return new Map(ks.map((k, i) => [k, vs[i]])); } catch { saved = false; }
  return new Map(mem);
}
