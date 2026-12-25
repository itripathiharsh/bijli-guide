// Accessories, extra ideas and doors.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as A from '../js/advise.js';
import * as C from '../js/core.js';
import * as H from '../js/house.js';
import { LOOK } from '../js/scan.js';

const std = C.newStandard(), house = k => { const { h, rooms } = H.fromTemplate(k), at = id => H.planHouse(h, rooms, std).V.get(id); return { h, rooms, at }; };
const KINDS = Object.keys(H.TEMPLATES), spot = (v, all) => C.makePoints(v, std).filter(p => p.placed && (all || !C.PLUS[p.id])).map(p => [p.id, p]);

test('the matching set fits in every ready-made house and no required point is lost', () => {
  let n = 0;
  for (const k of KINDS) { const { rooms, at } = house(k); for (const r of rooms) {
    const before = new Map(spot(at(r.id))), bad = new Set(at(r.id).marks.filter(m => C.isItem(m) && C.itemProblem(at(r.id), m)).map(m => m.id));
    for (const t of A.matching(at(r.id))) { const m = A.autoPlace(at(r.id), t); if (!m) continue; assert.equal(C.itemProblem(at(r.id), m), null, `${k} ${r.type} ${t}`); r.marks.push(m); n++; }
    const v = at(r.id), after = new Map(spot(v)); for (const id of before.keys()) assert.ok(after.has(id), `${k} ${r.type}: ${id} lost its place`);
    for (const m of v.marks) if (C.isItem(m) && !bad.has(m.id)) assert.equal(C.itemProblem(v, m), null, `${k} ${r.type} ${m.type}`);
  } }
  assert.ok(n > 60, String(n));
});
test('two bedside tables stand on the two sides of the bed', () => {
  const { rooms, at } = house('bhk2'), r = rooms.find(x => x.type === 'bedroom'); for (let i = 0; i < 2; i++) r.marks.push(A.autoPlace(at(r.id), 'sidetable'));
  const bed = r.marks.find(m => m.type === 'bed'), [a, b] = r.marks.filter(m => m.type === 'sidetable').sort((p, q) => p.x - q.x); assert.ok(a.x + a.w <= bed.x + .01 && b.x >= bed.x + bed.w - .01); assert.equal(a.wall, bed.wall); assert.equal(A.autoPlace(at(r.id), 'sidetable'), null);
});
test('accessories that use power bring their own socket', () => {
  const { rooms, at } = house('bhk2'), r = rooms.find(x => x.type === 'bedroom'), kit = rooms.find(x => x.type === 'kitchen');
  for (const t of ['dresser', 'lamp']) r.marks.push(A.autoPlace(at(r.id), t)); const p = new Map(spot(at(r.id))); assert.ok(p.get('dress') && p.get('lamp'));
  const d = A.autoPlace(at(kit.id), 'dishwasher'); if (d) { kit.marks.push(d); assert.ok(C.makePoints(at(kit.id), std).some(q => q.id === 'dish' && q.key === 'sock16')); }
});
test('an idea becomes a point only after a yes, is saved, and moves no other point', () => {
  let n = 0;
  for (const k of KINDS) { const { h, rooms, at } = house(k); for (const r of rooms) for (const i of A.advise(at(r.id), r, std, A.houseLack(rooms, h)).filter(a => a.kind === 'plus')) {
    const before = spot(at(r.id)); assert.ok(!C.makePoints(at(r.id), std).some(p => p.id === i.id)); r.plus = { ...r.plus, [i.id]: true }; const now = new Map(spot(at(r.id), true)); assert.ok(now.get(i.id), `${k} ${r.type} ${i.id}`);
    for (const [id, p] of before) assert.deepEqual([now.get(id).wall, now.get(id).u, now.get(id).v], [p.wall, p.u, p.v], `${k} ${r.type}: ${id} moved for ${i.id}`); assert.equal(C.cleanRoom(JSON.parse(JSON.stringify(r))).plus[i.id], true); n++;
  } }
  assert.ok(n > 8, String(n)); assert.deepEqual(C.cleanRoom({ ...C.newRoom('hall'), plus: { bogus: true, ev: 'yes' } }).plus, {});
});
test('ideas give a reason, the AC size follows the floor area, an inverter is not offered twice', () => {
  const { h, rooms, at } = house('bhk2'), say = r => A.advise(at(r.id), r, std, A.houseLack(rooms, h)); for (const r of rooms) for (const a of say(r)) assert.ok(a.label && a.why, `${r.type} ${a.id}`);
  assert.deepEqual([[3, 3], [4, 4], [5.3, 4.4]].map(([L, W]) => A.tonFor({ L, W })), [1, 1.5, 2]); const r = rooms.find(x => say(x).some(a => a.id === 'inverter' && a.kind === 'home')); assert.ok(r); h.inverter = true; assert.ok(!say(r).some(a => a.id === 'inverter' && a.kind === 'home'));
});
test('every inner door can be walked through from both rooms', () => {
  for (const k of KINDS) { const { h, rooms } = house(k), p = H.planHouse(h, rooms, std); assert.ok(p.links.length); for (const l of p.links) for (const [id, m] of [[l.a, l.ma], [l.b, l.mb]]) { const d = p.V.get(id).marks.find(o => o.id === m); assert.ok(d && C.isWay(d), `${k} ${id} ${m}`); } }
});
test('photo reading asks only for things it can describe', () => { for (const t in C.MARKS) if (!LOOK[t]) assert.ok(C.MARKS[t].extra || t === 'dishwasher', t); });
