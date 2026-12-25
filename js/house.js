import { tr, two, lazy, dot, named } from './lang.js';
// The whole house: how rooms join, where the main box sits, which MCB feeds what, and how lines travel between rooms.
// Plan positions are metres: x to the right, z down the page. A room's x,z is its inner top-left corner.
import * as C from './core.js';
import { inside, cleanPlot } from './shape.js';
import { pipesOf } from './pipe.js';
import * as Site from './site.js';
import { cleanQuote } from './bill.js';
const { ROOMS, WALLS, STD, OUTSIDE, SMALL, wallLen, toS, fromS, perimeter, runHeight, route, onWalls, segLen, mergeSegs, isWay, isHole } = C;
export const GAP = .15;                    // wall between two rooms, plaster included
const NEAR = .35, r3 = x => Math.round(x * 1000) / 1000, clamp = (x, a, b) => Math.min(b, Math.max(a, x));
export const nameOf = r => r.title || named(r.name) || ROOMS[r.type];

/* ---------- plan geometry ---------- */
// A wall as a line on the plan. sign: +1 when u grows with x or z.
export function wallLine(r, w) {
  return [{ ax: 'x', at: r.z, lo: r.x, sign: 1 }, { ax: 'z', at: r.x + r.L, lo: r.z, sign: 1 }, { ax: 'x', at: r.z + r.W, lo: r.x, sign: -1 }, { ax: 'z', at: r.x, lo: r.z, sign: -1 }][w];
}
export const along = (r, w, u) => { const l = wallLine(r, w); return l.sign > 0 ? l.lo + u : l.lo + wallLen(r, w) - u; };
export const uAt = (r, w, p) => { const l = wallLine(r, w); return l.sign > 0 ? p - l.lo : l.lo + wallLen(r, w) - p; };
// Stretches where two rooms stand wall to wall: { a, wa, b, wb, lo, hi }
export function sharedWalls(rooms) {
  const out = [];
  rooms.forEach((a, i) => rooms.slice(i + 1).forEach(b => {
    if (a.floor !== b.floor) return;
    for (let wa = 0; wa < 4; wa++) {
      const wb = (wa + 2) % 4, A = wallLine(a, wa), B = wallLine(b, wb), gap = wa === 0 || wa === 3 ? A.at - B.at : B.at - A.at;
      if (gap < -.02 || gap > NEAR) continue;
      const lo = Math.max(A.lo, B.lo), hi = Math.min(A.lo + wallLen(a, wa), B.lo + wallLen(b, wb));
      if (hi - lo >= .3) out.push({ a, wa, b, wb, lo, hi });
    }
  }));
  return out;
}
export const overlap = (a, b, pad = 0) => a.floor === b.floor && a.id !== b.id && a.x < b.x + b.L + pad && b.x < a.x + a.L + pad && a.z < b.z + b.W + pad && b.z < a.z + a.W + pad;
export const clashes = (rooms, r) => rooms.filter(o => overlap(o, r, GAP - .03));
export function bounds(rooms) {
  if (!rooms.length) return { x: 0, z: 0, L: 4, W: 4 };
  const x = Math.min(...rooms.map(r => r.x)), z = Math.min(...rooms.map(r => r.z));
  return { x, z, L: Math.max(...rooms.map(r => r.x + r.L)) - x, W: Math.max(...rooms.map(r => r.z + r.W)) - z };
}
// Pull a dragged room onto its neighbours: wall to wall first, then edges in line.
export function snap(rooms, r, x, z, reach = .35) {
  const fit = (v, len, k, size) => {
    let best = { d: reach, v };
    for (const o of rooms) if (o.id !== r.id && o.floor === r.floor) for (const c of [o[k] + o[size] + GAP, o[k] - GAP - len, o[k], o[k] + o[size] - len]) if (Math.abs(c - v) < best.d) best = { d: Math.abs(c - v), v: c };
    return r3(best.v);
  };
  return { x: fit(x, r.L, 'x', 'L'), z: fit(z, r.W, 'z', 'W') };
}
// First free place for a new room against one side of another room.
export function placeBeside(rooms, base, side, r) {
  const across = side % 2 === 0, len = across ? base.L : base.W, own = across ? r.L : r.W, at = side === 0 ? base.z - GAP - r.W : side === 1 ? base.x + base.L + GAP : side === 2 ? base.z + base.W + GAP : base.x - GAP - r.L;
  for (let d = 0; d <= len - .95 || d === 0; d += .1) for (const s of [d, len - own - d]) {
    const t = { ...r, floor: base.floor, x: r3(across ? base.x + s : at), z: r3(across ? at : base.z + s) };
    if (Math.min(base[across ? 'x' : 'z'] + len, t[across ? 'x' : 'z'] + own) - Math.max(base[across ? 'x' : 'z'], t[across ? 'x' : 'z']) >= .95 && !clashes(rooms, t).length) return { x: t.x, z: t.z };
  }
  return null;
}
// A room that grows pushes everything beyond it along, so attached rooms stay attached.
export function resize(rooms, r, k, v) {
  const [p, d] = k === 'L' ? ['x', v - r.L] : ['z', v - r.W], edge = r[p] + r[k];
  for (const o of rooms) if (o.id !== r.id && o.floor === r.floor && o[p] >= edge - .02) o[p] = r3(o[p] + d);
  r[k] = v; r.marks.forEach(m => C.fitMark(r, m));
}
// Put a door in the wall two rooms share. Returns the mark, or null when it cannot fit.
export function joinRooms(rooms, a, b, type = 'door') {
  const s = sharedWalls(rooms).filter(q => (q.a === a && q.b === b) || (q.a === b && q.b === a)).sort((p, q) => q.hi - q.lo - p.hi + p.lo)[0];
  if (!s) return null;
  const wa = s.a === a ? s.wa : s.wb, wb = s.a === a ? s.wb : s.wa, w = Math.min(C.MARKS[type].w, s.hi - s.lo - .1); if (w < .6) return null;
  const busy = [[a, wa], [b, wb]].flatMap(([r, wl]) => r.marks.filter(m => m.wall === wl && m.type !== 'damp').map(m => [along(r, wl, m.x), along(r, wl, m.x + m.w)].sort((p, q) => p - q)));
  for (let p = s.lo + .05; p <= s.hi - w - .04; p += .05) if (!busy.some(([l, h]) => p < h + .02 && l < p + w + .02)) {
    const m = C.cleanMark(a, { type, wall: wa, x: Math.min(uAt(a, wa, p), uAt(a, wa, p + w)), w }); a.marks.push(m); return m;
  }
  return null;
}

// Take away every door between two rooms.
export function splitRooms(links, a, b) {
  for (const l of links) if ((l.a === a.id && l.b === b.id) || (l.a === b.id && l.b === a.id)) for (const r of [a, b]) r.marks = r.marks.filter(m => m.id !== l.ma && m.id !== l.mb);
}
// A door to the outside, on the longest free stretch of outer wall. Wall C first: that is the front on the plan.
export function outerDoor(v, r) {
  const all = [2, 1, 3, 0].flatMap(w => v.outer[w].map(([a, b]) => ({ w, a, b }))).sort((p, q) => Math.min(q.b - q.a, 2) - Math.min(p.b - p.a, 2)), W = C.MARKS.door.w;
  for (const { w, a, b } of all) for (let x = a + .15; x + W <= b - .05; x += .1) if (!v.marks.some(m => m.wall === w && x < m.x + m.w + .05 && m.x < x + W + .05)) { const m = C.cleanMark(r, { type: 'door', wall: w, x }); r.marks.push(m); return m; }
  return null;
}
// Quarter turn clockwise on the plan; everything on the walls turns along.
export function rotate(r) {
  const W = r.W, turn = p => { if (p.surface === 'ceiling') [p.x, p.z] = [W - p.z, p.x]; else p.wall = (p.wall + 1) % 4; };
  [r.L, r.W] = [r.W, r.L]; r.marks.forEach(m => { m.wall = (m.wall + 1) % 4; }); r.walls.unshift(r.walls.pop()); Object.values(r.moved).forEach(turn); r.extras.forEach(turn); r.done = {}; r.signed = null;
}

