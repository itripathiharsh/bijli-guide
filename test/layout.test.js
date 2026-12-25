import test from 'node:test';
import assert from 'node:assert/strict';
import * as C from '../js/core.js';
import * as H from '../js/house.js';
import * as P from '../js/shape.js';
import * as Y from '../js/layout.js';
const FT = C.FT, w = (type, L, W) => ({ id: C.newId(), type, name: '', L: L * FT, W: W * FT, floor: 0, near: '' });
const start = (a, b, front, seed, want) => { const h = H.newHouse({ step: 0, plot: { pts: P.scaleTo(P.SHAPES.rect.pts, a * FT, b * FT), front } }); return Object.assign(h, { seed, want }); };
test('the main door faces the road, whichever side that is', () => {
  for (const front of [0, 1, 2, 3]) for (const seed of [1, 2]) {
    const h = start(...(front % 2 ? [40, 30] : [30, 40]), front, seed, [w('hall', 16.5, 13), w('kitchen', 10, 8), w('bedroom', 12, 11), w('bedroom', 12, 11), w('bathroom', 5, 7), w('bathroom', 5, 7), w('balcony', 10, 4)]); h.want[4].near = h.want[2].id;
    const o = Y.build(h), { V } = H.views(h, o.rooms), hall = V.get(h.want[0].id); assert.equal(o.left.length, 0);
    assert.ok(hall.marks.some(m => m.type === 'door' && m.wall === front && C.isOuter(hall, m.wall, m.x + m.w / 2)), `road side ${front}, layout ${seed}`);
  }
});
test('adding a room never removes a room that is already there', () => {
  let tried = 0; for (let seed = 1; seed < 40 && tried < 3; seed++) {
    const h = start(40, 50, 2, seed, [w('hall', 16, 13), w('bedroom', 12, 11), w('kitchen', 10, 8), w('bathroom', 7, 5)]), a = Y.build(h, new Map(), { tries: 40 }), of = t => a.rooms.find(r => r.type === t), bed = of('bedroom'), k = of('kitchen');
    Object.assign(k, { x: bed.x, z: bed.z + bed.W + H.GAP }); if (H.clashes(a.rooms, k).length) continue; tried++;       // now the kitchen is reached only through the bedroom
    h.want.push(w('pooja', 5, 5)); const b = Y.build(h, new Map(a.rooms.map(r => [r.id, r])), { hold: new Set(a.rooms.map(r => r.id)), tries: 40 });
    assert.equal(b.rooms.length, 5, `layout ${seed}`); const now = b.rooms.find(r => r.id === k.id); assert.deepEqual([now.x, now.z], [k.x, k.z]);
  }
  assert.ok(tried >= 2);
});
test('the TV is never placed behind the wardrobe, and the wardrobe can be opened', async () => {
  const A = await import('../js/advise.js'), C = await import('../js/core.js'); let n = 0;
  for (const [L, W] of [[3.6, 3.3], [3.3, 3.6], [4.2, 3.6], [3, 3.6]]) for (const [dw, dx] of [[2, .3], [2, 2], [0, .4], [1, .4], [3, 2]]) for (const ww of [3, 1]) {
    if (ww === dw) continue; const r = C.newRoom({ type: 'bedroom', L, W, H: 3 }), mk = (type, wall, x) => C.cleanMark(r, { id: type, type, wall, x }); r.marks = [mk('door', dw, dx), mk('window', ww, 1)];
    for (const k of ['bed', 'wardrobe', 'tv']) { const m = A.autoPlace(r, k); if (m) r.marks.push(m); }
    const tv = r.marks.find(m => m.type === 'tv'), w = r.marks.find(m => m.type === 'wardrobe'), b = r.marks.find(m => m.type === 'bed'), at = JSON.stringify({ L, W, dw, dx, ww });
    if (tv && w) { n++; assert.ok(!C.hidden(r, tv, w), 'TV hidden ' + at); 
      // Only allowed when the room has no better place at all.
      if (C.hidden(r, w, b)) { const v = { ...r, marks: r.marks.filter(m => m !== w && m !== tv) }; for (const k of [1, .85, .7]) for (let wall = 0; wall < 4; wall++) for (let x = 0; x <= C.wallLen(r, wall) - 1.5 * k; x += .05) { const m = C.cleanMark(v, { id: 't', type: 'wardrobe', wall, x, w: 1.5 * k }); assert.ok(C.itemProblem(v, m) || C.hidden(v, m, b), 'wardrobe shut in ' + at); } } }
  }
  assert.ok(n > 20, 'rooms checked: ' + n);
});
