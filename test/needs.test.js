import test from 'node:test';
import assert from 'node:assert/strict';
import * as C from '../js/core.js';
import * as H from '../js/house.js';
import * as N from '../js/need.js';
import * as L from '../js/lamps.js';
import * as pin from '../js/pin.js';
import { setLang } from '../js/lang.js';
const std = () => { const s = C.newStandard(); for (const k in s) s[k].ok = true; return s; };
const errors = p => p.issues.filter(i => i.level === 'error').map(i => i.text);
const plan = t => H.planHouse(t.h, t.rooms, std());
// Every point has a wire, and the circuits carry exactly the load of the points.
function sound(p, name) {
  let points = 0; for (const q of p.rooms.values()) for (const o of q.points) if (o.placed && !o.host && !['db', 'board', 'sw2'].includes(o.key)) { assert.ok(q.runs.some(g => g.id === o.id) || C.STD[o.key].feed !== 'board', `${name}: ${o.id} has no wire`); assert.ok(o.circuit, `${name}: ${o.id} has no circuit`); points += C.wattsOf(q.view, o); }
  assert.ok(Math.abs(p.circuits.reduce((t, c) => t + c.watt, 0) - points) < 1, `${name}: load ${p.circuits.reduce((t, c) => t + c.watt, 0)} but points ${points}`);
}
test('plus and minus change the number, within limits, and bring a removed one back first', () => {
  const r = C.newRoom({ L: 4.5, W: 4 }), n = w => C.present(r, w).length, ids = () => C.makePoints(r, std()).filter(p => C.isMainLight(p.id)).map(p => p.id);
  assert.equal(n('light'), 1); C.step(r, 'light', 1); C.step(r, 'light', 1); assert.equal(n('light'), 3); assert.deepEqual(ids(), ['light1', 'light2', 'light3']);
  r.skip.light2 = true; assert.equal(n('light'), 2); C.step(r, 'light', 1); assert.ok(!r.skip.light2); for (let i = 0; i < 30; i++) C.step(r, 'light', 1); assert.equal(n('light'), C.MAXLIGHTS); assert.equal(C.step(r, 'light', 1), false);
  for (let i = 0; i < 30; i++) C.step(r, 'light', -1); assert.equal(n('light'), 0); assert.equal(ids().length, 0); C.step(r, 'fan', 1); assert.equal(n('fan'), 2); C.step(r, 'fan', -1); C.step(r, 'fan', -1); assert.equal(n('fan'), 0); assert.ok(!C.makePoints(r, std()).some(p => p.key === 'fan'));
});
test('the suggestion grows with the room, the use and shrinks with stronger lights', () => {
  const need = (type, L, W, k, w) => C.lightNeed(C.newRoom({ type, L, W }), k, w);
  assert.ok(need('bedroom', 6, 5) > need('bedroom', 3, 3)); assert.ok(need('study', 4, 4) > need('bedroom', 4, 4)); assert.ok(need('hall', 5, 4, 'spot') > need('hall', 5, 4, 'panel')); assert.ok(need('hall', 6, 5, 'light', 40) < need('hall', 6, 5, 'light', 10)); assert.equal(need('balcony', 2, 1), 1);
});
test('every kind of light in every room: legal places, wires, load and shopping list agree', () => {
  for (const kind of C.LAMPS) { const t = H.fromTemplate('bhk2'); for (const r of t.rooms) C.setLamp(r, kind); const p = plan(t); sound(p, kind);
    for (const q of p.rooms.values()) { const lights = q.points.filter(o => C.isMainLight(o.id)); assert.ok(lights.length && lights.some(o => o.placed), `${kind} ${q.view.type}`); for (const o of lights) { assert.equal(o.key, kind); if (o.placed) assert.equal(C.pointProblem(q.view, o, [...q.view.guests, ...q.points].filter(x => x !== o)), null, `${kind} ${q.view.type} ${o.id}`); } }
    const n = [...p.rooms.values()].flatMap(q => q.points).filter(o => o.key === kind && o.placed).length, goods = JSON.stringify(p.materials); assert.ok(goods.includes(C.STD[kind].label), kind); assert.ok(n >= t.rooms.length); }
});
test('watts chosen for a room or one light reach the load and the shopping list', () => {
  const t = H.fromTemplate('bhk1'), a = plan(t).supply.watt, r = t.rooms.find(x => x.type === 'bedroom'); L.change(r, 'w', '40'); const p = plan(t); assert.equal(p.supply.watt, a + 20 * C.lightCount(r)); assert.ok(JSON.stringify(p.materials).includes('40 W'));
  L.change(r, 'one', '35', 'fan1'); assert.equal(plan(t).supply.watt, a + 20 * C.lightCount(r) - 40); L.change(r, 'one', '-5', 'fan1'); L.change(r, 'w', 'x'); assert.equal(plan(t).supply.watt, a + 20 * C.lightCount(r) - 40);
});
test('the ceiling refuses bad places, and a dragged light or fan keeps its place', () => {
  const r = C.newRoom({ L: 5, W: 4, H: 3 }); C.setLamp(r, 'panel'); r.lit.n = 4; let pts = C.makePoints(r, std()); const fan = pts.find(p => p.id === 'fan1'), l = pts.find(p => p.id === 'light1');
  assert.ok(C.dropAt(r, l, fan.x + .3, fan.z, pts).bad); assert.ok(C.dropAt(r, fan, .2, 2, pts).bad); const ok = C.dropAt(r, l, 1.4, 1.2, pts); assert.equal(ok.bad, null); r.moved.light1 = ok.at;
  pts = C.makePoints(r, std()); assert.deepEqual([pts.find(p => p.id === 'light1').x, pts.find(p => p.id === 'light1').z], [1.4, 1.2]); H.rotate(r); const t = C.makePoints(r, std()).find(p => p.id === 'light1'); assert.deepEqual([t.x, t.z], [2.8, 1.4]);
  assert.deepEqual(C.findIssues(r, C.makePoints(r, std()), std(), []).filter(i => i.level === 'error' && i.id), []);
});
test('choices survive saving, and nonsense from a file does not', () => {
  const r = C.newRoom({ type: 'hall', L: 5, W: 4 }); C.setLamp(r, 'spot'); L.change(r, 'w', '9'); L.change(r, 'one', '12', 'light2'); r.fans = 2; r.plus.cove = true; r.moved.fan1 = { surface: 'ceiling', x: 1.5, z: 2, v: r.H }; assert.deepEqual(C.cleanRoom(JSON.parse(JSON.stringify(r))), r);
  const b = C.cleanRoom({ ...r, lit: { n: 9e9, kind: 'constructor', w: 'x' }, fans: -4, watts: { light1: 1e9, fan1: 'no' } }); assert.deepEqual(b.lit, { n: C.MAXLIGHTS, kind: 'light' }); assert.equal(b.fans, 0); assert.ok(!(b.watts.light1 > 200)); assert.ok(!('fan1' in b.watts));
  const h = H.cleanHouse({ kit: { spd: true, bogus: true }, no: { car: true, 'x y': true, gate: 'yes' } }); assert.deepEqual(h.kit, { spd: true }); assert.deepEqual(h.no, { car: true });
});
for (const [k] of Object.entries(H.TEMPLATES)) test(`checklist, ${k}: each missing thing can be added with one tap and the plan stays sound`, () => {
  const t = H.fromTemplate(k); let p = plan(t); const before = errors(p), first = N.needs(t.h, t.rooms, p); assert.equal(new Set(first.map(i => i.id)).size, first.length, 'names are unique'); const failed = [];
  for (const { id } of first) { const item = N.needs(t.h, t.rooms, p).find(i => i.id === id); if (!item || item.have) continue; assert.ok(item.add, id); N.add(item, t.h, t.rooms, i => p.V.get(i)); p = plan(t); if (!N.needs(t.h, t.rooms, p).find(i => i.id === id)?.have) failed.push(id); }
  console.log(`${k}: ${first.filter(i => i.have).length} there, ${first.filter(i => !i.have).length} missing, no place for: ${failed.join(', ') || 'none'}`);
  assert.ok(failed.length <= 1, failed.join()); sound(p, k); assert.deepEqual(errors(p).filter(e => !before.includes(e)), []); assert.ok(N.totals(p).light > 0);
  setLang('hi'); assert.ok(N.needs(t.h, t.rooms, plan(t)).every(i => /[ऀ-ॿ]/.test(i.label + i.why))); setLang('en');
});
test('the PIN opens with the PIN or the spare code only', () => {
  const x = pin.make('4821', '90817263'); assert.ok(pin.opens(x, '4821')); assert.ok(pin.opens(x, '90817263')); for (const t of ['4822', '', '0000', '90817264']) assert.ok(!pin.opens(x, t)); assert.ok(!JSON.stringify(x).includes('4821')); assert.deepEqual(pin.clean(JSON.parse(JSON.stringify(x))), x); assert.equal(pin.clean({ s: 1 }), null);
});
