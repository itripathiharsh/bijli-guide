// Fits the rooms a person asked for into their plot: who sits beside whom, doors between them, windows on outer walls.
import * as C from './core.js';
import * as H from './house.js';
import { inside, within, box, edge, area } from './shape.js';
const { GAP } = H, r3 = x => Math.round(x * 1000) / 1000, HUB = ['hall', 'passage', 'dining', 'stairs'], MIN = .95;
// How well a room is reached from another. Low is good; 50 means nobody should have to walk through there.
const TIE = {
  bedroom: { passage: .4, hall: 1, dining: 1.4, stairs: 1.6, study: 8, bedroom: 13, kitchen: 13 }, kitchen: { dining: .4, hall: .8, passage: 1, stairs: 3, store: 9, bedroom: 14 },
  bathroom: { passage: .5, hall: 1.2, dining: 2, bedroom: 8, stairs: 2, study: 3, balcony: 9, kitchen: 12 }, balcony: { hall: .8, bedroom: .8, dining: 1.5, kitchen: 1.2, passage: 1.5, study: 1.5, stairs: 3 },
  store: { kitchen: .7, passage: .7, hall: 1.4, dining: 1.4, stairs: .8, balcony: 2, bedroom: 4 }, pooja: { hall: .7, passage: .7, dining: .8, kitchen: 2, stairs: 2, bedroom: 4 },
  study: { hall: .8, passage: .6, dining: 1.4, stairs: 1.4, bedroom: 3 }, dining: { hall: .3, passage: .8, kitchen: 1.2, stairs: 1.5 }, passage: { hall: .3, dining: .6, stairs: .4, passage: .4, kitchen: 4 }, stairs: { hall: .5, passage: .4, dining: 1, balcony: 3 }, hall: { passage: .4, hall: .6, dining: .6, stairs: .5 },
};
export const tie = (child, parent, near) => (['bathroom', 'balcony', 'store', 'pooja'].includes(parent.type) && !near ? 50 : 0) + (near ? (near === parent.id ? 0 : 6 + (TIE[child.type][parent.type] ?? 9)) : TIE[child.type][parent.type] ?? 9);
// Who each room should sit with: the person's choice, else the first bathroom is common and the others go to bedrooms.
export function wishes(want) {
  const near = new Map(want.filter(w => w.near && want.some(o => o.id === w.near && o.floor === w.floor)).map(w => [w.id, w.near]));
  for (const f of new Set(want.map(w => w.floor))) { const here = want.filter(w => w.floor === f), taken = new Set(near.values()), beds = here.filter(w => w.type === 'bedroom' && !taken.has(w.id)).sort((a, b) => b.L * b.W - a.L * a.W), baths = here.filter(w => w.type === 'bathroom'); let common = baths.some(b => near.has(b.id) && here.find(o => o.id === near.get(b.id)).type !== 'bedroom'); for (const b of baths) if (!near.has(b.id)) { if (!common) common = true; else if (beds.length) near.set(b.id, beds.shift().id); } }
  return near;
}
const contact = (a, b) => { const s = (p, l, q, m) => Math.min(p + l, q + m) - Math.max(p, q), hz = Math.abs(a.z + a.W + GAP - b.z) < .03 || Math.abs(b.z + b.W + GAP - a.z) < .03, hx = Math.abs(a.x + a.L + GAP - b.x) < .03 || Math.abs(b.x + b.L + GAP - a.x) < .03; return hz ? s(a.x, a.L, b.x, b.L) : hx ? s(a.z, a.W, b.z, b.W) : 0; };
const hit = (a, b) => a.x < b.x + b.L + GAP - .03 && b.x < a.x + a.L + GAP - .03 && a.z < b.z + b.W + GAP - .03 && b.z < a.z + a.W + GAP - .03;