// Change a room's outline while everything on its walls stays where it is in the house.
export function reshape(r, box) {
  const at = [...r.marks.map(m => [m, 'x', m.w / 2]), ...[...Object.values(r.moved), ...r.extras].filter(p => p.surface !== 'ceiling').map(p => [p, 'u', 0])].map(([o, k, h]) => [o, k, h, along(r, o.wall, o[k] + h)]);
  Object.assign(r, box);
  for (const [o, k, h, p] of at) o[k] = r3(clamp(uAt(r, o.wall, p) - h, 0, wallLen(r, o.wall) - 2 * h));
  r.marks.forEach(m => C.fitMark(r, m));
}

/* ---------- what each room learns from its neighbours ---------- */
export function views(h, rooms) {
  const V = new Map(), links = [], notes = [], twins = new Map();
  for (const r of rooms) {
    const same = rooms.filter(o => !o.name && o.type === r.type);
    V.set(r.id, { ...r, title: named(r.name) || ROOMS[r.type] + (same.length > 1 ? ' ' + (same.indexOf(r) + 1) : ''), marks: [...r.marks], outer: [0, 1, 2, 3].map(w => [[0, wallLen(r, w)]]), sides: [[], [], [], []], behind: [], voids: [], guests: [], backs: [], raw: r });
  }
  const walls = sharedWalls(rooms).map(s => ({ ...s, a: V.get(s.a.id), b: V.get(s.b.id) }));
  for (const s of walls) for (const [me, w, you, wy] of [[s.a, s.wa, s.b, s.wb], [s.b, s.wb, s.a, s.wa]]) {
    const [u0, u1] = [uAt(me, w, s.lo), uAt(me, w, s.hi)].sort((p, q) => p - q);
    me.sides[w].push({ room: you.id, name: you.title, type: you.type, u0, u1 });
    me.outer[w] = me.outer[w].flatMap(([a, b]) => [[a, Math.min(b, u0 - GAP)], [Math.max(a, u1 + GAP), b]].filter(([p, q]) => q - p > .05));
    for (const m of you.raw.marks) {
      if (m.wall !== wy) continue;
      const p = [along(you, wy, m.x), along(you, wy, m.x + m.w)].sort((a, b) => a - b), over = Math.min(p[1], s.hi) - Math.max(p[0], s.lo);
      if (over <= .02) continue;
      const x = Math.min(uAt(me, w, p[0]), uAt(me, w, p[1]));
      if (isHole(m)) {
        if (over < m.w - .06) { notes.push({ level: 'error', room: you.id, text: tr("{0} is on the corner of the wall in {1}. Move it slightly.", "{1}: {0} दीवार के कोने पर आ रहा है। थोड़ा खिसकाएँ।", C.MARKS[m.type].label, me.title) }); if (over < m.w * .5) continue; }
        const own = me.raw.marks.find(o => o.wall === w && isHole(o) && o.x < x + m.w - .05 && x < o.x + o.w - .05);
        if (own) { if (isWay(m) && isWay(own) && you.id < me.id) links.push({ a: you.id, ma: m.id, b: me.id, mb: own.id }); continue; }          // drawn from both sides: one opening
        const left = Math.max(0, x), copy = { ...m, id: `n_${you.id}_${m.id}`, wall: w, x: r3(left), w: r3(Math.min(m.w, wallLen(me, w) - left)), link: you.id, src: m.id, ...(isWay(m) ? { hinge: m.hinge === 'right' ? 'left' : 'right' } : {}) };
        me.marks.push(copy); twins.set(you.id + m.id, copy);
        if (isWay(m)) links.push({ a: you.id, ma: m.id, b: me.id, mb: copy.id });
        else if (you.type !== 'balcony' && me.type !== 'balcony') notes.push({ level: 'warn', room: you.id, text: tr("This window opens into {0}, not to the outside.", "यह खिड़की {0} में खुल रही है, बाहर नहीं।", me.title) });
      } else if (m.type === 'shower' || m.type === 'sink') me.behind.push({ wall: w, x, y: 0, w: m.w, h: m.type === 'shower' ? 2.2 : 1.1, text: tr("{1} in {0}", "{0} का {1}", you.title, m.type === 'shower' ? tr("shower", "शावर") : tr("tap", "नल")) });
    }
  }
  for (const v of V.values()) if (v.type === 'balcony') v.outer.forEach((s, w) => s.forEach(([a, b]) => v.voids.push({ wall: w, x: a, y: 1.05, w: b - a, h: v.H - 1.3 })));
  // Which way in: walk from the entrance room of each floor through the doors.
  const start = new Map(), depth = new Map();
  for (const f of new Set(rooms.map(r => r.floor))) {
    const here = [...V.values()].filter(v => v.floor === f), ext = v => v.marks.find(m => isWay(m) && !m.link && !links.some(l => (l.a === v.id && l.ma === m.id) || (l.b === v.id && l.mb === m.id)) && C.isOuter(v, m.wall, m.x + m.w / 2));
    const rank = v => ['hall', 'dining', 'passage', 'stairs'].indexOf(v.type) + 1 || 9, doors = here.filter(v => v.type !== 'balcony' && v.type !== 'bathroom' && ext(v)).sort((a, b) => rank(a) - rank(b));
    const s = (f > 0 && here.find(v => v.type === 'stairs')) || doors[0] || [...here].sort((a, b) => rank(a) - rank(b))[0];
    if (f === 0) { if (doors[0]) s.mainDoor = ext(s).id; else notes.push({ level: 'error', room: s.id, text: tr("Mark the main door of the house, on an outside wall.", "घर का मुख्य दरवाज़ा मार्क करें (बाहरी दीवार पर)।") }); }
    else if (!here.some(v => v.type === 'stairs')) notes.push({ level: 'warn', room: s.id, text: tr("{0} has no staircase. Add one to route the circuits to the floor above.", "{0} पर सीढ़ी नहीं है। सीढ़ी जोड़ें, तभी ऊपर के सर्किट का रास्ता सही बनेगा।", floorName(f)) });
    start.set(f, s.id); depth.set(s.id, 0); s.doorId = s.mainDoor;
    for (const q = [s.id]; q.length;) {
      const id = q.shift();
      for (const l of links) for (const [me, you, m] of [[l.a, l.b, l.mb], [l.b, l.a, l.ma]]) if (me === id && !depth.has(you)) { depth.set(you, depth.get(id) + 1); const v = V.get(you); v.doorId = m; v.parent = id; v.link = l; q.push(you); }
    }
    for (const v of here) if (!depth.has(v.id)) { const e = ext(v); if (e) v.doorId = e.id; if (here.length > 1) notes.push({ level: 'error', room: v.id, loose: !walls.some(q => q.a === v || q.b === v), text: walls.some(q => q.a === v || q.b === v) ? tr("This room has no door.", "इस कमरे में दरवाज़ा नहीं है।") : tr("This room does not touch any other room. Move it next to one on the plan.", "यह कमरा किसी से जुड़ा नहीं है। नक्शे में इसे दूसरे कमरे से सटाएँ।") }); }
  }
  rooms.forEach((a, i) => rooms.slice(i + 1).forEach(b => overlap(a, b) && notes.push({ level: 'error', room: b.id, text: tr("{0} and {1} overlap.", "{0} और {1} एक-दूसरे पर आ रहे हैं।", V.get(b.id).title, V.get(a.id).title) })));
  return { V, walls, links, start, depth, notes };
}
export const floorName = f => [tr("Ground floor", "ग्राउंड फ़्लोर"), tr("First floor", "पहली मंज़िल"), tr("Second floor", "दूसरी मंज़िल"), tr("Third floor", "तीसरी मंज़िल")][f] || tr("Floor {0}", "मंज़िल {0}", f);
export function wallTitle(v, w) {
  const s = v.sides?.[w] || [], out = v.outer?.[w]?.length;
  return `${WALLS[w]}${s.length ? ': ' + [...new Set(s.map(q => q.name))].join(', ') + tr(" side", " की तरफ़") + (out ? tr(" and outside", " और बाहर") : '') : v.sides ? tr(": outside", ": बाहर की तरफ़") : ''}`;
}

