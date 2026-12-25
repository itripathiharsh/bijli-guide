// Records made on the building site: the slab check, changes made on site, meter readings, and joining the work of several phones.
import { tr, two, lazy } from './lang.js';
import * as C from './core.js';
const id = s => String(s ?? '').replace(/[^\w-]/g, '').slice(0, 40), img = s => (typeof s === 'string' && /^data:image\/(jpeg|png|webp);base64,[\w+/=]+$/.test(s) && s.length < 4e6 ? s : null), when = v => (Number.isFinite(+v) && +v > 0 && +v < 4e12 ? Math.round(+v) : 0);
/* ---------- before the slab is cast ---------- */
export const SLAB = lazy({
  mark: two("Every ceiling point is marked on the shuttering, measured from two walls", "छत का हर पॉइंट शटरिंग पर दो दीवारों से नापकर मार्क किया है"),
  box: two("Fan and light boxes are fixed at the marks and filled with paper or foam", "पंखे और लाइट के बॉक्स निशान पर लगे हैं और उनमें काग़ज़ या फ़ोम भरा है"),
  hook: two("Every fan hook is tied to the steel bars, not only to the box", "पंखे का हर हुक सरिये से बँधा है, सिर्फ़ बॉक्स से नहीं"),
  pipe: two("Conduits are tied to the steel, joined with solvent, and none is crushed", "पाइप सरिये से बँधे हैं, जोड़ सॉल्यूशन से चिपके हैं और कोई पाइप दबा नहीं है"),
  drop: two("Each conduit comes down exactly above its wall chase", "हर पाइप अपनी दीवार की झिरी के ठीक ऊपर उतरता है"),
  seal: two("All open pipe ends are closed", "पाइप के सभी खुले सिरे बंद हैं"),
  spare: two("One spare conduit is laid for the future", "आगे की ज़रूरत के लिए एक खाली पाइप डाला है"),
});
export const slabPoints = (plan, f) => [...plan.rooms.values()].filter(q => q.view.floor === f).flatMap(q => q.points.filter(p => p.placed && p.surface === 'ceiling').map(p => ({ room: q.view.id, id: p.id, key: p.key, label: p.label, where: C.whereText(q.view, p), at: [q.view.x + p.x, q.view.z + p.z].map(n => Math.round(n * 20)).join('_') })));
const sign = pts => pts.map(p => `${p.room}.${p.id}@${p.at}`).sort();
export const slabSign = (plan, f) => sign(slabPoints(plan, f)).join('|');
export function slab(h, plan, f) {
  const s = h.slab[f] || { on: {}, photos: [], ok: null, old: false }, pts = slabPoints(plan, f), riser = plan.boxes.filter(b => b.riser && b.floor === f + 1).map(b => b.riser), left = Object.keys(SLAB).filter(k => !s.on[k]), ready = !left.length && s.photos.length > 0, was = s.ok === null ? null : new Set(s.ok.split('|')), now = sign(pts);
  return { ...s, pts, riser, left, ready, cast: s.old || s.ok !== null, moved: was ? pts.filter(p => !was.has(`${p.room}.${p.id}@${p.at}`)) : [], same: was ? now.length === was.size && now.every(x => was.has(x)) : false };
}
export const edit = (h, f) => (h.slab[f] ??= { on: {}, photos: [], ok: null, old: false });
/* ---------- meter readings ---------- */
export const READ = lazy({ ir: { label: two("Insulation, megaohm", "इंसुलेशन, मेगाओम"), ok: v => v >= 1, need: two("at least 1", "कम से कम 1") }, trip: { label: two("RCCB trip time, millisecond", "RCCB बंद होने का समय, मिलीसेकंड"), ok: v => v <= 300, need: two("300 or less", "300 या कम") }, earth: { label: two("Earth resistance, ohm", "अर्थ रेज़िस्टेंस, ओम"), ok: v => v <= 5, need: two("5 or less, or as the electricity company asks", "5 या कम, या जितना बिजली कंपनी कहे"), soft: true } });
export const wants = plan => [...plan.circuits.map(c => ({ k: `ir.${c.room}.${c.pts[0].id}`, t: 'ir', label: `${c.id}: ${c.name}` })), ...plan.boxes.flatMap(b => [...new Set(b.circuits.map(c => c.rccb))].sort().map(n => ({ k: `trip.${b.floor}.${n}`, t: 'trip', label: `${b.name}, RCCB ${n}` }))), { k: 'earth', t: 'earth', label: tr("Earth pit", "अर्थ पिट") }];
export function readings(h, plan) { const all = wants(plan).map(w => { const v = h.read[w.k]?.[0]; return { ...w, v, bad: v !== undefined && !READ[w.t].ok(v) }; }); return { all, done: all.filter(r => r.v !== undefined).length, bad: all.filter(r => r.bad && !READ[r.t].soft), high: all.filter(r => r.bad && READ[r.t].soft) }; }
/* ---------- what is saved ---------- */
export function clean(x, h) {
  for (const f of [0, 1, 2, 3]) { const s = x.slab?.[f]; if (s && typeof s === 'object') h.slab[f] = { on: Object.fromEntries(Object.keys(SLAB).filter(k => s.on?.[k] === true).map(k => [k, true])), photos: (Array.isArray(s.photos) ? s.photos : []).slice(0, 8).map(img).filter(Boolean), ok: typeof s.ok === 'string' ? s.ok.replace(/[^\w.@|-]/g, '').slice(0, 12000) : null, old: s.old === true }; }
  if (Array.isArray(x.notes)) h.notes = x.notes.slice(0, 60).filter(n => n && typeof n === 'object').map(n => ({ id: id(n.id) || C.newId(), room: id(n.room), t: String(n.t ?? '').slice(0, 300), by: n.by === 'lead' ? 'lead' : 'team', photo: img(n.photo), ok: n.ok === true, at: when(n.at) }));
  for (const [k, v] of Object.entries(x.read || {}).slice(0, 200)) if (/^[\w.-]{1,90}$/.test(k) && Array.isArray(v) && Number.isFinite(+v[0]) && v[0] !== null && +v[0] >= 0) h.read[k] = [Math.min(1e5, +v[0]), when(v[1])];
}
/* ---------- several phones, one house ---------- */
// Copies only finished work from one copy of the house into another; the plan of the first is never touched. A tick counts only if the point is still at the same place.
export function join(to, from, plan, std) {
  const n = { ticks: 0, photos: 0, notes: 0, reads: 0, old: 0 }, src = new Map(from.rooms.map(r => [r.id, r])), rooms = new Map(to.rooms.map(r => [r.id, r]));
  for (const r of to.rooms) {
    const o = src.get(r.id), q = plan.rooms.get(r.id); if (!o || !q) continue;
    for (const [k, v] of Object.entries(o.done)) { const p = q.points.find(p => p.id === k); if (r.done[k] === v) continue; if (p?.placed && C.doneKey(p, std) === v) { r.done[k] = v; n.ticks++; } else n.old++; }
    o.walls.forEach((w, i) => { const mine = r.walls[i]; if (w.proof && w.proof !== mine.proof && (!mine.proof || (w.proofAt || 0) > (mine.proofAt || 0))) { mine.proof = w.proof; mine.proofAt = w.proofAt || 0; n.photos++; } });
  }
  const a = to.h, b = from.h, had = new Set(a.notes.map(x => x.id));
  for (const x of b.notes) if (!had.has(x.id) && a.notes.length < 60) { a.notes.push(structuredClone(x)); n.notes++; }
  for (const f in b.slab) { const s = edit(a, f), o = b.slab[f]; if (s.old) continue; for (const k in o.on) if (!s.on[k]) { s.on[k] = true; n.ticks++; } for (const p of o.photos) if (!s.photos.includes(p) && s.photos.length < 8) { s.photos.push(p); n.photos++; } }
  for (const k in b.tests) if (!a.tests[k]) { a.tests[k] = true; n.ticks++; }
  for (const [k, v] of Object.entries(b.read)) { const m = a.read[k]; if (!m || (v[1] > m[1] && v[0] !== m[0])) { a.read[k] = [...v]; n.reads++; } }
  return n;
}
// The file for other phones: no prices and no customer details.
export const parcel = (h, rooms, std, fill) => ({ app: 'bijli-guide', kind: 'share', house: { ...h, quote: null }, rooms, std, fill });
