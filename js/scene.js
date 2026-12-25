import { tr } from './lang.js';
// The 3D view: one room, or every room of a floor. Walls nearest to you drop away, so you look in like a cut section.
import * as T from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { NORMAL, toWorld, wallLen, mergeSegs, mainEntry, measureFrom, ftIn, isHole, isWay, isItem, foot, MARKS, MOVES } from './core.js';
import { M, FURNITURE, FITTINGS, fan, box, conduit, stairs, meter, tube } from './models.js';
const FINGER = new T.SphereGeometry(.17, 10, 8), CLEAR = new T.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false });
const ROT = [0, -Math.PI / 2, Math.PI, Math.PI / 2], TAU = new T.Vector3(), LENS = 42, INSIDE = 64, EYE = 1.5, UPWALL = ['tv', 'window', 'damp', 'curtain', 'frame', 'clock', 'wallcab', 'towel'], RISE = 1.5;
export class View3D {
  // doors.info(room, mark): where a door leads. doors.enter(room): the person has walked into that room.
  constructor(onPick, doors = null) {
    this.doors = doors; this.ajar = new Map(); this.ray = new T.Raycaster();
    this.el = document.createElement('div'); this.el.className = 'three';
    this.gl = new T.WebGLRenderer({ antialias: true, alpha: true }); this.gl.setPixelRatio(Math.min(2, devicePixelRatio));
    this.gl.toneMapping = T.ACESFilmicToneMapping; this.gl.toneMappingExposure = .95; this.gl.shadowMap.enabled = true; this.gl.shadowMap.type = T.PCFSoftShadowMap; this.gl.shadowMap.autoUpdate = false;
    this.gl.domElement.setAttribute('aria-hidden', 'true');
    this.tags = document.createElement('div'); this.tags.className = 'tags'; this.el.append(this.gl.domElement, this.tags);
    this.scene = new T.Scene(); this.cam = new T.PerspectiveCamera(42, 1, .04, 200);
    const pm = new T.PMREMGenerator(this.gl); this.scene.environment = pm.fromScene(new RoomEnvironment(this.gl), .04).texture; pm.dispose();
    this.sun = new T.DirectionalLight(0xfff1de, 2.2); this.sun.castShadow = true; this.sun.shadow.mapSize.set(2048, 2048); this.sun.shadow.normalBias = .02; this.sun.shadow.radius = 5; this.scene.add(this.sun, this.sun.target, new T.HemisphereLight(0xffffff, 0xd9d0c2, .9));
    this.ctl = new OrbitControls(this.cam, this.gl.domElement); this.ctl.addEventListener('change', () => this.draw());
    this.ctl.addEventListener('start', () => cancelAnimationFrame(this.fly)); this.ctl.minDistance = .25; this.ctl.maxDistance = 70; this.ctl.rotateSpeed = .7;
    // The eye never goes below the floor, where only the dark underside would be seen.
    Object.defineProperty(this.ctl, 'maxPolarAngle', { get: () => Math.acos(Math.max(-1, Math.min(1, (.12 - this.ctl.target.y) / Math.max(.01, this.cam.position.distanceTo(this.ctl.target))))) });
    // A label is tapped to open it, but a drag that starts on a label turns the view like anywhere else: the canvas takes the finger over.
    const cv = this.gl.domElement, pick = b => { const t = performance.now(); if (t - (this.picked || -1e3) > 400) { this.picked = t; if (b.dataset.door) this.ask(b.q, b.q.room.marks.find(m => m.id === b.dataset.door)); else onPick(b.dataset.id, b.dataset.room); } }; let tap = null, spot = null;
    this.tags.addEventListener('click', e => { const b = e.target.closest('button'); if (b) pick(b); });
    this.tags.addEventListener('pointerdown', e => { const b = e.target.closest('button'); if (!b || e.button) return; tap = { b, x: e.clientX, y: e.clientY, id: e.pointerId }; cv.dispatchEvent(new PointerEvent('pointerdown', e)); });
    cv.addEventListener('pointermove', e => { if (tap && e.pointerId === tap.id && Math.hypot(e.clientX - tap.x, e.clientY - tap.y) > 8) tap = null; });
    cv.addEventListener('pointerup', e => { const t = tap; tap = null; if (t && e.pointerId === t.id) pick(t.b); }); cv.addEventListener('pointercancel', () => { tap = null; });
    // A short tap on a door, without turning the view, asks what to do with it.
    cv.addEventListener('pointerdown', e => { spot = spot || (tap && tap.id === e.pointerId) || e.button ? null : { x: e.clientX, y: e.clientY, id: e.pointerId, t: performance.now() }; });
    cv.addEventListener('pointerup', e => { const s = spot; spot = null; if (s && s.id === e.pointerId && performance.now() - s.t < 600 && Math.hypot(e.clientX - s.x, e.clientY - s.y) < 9) this.tapAt(e.clientX, e.clientY); }); cv.addEventListener('pointercancel', () => { spot = null; });
    this.card = document.createElement('div'); this.card.className = 'doorcard'; this.card.hidden = true; this.card.setAttribute('role', 'group'); this.el.append(this.card); this.card.addEventListener('keydown', e => { if (e.key === 'Escape') this.hush(); });
    // An item is dragged straight from where it is touched; anywhere else the finger turns the view.
    this.el.addEventListener('pointerdown', e => { if (e.target === cv && !e.button) this.grab(e); }, true); cv.addEventListener('pointermove', e => this.haul(e)); for (const t of ['pointerup', 'pointercancel']) cv.addEventListener(t, e => this.drop(e, t === 'pointercancel'));
    this.root = new T.Group(); this.scene.add(this.root); this.tex = new Map();
    new ResizeObserver(() => this.size()).observe(this.el);
  }
  size() {
    const w = this.el.clientWidth, h = this.el.clientHeight; if (!w || !h || (w === this.w && h === this.h)) return;
    const first = !this.w; this.w = w; this.h = h; this.gl.setSize(w, h, false); this.cam.aspect = w / h; this.cam.updateProjectionMatrix();
    if ((first || this.wide) && this.rooms) this.overview(true); else this.draw();
  }
  photo(url) {
    if (!this.tex.has(url)) { const t = new T.TextureLoader().load(url, () => this.draw()); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; this.tex.set(url, new T.MeshBasicMaterial({ map: t, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 })); }
    return this.tex.get(url);
  }
  // plans: planned rooms { view, points, runs, transit, guests, entry }. house: draw them all at their place on the plan.
  set(plans, o = {}) {
    const { house = false, wires = true, sel = null, done = {}, measure = true, hot = null, stack = false, flow = null, water = null, service = null, risers = [], mover = null, item = null } = o, key = JSON.stringify([house, stack, plans.map(q => [q.view.id, q.view.L, q.view.W, q.view.H, house && [q.view.x, q.view.z]])]), fresh = this.key !== key || (stack && !!water !== !!this.water);
    const cut = !!this.walking; this.walking = null; this.ctl.enabled = true; this.el.classList.remove('walk'); this.hush(); if (cut) cancelAnimationFrame(this.fly); if (fresh) this.ajar.clear(); this.show = { wires }; this.stack = stack; this.water = water; this.mover = mover; this.held = null; cancelAnimationFrame(this.pulse);
    this.root.traverse(m => m.geometry?.dispose()); this.root.clear();
    this.rooms = plans.map(q => ({ ...q, room: q.view, X: house ? q.view.x : 0, Z: house ? q.view.z : 0, Y: stack ? q.view.floor * (q.view.H + RISE) : 0 })); Object.assign(this, { key, house });
    const live = new Set(this.rooms.flatMap(q => q.room.walls.map(w => w.flat))); for (const [k, m] of this.tex) if (!live.has(k)) { m.map.dispose(); m.dispose(); this.tex.delete(k); }
    if (!this.rooms.length) { this.tags.replaceChildren(); return this.draw(); }
    const b = this.box = { x0: Math.min(...this.rooms.map(q => q.X)), z0: Math.min(...this.rooms.map(q => q.Z)), x1: Math.max(...this.rooms.map(q => q.X + q.room.L)), z1: Math.max(...this.rooms.map(q => q.Z + q.room.W)), H: Math.max(...this.rooms.map(q => q.Y + q.room.H)) + (stack && water?.size ? 2 : 0) };
    const cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2, R = Math.hypot(b.x1 - b.x0, b.z1 - b.z0, b.H), k = house ? R * .5 : 0;
    this.sun.position.set(cx + 2.6 + k * .5, b.H + 3.4 + k, cz + 2 + k * .4); this.sun.target.position.set(cx, 0, cz); Object.assign(this.sun.shadow.camera, { left: -R * .7, right: R * .7, top: R * .7, bottom: -R * .7, near: 1, far: R * 2.2 + 9 }); this.sun.shadow.camera.updateProjectionMatrix();
    const tags = []; for (const q of this.rooms) tags.push(...this.build(q, { house, wires, sel, done, measure, hot }));
    if (service && wires) tags.push(...this.mains(service, risers)); if (flow) this.stream(flow); if (stack && water) this.tank(water);
    this.tags.replaceChildren(...tags); this.gl.shadowMap.needsUpdate = true;
    const came = this.came; this.came = null;
    if (came && !house && came.room === plans[0].view.id) {      // walked in through a door: stay there and look into the room
      const { L, W } = plans[0].view, to = new T.Vector3(L / 2 - came.pos.x, 0, W / 2 - came.pos.z); if (to.length() < .3) to.copy(came.dir); to.normalize().multiplyScalar(.6).add(came.pos); to.y = EYE - .12;
      this.cam.position.copy(came.pos); this.ctl.target.copy(came.target); this.cam.fov = INSIDE; this.wide = false; this.ctl.update(); this.move(came.pos.clone(), to, false, INSIDE);
    } else if (fresh || cut) this.overview(true); else this.draw();
    if (mover && item) this.itemCard(item);
  }
  build(q, { house, wires, sel, done, measure, hot }) {
    const { room } = q, { L, W, H } = room, wet = room.type === 'bathroom' || room.type === 'balcony', G = q.g = new T.Group(), T0 = q.thick = house ? .075 : .13; G.position.set(q.X, q.Y ||= 0, q.Z); this.root.add(G);
    const plane = (mat, y, up) => { const g = new T.PlaneGeometry(L, W), uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * L / .6, uv.getY(i) * W / .6); const m = new T.Mesh(g, mat); m.rotation.x = up ? -Math.PI / 2 : Math.PI / 2; m.position.set(L / 2, y, W / 2); m.receiveShadow = true; G.add(m); };
    plane(wet ? M.wet : M.floor, 0, true); if (!house && room.type !== 'balcony') plane(M.ceiling, H, false);
    const slab = box(G, L + T0 * 2, .1, W + T0 * 2, M.slab, L / 2, -.056, W / 2); slab.castShadow = false;
    q.walls = [0, 1, 2, 3].map(w => this.wall(q, w)); q.leaves = []; q.spots = new Map();
    const on = (w, u, v, parent = q.walls[w]) => { const g = new T.Group(); g.position.set(...toWorld(room, w, u, v)); g.rotation.y = ROT[w]; parent.add(g); return g; };
    for (const m of room.marks) {
      const free = m.off || 0, stretch = m.d && MARKS[m.type].depth ? m.d / MARKS[m.type].depth : 1;
      if (room.walls[m.wall].flat && (isHole(m) || m.type === 'tv' || m.type === 'damp' || m.type.startsWith('old'))) continue;      // already real in the photo
      const spot = on(m.wall, m.x, m.y, (m.h > 1.2 && !free) || UPWALL.includes(m.type) || m.type.startsWith('old') ? q.walls[m.wall] : G); if (free) spot.position.set(...toWorld(room, m.wall, m.x, m.y, free)); spot.scale.z = stretch; if (isItem(m) && !m.link) { spot.userData.item = m.id; q.spots.set(m.id, spot); }
      FURNITURE[m.type](spot, m, room, m.wall % 2 ? L : W); if (m.type === 'door') { q.leaves.push({ m, spot }); const a = !house && this.ajar.get(m.id); if (a) spot.userData.leaf.rotation.y = spot.userData.swing * a; }
    }
    for (const m of room.marks) if (isWay(m)) { const h = box(on(m.wall, m.x, m.y), m.w, m.h, .3, M.none, m.w / 2, m.h / 2, -.03); h.castShadow = h.receiveShadow = false; h.userData.way = { q, m }; }
    if (q.up) stairs(G, room);
    const thick = q.thick, hold = (g, p) => { if (this.mover && MOVES.includes(p.key) && q.points.includes(p)) { g.userData.fit = p.id; q.spots.set(p.id, g); if (!['ac', 'geyser', 'fan'].includes(p.key)) { const s = new T.Mesh(FINGER, CLEAR); if (p.surface === 'ceiling') s.position.y = -.08; g.add(s); } } };      // small things get a bigger, unseen body for a finger
    for (const p of [...q.points, ...(q.guests || [])]) {
      if (!p.placed || p.host) continue;
      if (p.surface === 'ceiling') { const g = new T.Group(); g.position.set(p.x, H, p.z); G.add(g); (FITTINGS[p.key] || fan)(g, p, room); hold(g, p); } else { const g = on(p.wall, p.u, p.v); FITTINGS[p.key](g, p, room, thick); hold(g, p); }
    }
    if (wires) this.pipes(q, on, { house, sel, hot }); if (this.water?.has(room.id)) this.plumb(q, on, this.water.get(room.id));
    const tag = (cls, text, pos, wall, data = {}, aria = text) => { const e = document.createElement(data.id || data.room || data.door ? 'button' : 'b'); if (e.type) e.type = 'button'; Object.assign(e.dataset, data); e.className = cls; if (e.tagName === 'BUTTON') { e.innerHTML = '<i></i><span></span>'; e.lastChild.textContent = text; e.setAttribute('aria-label', aria); } else e.textContent = text; e.pos = new T.Vector3(...pos).add(TAU.set(q.X, q.Y, q.Z)); e.wall = wall; e.q = q; return e; };
    if (house) return [tag('room' + (sel === room.id ? ' sel' : ''), room.title, [L / 2, H * .92, W / 2], -1, { room: room.id }), ...q.points.filter(p => p.placed && !p.host && (p.key === 'db' || (hot && p.circuit === hot && p.id !== 'board'))).map(p => tag(p.key === 'db' ? '' : 'sel', p.label, p.surface === 'ceiling' ? [p.x, H - .32, p.z] : toWorld(room, p.wall, p.u, p.v, .05), -1, { id: p.id, room: room.id }))];
    const p = q.points.find(x => x.id === sel && x.placed && x.surface === 'wall'), notes = [];
    if (p && measure && !p.host) {
      const e = measureFrom(room, p), g = on(p.wall, 0, 0), line = (a, b, x, y) => { const m = box(g, a, b, .003, M.led, x, y, .03); m.castShadow = false; }, t = .007, ref = Math.min(H - .05, p.v + (p.key === 'db' ? .32 : .2));
      line(t, p.v, p.u, p.v / 2); line(.09, t, p.u, .004); line(Math.abs(p.u - e), t, (p.u + e) / 2, ref); line(t, .09, e, ref); line(t, .09, p.u, ref);
      notes.push([p.wall, p.u, p.v - Math.min(p.v / 2, .42), ftIn(p.v)], [p.wall, (p.u + e) / 2, ref, ftIn(Math.abs(p.u - e))]);
    }
    return [...q.points.filter(x => x.placed && !(this.mover && MOVES.includes(x.key))).map(x => tag((done[x.id] ? 'ok ' : '') + (x.id === sel ? 'sel' : ''), x.label + (x.host ? tr(" (outside)", " (बाहर)") : ''), x.surface === 'ceiling' ? [x.x, H - .32, x.z] : toWorld(room, x.wall, x.u, x.v, .05), x.surface === 'ceiling' ? -1 : x.wall, { id: x.id }, x.label + (done[x.id] ? tr(", done", ", पूरा") : ''))),
      ...room.marks.filter(isWay).map(m => { const i = this.doors?.info(room.id, m.id), t = i && (i.to ? i.title : tr("Outside", "बाहर")); return i && tag('door', t, toWorld(room, m.wall, m.x + m.w / 2, 1.62, .05), m.wall, { door: m.id }, m.type === 'arch' ? tr("Passage: {0}", "रास्ता: {0}", t) : tr("Door: {0}", "दरवाज़ा: {0}", t)); }).filter(Boolean),
      ...notes.map(([w, u, v, t]) => tag('', t, toWorld(room, w, u, v, .04), w))];
  }
  pipes(q, on, { house, sel, hot }) {
    const { room } = q, { L, W, H } = room, face = [0, 1, 2, 3].map(w => on(w, 0, 0)), over = [0, 1, 2, 3].map(w => on(w, 0, 0, q.g)), HOT = house ? M.hotTop : M.hot, main = q.entry || mainEntry(room) || { wall: -1 }, eq = (a, b) => Math.abs(a - b) < .002;
    const lay = (list, mat, k = 0, p = null, ch = true) => list.forEach(s => {
      // Separate lines sit side by side, but each still ends exactly at its own point.
      const X = u => (k && s.wall === main.wall && eq(u, main.u) && !(p && p.wall === s.wall && eq(u, p.u)) ? u + k : u), Y = v => (k && !(p && eq(v, p.v)) ? v - k : v);
      conduit((mat === M.hotTop ? over : face)[s.wall], { u0: X(s.u0), u1: X(s.u1), v0: Math.min(H - .02, Y(s.v0)), v1: Math.min(H - .02, Y(s.v1)) }, mat, mat === M.hotTop ? .03 : .0125, ch && mat !== M.hotTop);
    });
    const top = (g, mat, r) => { if (!g.ceil) return; const [[x0, z0], [x1, z1]] = g.ceil, len = Math.hypot(x1 - x0, z1 - z0); if (len < .01) return; const m = new T.Mesh(new T.CylinderGeometry(r, r, len, 12), mat); m.position.set((x0 + x1) / 2, H - r, (z0 + z1) / 2); if (Math.abs(x1 - x0) > Math.abs(z1 - z0)) m.rotation.z = Math.PI / 2; else m.rotation.x = Math.PI / 2; q.g.add(m); };
    const at = id => q.points.find(x => x.id === id), lit = g => (house ? hot && at(g.id)?.circuit === hot : g.id === sel), pass = q.transit || [], own = new Set(q.points.map(p => p.circuit).filter(Boolean)), litT = t => (house ? hot && t.circuits.includes(hot) : sel === 'board' && at('board')?.host && t.circuits.includes(at('board').circuit));
    for (const t of pass) if (t.from === 'supply') lay(mergeSegs(t.wallSegs), M.supply, -.05);
    for (const t of pass) if (t.from !== 'supply' && !litT(t)) lay(mergeSegs(t.wallSegs), house || t.circuits.some(c => own.has(c)) ? M.pipeMain : M.pipeThru);
    for (const t of pass) if (t.from !== 'supply' && litT(t)) lay(mergeSegs(t.wallSegs), HOT, 0, null, false);
    if (!house) lay(mergeSegs(q.runs.filter(g => g.from === 'board').flatMap(g => g.wallSegs)), M.pipe);
    let k = 0; for (const g of q.runs) {
      if (g.from === 'main') { k += house ? .03 : .045; if (!lit(g)) lay(mergeSegs(g.wallSegs), M.pipeMain, k, at(g.id)); } else if (!house) top(g, M.pipe, .0125);
      if (lit(g)) { lay(mergeSegs(g.wallSegs), HOT, g.from === 'main' ? k : 0, at(g.id), g.from === 'main'); top(g, HOT, house ? .03 : .014); }
    }
    if (house && q.via?.length > 1 && q.entry) { const m = new T.Mesh(new T.CylinderGeometry(.0125, .0125, .17, 10), hot && own.has(hot) ? HOT : M.pipeMain); m.rotation.x = Math.PI / 2; m.position.z = -.075; on(q.entry.wall, q.entry.u, q.entry.v).add(m); }
  }
  // Meter outside, its pipe up and through the wall, the earth wire to the ground; and the cable between floors.
  mains(s, risers) {
    const q = this.rooms.find(o => o.room.id === s.meter.room), tags = [];
    if (q) {
      const { wall, u, v, y } = s.meter, g = new T.Group(), P = (h, z) => new T.Vector3(0, h, z), t = q.thick; g.position.set(...toWorld(q.room, wall, u, 0, -t)); g.rotation.y = ROT[wall] + Math.PI; q.g.add(g); const m = new T.Group(); m.position.y = v; g.add(m); meter(m);
      tube(g, P(v + .2, .03), P(y + .05, .03), .018, M.supply); tube(g, P(y + .05, .04), P(y + .05, -t), .018, M.supply); tube(g, P(v - .2, .02), P(.02, .02), .008, M.earth); const pit = new T.Mesh(new T.CylinderGeometry(.13, .13, .03, 20), M.earth); pit.position.set(0, .015, .16); g.add(pit); tube(g, P(.02, .02), P(.02, .16), .008, M.earth);
      const b = document.createElement('button'); b.type = 'button'; b.innerHTML = '<i></i><span></span>'; b.lastChild.textContent = tr("Electricity meter", "बिजली का मीटर"); b.setAttribute('aria-label', b.lastChild.textContent); b.className = 'main1'; b.dataset.id = 'meter'; b.dataset.room = q.room.id; b.wall = -1; b.q = q; b.pos = new T.Vector3(...toWorld(q.room, wall, u, v, -t - .15)).add(TAU.set(q.X, q.Y, q.Z)); tags.push(b);
    }
    for (const r of risers) { const a = this.rooms.find(o => o.room.id === r.a), b = this.rooms.find(o => o.room.id === r.b); if (!this.stack || !a || !b) continue; const at = (o, p) => new T.Vector3(...toWorld(o.room, p.wall, p.u, p.v)).add(TAU.set(o.X, o.Y, o.Z)); tube(this.root, at(a, r.from), at(b, r.to), .035, M.supply); }
    return tags;
  }
  plumb(q, on, w) {
    const run = (list, mat, r) => { for (const l of list) for (const s of mergeSegs(l.segs)) conduit(on(s.wall, 0, 0), s, mat, r, false); };
    run(w.cold, M.cold, .016); run(w.hot, M.warm, .014);
    if (w.entry) { const e = w.entry; tube(on(e.wall, e.u, 0), new T.Vector3(0, e.v, -.002), new T.Vector3(0, q.room.H + .25, -.002), .02, M.cold); }
    for (const l of w.waste) for (let i = 1; i < l.pts.length; i++) tube(q.g, new T.Vector3(l.pts[i - 1][0], .02, l.pts[i - 1][1]), new T.Vector3(l.pts[i][0], .02, l.pts[i][1]), l.mm / 2000, l.mm === 110 ? M.soilPipe : M.waste);
  }
  // The water tank on the roof, and its pipe down to every wet room.
  tank(water) {
    const at = this.rooms.filter(q => water.get(q.room.id)?.entry).map(q => { const e = water.get(q.room.id).entry; return new T.Vector3(...toWorld(q.room, e.wall, e.u, e.v)).add(TAU.set(q.X, q.Y, q.Z)); }); if (!at.length) return;
    const y = Math.max(...this.rooms.map(q => q.Y + q.room.H)) + .35, top = Math.max(...this.rooms.map(q => q.Y)), own = this.rooms.filter(q => q.Y === top), home = own.find(q => water.has(q.room.id)) || own[0], c = new T.Vector3(home.X + home.room.L / 2, y, home.Z + home.room.W / 2), g = new T.Group(); this.root.add(g);
    const body = new T.Mesh(new T.CylinderGeometry(.55, .58, 1.05, 32), M.dark); body.position.set(c.x, y + .95, c.z); const lid = new T.Mesh(new T.CylinderGeometry(.24, .5, .16, 32), M.dark); lid.position.set(c.x, y + 1.55, c.z); body.castShadow = lid.castShadow = true; g.add(body, lid);
    for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) tube(g, new T.Vector3(c.x + a * .36, y - .3, c.z + b * .36), new T.Vector3(c.x + a * .36, y + .43, c.z + b * .36), .03, M.steel); tube(g, new T.Vector3(c.x, y + .45, c.z), c, .035, M.cold);
    for (const p of at) { const a = new T.Vector3(p.x, y, c.z), b = new T.Vector3(p.x, y, p.z); tube(g, c, a, .03, M.cold); tube(g, a, b, .03, M.cold); tube(g, b, p, .03, M.cold); }
  }
  // Light running along a line, always away from the meter or the main box.
  stream(lines) {
    const seen = new Set(), runs = [], g = new T.Group(), GAP = .55; this.root.add(g);
    for (const l of lines) for (const p of l.pieces) {
      const q = this.rooms.find(o => o.room.id === p.room), k = JSON.stringify([p.room, p.pts]); if (!q || seen.has(k)) continue; seen.add(k);
      const pts = p.pts.map(a => new T.Vector3(...a).add(TAU.set(q.X, q.Y, q.Z))), at = [0]; for (let i = 1; i < pts.length; i++) { at.push(at[i - 1] + pts[i].distanceTo(pts[i - 1])); tube(g, pts[i - 1], pts[i], this.house ? .028 : .005, M.hotTop); }
      if (at.at(-1) > .02) runs.push({ pts, at, d: p.d });
    }
    const n = runs.reduce((t, r) => t + Math.ceil(r.at.at(-1) / GAP) + 1, 0); if (!n) return; const dots = new T.InstancedMesh(new T.SphereGeometry(this.house ? .06 : .017, 10, 8), M.spark, n), mx = new T.Matrix4(), v = new T.Vector3(); dots.frustumCulled = false; dots.renderOrder = 9; dots.raycast = () => {}; g.add(dots); g.traverse(o => { o.castShadow = false; });
    const set = s => { let i = 0; for (const r of runs) { const len = r.at.at(-1); for (let d = (((s - r.d) % GAP) + GAP) % GAP; d <= len; d += GAP) { let j = 1; while (j < r.at.length - 1 && r.at[j] < d) j++; const a = r.at[j - 1], b = r.at[j]; v.lerpVectors(r.pts[j - 1], r.pts[j], b > a ? (d - a) / (b - a) : 0); dots.setMatrixAt(i++, mx.makeTranslation(v.x, v.y, v.z)); } } dots.count = i; dots.instanceMatrix.needsUpdate = true; };
    set(0); if (matchMedia('(prefers-reduced-motion:reduce)').matches) return; let last = 0; const tick = t => { if (!g.parent || !this.el.isConnected) return; if (t - last > 30) { last = t; set(t / 1000 * .9); this.gl.render(this.scene, this.cam); } this.pulse = requestAnimationFrame(tick); }; this.pulse = requestAnimationFrame(tick);
  }
  /* ---------- moving items ---------- */
  hitAt(x, y) { const r = this.gl.domElement.getBoundingClientRect(), real = o => { for (; o; o = o.parent) if (!o.visible) return false; return true; }; this.ray.setFromCamera(new T.Vector2((x - r.left) / r.width * 2 - 1, 1 - (y - r.top) / r.height * 2), this.cam); return this.ray.intersectObject(this.root, true).find(h => real(h.object) && h.object.material.visible !== false); }
  grab(e) {
    if (this.held) { this.drop(e, true); return; } if (!this.mover || this.walking || this.house) return; const h = this.hitAt(e.clientX, e.clientY); let o = h?.object; while (o && !o.userData.item && !o.userData.fit) o = o.parent; if (!o) return;
    const id = o.userData.item || o.userData.fit, q = this.rooms[0], f = o.userData.fit ? { x: o.position.x, z: o.position.z, L: 0, W: 0 } : foot(q.room, q.room.marks.find(k => k.id === id)); this.ctl.enabled = false; this.gl.domElement.setPointerCapture(e.pointerId);
    this.held = { id, q, spot: o, pid: e.pointerId, x: e.clientX, y: e.clientY, plane: new T.Plane(new T.Vector3(0, 1, 0), -h.point.y), dx: f.x + f.L / 2 - h.point.x, dz: f.z + f.W / 2 - h.point.z };
  }
  haul(e) {
    const h = this.held; if (!h || h.pid !== e.pointerId || (!h.live && Math.hypot(e.clientX - h.x, e.clientY - h.y) < 7)) return; const r = this.gl.domElement.getBoundingClientRect(), p = new T.Vector3();
    this.ray.setFromCamera(new T.Vector2((e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2), this.cam); if (!this.ray.ray.intersectPlane(h.plane, p)) return;
    if (!h.live) { h.live = true; this.hush(); h.box = new T.BoxHelper(h.spot, 0x2fbf5b); h.box.material.depthTest = false; this.root.add(h.box); } const { room, walls, g } = h.q, { m, p: at, bad } = this.mover.move(h.id, Math.min(room.L, Math.max(0, p.x + h.dx)), Math.min(room.W, Math.max(0, p.z + h.dz)));
    if (at?.surface === 'ceiling') h.spot.position.set(at.x, room.H, at.z); else if (at) { walls[at.wall].add(h.spot); h.spot.position.set(...toWorld(room, at.wall, at.u, at.v)); h.spot.rotation.y = ROT[at.wall]; } else ((m.h > 1.2 && !m.off) || UPWALL.includes(m.type) ? walls[m.wall] : g).add(h.spot); if (m) { h.spot.position.set(...toWorld(room, m.wall, m.x, m.y, m.off || 0)); h.spot.rotation.y = ROT[m.wall]; } h.box.update(); h.box.material.color.set(bad ? 0xe5372a : 0x2fbf5b); this.gl.shadowMap.needsUpdate = true; this.draw();
  }
  drop(e, lost) { const h = this.held; if (!h || (h.pid !== e.pointerId && !lost)) return; this.held = null; this.ctl.enabled = true; this.tapped = performance.now(); if (h.live) this.mover.end(h.id); else if (!lost) this.mover.tap(h.id); }
  itemCard(id) {
    const q = this.rooms[0], m = q.room.marks.find(o => o.id === id), s = q.spots.get(id); if (!s) return; const b = new T.BoxHelper(s, 0xe06a1c); b.material.depthTest = false; b.raycast = () => {}; this.root.add(b); const f = m ? foot(q.room, m) : { x: s.position.x, z: s.position.z, L: 0, W: 0 }, row = document.createElement('div'), name = document.createElement('b'), no = document.createElement('button');
    name.textContent = m ? MARKS[m.type].label : q.points.find(p => p.id === id).label; for (const [t, k] of [...(m ? [[tr("Rotate", "घुमाएँ"), 'mkturn']] : []), [tr("Remove", "हटाएँ"), 'mkoff']]) { const n = document.createElement('button'); n.type = 'button'; n.textContent = t; n.addEventListener('click', () => this.mover.act(k)); row.append(n); }
    no.type = 'button'; no.className = 'x'; no.textContent = '×'; no.setAttribute('aria-label', tr("Close", "बंद करें")); no.addEventListener('click', () => this.mover.tap(null)); this.card.replaceChildren(name, no, row); this.card.pos = new T.Vector3(f.x + f.L / 2, !m && q.points.find(p => p.id === id).surface === 'ceiling' ? q.room.H - .7 : 0, f.z + f.W / 2); this.card.low = true; this.card.hidden = false; this.draw();
  }
  wall(q, w) {
    const { room, thick } = q, len = wallLen(room, w), H = room.H, g = new T.Group(), flat = room.walls[w].flat, wet = room.type === 'bathroom'; q.g.add(g);
    const f = new T.Group(); f.position.set(...toWorld(room, w, 0, 0)); f.rotation.y = ROT[w]; g.add(f);
    const s = new T.Shape(); s.moveTo(0, 0); s.lineTo(len, 0); s.lineTo(len, H); s.lineTo(0, H); s.closePath();
    const holes = flat ? [] : room.marks.filter(m => m.wall === w && isHole(m)), hits = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h, open = holes.some((a, i) => holes.slice(i + 1).some(b => hits(a, b))) ? [] : [...holes];
    for (const v of flat ? [] : (room.voids || []).filter(v => v.wall === w)) if (!open.some(o => hits(o, v))) { open.push({ ...v, type: 'void' }); const r = new T.Mesh(new T.CylinderGeometry(.022, .022, v.w, 14), M.steel); r.rotation.z = Math.PI / 2; r.position.set(v.x + v.w / 2, v.y + .05, -thick / 2); f.add(r); }
    for (const m of open) { const h = new T.Path(), a = Math.max(.002, m.x), b = Math.min(len - .002, m.x + m.w), c = Math.max(.002, m.y), d = Math.min(H - .002, m.y + m.h); h.moveTo(a, c); h.lineTo(a, d); h.lineTo(b, d); h.lineTo(b, c); h.closePath(); s.holes.push(h); }
    const body = new T.Mesh(new T.ExtrudeGeometry(s, { depth: thick, bevelEnabled: false }), [wet ? M.wet : M.wall, M.wall]), uv = body.geometry.attributes.uv; if (wet) for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / .45, uv.getY(i) / .45);
    body.position.z = -thick; body.castShadow = !this.house; body.receiveShadow = true; f.add(body);
    box(f, len + thick * 2, .012, thick, M.cut, len / 2, H + .006, -thick / 2).castShadow = !this.house;
    if (flat) { const p = new T.Mesh(new T.PlaneGeometry(len, H), this.photo(flat)); p.position.set(len / 2, H / 2, .001); f.add(p); }
    else if (!wet) { let x = 0; for (const d of [...open.filter(isWay).sort((a, b) => a.x - b.x), { x: len, w: 0 }]) { if (d.x - x > .02) box(f, d.x - x, .09, .012, M.skirt, (x + d.x) / 2, .045, .006); x = d.x + d.w; } }
    return g;
  }
  overview(jump) {
    if (!this.rooms?.length) return; const b = this.box, L = b.x1 - b.x0, W = b.z1 - b.z0, H = b.H, c = new T.Vector3((b.x0 + b.x1) / 2, H * (this.house ? .25 : .42), (b.z0 + b.z1) / 2), r = Math.hypot(L, W, H) / 2, v = LENS * Math.PI / 360, f = Math.min(v, Math.atan(Math.tan(v) * this.cam.aspect));
    let best = { sx: 1, sz: 1 };                       // one room: look from the corner that shows the most points
    if (this.house) { this.move(c.clone().add(new T.Vector3(.38, this.stack ? .5 : 1.05, .8).normalize().multiplyScalar(r / Math.sin(f) * .92)), c, jump); this.wide = true; return; }
    const pts = this.rooms[0].points; best = null;
    for (const [sx, sz] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) { const vis = [sz > 0 ? 0 : 2, sx > 0 ? 3 : 1], n = pts.filter(p => vis.includes(p.wall)).length + (vis.includes(pts.find(p => p.key === 'board')?.wall) ? 3 : 0); if (!best || n > best.n) best = { n, sx, sz }; }
    this.move(c.clone().add(new T.Vector3(best.sx * .62, .52, best.sz * .8).normalize().multiplyScalar(r / Math.sin(f) * .97)), c, jump); this.wide = true;
  }
  focus(id) {
    if (this.house) return; const { room, points } = this.rooms[0], p = points.find(q => q.id === id && q.placed); if (!p) return; const { L, W, H } = room; let at, from;
    if (p.surface === 'ceiling') { at = new T.Vector3(p.x, H - .35, p.z); from = new T.Vector3(p.x + L * .34, H * .5, p.z + W * .42); }
    else { const deep = (p.wall % 2 ? L : W) * .86, back = Math.min(this.cam.aspect < 1 ? 2.3 : 1.9, deep); at = new T.Vector3(...toWorld(room, p.wall, p.u, Math.max(.5, p.v - .12))); from = at.clone().addScaledVector(new T.Vector3(...NORMAL[p.wall]), back); from.y = Math.min(H - .3, 1.25 + p.v * .2); from.lerp(new T.Vector3(L / 2, from.y, W / 2), .16); }
    this.wide = false; this.move(from, at);
  }
  /* ---------- doors ---------- */
  tapAt(x, y) {
    if (performance.now() - (this.tapped ?? -1e3) < 80) return; if (this.walking || this.stack || !this.doors || !this.rooms?.length) return; const r = this.gl.domElement.getBoundingClientRect(), real = o => { for (; o; o = o.parent) if (!o.visible) return false; return true; };
    for (const [dx, dy] of [[0, 0], [0, -12], [12, 0], [0, 12], [-12, 0]]) {      // a finger is not exact
      this.ray.setFromCamera(new T.Vector2((x + dx - r.left) / r.width * 2 - 1, 1 - (y + dy - r.top) / r.height * 2), this.cam);
      const w = this.ray.intersectObject(this.root, true).find(h => real(h.object))?.object.userData.way; if (w) return this.ask(w.q, w.m);
    }
    this.hush(); if (this.mover?.picked?.()) this.mover.tap(null);
  }
  hush() { this.card.low = false; if (!this.card.hidden) { this.card.hidden = true; this.card.replaceChildren(); } }
  ask(q, m) {
    const i = m && this.doors?.info(q.room.id, m.id); if (!i || this.walking) return; const arch = m.type === 'arch', here = q.room.title, row = document.createElement('div'), name = document.createElement('b'), no = document.createElement('button');
    const add = (text, fn) => { const b = document.createElement('button'); b.type = 'button'; b.className = row.childElementCount ? '' : 'main'; b.textContent = text; b.addEventListener('click', fn); row.append(b); };
    name.textContent = this.house ? (arch ? tr("Go through and enter:", "उधर जाकर इसमें जाएँ:") : tr("Open door and enter:", "दरवाज़ा खोलकर इसमें जाएँ:")) : i.to ? (arch ? tr("Passage to {0}", "{0} का रास्ता", i.title) : tr("Door to {0}", "{0} का दरवाज़ा", i.title)) : tr("Door to the outside", "बाहर का दरवाज़ा");
    if (this.house) { const other = i.to && this.rooms.find(o => o.room.id === i.to), back = other?.room.marks.find(o => o.id === i.mark); if (other) add(i.title, () => this.walk(q, m, i.to)); if (!i.to || back) add(here, () => (back ? this.walk(other, back, q.room.id) : this.walk(q, m, q.room.id, true))); }
    else if (i.to) add(arch ? tr("Go through", "उधर जाएँ") : tr("Open door", "दरवाज़ा खोलें"), () => this.walk(q, m, i.to, false, i.plan));
    else if (!arch) { const open = this.ajar.has(m.id); add(open ? tr("Close door", "दरवाज़ा बंद करें") : tr("Open door", "दरवाज़ा खोलें"), () => { this.hush(); if (open) this.ajar.delete(m.id); else this.ajar.set(m.id, 1.7); this.swing([m.id], open ? 1.7 : 0, open ? 0 : 1.7); }); } else return this.hush();
    no.type = 'button'; no.className = 'x'; no.textContent = '×'; no.setAttribute('aria-label', tr("Close", "बंद करें")); no.addEventListener('click', () => this.hush());
    this.card.replaceChildren(name, no, row); this.card.pos = new T.Vector3(...toWorld(q.room, m.wall, m.x + m.w / 2, m.h * .62)).add(TAU.set(q.X, 0, q.Z)); this.card.hidden = false; this.draw();
  }
  // Turns the leaves of the same door, as seen from both of its rooms.
  swing(ids, from, to) {
    const list = this.rooms.flatMap(q => q.leaves || []).filter(l => ids.includes(l.m.id)), at = k => { for (const { spot } of list) spot.userData.leaf.rotation.y = spot.userData.swing * (from + (to - from) * k); if (k === 1) this.gl.shadowMap.needsUpdate = true; this.draw(); };
    return this.run(at, list.length ? 600 : 0);
  }
  // Up to the door of room q, open it, and through it into the room `to`. outside: come in from the open side.
  async walk(q, m, to, outside = false, plan = null) {
    const me = this.walking = {}, on = () => this.walking === me && this.el.isConnected, i = this.doors.info(q.room.id, m.id), dir = new T.Vector3(...NORMAL[m.wall]).multiplyScalar(outside ? 1 : -1), P = new T.Vector3(...toWorld(q.room, m.wall, m.x + m.w / 2, EYE)).add(TAU.set(q.X, 0, q.Z)), at = d => P.clone().addScaledVector(dir, d);
    this.hush(); this.el.classList.add('walk'); this.ctl.enabled = false; this.wide = false;
    let dest = this.rooms.find(o => o.room.id === to);
    if (!dest && plan) {      // one room is on screen: put the next one behind the door
      const v = plan.view, b = this.box; dest = { ...plan, room: v, X: v.x - q.room.x, Z: v.z - q.room.z }; this.rooms.push(dest); this.build(dest, { house: false, wires: this.show.wires, sel: null, done: {}, measure: false, hot: null });
      this.box = { x0: Math.min(b.x0, dest.X), z0: Math.min(b.z0, dest.Z), x1: Math.max(b.x1, dest.X + v.L), z1: Math.max(b.z1, dest.Z + v.W), H: Math.max(b.H, v.H) }; this.gl.shadowMap.needsUpdate = true;
    }
    if (!dest) { this.walking = null; this.ctl.enabled = true; this.el.classList.remove('walk'); return; }
    // Stand back from the door, but not inside a cupboard.
    const tall = d => !outside && q.room.marks.some(o => { if (!isItem(o) || o.y > EYE || o.y + o.h < EYE - .1) return false; const f = foot(q.room, o), p = at(-d); return p.x > q.X + f.x - .15 && p.x < q.X + f.x + f.L + .15 && p.z > q.Z + f.z - .15 && p.z < q.Z + f.z + f.W + .15; });
    let back = outside ? 2.2 : Math.min(1.8, (m.wall % 2 ? q.room.L : q.room.W) * .8); while (back > .75 && tall(back)) back -= .1;
    const look = at(.1); look.y = EYE - .15; await this.move(at(-back), look, false, INSIDE, 900); if (!on()) return;
    await this.swing([m.id, i?.mark].filter(Boolean), 0, 1.7); if (!on()) return;
    const pos = at(.7), target = at(1.3); target.y = EYE - .1; await this.move(pos, target, false, INSIDE, 1100); if (!on()) return;
    const off = new T.Vector3(dest.X, 0, dest.Z); this.came = { room: to, pos: pos.sub(off), target: target.sub(off), dir }; this.doors.enter(to);
  }
  // Runs at(0..1) smoothly. Settles only when it was not replaced by another movement.
  run(at, ms) {
    cancelAnimationFrame(this.fly); if (!ms || document.hidden || matchMedia('(prefers-reduced-motion:reduce)').matches) { at(1); return Promise.resolve(); }
    return new Promise(ok => { const t = performance.now(), step = n => { const k = Math.min(1, Math.max(0, (n - t) / ms)); at(k * k * (3 - 2 * k)); if (k < 1) this.fly = requestAnimationFrame(step); else ok(); }; this.fly = requestAnimationFrame(step); });
  }
  move(pos, target, jump, lens = LENS, ms = 700) {
    const f0 = this.cam.fov; const p0 = this.cam.position.clone(), t0 = this.ctl.target.clone();
    const at = k => { this.cam.position.lerpVectors(p0, pos, k); this.ctl.target.lerpVectors(t0, target, k); this.cam.fov = f0 + (lens - f0) * k; this.ctl.update(); this.draw(); };
    return this.run(at, jump ? 0 : ms);
  }
  // Depth is measured only over the part that is in view. Phones with a coarse depth buffer otherwise mix up surfaces that lie close together.
  range() {
    const b = this.box, c = this.cam.position; if (!b) return; const gap = (v, a, z) => Math.max(a - v, 0, v - z), d = Math.hypot(gap(c.x, b.x0 - .6, b.x1 + .6), gap(c.y, -.4, b.H + .6), gap(c.z, b.z0 - .6, b.z1 + .6));
    this.cam.near = Math.max(.06, d * .55); this.cam.far = d + Math.hypot(b.x1 - b.x0 + 1.2, b.z1 - b.z0 + 1.2, b.H + 1) + 1; this.cam.updateProjectionMatrix();
  }
  draw() {
    if (!this.rooms || !this.w) return; const c = this.cam.position; this.range();
    for (const q of this.rooms) { q.seen = [c.z > q.Z, c.x < q.X + q.room.L, c.z < q.Z + q.room.W, c.x > q.X]; q.walls.forEach((g, i) => { g.visible = q.seen[i]; }); }
    this.gl.render(this.scene, this.cam);
    if (!this.card.hidden) { const p = this.card.pos.clone().project(this.cam), cw = this.card.offsetWidth, ch = this.card.offsetHeight, X = Math.min(this.w - cw - 8, Math.max(8, (p.x + 1) / 2 * this.w - cw / 2)), Y = Math.min(this.h - ch - 8, Math.max(8, (1 - p.y) / 2 * this.h - (this.card.low ? -14 : ch / 2))); if (p.z < 1) this.card.style.transform = `translate(${X}px,${Y}px)`; }
    const shown = [], used = [], v = new T.Vector3(), list = [...this.tags.children], rank = b => (b.tagName === 'B' ? 3 : b.classList.contains('sel') ? 2 : b.classList.contains('room') ? 1 : 0);
    list.sort((a, b) => rank(b) - rank(a));
    for (const b of list) {
      v.copy(b.pos).project(this.cam); const x = (v.x + 1) / 2 * this.w, y = (1 - v.y) / 2 * this.h, on = v.z < 1 && x > 0 && x < this.w && y > 0 && y < this.h && (b.wall < 0 || b.q.seen[b.wall]) && (this.house || this.wide || !b.classList.contains('sel'));      // close up, the side card names it
      b.hidden = !on; if (on) shown.push([b, x, y]);
    }
    for (const [b, x, y] of shown) {
      b.style.transform = `translate(${x}px,${y}px)`; if (b.tagName === 'B') { used.push([x - 34, y - 13, x + 34, y + 13]); continue; }
      const room = b.classList.contains('room'), w = b.lastChild.textContent.length * 7.2 + (room ? 18 : 30), left = !room && x + w > this.w, r = room ? [x - w / 2, y - 13, x + w / 2, y + 13] : [left ? x - w : x - 10, y - 13, left ? x + 10 : x + w, y + 13], hit = q => r[0] < q[2] && r[2] > q[0] && r[1] < q[3] && r[3] > q[1];
      const clash = !room && !b.classList.contains('sel') && (used.some(hit) || shown.some(([o, p, q]) => o !== b && o.tagName !== 'B' && hit([p - 10, q - 10, p + 10, q + 10])));
      b.classList.toggle('dot', clash); b.classList.toggle('left', left); used.push(clash ? [x - 10, y - 10, x + 10, y + 10] : r);
    }
  }
}
