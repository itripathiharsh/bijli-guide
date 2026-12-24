import { tr, two, lazy } from './lang.js';
// Appliances: what to ask for in each room, where to stand it, and what the finished room is still missing.
import * as C from './core.js';
const { MARKS } = C, r3 = x => Math.round(x * 1000) / 1000;
// AC and geyser are drawn as points, so they are kept as switches on the room.
export const FIXED = lazy({ ac: two("AC", "AC"), geyser: two("Geyser", "गीज़र") });
const FIRST = { bedroom: ['bed', 'wardrobe', 'ac', 'tv', 'desk'], hall: ['sofa', 'tv', 'ac', 'dtable'], kitchen: ['counter', 'sink', 'hob', 'fridge', 'micro'], bathroom: ['shower', 'wc', 'sink', 'geyser', 'washer'], dining: ['dtable', 'sink', 'fridge', 'ac'], study: ['desk', 'ac', 'wardrobe'], balcony: ['washer', 'sink', 'motor'], store: ['wardrobe', 'washer', 'motor'], pooja: ['mandir'], passage: ['mandir', 'motor'], stairs: ['motor'] };
export const label = k => FIXED[k] || MARKS[k].label;
export const asks = type => { const f = FIRST[type] || []; return [...f, ...C.marksFor(type).filter(k => C.isItem({ type: k }) && !f.includes(k))]; };
const span = [1, .85, .7];
// Best free place for an item, or null when nothing fits. v: room as the house sees it (with shared doors).
// A place is only good when the room's electrical points still find a legal spot, so the best few are tried with the real planner.
const STD0 = C.newStandard();
const trouble = v => { const p = C.makePoints(v, STD0); return p.filter(o => !o.placed).length * 10 + C.findIssues(v, p, STD0, []).length; };
export function autoPlace(v, type) {
  const d = MARKS[type], has = t => v.marks.find(m => m.type === t), way = C.doorOf(v), slab = v.marks.filter(m => m.type === 'counter'), onSlab = ['sink', 'hob', 'micro'].includes(type) && v.type === 'kitchen' && slab.length;
  const win = w => v.marks.some(m => m.type === 'window' && m.wall === w), out = w => (v.outer?.[w]?.length ? 1 : 0), door = w => (way?.wall === w ? 1 : 0), centre = m => { const f = C.foot(v, m); return [f.x + f.L / 2, f.z + f.W / 2]; }, apart = (a, b) => Math.hypot(centre(a)[0] - centre(b)[0], centre(a)[1] - centre(b)[1]);
  const widths = type === 'counter' ? [3.6, 3, 2.4, 2, 1.6, 1.2, .9] : span.map(k => d.w * k);
  const base = trouble(v); let spare = null;
  for (const w0 of widths) {
    const all = [];
    for (let wall = 0; wall < 4; wall++) {
      const len = C.wallLen(v, wall); if (w0 > len) continue;
      for (let x = 0; x <= len - w0 + 1e-6; x += .1) {
        const m = C.cleanMark(v, { id: 'try', type, wall, x: Math.min(x, len - w0), w: w0, h: d.h, y: d.y }); if (onSlab && !slab.some(s => s.wall === wall && m.x >= s.x - .02 && m.x + m.w <= s.x + s.w + .02)) continue; if (C.itemProblem(v, m)) continue;
        const corner = Math.min(m.x, len - m.x - m.w), mid = Math.abs(m.x + m.w / 2 - len / 2), bed = has('bed') || has('sofa'), wet = has('shower'); let s = corner * .6 + door(wall) * .8;
        if (type === 'bed') s = mid * .5 + door(wall) * 2 + win(wall) * .5 + (corner < .45 ? 1 : 0);
        if (type === 'sofa') s = mid * .5 + door(wall) + (has('tv') ? (wall === has('tv').wall ? 12 : wall === (has('tv').wall + 2) % 4 ? 0 : 3) : 0);
        if (type === 'tv') s = mid * .4 + win(wall) + door(wall) * .3 + (bed ? wall === bed.wall ? 12 : wall !== (bed.wall + 2) % 4 ? 3 : Math.abs(C.toWorld(v, wall, m.x + m.w / 2, 0)[wall % 2 ? 2 : 0] - centre(bed)[wall % 2 ? 1 : 0]) : 0);
        if (type === 'dtable') s = mid * .4 + door(wall);
        if (type === 'counter') s = -out(wall) * .8 + corner + door(wall) * .5;
        if (type === 'sink' && onSlab) s = corner - win(wall) * .3; if (type === 'hob' && has('sink')) s = -apart(m, has('sink')); if (type === 'micro') s = -Math.min(...['sink', 'hob'].filter(has).map(t => apart(m, has(t))), 3);
        if (type === 'shower' && way) s = corner * 2 - apart(m, way); if (type === 'wc') s = corner * .4 + (wet ? Math.max(0, 1 - apart(m, wet)) : 0); if (type === 'wardrobe') s += win(wall);
        if (['washer', 'motor', 'cooler'].includes(type) && (wet || has('sink'))) s += Math.max(0, 1.2 - apart(m, wet || has('sink')));
        all.push({ s, m });
      }
    }
    all.sort((a, b) => a.s - b.s); const bad = []; let best = null, tries = 0;
    for (const c of all) {
      if (bad.some(o => o.wall === c.m.wall && Math.abs(o.x - c.m.x) < .25)) continue; const t = trouble({ ...v, marks: [...v.marks, c.m] }) - base;
      if (!best || t < best.t) best = { ...c, t }; if (t <= 0) break; bad.push(c.m); if (++tries > 18) break;
    }
    if (best && best.t < 10) return { ...best.m, id: C.newId() }; if (best && (!spare || best.t < spare.t)) spare = best;
  }
  return spare && { ...spare.m, id: C.newId() };
}
// Stand an item with its centre at a plan point of the room: on the nearest wall, or free on the floor.
export function moveTo(r, m, x, z) {
  const near = [0, 1, 2, 3].map(w => ({ w, ...C.toWall(r, w, x, z) })).sort((a, b) => a.off - b.off)[0], d = C.depthOf(m);
  if (MARKS[m.type].free && near.off - d / 2 > .2) { const here = C.toWall(r, m.wall, x, z), off = here.off - d / 2; if (off > .08) { m.off = r3(off); m.x = here.u - m.w / 2; return C.fitMark(r, m); } }
  delete m.off; m.wall = near.w; m.x = near.u - m.w / 2; return C.fitMark(r, m);
}
// Turn an item that stands free: its back faces the next wall, its middle stays.
export function turn(r, m) { const f = C.foot(r, m), x = f.x + f.L / 2, z = f.z + f.W / 2, w = (m.wall + 1) % 4, t = C.toWall(r, w, x, z); m.wall = w; m.x = t.u - m.w / 2; if (m.off) m.off = Math.max(.08, t.off - C.depthOf(m) / 2); return C.fitMark(r, m); }

