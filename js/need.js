// The house checklist: everything a home usually needs, what this house already has, and one tap to add the rest.
import { tr, lazy, two } from './lang.js';
import * as C from './core.js';
import * as H from './house.js';
import * as A from './advise.js';
import { level } from './lamps.js';
export const GROUPS = lazy({ safe: two("Safety", "सुरक्षा"), light: two("Lights", "लाइट"), air: two("Air and cooling", "हवा और ठंडक"), water: two("Water", "पानी"), net: two("Internet and security", "इंटरनेट और निगरानी"), power: two("Power and backup", "बिजली और बैकअप") });
// add: what one tap changes. [kind, name, ids of rooms]. auto: the app always plans it.
export function needs(h, rooms, hp) {
  const out = [], Q = [...hp.rooms.values()], of = (...t) => rooms.filter(r => t.includes(r.type)), pts = r => hp.rooms.get(r.id).points, on = f => Q.flatMap(q => q.points.filter(p => p.placed && !p.host && f(p)).map(() => q.view.id)), key = k => on(p => p.key === k), id = k => on(p => p.id === k), ids = a => a.map(r => r.id), main = Q.find(q => q.view.mainDoor)?.view.id;
  const put = (group, name, label, why, lvl, where, add = null, extra = {}) => out.push({ id: name, group, label, why, level: lvl, where: [...new Set(where)], n: where.length, have: where.length > 0, add, ...extra });
  const sure = (group, name, label, why) => put(group, name, label, why, 'must', [], null, { have: true, auto: true });
  const plus = (group, k, lvl, to, where = id(k)) => { if (to.length || where.length) put(group, k, C.PLUS[k].label, C.PLUS[k].why, lvl, where, ['plus', k, to]); };
  const lacking = (list, k) => ids(list.filter(r => !pts(r).some(p => p.key === k && p.placed)));
  /* safety */
  sure('safe', 'rccb', tr("RCCB, shock protection", "RCCB, करंट से सुरक्षा"), tr("In the main DB: {0}. Cuts the supply when current leaks through a person.", "मेन DB में: {0}। शरीर से करंट गुज़रते ही सप्लाई काट देता है।", hp.supply.rccb));
  sure('safe', 'mcb', tr("A separate MCB for every circuit", "हर सर्किट का अलग MCB"), tr("Circuits: {0}. A fault in one does not switch off the whole house.", "सर्किट: {0}। एक में ख़राबी आने पर पूरा घर बंद नहीं होता।", hp.circuits.length));
  sure('safe', 'earth', tr("Earthing", "अर्थिंग"), tr("An earth wire runs to every point and to an electrode in the ground.", "अर्थ का तार हर पॉइंट तक और ज़मीन के इलेक्ट्रोड तक जाता है।"));
  put('safe', 'spd', H.KIT.spd.label, tr("Protects the TV, refrigerator and AC from lightning and voltage jumps. It sits in the main DB.", "बिजली गिरने और वोल्टेज के झटके से टीवी, फ़्रिज और AC को बचाता है। यह मेन DB में लगता है।"), 'good', h.kit.spd ? [hp.boxes[0]?.room].filter(Boolean) : [], ['kit', 'spd', []]);
  { const floors = [...new Set(rooms.map(r => r.floor))], got = key('smoke'), bare = floors.filter(f => !rooms.some(r => r.floor === f && got.includes(r.id))), to = bare.map(f => ['passage', 'hall', 'bedroom', 'stairs', 'study'].map(t => rooms.find(r => r.floor === f && r.type === t)).find(Boolean)).filter(Boolean); if (to.length || got.length) put('safe', 'smoke', C.PLUS.smoke.label, C.PLUS.smoke.why + ' ' + tr("One for every floor.", "हर मंज़िल पर एक।"), 'good', got, ['plus', 'smoke', ids(to)], { have: got.length > 0 && !to.length }); }
  if (of('kitchen').length) plus('safe', 'gasl', 'good', ids(of('kitchen')), key('gas'));
  /* lights */
  { const dark = rooms.filter(r => level(r, pts(r)).low); put('light', 'bright', tr("Enough light in every room", "हर कमरे में पूरी रोशनी"), dark.length ? tr("Too dark: {0}.", "इनमें रोशनी कम है: {0}।", dark.map(r => hp.V.get(r.id).title).join(', ')) : tr("Checked from the size and use of each room.", "हर कमरे के आकार और इस्तेमाल से जाँचा गया।"), 'must', [], ['light', '', ids(dark)], { have: !dark.length }); }
  if (main) plus('light', 'gate', 'must', [main], key('gate'));
  if (of('stairs').length) { const lack = lacking(of('stairs'), 'foot'); plus('light', 'footl', 'good', lack.length ? lack : ids(of('stairs')), key('foot').filter(i => of('stairs').some(r => r.id === i))); out.at(-1).id = 'stairfoot'; out.at(-1).label = tr("Foot lights on the stairs", "सीढ़ी पर फ़ुट लाइट"); }
  { const near = of('bathroom', 'bedroom'); if (near.length) { plus('light', 'footl', 'idea', [near[0].id], key('foot').filter(i => near.some(r => r.id === i))); out.at(-1).id = 'night'; out.at(-1).label = tr("Night light near the bathroom or bed", "बाथरूम या बेड के पास रात की लाइट"); } }
  if (of('hall').length) plus('light', 'cove', 'idea', [of('hall')[0].id], key('strip'));
  /* air */
  { const live = rooms.filter(r => C.fanNeed(r)), none = live.filter(r => !pts(r).some(p => p.key === 'fan' && p.placed)); if (live.length) put('air', 'fans', tr("Fans in every living room and bedroom", "हर हॉल और बेडरूम में पंखा"), none.length ? tr("Without a fan: {0}.", "इनमें पंखा नहीं है: {0}।", none.map(r => hp.V.get(r.id).title).join(', ')) : tr("One for about every 150 sq ft.", "लगभग हर 150 वर्ग फ़ुट पर एक।"), 'must', none.length ? [] : key('fan'), ['fan', '', ids(none)], { have: !none.length }); }
  { const wet = of('kitchen', 'bathroom'), none = wet.filter(r => !pts(r).some(p => p.key === 'exhaust' && p.placed)); if (wet.length) put('air', 'exhaust', tr("Exhaust fan in the kitchen and bathrooms", "किचन और बाथरूम में एग्ज़ॉस्ट फ़ैन"), tr("Removes steam, smoke and smell.", "भाप, धुआँ और बदबू बाहर निकालता है।"), 'must', none.length ? [] : key('exhaust'), ['back', 'exhaust', ids(none)], { have: !none.length }); }
  if (of('bedroom').length) put('air', 'ac', tr("AC point", "AC पॉइंट"), tr("Even if the AC will be bought later, lay its dedicated circuit now.", "AC बाद में लेना हो तो भी उसका अलग सर्किट अभी डालें।"), 'good', key('ac'), ['item', 'ac', [of('bedroom')[0].id]]);
  /* water */
  if (of('bathroom').length) put('water', 'geyser', tr("Geyser point", "गीज़र पॉइंट"), tr("Even if it will be installed later, lay the circuit now to avoid breaking tiles.", "बाद में लगाना हो तो भी तार अभी डालें, वरना टाइल तोड़नी पड़ेगी।"), 'good', key('geyser'), ['item', 'geyser', [of('bathroom')[0].id]]);
  const lack = A.houseLack(rooms, h), spot = t => (t ? ids(of(t)) : []);
  if (lack.washRoom || lack.washer) put('water', 'washer', tr("Washing machine", "वॉशिंग मशीन"), tr("It needs its own circuit and a water tap.", "इसे अलग सर्किट और पानी का नल चाहिए।"), 'good', key('washer'), ['item', 'washer', spot(lack.washRoom)]);
  if (lack.motorRoom || lack.motor) put('water', 'motor', tr("Water pump", "पानी की मोटर"), tr("If there is a water pump, it needs its own circuit.", "पानी की मोटर हो तो उसे अलग सर्किट चाहिए।"), 'good', key('motor'), ['item', 'motor', spot(lack.motorRoom)]);
  if (lack.motor) plus('water', 'level', 'good', ids(rooms.filter(r => r.marks.some(m => m.type === 'motor'))));
  if (of('kitchen').length) put('water', 'ro', tr("Water purifier point", "RO का पॉइंट"), tr("Beside the kitchen sink, above the splash.", "किचन सिंक के बगल में, छींटों से ऊपर।"), 'good', key('ro'), of('kitchen')[0].marks.some(m => m.type === 'sink') ? ['back', 'ro', ids(of('kitchen'))] : ['item', 'sink', [of('kitchen')[0].id]]);
  /* internet and security */
  put('net', 'wifi', tr("WiFi router point", "वाई-फ़ाई राउटर का पॉइंट"), tr("A socket and an internet cable for the router.", "राउटर के लिए सॉकेट और इंटरनेट की केबल।"), 'good', key('wifi'), rooms.some(r => r.marks.some(m => m.type === 'tv')) || !of('hall').length ? ['back', 'wifi', ids(of('hall', 'bedroom'))] : ['item', 'tv', [of('hall')[0].id]]);
  { const up = [...new Set(rooms.map(r => r.floor))].filter(f => f > 0 && !rooms.some(r => r.floor === f && pts(r).some(p => ['ap', 'wifi'].includes(p.key) && p.placed))), to = up.map(f => ['hall', 'passage', 'stairs'].map(t => rooms.find(r => r.floor === f && r.type === t)).find(Boolean)).filter(Boolean); if (to.length || key('ap').length) plus('net', 'ap', 'good', ids(to), to.length ? [] : key('ap')); }
  if (main) put('net', 'bell', tr("Doorbell", "डोरबेल"), tr("Its switch stays outside, beside the main door.", "इसका स्विच बाहर, मुख्य दरवाज़े के पास रहता है।"), 'good', key('bell'), ['back', 'bell', [main]]);
  if (main) plus('net', 'cam', 'good', [main], key('cam'));
  /* power */
  put('power', 'inverter', tr("Inverter backup", "इन्वर्टर बैकअप"), tr("Lights, fans and small sockets keep working in a power cut. Its separate wiring is easy to lay only now.", "बिजली जाने पर भी लाइट, पंखे और छोटे सॉकेट चलते रहेंगे। इसका अलग तार अभी डालना ही आसान है।"), 'good', h.inverter ? key('inverter') : [], ['home', 'inverter', []], { have: h.inverter });
  put('power', 'solar', H.KIT.solar.label, tr("An empty conduit from the roof to the main DB. Panels can then be added later without breaking walls.", "छत से मेन DB तक खाली पाइप। बाद में दीवार तोड़े बिना पैनल लग सकेंगे।"), 'idea', h.kit.solar ? [hp.boxes[0]?.room].filter(Boolean) : [], ['kit', 'solar', []]);
  if (of('bedroom').length) plus('power', 'iron', 'good', [of('bedroom')[0].id]);
  if (main) { plus('power', 'ev', 'idea', [main]); plus('power', 'car', 'idea', [main]); }
  sure('power', 'spare', tr("Spare places in the main DB", "मेन DB में खाली जगह"), tr("For circuits that are added later.", "बाद में जुड़ने वाले सर्किट के लिए।"));
  return out;
}
// One tap. Changes the house or its rooms; the caller plans again and checks that the thing really found a place.
export function add(item, h, rooms, view) {
  const [kind, name, to] = item.add, at = id => rooms.find(r => r.id === id), free = (r, f) => { for (const id of Object.keys(r.skip)) if (f(id)) delete r.skip[id]; };
  if (kind === 'kit') h.kit[name] = true; else if (kind === 'home') h.inverter = true;
  for (const id of to) {
    const r = at(id); if (!r) continue;
    if (kind === 'plus') { r.plus ??= {}; r.plus[name] = true; free(r, i => i.replace(/\d+$/, '') === name); }
    if (kind === 'light') { C.setAuto(r); }
    if (kind === 'fan') { r.fans = null; free(r, C.isMainFan); }
    if (kind === 'back') free(r, i => i.startsWith(name));
    if (kind === 'item') { if (name === 'ac') { r.ac = A.tonFor(r); free(r, i => i === 'ac'); } else if (name === 'geyser') { r.geyser = true; free(r, i => i === 'geyser'); } else { const m = A.autoPlace(view(id), name); if (m) { r.marks.push(m); return; } } }
  }
}
export function totals(hp) {
  const all = [...hp.rooms.values()].flatMap(q => q.points.filter(p => p.placed && !p.host)), n = (...k) => all.filter(p => k.includes(p.key)).length;
  return { light: n('light', 'panel', 'spot', 'hang', 'strip', 'foot', 'gate', 'mirror'), fan: n('fan'), exhaust: n('exhaust'), socket: n('sock6', 'bedsock', 'sock16', 'outsock', 'tv', 'fridge', 'washer', 'ro'), alarm: n('smoke', 'gas'), kw: hp.supply.watt / 1000, circuits: hp.circuits.length };
}