// Walking from the first room through the best doors: how good is the whole route?
function route(put, near) {
  const start = put.find(o => o.type === 'stairs' && o.floor > 0) || put.find(o => o.type === 'hall') || put.find(o => HUB.includes(o.type)) || put[0], seen = new Set([start]); let sum = 0;
  const bad = []; while (seen.size < put.length) { let best = null; for (const p of seen) for (const c of put) if (!seen.has(c) && contact(p, c) >= MIN) { const t = tie(c, p, near.get(c.id)); if (!best || t < best.t) best = { t, c }; } if (!best) return { sum: sum + 40 * (put.length - seen.size), bad: [...bad, ...put.filter(o => !seen.has(o)).map(o => o.id)] }; seen.add(best.c); if (best.t >= (best.c.type === 'bathroom' ? 7 : 6)) bad.push(best.c.id); sum += best.t + (best.t >= 4 ? best.t * 2 : 0); }
  return { sum, bad };
}

// A real house is compact: little waste inside its outline, few different wall lines, nothing standing before the front door.
const hull = put => { const x = Math.min(...put.map(o => o.x)), z = Math.min(...put.map(o => o.z)); return (Math.max(...put.map(o => o.x + o.L)) - x + GAP) * (Math.max(...put.map(o => o.z + o.W)) - z + GAP); };
const lines = v => { v.sort((a, b) => a - b); return v.reduce((n, a, i) => n + (!i || a - v[i - 1] > .2), 0); };
const waste = put => hull(put) - put.reduce((t, o) => t + (o.L + GAP) * (o.W + GAP), 0);
// Rooms that stand between the main room and the road, when they leave no wall for the main door.
function blockers(put, front) {
  const hall = put.find(o => o.type === 'hall') || put.find(o => HUB.includes(o.type)) || put[0]; if (!hall || hall.floor > 0) return []; const wide = front % 2 ? 'W' : 'L', at = front % 2 ? 'z' : 'x', before = put.filter(o => o !== hall && (front === 2 ? o.z > hall.z : front === 0 ? o.z < hall.z : front === 1 ? o.x > hall.x : o.x < hall.x) && o[at] < hall[at] + hall[wide] && hall[at] < o[at] + o[wide]); let free = 0;
  for (let u = hall[at], run = 0; u < hall[at] + hall[wide]; u += .1) { run = before.some(o => u > o[at] - GAP && u < o[at] + o[wide] + GAP) ? 0 : run + .1; free = Math.max(free, run); }
  return free < 1.6 ? before.map(o => o.id) : [];
}
function shape(put, blocked) {
  return waste(put) * .45 + (lines(put.flatMap(o => [o.x, o.x + o.L + GAP])) + lines(put.flatMap(o => [o.z, o.z + o.W + GAP]))) * .55 + (blocked.length ? 60 : 0);
}