const MUST = ['db', 'board', 'light', 'fan', 'ac', 'geyser', 'sock16', 'fridge', 'washer', 'exhaust', 'motor', 'inverter'];
// Everything the room needs, with the reason. on: already agreed. kind 'point' is an electrical point, 'item' is something not marked yet.
export function advise(v, raw, std, house) {
  const pts = C.guideOrder(C.makePoints({ ...v, skip: {} }, std)), T = v.type, has = t => v.marks.some(m => m.type === t), out = [];
  pts.forEach((p, i) => out.push({ kind: 'point', id: p.id, key: p.key, label: p.label, why: p.why, level: MUST.includes(p.key) || (p.key === 'sw2' && T === 'stairs') || (p.key === 'sock6' && pts.findIndex(q => q.key === 'sock6') === i) ? 'must' : 'good', on: !raw.skip[p.id], placed: p.placed, fixed: p.key === 'db' }));
  const miss = (id, why, level = 'good') => out.push({ kind: 'item', id, label: label(id), why, level, on: false, placed: true });
  if (T === 'bedroom' && !has('bed')) miss('bed', tr("Add the bed to get a socket on each side of it.", "बेड जोड़ें, तभी उसके दोनों तरफ़ सॉकेट लगेंगे।"), 'must');
  if (T === 'kitchen') { if (!has('counter')) miss('counter', tr("Add the kitchen counter to place the mixer and oven sockets correctly.", "किचन स्लैब जोड़ें, तभी मिक्सर और ओवन के सॉकेट सही जगह आएँगे।"), 'must'); if (!has('sink')) miss('sink', tr("Sockets can be kept away from water only when its position is known.", "पानी की जगह पता होने पर ही सॉकेट उससे दूर रखे जा सकते हैं।"), 'must'); if (!has('hob')) miss('hob', tr("A chimney point will be placed above the stove.", "चूल्हे के ऊपर चिमनी का पॉइंट आएगा।"), 'must'); if (!has('fridge')) miss('fridge', tr("A refrigerator needs its own circuit.", "फ़्रिज को अलग सर्किट चाहिए।")); }
  if (T === 'bathroom') { if (!has('shower')) miss('shower', tr("Add the bathing area. Electrical points must stay 2 ft away from it.", "नहाने की जगह जोड़ें। बिजली के पॉइंट उससे 2 फ़ुट दूर रखना ज़रूरी है।"), 'must'); if (!raw.geyser) miss('geyser', tr("Even if it will be installed later, lay the circuit now to avoid breaking tiles.", "बाद में लगाना हो तो भी तार अभी डालें, वरना टाइल तोड़नी पड़ेगी।")); }
  if (C.AC_ROOMS.includes(T) && T !== 'dining' && !raw.ac) miss('ac', tr("Even if the AC will be bought later, lay its dedicated circuit now.", "AC बाद में लेना हो तो भी उसका अलग सर्किट अभी डालें।"));
  if (T === 'hall' && !has('tv')) miss('tv', tr("A socket and an internet point will be placed behind the TV.", "टीवी के पीछे सॉकेट और इंटरनेट का पॉइंट आएगा।")); if (T === 'pooja' && !has('mandir')) miss('mandir', tr("A socket for lights will be placed beside the prayer unit.", "मंदिर के बगल में लाइट का सॉकेट आएगा।")); if (T === 'dining' && !has('dtable')) miss('dtable', tr("Add the table to position its socket and light.", "टेबल जोड़ें, ताकि सॉकेट और लाइट उसी के अनुसार आएँ।"));
  if (T === 'study' && !has('desk')) miss('desk', tr("A computer socket will be placed beside the table.", "टेबल के बगल में कंप्यूटर का सॉकेट आएगा।"));
  if (['bedroom', 'hall', 'kitchen', 'study', 'dining'].includes(T) && !has('window') && v.outer?.some(s => s.some(([a, b]) => b - a > .7))) out.push({ kind: 'item', id: 'window', label: tr("Window", "खिड़की"), why: tr("There is an outside wall but no window. The AC and exhaust fan positions depend on it.", "बाहरी दीवार है, पर खिड़की नहीं जोड़ी गई है। AC और एग्ज़ॉस्ट फ़ैन की जगह इसी से तय होती है।"), level: 'good', on: false, placed: true });
  if (house) { if (!house.washer && T === house.washRoom) miss('washer', tr("No washing machine has been added in the house. It needs its own circuit.", "घर में वॉशिंग मशीन नहीं जोड़ी गई है। उसे अलग सर्किट चाहिए।")); if (!house.motor && T === house.motorRoom) miss('motor', tr("If there is a water pump, it needs its own circuit.", "पानी की मोटर हो तो उसे अलग सर्किट चाहिए।")); }
  return out;
}
// What the house as a whole lacks, asked once in the most likely room.
export function houseLack(rooms) { const any = t => rooms.some(r => r.marks.some(m => m.type === t)), t = k => rooms.some(r => r.type === k); return { washer: any('washer'), motor: any('motor'), washRoom: ['balcony', 'store', 'bathroom', 'kitchen'].find(t), motorRoom: ['stairs', 'store', 'balcony', 'passage'].find(t) }; }
