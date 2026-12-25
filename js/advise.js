import { tr, two, lazy } from './lang.js';
// Appliances: what to ask for in each room, where to stand it, and what the finished room is still missing.
import * as C from './core.js';
const { MARKS } = C, r3 = x => Math.round(x * 1000) / 1000;
// AC and geyser are drawn as points, so they are kept as switches on the room.
export const FIXED = lazy({ ac: two("AC", "AC"), geyser: two("Geyser", "गीज़र") });
const FIRST = { bedroom: ['bed', 'wardrobe', 'ac', 'tv', 'desk'], hall: ['sofa', 'tv', 'ac', 'dtable'], kitchen: ['counter', 'sink', 'hob', 'fridge', 'micro', 'otg'], bathroom: ['shower', 'wc', 'sink', 'geyser', 'washer'], dining: ['dtable', 'sink', 'fridge', 'ac'], study: ['desk', 'ac', 'wardrobe'], balcony: ['washer', 'sink', 'motor'], store: ['wardrobe', 'washer', 'motor'], pooja: ['mandir'], passage: ['mandir', 'motor'], stairs: ['motor'] };
export const label = k => FIXED[k] || MARKS[k].label;
export const asks = type => { const f = FIRST[type] || []; return [...f, ...C.marksFor(type).filter(k => C.isItem({ type: k }) && !MARKS[k].extra && !f.includes(k))]; };
// Accessories for a room, and the ones that go well together (added with one tap, only what is still missing).
export const extras = type => C.marksFor(type).filter(k => MARKS[k].extra);
const SET = { hall: ['tvunit', 'ctable', 'rug', 'curtain', 'plant', 'frame', 'clock'], bedroom: ['sidetable', 'sidetable', 'rug', 'curtain', 'dresser', 'frame'], study: ['shelf', 'curtain', 'lamp', 'clock'], dining: ['curtain', 'rug', 'frame', 'clock'], kitchen: ['wallcab', 'cylinder', 'clock'], bathroom: ['towel'], balcony: ['chair', 'plant'], passage: ['shoerack', 'frame'], stairs: ['shoerack', 'plant'], pooja: ['rug'] };
const NEEDS = { tvunit: 'tv', ctable: 'sofa', sidetable: 'bed', curtain: 'window', wallcab: 'counter', cylinder: 'hob' };
export function matching(v) {
  const n = {}, count = k => v.marks.filter(m => m.type === k).length;
  return (SET[v.type] || []).filter(k => { n[k] = (n[k] || 0) + 1; return count(k) < n[k] && (!NEEDS[k] || count(NEEDS[k])); });
}
const span = [1, .85, .7];
// Best free place for an item, or null when nothing fits. v: room as the house sees it (with shared doors).
// A place is only good when the room's electrical points still find a legal spot, so the best few are tried with the real planner.
const STD0 = C.newStandard();
const spots = v => C.makePoints(v, STD0), count = (v, p) => p.filter(o => !o.placed).length * 10 + C.findIssues(v, p, STD0, []).length;
// Accessories with one natural place: a carpet or centre table before the sofa, curtains on a window.
function natural(v, type) {
  const d = MARKS[type], has = t => v.marks.find(m => m.type === t), fit = o => C.cleanMark(v, { id: 'try', type, w: d.w, h: d.h, y: d.y, ...o }), out = [];
  if (type === 'curtain') for (const m of v.marks) if (m.type === 'window' && !v.marks.some(o => o.type === 'curtain' && o.wall === m.wall && o.x < m.x + m.w && m.x < o.x + o.w)) out.push(fit({ wall: m.wall, x: Math.max(0, m.x - .12), w: m.w + .24, y: Math.max(0, m.y - .1), h: m.h + .22 }));
  if (type === 'ctable' || type === 'rug') {
    const by = has('sofa') || (type === 'rug' && (has('bed') || has('dtable'))) || null, wall = by ? by.wall : v.L >= v.W ? 0 : 1, deep = C.wallLen(v, wall + 1), len = C.wallLen(v, wall);
    for (const k of [1, .85, .7, .55]) { const w = Math.min(d.w * k, len - .3), dd = d.depth * k, mid = by ? by.x + by.w / 2 : len / 2, front = by ? (by.off || 0) + C.depthOf(by) : 0, off = !by ? (deep - dd) / 2 : type === 'ctable' ? front + .35 : by.type === 'sofa' ? front - .1 : by.type === 'dtable' ? (by.off || 0) + (C.depthOf(by) - dd) / 2 : front - dd / 2; if (off + dd <= deep - .05) out.push(fit({ wall, x: Math.min(Math.max(.1, mid - w / 2), len - w - .1), w, d: r3(dd), off: Math.max(.09, off) })); }
  }
  return out;
}
const trouble = v => { const p = C.makePoints(v, STD0); return p.filter(o => !o.placed).length * 10 + C.findIssues(v, p, STD0, []).length; };
export function autoPlace(v, type) {
  const d = MARKS[type], has = t => v.marks.find(m => m.type === t), way = C.doorOf(v), slab = v.marks.filter(m => m.type === 'counter'), onSlab = C.ONSLAB.includes(type) && v.type === 'kitchen' && slab.length;
  const win = w => v.marks.some(m => m.type === 'window' && m.wall === w), out = w => (v.outer?.[w]?.length ? 1 : 0), door = w => (way?.wall === w ? 1 : 0), centre = m => { const f = C.foot(v, m); return [f.x + f.L / 2, f.z + f.W / 2]; }, apart = (a, b) => Math.hypot(centre(a)[0] - centre(b)[0], centre(a)[1] - centre(b)[1]);
  const widths = type === 'counter' ? [3.6, 3, 2.4, 2, 1.6, 1.2, .9] : span.map(k => d.w * k);
  if (['curtain', 'ctable', 'rug'].includes(type)) { const m = natural(v, type).find(m => !C.itemProblem(v, m)); return m ? { ...m, id: C.newId() } : null; }
  // An accessory must not push an electrical point out of its place.
  const was = d.extra && spots(v), shift = p => was.filter(a => { const b = p.find(o => o.id === a.id); return a.placed && (!b?.placed || a.wall !== b.wall || Math.abs((a.u ?? 0) - (b.u ?? 0)) > .02); }).length;
  const near = { sidetable: 'bed', tvunit: 'tv', lamp: has('sofa') ? 'sofa' : 'bed', towel: 'shower' }[type], mate = near && has(near); if (['sidetable', 'tvunit'].includes(type) && !mate) return null;
  const base = was ? count(v, was) : trouble(v); let spare = null;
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
        if (type === 'sink' && onSlab) s = corner - win(wall) * .3; if (type === 'hob' && has('sink')) s = -apart(m, has('sink')); if (type === 'micro' || type === 'otg') s = -Math.min(...['sink', 'hob', 'micro', 'otg'].filter(has).map(t => apart(m, has(t))), 3);
        if (type === 'shower' && way) s = corner * 2 - apart(m, way); if (type === 'wc') s = corner * .4 + (wet ? Math.max(0, 1 - apart(m, wet)) : 0); if (type === 'wardrobe') s += win(wall);
        if (type === 'sidetable') { const side = o => o.x + o.w / 2 > mate.x + mate.w / 2; if (wall !== mate.wall || v.marks.some(o => o.type === type && o.wall === wall && side(o) === side(m))) continue; s = Math.min(Math.abs(m.x - mate.x - mate.w), Math.abs(m.x + m.w - mate.x)); if (s > .5) continue; }
        if (type === 'tvunit') { if (wall !== mate.wall) continue; s = Math.abs(m.x + m.w / 2 - mate.x - mate.w / 2); }
        if (type === 'lamp' || type === 'towel') s = mate ? apart(m, mate) : corner; if (type === 'plant') s = corner - out(wall) * .2; if (type === 'shoerack' && way) s = apart(m, way);
        if (type === 'frame') s = mid * .6 + door(wall) * .5 - ((has('sofa') || has('bed'))?.wall === wall ? .8 : 0); if (type === 'clock') s = mid * .3 + door(wall) * .3; if (type === 'chair') s = corner * .3 + (has('sofa') ? (wall === has('sofa').wall ? 1 : 0) + apart(m, has('sofa')) * .4 : 0);
        if (type === 'wallcab') { const top = slab.find(o => o.wall === wall && m.x >= o.x - .02 && m.x + m.w <= o.x + o.w + .02), hob = has('hob'); if (!top || (hob?.wall === wall && m.x < hob.x + hob.w + .05 && hob.x < m.x + m.w + .05)) continue; s = corner; }
        if (type === 'dishwasher') s = has('sink') ? apart(m, has('sink')) : corner;
        if (['washer', 'motor', 'cooler'].includes(type) && (wet || has('sink'))) s += Math.max(0, 1.2 - apart(m, wet || has('sink')));
        const hid = v.marks.some(o => C.isItem(o) && (C.hidden(v, m, o) || C.hidden(v, o, m))); all.push({ s: s + (hid ? 8 : 0), m, hid });
      }
    }
    all.sort((a, b) => a.s - b.s); const bad = []; let best = null, tries = 0;
    for (const c of all) {
      if (bad.some(o => o.wall === c.m.wall && Math.abs(o.x - c.m.x) < .25)) continue; const v2 = { ...v, marks: [...v.marks, c.m] }, p2 = was && spots(v2), t = (was ? count(v2, p2) + shift(p2) : trouble(v2)) - base;
      if (!best || t < best.t) best = { ...c, t }; if (t <= 0) break; bad.push(c.m); if (++tries > 18) break;
    }
    if (best && best.t < 10 && !best.hid) return { ...best.m, id: C.newId() }; const cost = c => c.t + (c.hid ? 5 : 0); if (best && (!spare || cost(best) < cost(spare))) spare = best;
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