// One floor. Returns placed rooms and the ones that found no place.
export function arrange(pts, items, { front = 2, seed = 1, tries = 160, fixed = [], near = new Map(), ms = 2500 } = {}) {
  let s = (seed * 7919) % 2147483646 + 1; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647, b = box(pts), slant = pts.some((_, i) => { const e = edge(pts, i); return Math.min(Math.abs(e.dx), Math.abs(e.dz)) > .02; });
  const X = [], Z = []; pts.forEach((_, i) => { const e = edge(pts, i); if (Math.abs(e.dx) < .02) X.push(e.a[0]); if (Math.abs(e.dz) < .02) Z.push(e.a[1]); });
  const gx = [], gz = []; if (slant) { for (let x = b.x + GAP; x < b.x + b.L; x += .45) gx.push(r3(x)); for (let z = b.z + GAP; z < b.z + b.W; z += .45) gz.push(r3(z)); }
  const start = items.find(i => i.type === 'hall') || items.find(i => HUB.includes(i.type)) || [...items].sort((p, q) => q.L * q.W - p.L * p.W)[0];
  const loose = new Set(items.map(i => i.id)), memo = new Map(), air = new Map(), fits = c => { const k = `${c.x}|${c.z}|${c.L}|${c.W}`; if (!memo.has(k)) memo.set(k, inside(pts, c)); return memo.get(k); };
  // What lies just outside each side of a rectangle: share touching the plot line or a room, share open to the sky, thin useless strips.
  const around = (c, put) => {
    let touch = 0, open = 0, strip = 0, i = 0; const key = `${c.x}|${c.z}|${c.L}|${c.W}`; let land = air.get(key); if (!land) air.set(key, land = []);
    const own = (n, x, z) => (land[n] ??= within(pts, x, z)), taken = (x, z) => put.some(o => o !== c && x > o.x - .07 && x < o.x + o.L + .07 && z > o.z - .07 && z < o.z + o.W + .07);
    for (const [k, w] of [[0, c.L], [1, c.W], [2, c.L], [3, c.W]]) for (const t of [.12, .37, .63, .88]) {
      const at = d => (k === 0 ? [c.x + c.L * t, c.z - d] : k === 1 ? [c.x + c.L + d, c.z + c.W * t] : k === 2 ? [c.x + c.L * t, c.z + c.W + d] : [c.x - d, c.z + c.W * t]), near0 = at(.22), far = at(.95), n = i; i += 2;
      if (!own(n, ...near0)) { touch += w / 4; open += w / 4; } else if (taken(...near0)) touch += w / 4; else if (!own(n + 1, ...far) || taken(...far)) strip += w / 4; else open += w / 8;
    }
    return { touch, open, strip };
  };
  const frontOf = c => (front === 2 ? c.z + c.W : front === 0 ? -c.z : front === 1 ? c.x + c.L : -c.x), F = { 2: b.z + b.W, 0: -b.z, 1: b.x + b.L, 3: -b.x }[front];
  let best = null, cur = null, from = 0; if (slant) tries = Math.ceil(tries * .45);
  const t0 = Date.now(), wrong = () => best.left.length || best.wrong.length;
  for (let t = 0; t < tries || (t < tries * 14 && wrong()); t++) {
    // A slow phone still answers quickly, but gets extra time while rooms are left over or are reached through the wrong room.
    const gone = (Date.now() - t0) / ms; if (best && gone > (wrong() ? 2 : 1)) break;
    // Still a room in the wrong place after a full round: begin again from nothing, and keep the best of all rounds.
    if (best && wrong() && t - from >= tries) { cur = null; from = t; }
    // First a few fresh starts; then the best one is improved by lifting some rooms out and placing them again.
    const amiss = cur && (cur.left.length || cur.wrong.length) ? new Set([...cur.left.map(o => o.id), ...cur.wrong]) : null, share = .2 + rnd() * (amiss ? .8 : .45), lift = cur && Math.max((t - from) / tries, from ? 0 : gone) > .2 ? new Set(items.filter(() => rnd() < share).map(i => i.id)) : null; if (lift) for (const i of amiss || []) if (i !== start?.id && loose.has(i)) lift.add(i);       // rooms that must stay where they are are never lifted
     if (lift && !lift.size) continue;
    const put = lift ? cur.put.filter(p => !lift.has(p.id)) : fixed.map(f => ({ ...f })), left = [], rank = i => (i === start ? -9 : i.type === 'passage' ? 1 : i.type === 'bathroom' && !near.has(i.id) ? .6 : i.type === 'dining' ? 1.5 : near.has(i.id) && !fixed.some(f => f.id === near.get(i.id)) ? 5 : ['balcony', 'store', 'pooja'].includes(i.type) ? 4 : 2) + rnd() * 2.4 - Math.min(1, i.L * i.W / 30);
    const queue = (lift ? items.filter(i => lift.has(i.id)) : items).map(i => [rank(i) - (lift && amiss?.has(i.id) ? rnd() * 7 : 0), i]).sort((p, q) => p[0] - q[0]).map(q => q[1]); 
    for (let round = 0, todo = queue; todo.length && round < 2; round++) {
      const again = [];
      for (const it of todo) {
        let top = null; const n = put.length, H0 = n ? hull(put) : 0, hub = HUB.includes(it.type) ? .5 : 30, mine = near.get(it.id), ties = put.map(o => Math.min(tie(it, o, mine), tie(o, it, near.get(o.id)) + hub));
        let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9; for (const o of put) { x0 = Math.min(x0, o.x); z0 = Math.min(z0, o.z); x1 = Math.max(x1, o.x + o.L); z1 = Math.max(z1, o.z + o.W); }
        const spot = { x: 0, z: 0, L: 0, W: 0 };
        for (const [L, W] of Math.abs(it.L - it.W) < .05 ? [[it.L, it.W]] : [[it.L, it.W], [it.W, it.L]]) {
          const xs = new Set(gx), zs = new Set(gz); for (const x of X) { xs.add(r3(x + GAP)); xs.add(r3(x - GAP - L)); } for (const z of Z) { zs.add(r3(z + GAP)); zs.add(r3(z - GAP - W)); }
          if (it === start) for (let k = 1; k < 8; k++) (front % 2 ? zs : xs).add(r3(front % 2 ? b.z + GAP + (b.W - W - 2 * GAP) * k / 8 : b.x + GAP + (b.L - L - 2 * GAP) * k / 8));       // the main room may stand anywhere along the road
          for (const o of put) { for (const x of [o.x + o.L + GAP, o.x - GAP - L, o.x, o.x + o.L - L]) xs.add(r3(x)); for (const z of [o.z + o.W + GAP, o.z - GAP - W, o.z, o.z + o.W - W]) zs.add(r3(z)); }
          for (const x of xs) for (const z of zs) {
            // Cheapest questions first: free of other rooms, joined to a good one, then the plot line.
            spot.x = x; spot.z = z; spot.L = L; spot.W = W; let free = true, link = n ? 99 : 0; for (let i = 0; i < n; i++) if (hit(put[i], spot)) { free = false; break; } if (!free) continue;
            for (let i = 0; i < n; i++) if (ties[i] < link && contact(put[i], spot) >= MIN) link = ties[i]; if (link >= 40) continue;
            const base = link * 1.1 + (it === start ? Math.abs(F - frontOf(spot)) * 1.5 : 0) + (it.type === 'stairs' ? Math.abs(F - frontOf(spot)) * .15 : 0) + rnd() * (it === start && t % 2 ? 6 : .9); const grow = n ? ((Math.max(x1, x + L) - Math.min(x0, x) + GAP) * (Math.max(z1, z + W) - Math.min(z0, z) + GAP) - H0) * .16 : 0; if (top && base + grow - 3 >= top.cost) continue; if (!fits(spot)) continue; const c = { ...it, x, z, L, W };
            const a = around(c, put), ring = 2 * (L + W), sky = it.type === 'balcony' ? 5 : ['bedroom', 'kitchen', 'hall'].includes(it.type) ? 1.6 : it.type === 'bathroom' ? .6 : 0;
            const cost = base + grow - a.touch / ring * 3 + a.strip * .9 + (a.open < 1 ? sky : 0);
            if (!top || cost < top.cost) top = { cost, c, link };
          }
        }
        if (top) { put.push(top.c); } else again.push(it);
      }
      todo = again; if (round) left.push(...again); else if (again.length === queue.length) { left.push(...again); break; }
    }
    // The finished floor is judged again, now that every neighbour is known.
    let bad = left.reduce((q, i) => q + 60 + i.L * i.W, 0) + 0; const way = put.length ? route(put, near) : { sum: 0, bad: [] }, blocked = blockers(put, front); if (put.length) bad += way.sum * 1.5 + shape(put, blocked);
    for (const c of put) { const a = around(c, put); bad += a.strip * .8 - a.touch / (2 * (c.L + c.W)) * 2; if (a.open < 1) bad += { balcony: 12, bedroom: 4, kitchen: 3, hall: 3, study: 2, bathroom: 1 }[c.type] || 0; const m = near.get(c.id), mate = m && put.find(o => o.id === m); if (mate && contact(mate, c) < MIN) bad += 8; }
    const now = { bad, put, left, wrong: [...way.bad, ...blocked].filter(i => loose.has(i)) }; if (!cur || bad < cur.bad) cur = now; if (!best || bad < best.bad) best = now;
  }
  return best || { bad: 0, put: [], left: [] };
}