/* ---------- circuits and load ---------- */
// Limits for one light circuit and one power circuit, as commonly quoted from the Indian wiring code. The electrician must confirm.
export const LIMIT = { points: 10, watt: 800, heavy: 2, heavyWatt: 3000, drop: 3 };
// Rough share of each kind that runs at the same time. An estimate, not a code value.
export const SHARE = { light: .7, socket: .4, ac: 1, first: 1, rest: .4 };
export const MAINS = [[32, 10], [40, 10], [50, 16], [63, 25], [80, 35], [100, 50]], CAP = { ...C.CAPACITY, 10: 42, 16: 57, 25: 71, 35: 91, 50: 120 };
const OHM = .0225;                         // warm copper, ohm x sq mm / m
export const dropOf = (watt, len, wire) => 2 * OHM * len * (watt / 230) / wire / 230 * 100;
const whatIn = pts => [[tr("lights", "लाइट"), ['light', 'mirror', 'panel', 'spot', 'hang', 'strip', 'foot', 'gate']], [tr("fans", "पंखे"), ['fan']], [tr("exhaust", "एग्ज़ॉस्ट"), ['exhaust', 'chimney']], [tr("sockets", "सॉकेट"), ['sock6', 'bedsock', 'tv', 'wifi', 'ro', 'outsock', 'ap', 'level']], [tr("alarms", "अलार्म"), ['smoke', 'gas']], [tr("camera", "कैमरा"), ['cam']]].filter(([, k]) => pts.some(p => k.includes(p.key))).map(([t]) => t).join(', ') || tr("switches", "स्विच");
const isLight = k => ['fan', 'light', 'mirror', 'exhaust', 'bell', 'sw2', 'panel', 'spot', 'hang', 'strip', 'foot', 'gate', 'smoke', 'gas', 'cam'].includes(k);

function makeCircuits(h, order, P, std) {
  const list = [], light = new Map(), W = (v, p) => C.wattsOf(v, p), tot = (v, a) => a.reduce((t, p) => t + W(v, p), 0), count = a => a.filter(p => p.key !== 'sw2').length;
  const start = (v, kind, pts, name, key) => { const c = { kind, name, floor: v.floor, room: v.id, rooms: [v.id], pts: pts.map(p => ({ room: v.id, id: p.id })), watt: tot(v, pts), n: count(pts), wire: std[key].wire, mcb: std[key].mcb, key }; list.push(c); return c; };
  const ranked = [...order].sort((a, b) => SMALL.includes(a.type) - SMALL.includes(b.type));
  for (const v of ranked) {
    const own = P.get(v.id).points.filter(p => p.placed && STD[p.key].feed === 'board'), board = P.get(v.id).points.find(p => p.id === 'board' && p.placed);
    if (!own.length || !board) continue;
    // A small room hangs on its neighbour's circuit while that stays inside the limits.
    const up = SMALL.includes(v.type) && v.parent && light.get(v.parent), parent = v.parent && P.get(v.parent)?.view;
    if (up && !OUTSIDE.includes(parent.type) && up.n + count(own) <= LIMIT.points && up.watt + tot(v, own) <= LIMIT.watt) { up.pts.push(...own.map(p => ({ room: v.id, id: p.id }))); up.n += count(own); up.watt += tot(v, own); up.rooms.push(v.id); up.name += ` + ${v.title}`; light.set(v.id, up); v.loop = v.parent; continue; }
    const parts = count(own) <= LIMIT.points && tot(v, own) <= LIMIT.watt ? [[own, '']] : [[own.filter(p => isLight(p.key)), ''], [own.filter(p => !isLight(p.key)), 'socket']];
    let first = null;
    for (const [pts, what] of parts) for (let i = 0, a = [...pts]; a.length; i++) {
      const take = []; while (a.length && count([...take, a[0]]) <= LIMIT.points && (tot(v, [...take, a[0]]) <= LIMIT.watt || !take.length)) take.push(a.shift());
      const c = start(v, what === 'socket' ? 'socket' : 'light', take, `${v.title}: ${whatIn(take)}`, 'board'); first ??= c;
    }
    light.set(v.id, first);
  }
  for (const v of order) {
    const main = P.get(v.id).points.filter(p => p.placed && STD[p.key].feed === 'main' && p.id !== 'board'), heavy = [];
    for (const p of main) {
      const room = heavy.find(c => p.key === 'sock16' && c.key === 'sock16' && c.pts.length < LIMIT.heavy && c.watt + W(v, p) <= LIMIT.heavyWatt);
      if (room) { room.pts.push({ room: v.id, id: p.id }); room.watt += W(v, p); room.n++; continue; }
      heavy.push(start(v, p.key === 'ac' ? 'ac' : p.key === 'geyser' ? 'geyser' : 'heavy', [p], `${v.title}: ${p.label}`, p.key));
    }
  }
  const at = new Map(order.map((v, i) => [v.id, i])); list.sort((a, b) => a.floor - b.floor || (a.kind !== 'light' && a.kind !== 'socket') - (b.kind !== 'light' && b.kind !== 'socket') || at.get(a.room) - at.get(b.room));
  list.forEach((c, i) => { c.id = 'C' + (i + 1); c.backup = !!h.inverter && c.kind === 'light'; });
  return list;
}
const running = list => {                  // watts likely to run together
  const by = k => list.filter(c => c.kind === k).map(c => c.watt), sum = a => a.reduce((t, x) => t + x, 0), heavy = [...by('heavy'), ...by('geyser')].sort((a, b) => b - a);
  return sum(by('light')) * SHARE.light + sum(by('socket')) * SHARE.socket + sum(by('ac')) * SHARE.ac + (heavy[0] || 0) * SHARE.first + sum(heavy.slice(1)) * SHARE.rest;
};
const pickMain = amps => MAINS.find(([a]) => a >= amps * 1.15) || MAINS.at(-1);
export function supply(h, list) {
  const watt = list.reduce((t, c) => t + c.watt, 0), demand = running(list), amps = demand / 230, phase = h.phase || (amps * 1.15 > 50 ? 3 : 1), load = [0, 0, 0];
  if (phase === 3) for (const c of [...list].sort((a, b) => b.watt - a.watt)) { const i = load.indexOf(Math.min(...load)); c.phase = i; load[i] += c.watt; } else list.forEach(c => { c.phase = 0; });
  const worst = phase === 3 ? Math.max(...[0, 1, 2].map(i => running(list.filter(c => c.phase === i)))) / 230 : amps, [mcb, wire] = pickMain(worst);
  // Lights and heavy items on different RCCBs, so one fault never makes the whole house dark.
  for (const c of list) c.rccb = phase === 3 ? c.phase + 1 : c.kind === 'light' || c.kind === 'socket' ? 1 : 2;
  const rccb = new Set(list.map(c => c.rccb)).size;
  return { watt, demand, amps: worst, phase, load, mcb, wire, over: worst > 100, rccb, rccbAmp: [25, 40, 63, 80, 100].find(a => a >= mcb) || 100, ways: [4, 6, 8, 12, 16, 20, 24, 32, 36, 48].find(n => n >= list.length + (h.kit?.spd ? 2 : 0) + Math.max(2, Math.ceil(list.length * .2))) || 48 };
}

