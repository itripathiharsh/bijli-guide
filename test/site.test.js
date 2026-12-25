// The buying list, switch map, quotation, slab check, readings, and the work of several phones in one house.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as C from '../js/core.js';
import * as H from '../js/house.js';
import * as Pipe from '../js/pipe.js';
import * as Bill from '../js/bill.js';
import * as Site from '../js/site.js';
import { board, switches } from '../js/board.js';
import { setLang } from '../js/lang.js';
const STD = () => { const s = C.newStandard(); for (const k in s) s[k].ok = true; return s; }, std = STD();
const all = Object.keys(H.TEMPLATES).map(k => { const t = H.fromTemplate(k); return { k, ...t, p: H.planHouse(t.h, t.rooms, std) }; });

test('no conduit is overfilled, and every wire run is in exactly one', () => {
  for (const { k, p } of all) {
    for (const g of p.pipes.list) assert.ok(g.wires.reduce((t, [w, n]) => t + n / Pipe.holds(g.size, w), 0) <= 1 + 1e-9, `${k}: ${g.size} mm ${JSON.stringify(g.wires)}`);
    for (const [id, q] of p.rooms) { const want = q.runs.filter(g => g.from === 'board').map(g => g.id).sort(), got = p.pipes.list.filter(g => g.kind === 'board' && g.room === id).flatMap(g => g.runs).sort(); assert.deepEqual(got, want, `${k} ${id}`); }
    assert.deepEqual(p.pipes.list.filter(g => g.kind === 'main').flatMap(g => g.runs).sort(), p.circuits.map(c => c.id).sort(), k);
  }
});
test('conduit is never shorter than the walls it follows, and never longer than one conduit for each run', () => {
  for (const { k, p } of all) for (const g of p.pipes.list.filter(g => g.kind === 'board')) { const runs = p.rooms.get(g.room).runs.filter(r => g.runs.includes(r.id)), one = Math.max(...runs.map(r => r.length)), sum = runs.reduce((t, r) => t + r.length + (r.extra || 0), 0); assert.ok(g.len >= one - .05 && g.len <= sum + .05, `${k} ${g.runs}: ${g.len} not in ${one}..${sum}`); }
});
test('fewer wires allowed in a conduit means more or bigger conduit; bad numbers are refused', () => {
  const t = H.fromTemplate('bhk2'), n = () => H.planHouse(t.h, t.rooms, std).pipes, a = n(); Pipe.setFill({ 25: { 1.5: 5, 2.5: 4, 4: 3 } }); const b = n(); Pipe.setFill({}); assert.ok(b.total > a.total, `${a.total} ${b.total}`); assert.equal(n().total, a.total);
  assert.deepEqual(Pipe.cleanFill({ 20: { 1.5: -4, 2.5: 'x', 4: 900 }, 99: { 1: 5 } }), {}); assert.equal(Pipe.sizeFor([[1.5, 3]]), 20); assert.equal(Pipe.sizeFor([[1.5, 9]]), 25);
});
test('switch map: every switched point once, order kept, plates big enough', () => {
  for (const { k, p } of all) for (const q of p.rooms.values()) {
    const b = board(q.points), on = q.points.filter(x => x.placed && ['light', 'fan', 'exhaust', 'mirror', 'panel', 'spot', 'hang', 'strip', 'foot', 'gate', 'bell', 'chimney', 'outsock'].includes(x.key)).map(x => x.id).sort();
    assert.deepEqual(b.sw.flatMap(s => s.of).sort(), on, k); for (const x of b.plates) assert.ok(x.size >= x.mods.reduce((t, m) => t + m.w, 0)); assert.deepEqual(b.sw.map(s => s.n), b.sw.map((_, i) => i + 1));
    if (b.sw.length > 1) { const ids = b.sw.map(s => s.id).reverse(); assert.deepEqual(switches(q.points, ids).map(s => s.id), ids); }
  }
});
test('buying list: same rows in both languages, counts agree with the plan', () => {
  for (const { k, h, rooms, p } of all) {
    const a = Bill.rows(p), n = id => a.find(r => r.id === id)?.q || 0, pts = [...p.rooms.values()].flatMap(q => q.points).filter(x => x.placed && x.key !== 'db'); setLang('hi'); const b = Bill.rows(H.planHouse(h, rooms, std)); setLang('en');
    assert.deepEqual(a.map(r => [r.id, r.q]), b.map(r => [r.id, r.q]), k); assert.equal(new Set(a.map(r => r.id)).size, a.length); assert.equal(a.filter(r => r.id.startsWith('mcb:')).reduce((t, r) => t + r.q, 0), p.circuits.length);
    assert.equal(n('lab:point') + n('lab:power') + n('lab:board'), pts.length); assert.equal(n('fanbox'), pts.filter(x => x.key === 'fan').length); assert.equal(n('reg'), n('fanbox')); for (const r of a) assert.ok(r.q > 0 && Number.isFinite(r.k) && r.label && !/undefined|\{\d/.test(r.label + r.per), r.id);
  }
});
test('quotation: sums, discount, tax, labour only, and lines without a rate are reported', () => {
  const list = Bill.rows(all[0].p), q = Bill.newQuote(), r = Bill.newRates(); let p = Bill.price(list, r, q); assert.equal(p.total, 0); assert.equal(p.missing, p.lines.length); assert.ok(!p.lines.some(l => l.g === 'fit'));
  for (const x of list) r.r[x.id] = 10; q.fit = true; p = Bill.price(list, r, q); assert.equal(p.missing, 0); assert.equal(p.total, list.reduce((t, x) => t + Math.round(10 * x.k), 0));
  q.off = 100; q.gst = 18; q.extra.push({ id: 'a', t: 'Drilling', r: 500 }); const s = Bill.price(list, r, q); assert.equal(s.sub, p.sub + 500); assert.equal(s.total, s.sub - 100 + Math.round((s.sub - 100) * .18)); q.mat = false; assert.ok(Bill.price(list, r, q).lines.every(l => l.g === 'lab')); q.off = 1e8; assert.equal(Bill.price(list, r, q).total, 0);
  assert.deepEqual(Bill.cleanQuote(JSON.parse(JSON.stringify(q))), q); const bad = Bill.cleanRates({ who: { name: 'x'.repeat(500) }, r: { 'wire:1.5': '-5', ok: '12.5', '<b>': 4 } }); assert.deepEqual(bad.r, { ok: 12.5 }); assert.equal(bad.who.name.length, 80);
});
test('slab: approval covers the exact places; a fan moved later is named', () => {
  const t = H.fromTemplate('duplex'), plan = () => H.planHouse(t.h, t.rooms, std); let p = plan(), s = Site.slab(t.h, p, 0); assert.ok(s.pts.length && s.riser.length && !s.ready); const e = Site.edit(t.h, 0); for (const k in Site.SLAB) e.on[k] = true; e.photos.push('data:image/png;base64,AAAA'); s = Site.slab(t.h, p, 0); assert.ok(s.ready && !s.cast);
  e.ok = Site.slabSign(p, 0); s = Site.slab(t.h, p, 0); assert.ok(s.cast && s.same && !s.moved.length); const r = t.rooms.find(r => r.type === 'hall'), f = p.rooms.get(r.id).points.find(x => x.key === 'fan'); r.moved[f.id] = { surface: 'ceiling', x: f.x + .5, z: f.z, v: r.H }; p = plan(); s = Site.slab(t.h, p, 0); assert.deepEqual(s.moved.map(m => m.id), [f.id]);
  const back = H.cleanHouse(JSON.parse(JSON.stringify(t.h))); assert.deepEqual(back.slab, t.h.slab);
});
test('readings: a bad one stops the final approval, a high earth value only warns', () => {
  const { h, rooms, p } = { ...all[0], h: structuredClone(all[0].h) }, raws = new Map(rooms.map(r => [r.id, r])), w = Site.wants(p), n = () => H.houseProgress(h, p, std, raws).reasons.length, was = n(); h.read[w[0].k] = [200, 1]; h.read.earth = [9, 1]; assert.equal(n(), was); assert.equal(Site.readings(h, p).high.length, 1); h.read[w[0].k] = [.2, 2]; assert.equal(n(), was + 1); h.notes.push({ id: 'n', room: '', t: 'x', by: 'team', photo: null, ok: false, at: 1 }); assert.equal(n(), was + 2); assert.deepEqual(H.cleanHouse(JSON.parse(JSON.stringify(h))).read, h.read);
});
test('two phones: work is added once, the plan is untouched, moved points are not ticked, prices never leave', () => {
  const t = H.fromTemplate('bhk1'); t.h.quote = { ...Bill.newQuote(), client: 'Private' }; const text = JSON.stringify(Site.parcel(t.h, t.rooms, std, {})); assert.ok(!text.includes('Private')); const x = JSON.parse(text), w = { h: H.cleanHouse(x.house), rooms: x.rooms.map(C.cleanRoom) }, wp = H.planHouse(w.h, w.rooms, std);
  let ticks = 0; for (const r of w.rooms) for (const p of wp.rooms.get(r.id).points) if (p.placed) { r.done[p.id] = C.doneKey(p, std); ticks++; } w.rooms[0].walls[0].proof = 'data:image/png;base64,AAAA'; w.rooms[0].walls[0].proofAt = 5; w.h.notes.push({ id: 'n1', room: w.rooms[0].id, t: 'beam', by: 'team', photo: null, ok: false, at: 5 }); w.h.read.earth = [3, 5]; w.h.tests.earth = true; Site.edit(w.h, 0).on.box = true;
  const bed = t.rooms[0], fan = wp.rooms.get(bed.id).points.find(p => p.key === 'fan'); bed.moved[fan.id] = { surface: 'ceiling', x: fan.x + .6, z: fan.z, v: bed.H }; const mine = H.planHouse(t.h, t.rooms, std), marks = JSON.stringify(t.rooms.map(r => [r.marks, r.moved, r.x, r.L])), n = Site.join(t, w, mine, std);
  assert.equal(marks, JSON.stringify(t.rooms.map(r => [r.marks, r.moved, r.x, r.L]))); assert.ok(n.old >= 1); assert.equal(n.ticks + n.old, ticks + 2); assert.equal(n.photos, 1); assert.equal(n.notes, 1); assert.equal(n.reads, 1); assert.ok(!bed.done[fan.id]); assert.equal(t.h.quote.client, 'Private');
  const again = Site.join(t, w, mine, std); assert.deepEqual([again.ticks, again.photos, again.notes, again.reads], [0, 0, 0, 0]);
  w.rooms[0].walls[0].proof = 'data:image/png;base64,BBBB'; w.rooms[0].walls[0].proofAt = 2; Site.join(t, w, mine, std); assert.ok(t.rooms[0].walls[0].proof.endsWith('AAAA'), 'an older photo does not replace a newer one');
});
test('a broken or hostile file is cleaned', () => {
  const h = H.cleanHouse({ id: 'a', slab: { 0: { on: { box: 'yes', evil: true }, photos: ['javascript:1', 'data:image/png;base64,AA"onerror='], ok: '<img>' } }, notes: [{ t: 'x'.repeat(999), photo: 'http://x', by: 'root', room: '"><b' }, null], read: { 'ir.a.b': ['<b>', 1], earth: [-4, 1], 'a"b': [1, 1] }, quote: 'x' });
  assert.deepEqual(h.slab[0], { on: {}, photos: [], ok: 'img', old: false }); assert.equal(h.notes.length, 1); assert.equal(h.notes[0].t.length, 300); assert.equal(h.notes[0].photo, null); assert.equal(h.notes[0].by, 'team'); assert.equal(h.notes[0].room, 'b'); assert.deepEqual(h.read, {}); assert.equal(h.quote, null);
});
test('corner and edge handles stay visible: only the touch areas of lights and fans are see-through', async () => {
  const css = (await import('node:fs')).readFileSync(new URL('../css/app.css', import.meta.url), 'utf8');
  for (const [, sel] of css.matchAll(/([^{}]*\.grip[^{}]*)\{[^}]*fill:transparent/g)) assert.match(sel, /\[data-fit\]/, sel);
});
