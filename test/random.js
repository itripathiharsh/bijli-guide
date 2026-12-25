import test from 'node:test';
import assert from 'node:assert/strict';
import * as C from '../js/core.js';
import * as H from '../js/house.js';
import * as S from '../js/shape.js';
import * as Y from '../js/layout.js';
const FT = C.FT, std = () => { const s = C.newStandard(); for (const k in s) s[k].ok = true; return s; };
const plot = (k, L, W, front = 2) => ({ pts: S.scaleTo(S.SHAPES[k].pts, L * FT, W * FT), front });
const want = (...a) => a.map(([type, L, W, floor = 0, near = ''], i) => ({ id: 'r' + i, type, name: '', L: L * FT, W: W * FT, floor, near }));
export const check = part => test(`50 random plots and room lists, part ${part}: nothing overlaps, nothing outside without being told`, () => {
  let s = 9 + part * 1013; const R = (a, b) => a + (b - a) * ((s = (s * 16807) % 2147483647) / 2147483647), pick = a => a[Math.floor(R(0, a.length - .001))]; let left = 0, all = 0, lonely = 0; const t0 = Date.now();
  for (let n = part * 50; n < part * 50 + 50; n++) {
    const list = [['hall', R(12, 18), R(10, 14)], ['kitchen', R(7, 11), R(7, 9)]]; for (let i = 0, N = R(1, 7); i < N; i++) { const t = pick(Object.keys(C.ROOMS).filter(k => k !== 'stairs')), [L, W] = H.SIZE[t]; list.push([t, L / FT * R(.8, 1.15), W / FT * R(.8, 1.15)]); }
    const w = want(...list), k = pick(Object.keys(S.SHAPES)), need = Y.needs(w) / S.area(S.scaleTo(S.SHAPES[k].pts, 1, 1)), a = Math.sqrt(need * R(1.25, 1.9)), h = H.newHouse({ plot: { pts: S.scaleTo(S.SHAPES[k].pts, a * .9, a * 1.1), front: Math.floor(R(0, 4)) }, want: w, seed: n + 1 }), b = Y.build(h, new Map(), { tries: 60 }); all += w.length; left += b.left.length;
    for (const r of b.rooms) { if (!b.left.some(q => q.id === r.id)) assert.ok(S.inside(h.plot.pts, r)); assert.equal(H.clashes(b.rooms, r).length, 0, `${n}`); } const p = H.planHouse(h, b.rooms, std()); lonely += p.notes.filter(q => /has no door|does not touch/.test(q.text) && !b.left.some(l => l.id === q.room)).length;
  }
  console.log(`random plots: ${all} rooms, ${left} did not fit, ${lonely} without a way in, ${Math.round((Date.now() - t0) / 50)} ms each`); assert.ok(left / all < .1); assert.ok(lonely / all < .02);
});