/* ---------- the plan ---------- */
function plotNotes(h, rooms, V, notes) {
  if (h.plot) for (const r of rooms) if (!inside(h.plot.pts, r)) notes.push({ level: 'error', room: r.id, text: tr("This room extends beyond the plot boundary.", "यह कमरा प्लॉट की सीमा से बाहर जा रहा है।") });
  // A way in through the wrong room is legal but nobody wants it, so it is said openly.
  if (h.plot) { const via = v => V.get(v.parent)?.type, baths = [...V.values()].filter(v => v.type === 'bathroom'); for (const v of V.values()) { const t = via(v); if ((v.type === 'kitchen' && t === 'bedroom') || (v.type === 'bedroom' && ['bedroom', 'kitchen'].includes(t))) notes.push({ level: 'warn', room: v.id, text: tr("This room is reached through {0}. Select \"Try another layout\" or move the room.", "इस कमरे का रास्ता {0} से होकर है। \"दूसरा नक्शा देखें\" चुनें या कमरा खिसकाएँ।", V.get(v.parent).title) }); } if (baths.length > 1 && baths.every(v => via(v) === 'bedroom')) notes.push({ level: 'warn', room: baths[0].id, text: tr("Every bathroom opens from a bedroom. Open one from the living room or passage for guests.", "हर बाथरूम किसी बेडरूम के अंदर खुलता है। मेहमानों के लिए एक बाथरूम हॉल या गलियारे से खोलें।") }); }
  for (const v of V.values()) for (const m of v.raw.marks) if (C.isItem(m)) { const t = C.itemProblem(v, m); if (t) notes.push({ level: 'warn', room: v.id, mark: m.id, text: `${C.MARKS[m.type].label}: ${t}${dot()}` }); }
}
const sumOf = p => p.reduce((t, l) => t + l.length + GAP, 0);
export function planHouse(h, rooms, std) {
  const { V, walls, links, start, depth, notes } = views(h, rooms); plotNotes(h, rooms, V, notes);
  const order = [...V.values()], P = new Map(), issues = [...notes], boxes = [];
  const hub = v => ['hall', 'dining', 'passage', 'stairs', 'study', 'bedroom'].includes(v.type);
  for (const f of [...new Set(order.map(v => v.floor))].sort()) {
    let v = V.get(h.box?.[f]); if (!v || v.floor !== f || !hub(v)) { v = V.get(start.get(f)); if (!hub(v)) v = order.find(o => o.floor === f && hub(o)) || v; }
    boxes.push({ floor: f, room: v.id });
  }
  for (const v of order) { v.inverter = !!h.inverter && boxes[0].room === v.id; if (v.floor) v.main = false; }

  // A box in one room blocks the same spot on the other face of the wall.
  const block = (v, p, text, skip = () => false) => { for (const s of walls) for (const [me, w, you, wy] of [[s.a, s.wa, s.b, s.wb], [s.b, s.wb, s.a, s.wa]]) if (me === v && w === p.wall && !skip(you)) { const at = along(v, w, p.u); if (at > s.lo - .1 && at < s.hi + .1) you.backs.push({ wall: wy, u: uAt(you, wy, at), v: p.v, ...C.boxOf(v, p.key), text }); } };
  // Switch boards that live outside their own room are placed on the neighbour's wall first.
  for (const v of order.filter(o => OUTSIDE.includes(o.type)).sort((a, b) => (depth.get(a.id) ?? 99) - (depth.get(b.id) ?? 99))) {
    const p = V.get(v.parent), way = p && !OUTSIDE.includes(p.type) && v.marks.find(m => m.id === v.doorId); if (!way || v.skip.board) continue;
    const there = p.marks.find(m => m.id === (v.link.a === p.id ? v.link.ma : v.link.mb)), mv = v.moved.board; let spot;
    if (mv) spot = { wall: there.wall, u: r3(clamp(uAt(p, there.wall, along(v, way.wall, mv.u)), .2, wallLen(p, there.wall) - .2)), v: mv.v };
    else spot = C.boardSpot(p, std, p.guests, there);
    if (!spot) { issues.push({ level: 'error', room: v.id, text: tr("Switchboard: no space near the door in {0}.", "स्विच बोर्ड: {0} में दरवाज़े के पास जगह नहीं मिली।", p.title) }); continue; }
    const mid = there.x + there.w / 2, side = Math.sign(uAt(v, way.wall, along(p, there.wall, spot.wall === there.wall ? spot.u : mid + 1)) - way.x - way.w / 2) || 1, d = spot.d ?? Math.max(0, Math.abs(spot.u - mid) - there.w / 2);
    const guest = { id: 'g_' + v.id, key: 'board', label: tr("Switchboard of {0}", "{0} का बोर्ड", v.title), surface: 'wall', placed: true, wall: spot.wall, u: spot.u, v: spot.v, guest: v.id };
    p.guests.push(guest); block(p, guest, guest.label);
    v.host = { surface: 'wall', wall: way.wall, u: r3(clamp(way.x + way.w / 2 + side * (way.w / 2 + d), 0, wallLen(v, way.wall))), v: spot.v, moved: !!mv, roomName: p.title, host: { room: p.id, wall: spot.wall, u: spot.u, d, roomName: p.title } };
    if (mv) { const bad = C.spotProblem(p, 'board', spot.wall, spot.u, spot.v, p.guests.filter(g => g !== guest)); if (bad) issues.push({ level: 'error', room: v.id, id: 'board', text: tr("Switchboard, {0} side: {1}.", "बोर्ड, {0} की तरफ़: {1}।", p.title, bad) }); }
  }
  // The main box: near the main door, just past the switch board.
  for (const b of boxes) {
    const v = V.get(b.room), way = C.doorOf(v), first = v.host ? null : C.boardSpot(v, std, v.guests, way), mv = v.moved.db;
    const held = first ? [...v.guests, { key: 'board', label: tr("Switchboard", "स्विच बोर्ड"), placed: true, surface: 'wall', ...first }] : v.guests, y = Math.min(std.db.h, v.H - .3), S = toS(v, way?.wall ?? 0, way ? way.x + way.w / 2 : 1), ring = perimeter(v);
    let spot = mv && { wall: mv.wall, u: mv.u, v: mv.v };
    for (let d = .5; d < ring / 2 && !spot; d += .05) for (const s of first && toS(v, first.wall, first.u) < S ? [S - d, S + d] : [S + d, S - d]) { const at = fromS(v, s), u = r3(at.u); if (!spot && !C.spotProblem(v, 'db', at.wall, u, y, held)) spot = { wall: at.wall, u, v: y }; }
    v.db = spot || null; b.spot = v.db; if (spot) block(v, { key: 'db', ...spot }, tr("main DB", "मेन DB"));
  }
  for (const v of order) {
    const points = C.guideOrder(C.makePoints(v, std)); P.set(v.id, { view: v, points, guests: v.guests, runs: [], transit: [], issues: [] });
    for (const p of points) if (p.placed && !p.host && p.key !== 'db' && p.surface === 'wall') block(v, p, tr("{1} in {0}", "{0} का {1}", v.title, p.label), you => P.has(you.id));
  }
  const circuits = makeCircuits(h, order, P, std);

  /* lines between rooms: above the doors, along the walls, keeping out of bathrooms and balconies */
  const doors = walls.map(s => {
    const l = links.find(q => (q.a === s.a.id && q.b === s.b.id) || (q.a === s.b.id && q.b === s.a.id)), m = l && s.a.marks.find(q => q.id === (l.a === s.a.id ? l.ma : l.mb));
    const at = m && m.wall === s.wa ? clamp(along(s.a, s.wa, m.x + m.w / 2), s.lo + .05, s.hi - .05) : (s.lo + s.hi) / 2, v = r3(Math.min(runHeight(s.a), runHeight(s.b)));
    return { link: l, way: !!m, [s.a.id]: { wall: s.wa, u: r3(uAt(s.a, s.wa, at)), v }, [s.b.id]: { wall: s.wb, u: r3(uAt(s.b, s.wb, at)), v }, ids: [s.a.id, s.b.id] };
  });
  const legs = new Map(), toll = v => ({ bathroom: 4, balcony: 4, kitchen: 1.4 }[v.type] || 1);
  const leg = (v, a, b) => { const k = [v.id, a.wall, a.u, a.v, b.wall, b.u, b.v].join('|'); if (!legs.has(k)) { const segs = route(v, a, b); legs.set(k, segs && { room: v.id, wallSegs: onWalls(v, segs), length: segLen(segs), key: k }); } return legs.get(k); };
  const reach = new Map();                 // room -> { entry, path: [legs], cost }
  for (const b of boxes) if (b.spot) {
    const v0 = V.get(b.room), done = new Set(), best = new Map([[v0.id, { entry: { surface: 'wall', ...b.spot }, path: [], cost: 0 }]]);
    for (;;) {
      const [id, cur] = [...best].filter(([k]) => !done.has(k)).sort((p, q) => p[1].cost - q[1].cost)[0] || []; if (!id) break; done.add(id); reach.set(id, cur);
      for (const d of doors) if (d.ids.includes(id)) {
        const to = d.ids.find(q => q !== id), l = !done.has(to) && leg(V.get(id), cur.entry, d[id]); if (!l) continue;
        const cost = cur.cost + l.length * toll(V.get(id)) + GAP + (d.way ? 0 : .8); if (!best.has(to) || cost < best.get(to).cost) best.set(to, { entry: d[to], path: [...cur.path, l], cost });
      }
    }
  }
  /* the main line: meter outside -> main box; and a riser from floor to floor. Laid like every other line, so it is drawn, measured and checked. */
  const back = l => ({ ...l, wallSegs: C.reverse(l.wallSegs) });
  let service = null; const gate0 = order.find(v => v.floor === 0 && v.mainDoor), b0 = boxes.find(b => b.floor === 0);
  if (gate0 && b0?.spot && reach.get(gate0.id)) {
    const d = gate0.marks.find(m => m.id === gate0.mainDoor), r = reach.get(gate0.id), y = runHeight(gate0), mid = d.x + d.w / 2;
    const free = (w, u) => gate0.outer[w].some(([a, b]) => u > a + .2 && u < b - .2) && !gate0.marks.some(m => m.wall === w && isHole(m) && u > m.x - .3 && u < m.x + m.w + .3), at = [];
    for (let w = 0; w < 4; w++) for (let u = .25; u < wallLen(gate0, w) - .2; u += .1) if (free(w, u)) at.push({ wall: w, u: r3(u), far: w === d.wall ? Math.abs(u - mid) : 9 + Math.abs(w - d.wall) });
    for (const s of at.sort((p, q) => p.far - q.far).slice(0, 12)) { const l = leg(gate0, { wall: s.wall, u: s.u, v: y }, r.entry); if (!l) continue; const legs = [l, ...[...r.path].reverse().map(back)]; service = { id: 'SUP', meter: { room: gate0.id, wall: s.wall, u: s.u, v: 1.5, y }, legs, len: sumOf(legs) + (y - 1.5) + GAP }; break; }
  }
  if (gate0 && b0?.spot && !service) issues.push({ level: 'error', room: gate0.id, text: tr("No route found from the electricity meter to the main DB. Free some outside wall near the main door.", "मीटर से मेन DB तक रास्ता नहीं मिला। मुख्य दरवाज़े के पास बाहरी दीवार पर थोड़ी जगह खाली करें।") });
  // A riser goes up where a wall of the upper floor stands on a wall of the lower one; in the staircase when possible.
  const riser = (lo, hi) => {
    const list = [], dry = v => !['bathroom', 'balcony'].includes(v.type), S = (v, a) => toS(v, a.wall, a.u), gap = (v, a, b) => { const d = Math.abs(S(v, a) - S(v, b)); return Math.min(d, perimeter(v) - d); }, clear = (v, w, u) => !v.marks.some(m => m.wall === w && (isHole(m) || m.type === 'shower') && u > m.x - .1 && u < m.x + m.w + .1);
    for (const a of order) if (a.floor === lo.floor && dry(a) && reach.get(a.id)) for (const b of order) if (b.floor === hi.floor && dry(b) && reach.get(b.id)) for (let w = 0; w < 4; w++) for (let u = .15; u < wallLen(a, w) - .1; u += .2) {
      const p = C.toWorld(a, w, u, 0), x = p[0] + a.x - b.x, z = p[2] + a.z - b.z;
      for (let wb = 0; wb < 4; wb++) { const t = C.toWall(b, wb, x, z); if (Math.abs(t.off) > .17 || t.u < .12 || t.u > wallLen(b, wb) - .12 || !clear(b, wb, t.u)) continue; const from = { wall: w, u: r3(u), v: r3(a.H - .02) }, to = { wall: wb, u: r3(t.u), v: .06 }, ra = reach.get(a.id), rb = reach.get(b.id); list.push({ a, b, from, to, cost: ra.cost + rb.cost + gap(a, ra.entry, from) + gap(b, rb.entry, to) - (a.type === 'stairs' && b.type === 'stairs' ? 3 : 0) }); }
    }
    for (const c of list.sort((p, q) => p.cost - q.cost).slice(0, 10)) { const ra = reach.get(c.a.id), rb = reach.get(c.b.id), up = leg(c.a, ra.entry, c.from), on = leg(c.b, c.to, rb.entry); if (up && on) return { a: c.a.id, b: c.b.id, from: c.from, to: c.to, legs: [...ra.path, up, on, ...[...rb.path].reverse().map(back)] }; }
    return null;
  };
  let below = [];
  for (let i = 1; i < boxes.length; i++) { const lo = boxes[i - 1], hi = boxes[i]; if (!lo.spot || !hi.spot || !below) continue; const u = hi.floor === lo.floor + 1 ? riser(lo, hi) : null; if (!u) { below = null; issues.push({ level: 'warn', room: hi.room, text: tr("No wall of {0} stands on a wall of the floor below. A separate shaft is required for the main cable.", "{0} की कोई दीवार नीचे वाली मंज़िल की दीवार पर नहीं है। मुख्य केबल के लिए अलग शाफ़्ट चाहिए।", floorName(hi.floor)) }); continue; } hi.riser = u; hi.line = [...below, ...u.legs]; below = hi.line; }
  const lay = (l, c, from) => { const t = P.get(l.room).transit, had = t.find(q => q.key === l.key && q.from === from); if (had) had.circuits.push(c); else t.push({ ...l, from, circuits: [c] }); };
  if (service) service.legs.forEach(l => lay(l, 'SUP', 'supply')); for (const b of boxes) if (b.line) b.line.forEach(l => lay(l, 'F' + b.floor, 'supply'));
  const sum = sumOf, trunks = new Map(), feeds = new Map(), stuck = (v, id, text) => issues.push({ level: 'error', room: v.id, id, text, follows: true });
  for (const v of order) {
    const q = P.get(v.id), r = reach.get(v.id), board = q.points.find(p => p.id === 'board' && p.placed), cs = circuits.filter(c => c.pts.some(p => p.room === v.id && STD[c.key].feed === 'main' && c.key === 'board'));
    q.entry = r?.entry || null; q.via = r ? [...r.path.map(l => l.room), v.id] : []; q.up = v.type === 'stairs' && order.some(o => o.floor === v.floor + 1); if (!r) { if (boxes.find(b => b.floor === v.floor)?.spot && order.filter(o => o.floor === v.floor).length > 1) stuck(v, null, tr("No conduit route found from the main DB to this room.", "मेन DB से इस कमरे तक पाइप का रास्ता नहीं बना।")); }
    const at = { entry: q.entry }, up = v.loop && V.get(v.loop), upBoard = up && P.get(up.id).points.find(p => p.id === 'board' && p.placed), gate = v.link && doors.find(d => d.link === v.link);
    let feed = r ? sum(r.path) : 0, tail = 0, trunk = r ? r.path : [], out = [];
    if (board?.host) {
      const p = V.get(board.host.room), spot = { wall: board.host.wall, u: board.host.u, v: board.v }, from = up ? upBoard : reach.get(p.id)?.entry, a = from && leg(p, from, spot), z = gate && leg(p, spot, gate[p.id]);
      if (a && z) { at.board = gate[v.id]; tail = z.length + GAP; feed = (up ? 0 : sum(reach.get(p.id).path)) + a.length; trunk = [...(up ? [] : reach.get(p.id).path), a]; out = [z]; if (!up) for (const c of cs) reach.get(p.id).path.forEach(l => lay(l, c.id, 'main')); for (const c of cs.length ? cs : [circuits[0]]) lay(a, c.id, up ? 'board' : 'main'); lay(z, cs[0]?.id, 'board'); }
      else stuck(v, 'board', tr("No wire route found to the switchboard outside.", "बाहर के बोर्ड तक तार का रास्ता नहीं मिला।"));
    } else if (up && gate && upBoard) { const a = leg(up, upBoard.host ? gate[up.id] : upBoard, gate[up.id]); if (a) { at.feed = gate[v.id]; feed = a.length + GAP; trunk = [a]; lay(a, cs[0]?.id, 'board'); } }
    else if (r) for (const c of cs) r.path.forEach(l => lay(l, c.id, 'main'));
    if (r) for (const c of circuits.filter(c => c.key !== 'board' && c.room === v.id)) r.path.forEach(l => lay(l, c.id, 'main'));
    const { runs, failed } = q.points.length ? C.makeRuns(v, q.points, std, at) : { runs: [], failed: [] };
    q.runs = runs; const own = runs.find(g => g.id === 'board'); if (tail) runs.forEach(g => { if (g.from === 'board') g.extra = tail; });
    trunks.set(v.id, { board: board?.host || !own ? trunk : [...trunk, { room: v.id, wallSegs: own.wallSegs }], out, main: r ? r.path : [], loop: up ? up.id : null });
    feeds.set(v.id, { board: feed + (board?.host ? 0 : own?.length || 0), main: r ? sum(r.path) : 0 });
    q.materials = C.materials(v, q.points, runs, std);
    q.issues = [...C.findIssues(v, q.points, std, failed), ...C.wallWarnings(v, [...runs, ...q.transit])];
  }
  for (const c of circuits) {
    const f = feeds.get(c.room), run = (room, id) => P.get(room).runs.find(g => g.id === id);
    if (c.key === 'board') { c.len = f.board; c.far = Math.max(0, ...c.pts.map(p => (p.room === c.room ? 0 : feeds.get(p.room).board) + (run(p.room, p.id)?.length || 0) + (run(p.room, p.id)?.extra || 0))); c.drop = dropOf(c.watt, c.len, c.wire) + dropOf(300, c.far, 1.5); }
    else { c.len = f.main + Math.max(0, ...c.pts.map(p => run(p.room, p.id)?.length || 0)); c.far = 0; c.drop = dropOf(c.watt, c.len, c.wire); }
    for (const p of c.pts) { const pt = P.get(p.room).points.find(q => q.id === p.id); if (pt) pt.circuit = c.id; }
    if (c.watt / 230 > c.mcb) issues.push({ level: 'error', room: c.room, text: tr("{0} ({1}): the load is {2}A but the MCB is {3}A.", "{0} ({1}): लोड {2}A है, जबकि MCB {3}A का है।", c.id, c.name, (c.watt / 230).toFixed(1), c.mcb) });
    if (c.drop > LIMIT.drop) { const fit = Object.keys(CAP).map(Number).sort((a, b) => a - b).find(w => c.drop * c.wire / w <= LIMIT.drop); issues.push({ level: 'warn', room: c.room, text: `${tr("{0} ({1}): the circuit is {2} metres long and the voltage will drop by {3}%. {4}", "{0} ({1}): सर्किट {2} मीटर लंबा है, वोल्टेज {3}% गिरेगा। {4}", c.id, c.name, Math.round(c.len), c.drop.toFixed(1), fit ? tr("Use {0} sq mm wire.", "{0} sq mm तार लगाएँ।", fit) : tr("Move the main DB closer.", "मेन DB पास लाएँ।"))}` }); }
  }
  for (const v of order) for (const p of P.get(v.id).points) if (p.id === 'board') p.circuit = circuits.find(c => c.key === 'board' && c.pts.some(q => q.room === v.id))?.id;

  // Each upper floor has its own box, fed by one line from the ground floor box.
  const world = b => { const v = V.get(b.room), q = C.toWorld(v, b.spot.wall, b.spot.u, b.spot.v); return [q[0] + v.x, q[2] + v.z, q[1]]; };
  for (const b of boxes) { b.name = boxes.length > 1 ? tr("Main DB, {0}", "मेन DB, {0}", floorName(b.floor)) : tr("Main DB", "मेन DB"); b.circuits = circuits.filter(c => c.floor === b.floor); if (!b.spot) issues.push({ level: 'error', room: b.room, id: 'db', text: tr("No suitable position found for the main DB.", "मेन DB के लिए सही जगह नहीं मिली।") }); }
  const total = supply(h, circuits);
  for (const b of boxes.slice(1)) if (b.spot && boxes[0].spot && b.circuits.length) { const p = world(boxes[0]), q = world(b), w = running(b.circuits), [mcb, wire] = pickMain((total.phase === 3 ? Math.max(...[0, 1, 2].map(i => running(b.circuits.filter(c => c.phase === i)))) : w) / 230); b.sub = { mcb, wire, len: b.line ? sumOf(b.line) : Math.abs(p[0] - q[0]) + Math.abs(p[1] - q[1]) + (b.floor - boxes[0].floor) * 3.15 + q[2], watt: w }; }
  if (service) { service.mcb = total.mcb; service.wire = total.wire; service.drop = dropOf(total.phase === 3 ? total.amps * 230 : total.demand, service.len, total.wire); }
  if (total.over) issues.push({ level: 'error', room: boxes[0].room, text: tr("The load of the house exceeds 100A. Consult the electricity company.", "घर का लोड 100A से ज़्यादा है। बिजली कंपनी से बात करें।") });
  for (const v of order) for (const i of P.get(v.id).issues) issues.push({ ...i, room: v.id });
  let pipes, goods;                       // worked out only when a page asks for them
  return { rooms: P, V, circuits, boxes, service, trunks, supply: total, issues, notes, links, start, kit: h.kit || {}, get pipes() { return pipes ??= pipesOf(this); }, get materials() { return goods ??= houseMaterials(this, feeds); } };
}
// One circuit as it is walked: from the meter or the main box, through the walls, to each of its points. Every line: pieces { room, pts: [[x, y, z]] in that room, d: metres walked before it }.
export function flow(plan, id, only = null) {
  const V = plan.V, lines = [], piece = (room, segs, ceil) => { const v = V.get(room), pts = []; for (const s of segs) { if (!pts.length) pts.push(C.toWorld(v, s.wall, s.u0, s.v0)); pts.push(C.toWorld(v, s.wall, s.u1, s.v1)); } if (ceil) pts.push([ceil[1][0], v.H - .02, ceil[1][1]]); return { room, pts }; };
  const add = (legs, d = 0, to = null, from = null) => { const out = []; for (const l of legs) { const p = piece(l.room, l.wallSegs, l.ceil); if (p.pts.length < 2) continue; p.d = d; for (let i = 1; i < p.pts.length; i++) d += Math.hypot(...p.pts[i].map((x, k) => x - p.pts[i - 1][k])); out.push(p); } if (out.length) lines.push({ to, from, pieces: out }); return d; };
  if (id === 'SUP') { if (plan.service) add(plan.service.legs, 0, 'db', 'meter'); return lines; }
  const b = plan.boxes.find(o => 'F' + o.floor === id); if (b) { if (b.line) add(b.line, 0, 'db', 'db'); return lines; }
  const c = plan.circuits.find(o => o.id === id); if (!c) return lines; const run = (room, k) => plan.rooms.get(room).runs.find(g => g.id === k);
  if (c.key !== 'board') { for (const p of c.pts) { const g = run(p.room, p.id); if (g && (!only || only === p.id)) add([...plan.trunks.get(c.room).main, { room: p.room, ...g }], 0, p, 'db'); } return lines; }
  const at = new Map(), reachBoard = room => { if (at.has(room)) return at.get(room); const t = plan.trunks.get(room), d = add(t.board, t.loop && t.loop !== room && c.rooms.includes(t.loop) ? reachBoard(t.loop) : 0, { room, id: 'board' }, t.loop ? { room: t.loop, id: 'board' } : 'db'); at.set(room, d); return d; };
  for (const room of c.rooms) reachBoard(room);
  if (only !== 'board') for (const p of c.pts) { const g = run(p.room, p.id); if (g && (!only || only === p.id)) add([...plan.trunks.get(p.room).out, { room: p.room, ...g }], at.get(p.room), p, { room: p.room, id: 'board' }); }
  return lines;
}
// Things chosen for the house as a whole. They need no point in a room, only material and a place in the main box.
export const KIT = lazy({ spd: { label: two("Surge protection (SPD)", "सर्ज प्रोटेक्शन (SPD)"), goods: two("Surge protection device (SPD)", "सर्ज प्रोटेक्शन डिवाइस (SPD)") }, solar: { label: two("Solar panel provision", "सोलर पैनल की तैयारी"), goods: two("Spare conduit from the roof to the main DB, m", "छत से मेन DB तक खाली पाइप, मीटर") } });
function houseMaterials(plan, feeds) {
  const { rooms: P, circuits, boxes, supply: total, service, kit } = plan;
  const wire = {}, items = {}, mcb = {}, put = (k, len, cores = 3) => { wire[k] = (wire[k] || 0) + (len * 1.1 + .3) * cores; }; let solar = 0;
  for (const c of circuits) { put(c.wire, c.len); for (const id of c.rooms) if (id !== c.room && c.key === 'board') put(c.wire, feeds.get(id).board); if (c.key !== 'board' && c.pts.length > 1) { const runs = c.pts.map(p => P.get(p.room).runs.find(g => g.id === p.id)).filter(Boolean), all = mergeSegs(runs.flatMap(g => g.wallSegs)).reduce((t, s) => t + Math.abs(s.u1 - s.u0) + Math.abs(s.v1 - s.v0), 0); put(c.wire, Math.max(0, all - Math.max(0, ...runs.map(g => g.length)))); } mcb[c.mcb] = (mcb[c.mcb] || 0) + 1; }
  for (const b of boxes) if (b.sub) { put(b.sub.wire, b.sub.len, total.phase === 3 ? 5 : 3); }
  if (service) { put(total.wire, service.len, total.phase === 3 ? 5 : 3); items[tr("Electricity meter box", "बिजली मीटर का बॉक्स")] = 1; items[tr("Earthing electrode", "अर्थिंग इलेक्ट्रोड")] = 1; }
  if (kit.spd) items[KIT.spd.goods] = boxes.length; if (kit.solar) items[KIT.solar.goods] = solar = Math.ceil(Math.max(0, ...boxes.map(b => b.floor)) * 3.2 + 3.2 + 6);
  for (const q of P.values()) {
    const inner = q.runs.filter(g => g.from === 'board'); for (const g of inner) put(g.wire, g.length + (g.extra || 0));
    for (const p of q.points) if (p.placed && p.key !== 'db') items[C.goodsName(p)] = (items[C.goodsName(p)] || 0) + 1;
  }
  return { wire: Object.fromEntries(Object.entries(wire).map(([k, v]) => [k, Math.ceil(v)])), pipe: plan.pipes.total, pipes: plan.pipes.by, items, mcb, solar };
}