/* ---------- doors and windows ---------- */
export const pair = (a, b) => [a, b].sort().join('|');
const auto = (m, o = {}) => m && Object.assign(m, { auto: true }, o);
const hinge = (r, m) => { m.hinge = m.x + m.w / 2 < C.wallLen(r, m.wall) / 2 ? 'left' : 'right'; };
// Doors nobody has touched by hand are worked out again; the others stay. Every room gets one way in, by the shortest sensible route.
export function autoDoors(h, rooms, near = new Map()) {
  for (const r of rooms) r.marks = r.marks.filter(m => !(m.auto && C.isWay(m)));
  const front = h.plot?.front ?? 2;
  for (const f of new Set(rooms.map(r => r.floor))) {
    const here = rooms.filter(r => r.floor === f), first = (f > 0 && here.find(r => r.type === 'stairs')) || here.find(r => r.type === 'hall') || here.find(r => HUB.includes(r.type)) || here[0], seen = new Set([first.id]);
    if (f === 0) mainDoor(h, rooms, first, front);
    const shared = H.sharedWalls(here).filter(s => s.hi - s.lo >= .75 && !(h.apart || []).includes(pair(s.a.id, s.b.id))), { links } = H.views(h, here), joined = (a, b) => links.some(l => (l.a === a.id && l.b === b.id) || (l.a === b.id && l.b === a.id));
    for (;;) {
      let best = null; for (const s of shared) for (const [p, c] of [[s.a, s.b], [s.b, s.a]]) if (seen.has(p.id) && !seen.has(c.id)) { const done = joined(p, c), cost = done ? -9 : tie(c, p, near.get(c.id)) - Math.min(.3, (s.hi - s.lo) * .05); if (!best || cost < best.cost) best = { cost, done, p, c }; }
      if (!best) break; seen.add(best.c.id); if (best.done) continue;
      const { p, c } = best, open = HUB.includes(p.type) && HUB.includes(c.type), m = open ? H.joinRooms(here, p, c, 'arch') : H.joinRooms(here, c, p, 'door');
      if (m) { auto(m); if (!open) { if (['bathroom', 'balcony', 'store', 'pooja'].includes(c.type) && m.w > .75) m.w = .75; hinge(c, m); } }
    }
  }
}
function mainDoor(h, rooms, r, front) {
  const v = H.views(h, rooms).V.get(r.id); if (v.marks.some(m => C.isWay(m) && !m.link && C.isOuter(v, m.wall, m.x + m.w / 2))) return;
  const W = 1; let m = null;
  for (const [a, b] of [...v.outer[front]].sort((p, q) => q[1] - q[0] - p[1] + p[0])) if (b - a >= W + .4) for (let x = a + .3; !m && x + W <= b - .1; x += .1) if (!v.marks.some(o => o.wall === front && x < o.x + o.w + .05 && o.x < x + W + .05)) { m = C.cleanMark(r, { type: 'door', wall: front, x, w: W }); r.marks.push(m); }
  auto(m || H.outerDoor(v, r)); if (m) hinge(r, m);
}
// After a room moved: a window that was placed for the person finds its outer wall again.
export function again(h, rooms, near = wishes(h.want)) { const had = new Set(rooms.filter(r => r.marks.some(m => m.auto && m.type === 'window')).map(r => r.id)); for (const r of rooms) r.marks = r.marks.filter(m => !(m.auto && m.type === 'window')); autoDoors(h, rooms, near); autoWindows(h, rooms, had); }
export function autoWindows(h, rooms, only) {
  const { V } = H.views(h, rooms);
  for (const r of rooms) if (only.has(r.id)) {
    const v = V.get(r.id), small = r.type === 'bathroom'; if (!['bedroom', 'hall', 'kitchen', 'study', 'dining', 'bathroom'].includes(r.type) || r.marks.some(m => m.type === 'window')) continue;
    const spots = v.outer.flatMap((s, w) => s.map(([a, b]) => ({ w, a, b, own: v.marks.some(m => m.wall === w && C.isWay(m)) }))).sort((p, q) => p.own - q.own || q.b - q.a - p.b + p.a), W = small ? .5 : r.type === 'kitchen' ? 1 : 1.2;
    place: for (const { w, a, b } of spots) for (let d = 0; d <= (b - a - W) / 2 - .1; d += .1) for (const x of [(a + b - W) / 2 + d, (a + b - W) / 2 - d]) if (!v.marks.some(m => m.wall === w && x < m.x + m.w + .1 && m.x < x + W + .1)) { r.marks.push(auto(C.cleanMark(r, { type: 'window', wall: w, x, w: W, ...(small ? { h: .5, y: 1.9 } : r.type === 'kitchen' ? { h: 1, y: 1.1 } : {}) }))); break place; }
  }
}

