// The full buying list of a house, the labour, and the quotation. Rates belong to the electrician: the app never fills one in by itself.
import { tr, two, lazy, named } from './lang.js';
import * as C from './core.js';
import * as H from './house.js';
import { SIZES, pipeName } from './pipe.js';
import { board } from './board.js';
export const COIL = 90, STICK = 3;
const OUT16 = ['sock16', 'fridge', 'washer', 'motor', 'inverter'], OUT20 = ['ac', 'geyser', 'car'], OUT6 = ['sock6', 'bedsock', 'tv', 'wifi', 'ro', 'outsock'], FIT = ['fan', 'light', 'mirror', 'exhaust', 'bell', 'panel', 'spot', 'hang', 'strip', 'foot', 'gate', 'cam', 'smoke', 'gas', 'ap', 'level'];
export const GROUPS = lazy({ wire: two("Wire", "तार"), pipe: two("Conduit and boxes", "पाइप और बॉक्स"), board: two("Switchboards and sockets", "स्विच बोर्ड और सॉकेट"), db: two("Main DB and protection", "मेन DB और सुरक्षा"), fit: two("Lights, fans and devices", "लाइट, पंखे और उपकरण"), lab: two("Labour", "मज़दूरी") });
// Rows: { id, g, label, q: quantity, unit, k: quantity the rate counts, per: what the rate is for, hint }. Ids never change with the language.
export function rows(plan, raws = new Map()) {
  const out = [], n = {}, add = (g, id, label, q, o = {}) => { if (!(q > 0)) return; const had = n[id]; if (had) { had.q += q; had.k += o.k ?? q; } else out.push(n[id] = { id, g, label, q, k: q, unit: '', per: tr("each", "प्रति नग"), ...o }); }, m = plan.materials;
  for (const [w, len] of Object.entries(m.wire).sort((a, b) => a[0] - b[0])) add('wire', 'wire:' + w, tr("Copper wire {0} sq mm", "तांबे का तार {0} sq mm", w), len, +w <= 6 ? { unit: 'm', k: len / COIL, per: tr("90 m coil", "90 मीटर का बंडल"), hint: tr("about {0} coils of 90 m, in phase, neutral and earth colours", "90 मीटर के लगभग {0} बंडल, फ़ेज़, न्यूट्रल और अर्थ के रंग में", Math.ceil(len / COIL)) } : { unit: 'm', per: tr("metre", "मीटर") });
  let long = 0; for (const s of SIZES) { const len = plan.pipes.by[s]; if (!len) continue; long += Math.ceil(len / STICK); add('pipe', 'pipe:' + s, pipeName(s), len, { unit: 'm', k: Math.ceil(len / STICK), per: tr("3 m length", "3 मीटर की लंबाई"), hint: tr("{0} lengths of 3 m", "3 मीटर की {0} लंबाई", Math.ceil(len / STICK)) }); }
  add('pipe', 'bend', tr("Conduit bends", "पाइप के बेंड"), plan.pipes.bends); add('pipe', 'coupler', tr("Conduit couplers", "पाइप के कपलर"), long);
  for (const [rid, q] of plan.rooms) for (const p of q.points) {
    if (!p.placed) continue; const k = p.key;
    if (p.id === 'board') { const b = board(q.points, raws.get(rid)?.sw); for (const x of b.plates) add('board', 'box:' + x.size, tr("Switchboard box and plate, {0} modules", "स्विच बोर्ड का बॉक्स और प्लेट, {0} मॉड्यूल", x.size), 1); const tw = b.sw.filter(s => s.two).length; add('board', 'sw6', tr("6A switch", "6A स्विच"), b.sw.length + 1 - tw); add('board', 'sw2', tr("6A two-way switch", "6A टू-वे स्विच"), tw); add('board', 'reg', tr("Fan regulator", "पंखे का रेगुलेटर"), b.reg); add('board', 'sock6', tr("6A socket", "6A सॉकेट"), 1); add('lab', 'lab:board', tr("Fixing a switchboard", "स्विच बोर्ड लगाना"), 1); continue; }
    if (k === 'db') continue;
    if (OUT6.includes(k)) { add('board', 'box:3', tr("Switchboard box and plate, {0} modules", "स्विच बोर्ड का बॉक्स और प्लेट, {0} मॉड्यूल", 3), 1); add('board', 'sock6', tr("6A socket", "6A सॉकेट"), 1); add('board', 'sw6', tr("6A switch", "6A स्विच"), 1); }
    else if (OUT16.includes(k)) { add('board', 'set16', tr("16A socket with switch, box and plate", "16A सॉकेट, स्विच, बॉक्स और प्लेट"), 1); }
    else if (OUT20.includes(k)) { add('board', 'set20', tr("20A two-pole switch with box and plate", "20A दो-पोल स्विच, बॉक्स और प्लेट"), 1); }
    else if (k === 'sw2') { add('board', 'box:3', tr("Switchboard box and plate, {0} modules", "स्विच बोर्ड का बॉक्स और प्लेट, {0} मॉड्यूल", 3), 1); add('board', 'sw2', tr("6A two-way switch", "6A टू-वे स्विच"), 1); }
    else if (k === 'fan') add('pipe', 'fanbox', tr("Fan box with hook", "हुक वाला पंखे का बॉक्स"), 1);
    else add('pipe', p.surface === 'ceiling' ? 'jbox' : 'wbox', p.surface === 'ceiling' ? tr("Ceiling box for a light or device", "लाइट या उपकरण के लिए छत का बॉक्स") : tr("Wall box for a light or device", "लाइट या उपकरण के लिए दीवार का बॉक्स"), 1);
    if (FIT.includes(k) ) { const w = C.SIZES[k] ? C.wattsOf(q.view, p) : 0; if (k !== 'outsock') add('fit', `fit:${k}${w ? ':' + w : ''}`, C.STD[k].label + (w ? `, ${w} W` : ''), 1); }
    if (C.STD[k].feed === 'main') add('lab', 'lab:power', tr("Power point (16A, AC, geyser)", "पावर पॉइंट (16A, AC, गीज़र)"), 1); else add('lab', 'lab:point', tr("Light, fan or 6A point", "लाइट, पंखा या 6A पॉइंट"), 1);
  }
  const s = plan.supply, pole = s.phase === 3 ? 4 : 2, kit = plan.kit || {};
  for (const b of plan.boxes) { const main = b.sub?.mcb || s.mcb, rc = new Set(b.circuits.map(c => c.rccb)).size, need = b.circuits.length + pole + rc * 2 + (kit.spd ? pole : 0) + Math.max(2, Math.ceil(b.circuits.length * .2)), ways = [8, 12, 16, 20, 24, 28, 36, 42, 48, 54, 72].find(x => x >= need) || 72; add('db', 'db:' + ways, tr("DB box, {0} modules", "DB बॉक्स, {0} मॉड्यूल", ways), 1); add('db', `main:${main}:${pole}`, tr("Main switch {0}A, {1} pole", "मेन स्विच {0}A, {1} पोल", main, pole), 1); add('db', 'rccb:' + s.rccbAmp, tr("RCCB {0}A, 30 mA, 2 pole", "RCCB {0}A, 30 mA, 2 पोल", s.rccbAmp), rc); add('lab', 'lab:db', tr("Fixing and wiring a DB", "DB लगाना और जोड़ना"), 1); }
  for (const b of plan.boxes) if (b.sub) add('db', `feed:${b.sub.mcb}:${pole}`, tr("MCB {0}A, {1} pole, for the DB of the upper floor", "MCB {0}A, {1} पोल, ऊपर की मंज़िल के DB के लिए", b.sub.mcb, pole), 1);
  for (const [a, k] of Object.entries(m.mcb)) add('db', 'mcb:' + a, tr("MCB {0}A", "MCB {0}A", a), k);
  if (kit.spd) add('db', 'spd', H.KIT.spd.goods, plan.boxes.length); if (kit.solar) add('pipe', 'solar', H.KIT.solar.goods, m.solar || 0, { unit: 'm', per: tr("metre", "मीटर") });
  if (plan.service) { add('db', 'meter', tr("Electricity meter box", "बिजली मीटर का बॉक्स"), 1); add('db', 'earth', tr("Earthing electrode set", "अर्थिंग इलेक्ट्रोड का सेट"), 1); add('lab', 'lab:earth', tr("Earthing work", "अर्थिंग का काम"), 1); add('lab', 'lab:main', tr("Laying the main line from the meter", "मीटर से मेन लाइन डालना"), 1); }
  const order = Object.keys(GROUPS); return out.sort((a, b) => order.indexOf(a.g) - order.indexOf(b.g));
}
export const amount = r => (r.unit === 'm' ? tr("{0} m", "{0} मीटर", r.q) : String(r.q));
/* ---------- rates and quotation ---------- */
const text = (s, n) => String(s ?? '').replace(/[\u0000-\u001f]/g, ' ').slice(0, n), num = (v, hi) => { const n = Math.round(+v * 100) / 100; return Number.isFinite(n) && n > 0 ? Math.min(n, hi) : 0; };
export const newRates = () => ({ who: { name: '', phone: '', place: '', lic: '' }, r: {} });
export function cleanRates(x) { const o = newRates(); for (const k in o.who) o.who[k] = text(x?.who?.[k], 80); for (const [k, v] of Object.entries(x?.r || {}).slice(0, 300)) if (/^[\w:.]{1,30}$/.test(k) && num(v, 1e6)) o.r[k] = num(v, 1e6); return o; }
export const newQuote = () => ({ client: '', place: '', mat: true, fit: false, gst: 0, off: 0, note: '', extra: [] });
export function cleanQuote(x) {
  if (!x || typeof x !== 'object') return null; const q = newQuote(); q.client = text(x.client, 80); q.place = text(x.place, 120); q.note = text(x.note, 400); q.mat = x.mat !== false; q.fit = x.fit === true; q.gst = num(x.gst, 28); q.off = num(x.off, 1e8);
  if (Array.isArray(x.extra)) q.extra = x.extra.slice(0, 20).filter(e => e && typeof e === 'object').map(e => ({ id: String(e.id || C.newId()).replace(/\W/g, '').slice(0, 20), t: text(e.t, 80), r: num(e.r, 1e8) })); return q;
}
// Lines with money. A line without a rate is reported, never counted as zero in silence.
export function price(list, rates, q) {
  const use = list.filter(r => (r.g === 'lab' ? true : q.mat && (r.g !== 'fit' || q.fit))), lines = use.map(r => { const rate = rates.r[r.id] || 0; return { ...r, rate, sum: Math.round(rate * r.k) }; }), extra = q.extra.filter(e => e.t || e.r).map(e => ({ id: e.id, g: 'extra', label: named(e.t) || tr("Other work", "अन्य काम"), rate: e.r, sum: Math.round(e.r) }));
  const all = [...lines, ...extra], sub = all.reduce((t, l) => t + l.sum, 0), off = Math.min(q.off, sub), tax = Math.round((sub - off) * q.gst / 100);
  return { lines, extra, sub, off, tax, total: sub - off + tax, missing: all.filter(l => !l.rate).length };
}
export const rupees = n => '₹' + Math.round(n).toLocaleString('en-IN');