/* ---------- final checks and sign-off for the house ---------- */
export const TESTS = lazy({ band: two("Main switch off, and a tester confirms there is no supply on the circuits", "मेन स्विच बंद करके टेस्टर से जाँचा कि सर्किट में करंट नहीं है"), cont: two("Every wire is continuous from end to end (continuity test)", "हर तार एक सिरे से दूसरे सिरे तक जुड़ा है (कंटिन्यूटी टेस्ट)"), insul: two("Phase, neutral and earth are not in contact (insulation test)", "फ़ेज़, न्यूट्रल और अर्थ आपस में नहीं मिल रहे (इंसुलेशन टेस्ट)"), earth: two("The earth pit is installed and every socket is earthed", "अर्थ पिट लगा है और हर सॉकेट में अर्थ आ रहा है"), polar: two("Every socket has the phase on the right, and its switch breaks the phase", "हर सॉकेट में फ़ेज़ दाईं तरफ़ है और स्विच फ़ेज़ पर है"), rccb: two("Pressing the RCCB test button cut the supply at once", "RCCB का टेस्ट बटन दबाने पर बिजली तुरंत बंद हुई"), label: two("Every MCB in the main DB is labelled", "मेन DB के हर MCB पर नाम लिखा है") });
// The yes for the whole house covers exactly this set of lines and values.
export function houseStamp(plan, std) {
  const t = JSON.stringify([plan.circuits.map(c => [c.id, c.watt, c.wire, c.mcb, Math.round(c.len * 10), c.phase]), plan.supply.mcb, plan.supply.phase, plan.boxes.map(b => [b.room, b.spot?.wall, b.spot?.u]), Object.fromEntries(Object.entries(std).filter(([k]) => !STD[k].more || [...plan.rooms.values()].some(q => q.points.some(p => p.key === k))))]); let a = 5381; for (let i = 0; i < t.length; i++) a = (a * 33 ^ t.charCodeAt(i)) >>> 0; return a.toString(36) + '-' + t.length;
}
export function houseProgress(h, plan, std, raws) {
  const rows = [...plan.rooms.values()].map(q => ({ id: q.view.id, title: q.view.title, floor: q.view.floor, ...C.progress(raws.get(q.view.id), q, std) })), errors = plan.issues.filter(i => i.level === 'error'), tests = Object.keys(TESTS).filter(k => !h.tests?.[k]);
  const done = rows.reduce((t, r) => t + r.done, 0), total = rows.reduce((t, r) => t + r.total, 0), open = rows.filter(r => !r.signed), reasons = [];
  if (errors.length) reasons.push(tr("Errors to correct: {0}", "ठीक करने वाली ग़लतियाँ: {0}", errors.length));
  const bad = Site.readings(h, plan).bad, news = (h.notes || []).filter(n => !n.ok).length;
  if (bad.length) reasons.push(tr("Readings out of limit: {0}", "सीमा से बाहर रीडिंग: {0}", bad.map(r => r.label).join(', '))); if (news) reasons.push(tr("Site changes to review: {0}", "साइट के बदलाव देखने बाकी: {0}", news));
  if (open.length) reasons.push(tr("Plastering approval pending: {0}", "प्लास्टर की मंज़ूरी बाकी: {0}", open.map(r => r.title).join(', ')));
  if (tests.length) reasons.push(tr("Final tests remaining: {0}", "बाकी अंतिम जाँच: {0}", tests.length));
  return { rows, done, total, errors, tests, reasons, ready: rows.length > 0 && !reasons.length, signed: rows.length > 0 && !reasons.length && !!h.signed && h.signed === houseStamp(plan, std) };
}