/* ---------- the whole house from the list ---------- */
export const needs = want => want.reduce((t, w) => t + (w.L + GAP) * (w.W + GAP), 0);
export function roomBudget(h) { const plot = area(h.plot.pts); return [...Array(h.floors).keys()].map(f => ({ floor: f, plot, need: needs(h.want.filter(w => w.floor === f)) })); }
// Upper floors need the stairs right above the lower ones.
export function withStairs(h) {
  if (h.floors < 2) return h.want; const out = [...h.want], base = out.find(w => w.type === 'stairs') || { L: H.SIZE.stairs[0], W: H.SIZE.stairs[1] };
  for (let f = 0; f < h.floors; f++) if (!out.some(w => w.type === 'stairs' && w.floor === f)) out.push({ id: C.newId(), type: 'stairs', name: '', L: base.L, W: base.W, floor: f, near: '' });
  return out;
}
// Returns { rooms, left, scale }. scale < 1 means every room had to shrink by that much to fit.
export function build(h, old = new Map(), { shrink = false, tries = 160, hold = new Set(), ms } = {}) {
  h.want = withStairs(h); const near = wishes(h.want), pts = h.plot.pts; let out = null;
  for (const scale of shrink ? [1, .95, .9, .85, .8, .75, .7] : [1]) {
    const put = [], left = []; let steps = null;
    const held = h.want.filter(w => hold.has(w.id) && old.has(w.id)).map(w => { const r = old.get(w.id); return { ...w, x: r.x, z: r.z, L: r.L, W: r.W }; });
    for (let f = 0; f < h.floors; f++) {
      const items = h.want.filter(w => w.floor === f).map(w => ({ ...w, L: r3(Math.max(.9, w.L * scale)), W: r3(Math.max(.9, w.W * scale)) })), st = items.find(i => i.type === 'stairs'), stay = held.filter(p => p.floor === f), fixed = [...stay, ...(f && steps && st && !stay.some(p => p.id === st.id) ? [{ ...st, x: steps.x, z: steps.z, L: steps.L, W: steps.W }] : [])], put1 = new Set(fixed.map(p => p.id));
      const a = arrange(pts, items.filter(i => !put1.has(i.id)), { front: h.plot.front, seed: h.seed, tries, fixed, near, ms }); put.push(...a.put); left.push(...a.left); steps ??= a.put.find(p => p.type === 'stairs');
    }
    out = { put, left, scale }; if (!left.length) break;
  }
  const b = box(pts), fresh = new Set(), stayed = new Set(), make = (p, x, z) => { let r = old.get(p.id); if (r && r.type === p.type) { r = structuredClone(r); const stay = hold.has(p.id); r.marks = r.marks.filter(m => !m.auto && (stay || !C.isWay(m))); if (!stay && Math.abs(p.L - p.W) > .05 && Math.abs(r.L - r.W) > .05 && p.L > p.W !== r.L > r.W) H.rotate(r); Object.assign(r, { x, z, floor: p.floor, name: p.name }); H.reshape(r, { L: p.L, W: p.W }); if (r.marks.some(m => m.type === 'window')) stayed.add(r.id); } else r = C.newRoom({ id: p.id, type: p.type, name: p.name, x, z, L: p.L, W: p.W, floor: p.floor, ac: 0, geyser: false, lit: { n: 'auto', kind: 'light' } }); fresh.add(r.id); return r; };
  let z = b.z; const rooms = [...out.put.map(p => make(p, p.x, p.z)), ...out.left.map(p => { const r = make(p, r3(b.x + b.L + 1), z); z = r3(z + p.W + .6); return r; })], ids = h.want.map(w => w.id); rooms.sort((p, q) => ids.indexOf(p.id) - ids.indexOf(q.id));
  h.order = rooms.map(r => r.id); autoDoors(h, rooms, near); autoWindows(h, rooms, fresh); return { rooms, left: out.left, scale: out.scale };
}
