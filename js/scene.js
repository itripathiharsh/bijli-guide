import { tr } from './lang.js';
// The 3D view: one room, or every room of a floor. Walls nearest to you drop away, so you look in like a cut section.
import * as T from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { NORMAL, toWorld, wallLen, mergeSegs, mainEntry, measureFrom, ftIn, isHole, isWay, MARKS } from './core.js';
import { M, FURNITURE, FITTINGS, fan, box, conduit, stairs } from './models.js';
const ROT = [0, -Math.PI / 2, Math.PI, Math.PI / 2], TAU = new T.Vector3();
export class View3D {
  constructor(onPick) {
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
    this.tags.addEventListener('click', e => { const b = e.target.closest('button'); if (b) onPick(b.dataset.id, b.dataset.room); });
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
    const { house = false, wires = true, sel = null, done = {}, measure = true, hot = null } = o, key = JSON.stringify([house, plans.map(q => [q.view.id, q.view.L, q.view.W, q.view.H, house && [q.view.x, q.view.z]])]), fresh = this.key !== key;
    this.root.traverse(m => m.geometry?.dispose()); this.root.clear();
    this.rooms = plans.map(q => ({ ...q, room: q.view, X: house ? q.view.x : 0, Z: house ? q.view.z : 0 })); Object.assign(this, { key, house });
    const live = new Set(this.rooms.flatMap(q => q.room.walls.map(w => w.flat))); for (const [k, m] of this.tex) if (!live.has(k)) { m.map.dispose(); m.dispose(); this.tex.delete(k); }
    if (!this.rooms.length) { this.tags.replaceChildren(); return this.draw(); }
    const b = this.box = { x0: Math.min(...this.rooms.map(q => q.X)), z0: Math.min(...this.rooms.map(q => q.Z)), x1: Math.max(...this.rooms.map(q => q.X + q.room.L)), z1: Math.max(...this.rooms.map(q => q.Z + q.room.W)), H: Math.max(...this.rooms.map(q => q.room.H)) };
    const cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2, R = Math.hypot(b.x1 - b.x0, b.z1 - b.z0, b.H), k = house ? R * .5 : 0;
    this.sun.position.set(cx + 2.6 + k * .5, b.H + 3.4 + k, cz + 2 + k * .4); this.sun.target.position.set(cx, 0, cz); Object.assign(this.sun.shadow.camera, { left: -R * .7, right: R * .7, top: R * .7, bottom: -R * .7, near: 1, far: R * 2.2 + 9 }); this.sun.shadow.camera.updateProjectionMatrix();
    const tags = []; for (const q of this.rooms) tags.push(...this.build(q, { house, wires, sel, done, measure, hot }));
    this.tags.replaceChildren(...tags); this.gl.shadowMap.needsUpdate = true;
    if (fresh) this.overview(true); else this.draw();
  }
  build(q, { house, wires, sel, done, measure, hot }) {
    const { room } = q, { L, W, H } = room, wet = room.type === 'bathroom' || room.type === 'balcony', G = q.g = new T.Group(), T0 = q.thick = house ? .075 : .13; G.position.set(q.X, 0, q.Z); this.root.add(G);
    const plane = (mat, y, up) => { const g = new T.PlaneGeometry(L, W), uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * L / .6, uv.getY(i) * W / .6); const m = new T.Mesh(g, mat); m.rotation.x = up ? -Math.PI / 2 : Math.PI / 2; m.position.set(L / 2, y, W / 2); m.receiveShadow = true; G.add(m); };
    plane(wet ? M.wet : M.floor, 0, true); if (!house && room.type !== 'balcony') plane(M.ceiling, H, false);
    const slab = box(G, L + T0 * 2, .1, W + T0 * 2, M.slab, L / 2, -.056, W / 2); slab.castShadow = false;
    q.walls = [0, 1, 2, 3].map(w => this.wall(q, w));
    const on = (w, u, v, parent = q.walls[w]) => { const g = new T.Group(); g.position.set(...toWorld(room, w, u, v)); g.rotation.y = ROT[w]; parent.add(g); return g; };
    for (const m of room.marks) {
      const free = m.off || 0, stretch = m.d && MARKS[m.type].depth ? m.d / MARKS[m.type].depth : 1;
      if (room.walls[m.wall].flat && (isHole(m) || m.type === 'tv' || m.type === 'damp' || m.type.startsWith('old'))) continue;      // already real in the photo
      if (m.link && m.type !== 'arch' && house) continue;                                                                             // the neighbour draws the shared door
      const spot = on(m.wall, m.x, m.y, (m.h > 1.2 && !free) || m.type === 'tv' || m.type === 'window' || m.type === 'damp' || m.type.startsWith('old') ? q.walls[m.wall] : G); if (free) spot.position.set(...toWorld(room, m.wall, m.x, m.y, free)); spot.scale.z = stretch;
      FURNITURE[m.type](spot, m, room, m.wall % 2 ? L : W);
    }
    if (q.up) stairs(G, room);
    for (const p of [...q.points, ...(q.guests || [])]) {
      if (!p.placed || p.host) continue;
      if (p.surface === 'ceiling') { const g = new T.Group(); g.position.set(p.x, H, p.z); G.add(g); fan(g); } else FITTINGS[p.key](on(p.wall, p.u, p.v), p, room);
    }
    if (wires) this.pipes(q, on, { house, sel, hot });
    const tag = (cls, text, pos, wall, data = {}, aria = text) => { const e = document.createElement(data.id || data.room ? 'button' : 'b'); if (e.type) e.type = 'button'; Object.assign(e.dataset, data); e.className = cls; if (e.tagName === 'BUTTON') { e.innerHTML = '<i></i><span></span>'; e.lastChild.textContent = text; e.setAttribute('aria-label', aria); } else e.textContent = text; e.pos = new T.Vector3(...pos).add(TAU.set(q.X, 0, q.Z)); e.wall = wall; e.q = q; return e; };
    if (house) return [tag('room' + (sel === room.id ? ' sel' : ''), room.title, [L / 2, H * .92, W / 2], -1, { room: room.id }), ...q.points.filter(p => p.placed && !p.host && (p.key === 'db' || (hot && p.circuit === hot && p.id !== 'board'))).map(p => tag(p.key === 'db' ? '' : 'sel', p.label, p.surface === 'ceiling' ? [p.x, H - .32, p.z] : toWorld(room, p.wall, p.u, p.v, .05), -1, { id: p.id, room: room.id }))];
    const p = q.points.find(x => x.id === sel && x.placed && x.surface === 'wall'), notes = [];
    if (p && measure && !p.host) {
      const e = measureFrom(room, p), g = on(p.wall, 0, 0), line = (a, b, x, y) => { const m = box(g, a, b, .003, M.led, x, y, .03); m.castShadow = false; }, t = .007, ref = Math.min(H - .05, p.v + (p.key === 'db' ? .32 : .2));
      line(t, p.v, p.u, p.v / 2); line(.09, t, p.u, .004); line(Math.abs(p.u - e), t, (p.u + e) / 2, ref); line(t, .09, e, ref); line(t, .09, p.u, ref);
      notes.push([p.wall, p.u, p.v - Math.min(p.v / 2, .42), ftIn(p.v)], [p.wall, (p.u + e) / 2, ref, ftIn(Math.abs(p.u - e))]);
    }
    return [...q.points.filter(x => x.placed).map(x => tag((done[x.id] ? 'ok ' : '') + (x.id === sel ? 'sel' : ''), x.label + (x.host ? tr(" (outside)", " (बाहर)") : ''), x.surface === 'ceiling' ? [x.x, H - .32, x.z] : toWorld(room, x.wall, x.u, x.v, .05), x.surface === 'ceiling' ? -1 : x.wall, { id: x.id }, x.label + (done[x.id] ? tr(", done", ", पूरा") : ''))),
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
    for (const t of pass) if (!litT(t)) lay(mergeSegs(t.wallSegs), house || t.circuits.some(c => own.has(c)) ? M.pipeMain : M.pipeThru);
    for (const t of pass) if (litT(t)) lay(mergeSegs(t.wallSegs), HOT, 0, null, false);
    if (!house) lay(mergeSegs(q.runs.filter(g => g.from === 'board').flatMap(g => g.wallSegs)), M.pipe);
    let k = 0; for (const g of q.runs) {
      if (g.from === 'main') { k += house ? .03 : .045; if (!lit(g)) lay(mergeSegs(g.wallSegs), M.pipeMain, k, at(g.id)); } else if (!house) top(g, M.pipe, .0125);
      if (lit(g)) { lay(mergeSegs(g.wallSegs), HOT, g.from === 'main' ? k : 0, at(g.id), g.from === 'main'); top(g, HOT, house ? .03 : .014); }
    }
    if (house && q.via?.length > 1 && q.entry) { const m = new T.Mesh(new T.CylinderGeometry(.0125, .0125, .17, 10), hot && own.has(hot) ? HOT : M.pipeMain); m.rotation.x = Math.PI / 2; m.position.z = -.075; on(q.entry.wall, q.entry.u, q.entry.v).add(m); }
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
    if (!this.rooms?.length) return; const b = this.box, L = b.x1 - b.x0, W = b.z1 - b.z0, H = b.H, c = new T.Vector3((b.x0 + b.x1) / 2, H * (this.house ? .25 : .42), (b.z0 + b.z1) / 2), r = Math.hypot(L, W, H) / 2, v = this.cam.fov * Math.PI / 360, f = Math.min(v, Math.atan(Math.tan(v) * this.cam.aspect));
    let best = { sx: 1, sz: 1 };                       // one room: look from the corner that shows the most points
    if (this.house) { this.move(c.clone().add(new T.Vector3(.38, 1.05, .8).normalize().multiplyScalar(r / Math.sin(f) * .92)), c, jump); this.wide = true; return; }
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
  move(pos, target, jump) {
    cancelAnimationFrame(this.fly); const p0 = this.cam.position.clone(), t0 = this.ctl.target.clone(), t = performance.now();
    const at = k => { this.cam.position.lerpVectors(p0, pos, k); this.ctl.target.lerpVectors(t0, target, k); this.ctl.update(); this.draw(); };
    if (jump || document.hidden || matchMedia('(prefers-reduced-motion:reduce)').matches) return at(1);
    const step = n => { const k = Math.min(1, Math.max(0, (n - t) / 700)); at(k * k * (3 - 2 * k)); if (k < 1) this.fly = requestAnimationFrame(step); }; this.fly = requestAnimationFrame(step);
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