const MUST = ['db', 'board', 'light', 'panel', 'spot', 'hang', 'fan', 'ac', 'geyser', 'sock16', 'fridge', 'washer', 'exhaust', 'motor', 'inverter'];
// Everything the room needs, with the reason. on: already agreed. kind 'point' is an electrical point, 'item' is something not marked yet.
export function advise(v, raw, std, house) {
  const pts = C.guideOrder(C.makePoints({ ...v, skip: {} }, std)).filter(p => !C.PLUS[p.plus || p.id]), T = v.type, has = t => v.marks.some(m => m.type === t), out = [];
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
  return [...out, ...ideas(v, raw, std, house)];
}
// The usual AC size for a floor area. A rule of thumb; heat from the roof or big windows can ask for more.
export const tonFor = r => { const a = r.L * r.W * 10.764; return a <= 120 ? 1 : a <= 190 ? 1.5 : 2; };
// Ideas that make the room better. kind 'plus': an extra point. 'ton': another AC size. 'home': a setting of the house. 'item': an accessory. 'note': only to read.
function ideas(v, raw, std, house) {
  const T = v.type, has = t => v.marks.find(m => m.type === t), out = [], all = C.makePoints({ ...v, plus: Object.fromEntries(Object.keys(C.PLUS).map(k => [k, true])) }, std), at = k => all.find(p => p.key === k && p.placed && !p.host);
  for (const k in C.PLUS) { const p = all.find(q => q.id === k); if (p && (p.placed || raw.plus?.[k])) out.push({ kind: 'plus', id: k, label: C.PLUS[k].label, why: C.PLUS[k].why, level: 'idea', on: !!raw.plus?.[k], placed: p.placed }); }
  const ton = tonFor(v); if (raw.ac && C.AC_ROOMS.includes(T) && raw.ac !== ton) out.push({ kind: 'ton', id: String(ton), label: tr("Change the AC to {0} ton", "AC {0} टन का करें", ton), why: tr("The room is {0} sq ft. {1} ton usually suits this size. A room under a hot roof may need more.", "कमरा {0} वर्ग फ़ुट का है। इस आकार के लिए आम तौर पर {1} टन ठीक रहता है। गर्म छत के नीचे ज़्यादा लग सकता है।", Math.round(v.L * v.W * 10.764), ton), level: 'idea', on: false, placed: true });
  if (house && !house.inverter && v.db && v.main !== false) out.push({ kind: 'home', id: 'inverter', label: tr("Inverter backup", "इन्वर्टर बैकअप"), why: tr("Lights, fans and small sockets keep working in a power cut. Its separate wiring is easy to lay only now.", "बिजली जाने पर भी लाइट, पंखे और छोटे सॉकेट चलते रहेंगे। इसका अलग तार अभी डालना ही आसान है।"), level: 'idea', on: false, placed: true });
  const why = { sidetable: tr("Shows that the bedside sockets stay clear above it.", "इससे दिखेगा कि बेड के सॉकेट टेबल के ऊपर खुले रहते हैं।"), dresser: tr("It gets its own socket for a trimmer and a mirror light.", "इसे ट्रिमर और शीशे की लाइट के लिए अपना सॉकेट मिलेगा।"), tvunit: tr("Keeps the set-top box and router near their points, with the wires hidden.", "सेट-टॉप बॉक्स और राउटर अपने पॉइंट के पास रहेंगे और तार छिपे रहेंगे।"), curtain: tr("Curtains need free wall beside the window, so points are kept away from there.", "पर्दों को खिड़की के बगल में खाली दीवार चाहिए, इसलिए पॉइंट वहाँ से दूर रखे जाते हैं।"), wallcab: tr("Sockets and the chimney point are kept clear of the cupboards.", "सॉकेट और चिमनी पॉइंट अलमारी से अलग रखे जाते हैं।"), towel: tr("Marks the drilling place, so that no wire is laid behind it.", "छेद करने की जगह तय हो जाती है, ताकि वहाँ तार न डाला जाए।"), shelf: tr("Keeps the wall behind it free of points that would be hidden.", "इसके पीछे ऐसा कोई पॉइंट नहीं आएगा जो छिप जाए।"), shoerack: tr("Near the door, clear of the switchboard.", "दरवाज़े के पास, स्विच बोर्ड से अलग।"), lamp: tr("Soft light for reading, with its own socket.", "पढ़ने के लिए हल्की रोशनी, अपने सॉकेट के साथ।") };
  for (const k of new Set(matching(v))) if (why[k]) out.push({ kind: 'item', id: k, label: label(k), why: why[k], level: 'idea', on: false, placed: true });
  const note = (id, label, why) => out.push({ kind: 'note', id, label, why, level: 'note', on: false, placed: true }), ac = at('ac'), bed = has('bed'), fr = has('fridge'), hob = has('hob'), tv = has('tv'), sofa = has('sofa'), gap = (a, b) => { const p = C.foot(v, a), q = C.foot(v, b); return Math.hypot(Math.max(p.x - q.x - q.L, q.x - p.x - p.L, 0), Math.max(p.z - q.z - q.W, q.z - p.z - p.W, 0)); };
  if (raw.ac && ac && bed && ac.wall === bed.wall && ac.u > bed.x - .3 && ac.u < bed.x + bed.w + .3) note('acbed', tr("The AC is above the head of the bed", "AC बेड के सिरहाने के ऊपर है"), tr("Cold air and any water drip fall on the sleeper. Move the AC to a side wall.", "ठंडी हवा और टपकता पानी सोने वाले पर गिरेगा। AC को बगल की दीवार पर ले जाएँ।"));
  if (fr && hob && gap(fr, hob) < .3) note('hotfridge', tr("The refrigerator is next to the stove", "फ़्रिज चूल्हे के पास है"), tr("Heat makes it run longer and use more electricity. Leave at least 1 ft between them.", "गर्मी से फ़्रिज ज़्यादा चलता है और बिजली ज़्यादा लगती है। बीच में कम से कम 1 फ़ुट जगह रखें।"));
  if (tv && v.marks.some(m => m.type === 'window' && m.wall === (tv.wall + 2) % 4)) note('glare', tr("The TV faces a window", "टीवी खिड़की के सामने है"), tr("Daylight will reflect on the screen. Add curtains or move the TV to a side wall.", "दिन की रोशनी स्क्रीन पर चमकेगी। पर्दे लगाएँ या टीवी बगल की दीवार पर ले जाएँ।"));
  if (tv && sofa && gap(tv, sofa) < 1.5) note('close', tr("The sofa is very close to the TV", "सोफ़ा टीवी के बहुत पास है"), tr("About 6 ft or more is comfortable for most screens.", "ज़्यादातर टीवी के लिए लगभग 6 फ़ुट या उससे ज़्यादा दूरी आरामदायक है।"));
  return out;
}
// What the house as a whole lacks, asked once in the most likely room.
export function houseLack(rooms, h) { const any = t => rooms.some(r => r.marks.some(m => m.type === t)), t = k => rooms.some(r => r.type === k); return { inverter: !!h?.inverter, washer: any('washer'), motor: any('motor'), washRoom: ['balcony', 'store', 'bathroom', 'kitchen'].find(t), motorRoom: ['stairs', 'store', 'balcony', 'passage'].find(t) }; }