/* ---------- starting plans ---------- */
const m = (type, wall, x, o) => ({ type, wall, x, ...o });
export const TEMPLATES = lazy({
  bhk1: { label: two("1 BHK", "1 BHK"), rooms: [
    ['bedroom', '', 0, 0, 3.6, 3.3, [m('door', 2, .2), m('window', 0, 1.2), m('bed', 3, .8), m('wardrobe', 1, .3)]],
    ['kitchen', '', 3.75, 0, 2.6, 3.3, [m('door', 2, 1.6, { hinge: 'right' }), m('window', 0, .7), m('counter', 1, 0, { w: 3.3 }), m('sink', 1, .05), m('hob', 1, 2.55), m('fridge', 3, 2.6)]],
    ['hall', '', 0, 3.45, 5, 3.6, [m('door', 2, 1.2), m('window', 3, 1.2), m('tv', 1, 2.2), m('sofa', 3, .8, { x: .8 })]],
    ['bathroom', '', 5.15, 3.45, 1.6, 2.1, [m('door', 3, 1), m('shower', 1, .05), m('sink', 2, .2), m('wc', 2, 1.2), m('window', 1, 1.3, { w: .5, h: .5, y: 1.9 })]]] },
  bhk2: { label: two("2 BHK", "2 BHK"), rooms: [
    ['hall', '', 0, 3.55, 5.35, 4.4, [m('door', 2, .6), m('window', 3, 1.6), m('tv', 0, 1), m('sofa', 2, 2.4)]],
    ['kitchen', '', 5.5, 3.55, 3.6, 2.4, [m('door', 3, 1.2, { hinge: 'right' }), m('window', 1, .9, { y: 1.1, h: 1 }), m('counter', 0, .6, { w: 3 }), m('sink', 0, 2.95), m('hob', 0, .65), m('fridge', 2, 2.8)]],
    ['bedroom', two("Bedroom 1", "बेडरूम 1"), 0, 0, 3.6, 3.4, [m('window', 3, 1), m('bed', 0, 1.5), m('wardrobe', 2, 1)]],
    ['bedroom', two("Bedroom 2", "बेडरूम 2"), 5.5, 0, 3.6, 3.4, [m('window', 1, 1.1), m('bed', 0, .9), m('wardrobe', 2, .3), m('desk', 1, 2.2, { x: 0, w: .9 })]],
    ['passage', '', 3.75, 2.35, 1.6, 1.05, [m('door', 3, .08, { w: .85 }), m('door', 1, .1, { w: .85 }), m('arch', 2, .25)]],
    ['bathroom', two("Attached bathroom", "अटैच्ड बाथरूम"), 3.75, 0, 1.6, 2.2, [m('door', 3, .1, { w: .75 }), m('shower', 2, .1), m('sink', 1, .2, { w: .5 }), m('wc', 0, 0), m('window', 0, 1, { w: .5, h: .5, y: 1.9 })]],
    ['bathroom', two("Common bathroom", "कॉमन बाथरूम"), 5.5, 6.1, 1.6, 1.85, [m('door', 3, .9, { w: .75 }), m('shower', 0, .65), m('sink', 1, 1.2, { w: .5 }), m('wc', 3, 0), m('window', 2, .2, { w: .5, h: .5, y: 1.9 })]],
    ['balcony', two("Utility balcony", "यूटिलिटी बालकनी"), 7.25, 6.1, 1.85, 1.85, [m('door', 0, .1, { w: .75 }), m('washer', 3, .5)]]] },
  duplex: { label: two("Two-floor house", "दो मंज़िला घर"), rooms: [
    ['hall', '', 0, 0, 5.6, 4.2, [m('door', 0, .5), m('window', 3, 1.4), m('tv', 0, 3), m('sofa', 2, 1.8)]],
    ['kitchen', '', 5.75, 0, 3, 2.6, [m('door', 3, 1.4, { hinge: 'right' }), m('window', 1, .8, { y: 1.1, h: 1 }), m('counter', 0, .6, { w: 2.4 }), m('sink', 0, 2.38), m('hob', 0, .65), m('fridge', 2, .3)]],
    ['bathroom', two("Ground floor bathroom", "नीचे का बाथरूम"), 5.75, 2.75, 3, 1.45, [m('door', 3, .1, { w: .75 }), m('shower', 2, .7), m('sink', 0, .9, { w: .5 }), m('wc', 0, 2.6), m('window', 1, .2, { w: .5, h: .5, y: 1.9 })]],
    ['bedroom', two("Ground floor bedroom", "नीचे का बेडरूम"), 4.15, 4.35, 4.6, 3.2, [m('door', 0, .2), m('window', 1, 1), m('bed', 2, 1.4), m('wardrobe', 3, .4)]],
    ['stairs', two("Staircase", "सीढ़ी"), 0, 4.35, 4, 2.1, [m('arch', 0, .4)]],
    ['stairs', two("Upper staircase", "ऊपर की सीढ़ी"), 0, 4.35, 4, 2.1, [m('arch', 0, 2.6)], 1],
    ['passage', '', 0, 3.15, 5.6, 1.05, [], 1],
    ['bedroom', two("Upper bedroom 1", "ऊपर का बेडरूम 1"), 0, 0, 4.3, 3, [m('door', 2, .3), m('window', 0, 1.4), m('bed', 3, .7), m('wardrobe', 1, .2)], 1],
    ['bedroom', two("Upper bedroom 2", "ऊपर का बेडरूम 2"), 4.45, 0, 4.3, 3, [m('door', 2, 3.25, { hinge: 'right' }), m('window', 0, 1.4), m('bed', 1, .7), m('wardrobe', 3, 1.5)], 1],
    ['bathroom', two("Upper bathroom", "ऊपर का बाथरूम"), 4.15, 4.35, 2, 2.1, [m('door', 0, .15, { w: .75 }), m('shower', 2, .1), m('sink', 1, .3, { w: .5 }), m('wc', 2, 1.6), m('window', 2, 1.2, { w: .5, h: .5, y: 1.9 })], 1],
    ['balcony', two("Balcony", "बालकनी"), 5.75, 3.15, 3, 1.05, [m('door', 3, .08, { w: .85 })], 1]] },
});
export function fromTemplate(k) {
  const h = newHouse({ name: TEMPLATES[k]?.label || '' }), rooms = (TEMPLATES[k]?.rooms || []).map(([type, name, x, z, L, W, marks, floor = 0]) => { const r = C.newRoom({ type, name, x, z, L, W, H: 3, floor }); r.marks = marks.map(q => C.cleanMark(r, q)); return r; });
  h.order = rooms.map(r => r.id); return { h, rooms };
}
export const SIZE = { bedroom: [3.6, 3.3], kitchen: [3, 2.4], bathroom: [1.6, 2.1], hall: [5, 4], dining: [3.3, 3], study: [3, 3], passage: [3, 1.1], stairs: [4, 2.1], balcony: [3, 1.2], store: [1.8, 1.8], pooja: [1.6, 1.6] };
// step: how far the owner has come (0 plot, 1 rooms, 2 plan, 3 3D, 4 appliances, 5 suggestions, 6 wiring agreed)
export const newHouse = (o = {}) => ({ id: C.newId(), name: '', order: [], step: 6, plot: null, want: [], apart: [], floors: 1, seed: 1, phase: 0, inverter: false, kit: {}, no: {}, box: {}, tests: {}, slab: {}, notes: [], read: {}, quote: null, signed: null, ...o });
export function cleanHouse(x) {
  if (!x || typeof x !== 'object') return null;
  const id = s => String(s ?? '').replace(/[^\w-]/g, '').slice(0, 40), h = newHouse({ id: id(x.id) || C.newId(), name: String(x.name ?? '').slice(0, 60), phase: [1, 3].includes(+x.phase) ? +x.phase : 0, inverter: x.inverter === true });
  for (const k in KIT) if (x.kit?.[k] === true) h.kit[k] = true; for (const k of Object.keys(x.no || {}).slice(0, 60)) if (x.no[k] === true && /^\w{1,20}$/.test(k)) h.no[k] = true;
  h.plot = cleanPlot(x.plot); const int = (v, a, b, d) => (Number.isFinite(+v) && v !== null ? clamp(Math.round(+v), a, b) : d); h.step = int(x.step, 0, 6, 6); h.floors = int(x.floors, 1, 4, 1); h.seed = int(x.seed, 1, 1e6, 1);
  if (Array.isArray(x.want)) h.want = x.want.slice(0, 40).filter(w => w && Object.hasOwn(ROOMS, w.type)).map(w => ({ id: id(w.id) || C.newId(), type: w.type, name: String(w.name ?? '').slice(0, 60), L: clamp(+w.L || 3, .8, 15), W: clamp(+w.W || 3, .8, 15), floor: int(w.floor, 0, 3, 0), near: id(w.near) }));
  if (Array.isArray(x.apart)) h.apart = x.apart.slice(0, 200).filter(p => typeof p === 'string' && /^\w+\|\w+$/.test(p));
  if (Array.isArray(x.order)) h.order = [...new Set(x.order.slice(0, 60).map(id).filter(Boolean))];
  for (const f of [0, 1, 2, 3]) if (x.box?.[f]) h.box[f] = id(x.box[f]);
  for (const k in TESTS) if (x.tests?.[k] === true) h.tests[k] = true;
  Site.clean(x, h); h.quote = cleanQuote(x.quote);
  h.signed = typeof x.signed === 'string' ? x.signed.slice(0, 40) : null; return h;
}
