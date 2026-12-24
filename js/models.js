// Realistic fittings and furniture. Every model is built on its wall: x to the right, y up, z into the room.
import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

/* ---------- surfaces, painted once in code ---------- */
let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
function noise(n) {                      // soft tiling noise, 0..1
  const g = Array.from({ length: n * n }, rnd), at = (x, y) => g[((y % n + n) % n) * n + ((x % n + n) % n)], s = t => t * t * (3 - 2 * t);
  return (x, y) => { x *= n; y *= n; const i = Math.floor(x), j = Math.floor(y), u = s(x - i), v = s(y - j); return (at(i, j) * (1 - u) + at(i + 1, j) * u) * (1 - v) + (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u) * v; };
}
function paint(size, fn, color = true) {
  const c = Object.assign(document.createElement('canvas'), { width: size, height: size }), g = c.getContext('2d'), d = g.createImageData(size, size);
  for (let y = 0, o = 0; y < size; y++) for (let x = 0; x < size; x++, o += 4) { const p = fn(x / size, y / size); d.data[o] = p[0]; d.data[o + 1] = p[1]; d.data[o + 2] = p[2]; d.data[o + 3] = 255; }
  g.putImageData(d, 0, 0); const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 8; if (color) t.colorSpace = T.SRGBColorSpace; return t;
}
const n4 = noise(4), n9 = noise(9), n40 = noise(40), n120 = noise(120), mixc = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k), grey = v => [v, v, v];
const wood = (a, b) => paint(384, (x, y) => { const w = n4(x, y * .5) * .35 + n9(x, y * .15) * .1, g = .5 + .5 * Math.sin((x * 26 + w * 9) * 6.283), f = n120(x, y * .025); return mixc(a, b, g * .25 + f * .6); });
const tile = (base, vein, px) => paint(512, (x, y) => { const e = Math.min(x, y, 1 - x, 1 - y); if (e < px) return [150, 146, 138]; const v = Math.abs(Math.sin((x * 1.4 + y * .8 + n4(x, y) * 1.6 + n9(x, y) * .5) * 4)); return mixc(vein, base, Math.min(1, .35 + v * 1.5) * .92 + n40(x, y) * .08); });
const std = o => new T.MeshStandardMaterial({ roughness: .6, ...o });
export const M = {
  wall: std({ color: 0xece8df, roughness: .93, bumpMap: paint(512, (x, y) => grey(120 + n40(x, y) * 60 + n120(x, y) * 60), false), bumpScale: .6 }),
  cut: std({ color: 0x3b3d40, roughness: .9 }), slab: std({ color: 0x3b3d40, roughness: .9, polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 8 }),       // always behind the floor, also on phones that measure depth coarsely
  ceiling: std({ color: 0xf6f5f1, roughness: .95 }),
  floor: std({ map: tile([226, 219, 207], [196, 186, 171], .004), roughness: .22 }),
  wet: std({ map: tile([204, 208, 208], [176, 183, 185], .007), roughness: .35 }),
  oak: std({ map: wood([150, 105, 68], [106, 70, 43]), roughness: .5 }), teak: std({ map: wood([112, 72, 45], [70, 42, 26]), roughness: .42 }), lam: std({ map: wood([190, 172, 148], [160, 140, 115]), roughness: .45 }),
  skirt: std({ color: 0xd8d2c6, roughness: .4 }), steel: std({ color: 0xc9ccce, metalness: 1, roughness: .28 }), chrome: std({ color: 0xe8eaec, metalness: 1, roughness: .08 }), dark: std({ color: 0x1b1d1f, roughness: .35 }),
  poly: std({ color: 0xf5f5f2, roughness: .28 }), polyDim: std({ color: 0xdedfdc, roughness: .35 }), hole: std({ color: 0x0c0d0e, roughness: .9 }), alu: std({ color: 0x55585b, metalness: .7, roughness: .4 }),
  linen: std({ color: 0xf1efe9, roughness: .95, bumpMap: paint(256, (x, y) => grey(n120(x, y) * 255), false), bumpScale: .5 }), cover: std({ color: 0x5c6a72, roughness: .97 }), cloth: std({ color: 0x8b8378, roughness: .97 }),
  screen: std({ color: 0x07080a, roughness: .12, metalness: .2 }), granite: std({ map: paint(256, (x, y) => { const v = n120(x, y); return v > .72 ? [120, 118, 114] : v < .25 ? [18, 18, 20] : [44, 44, 47]; }), roughness: .18 }),
  shutter: std({ color: 0xdcdcd6, roughness: .3 }), ceramic: std({ color: 0xfbfbfa, roughness: .1 }), mirror: std({ color: 0xffffff, metalness: 1, roughness: .02 }),
  glass: std({ color: 0xbfd6dc, roughness: .03, metalness: .1, transparent: true, opacity: .26, depthWrite: false }),
  sky: new T.MeshBasicMaterial({ map: paint(64, (x, y) => mixc([170, 203, 232], [238, 243, 244], y)) }), glow: new T.MeshBasicMaterial({ color: 0xfffaf0 }), led: std({ color: 0xb8321f, emissive: 0xb8321f }),
  groove: std({ map: paint(128, (x, y) => mixc([134, 98, 78], [98, 74, 62], n40(x, y))), roughness: 1 }), pipe: std({ color: 0xf0eee6, roughness: .35 }), pipeMain: std({ color: 0x24507f, roughness: .35 }), pipeThru: std({ color: 0x6d7174, roughness: .4 }), damp: std({ color: 0x9a8a63, roughness: 1, transparent: true, opacity: .55, depthWrite: false }), old: std({ color: 0xc9b98c, roughness: .6 }), concrete: std({ color: 0xa9a69f, roughness: .95 }), breaker: std({ color: 0x24507f, roughness: .4 }), hot: std({ color: 0xd4702c, emissive: 0xc4581a, emissiveIntensity: .7, roughness: .4 }),
  hotTop: new T.MeshBasicMaterial({ color: 0xe06a1c, depthTest: false, transparent: true, toneMapped: false }),
};
// Soft room light everywhere, so the sun can cast real shadows.
for (const m of Object.values(M)) if (m.isMeshStandardMaterial) m.envMapIntensity = m.metalness > .5 ? .8 : .42;
const add = (p, geo, mat, x = 0, y = 0, z = 0) => { const m = new T.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; p.add(m); return m; };
export const box = (p, w, h, d, mat, x, y, z) => add(p, new T.BoxGeometry(w, h, d), mat, x, y, z);
const soft = (p, w, h, d, r, mat, x, y, z) => add(p, new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2.01, h / 2.01, d / 2.01)), mat, x, y, z);
const cyl = (p, r, len, mat, x, y, z, axis = 'y', r2 = r) => { const m = add(p, new T.CylinderGeometry(r2, r, len, 24), mat, x, y, z); if (axis === 'z') m.rotation.x = Math.PI / 2; if (axis === 'x') m.rotation.z = Math.PI / 2; return m; };

/* ---------- things marked on the wall. Origin: bottom left of the mark on the wall face ---------- */
export const FURNITURE = {
  door(g, m) {
    const { w, h } = m, f = .06, z = -.05;
    box(g, f, h, .16, M.teak, f / 2, h / 2, z); box(g, f, h, .16, M.teak, w - f / 2, h / 2, z); box(g, w, f, .16, M.teak, w / 2, h - f / 2, z);
    const lw = w - 2 * f, lh = h - f; box(g, lw, lh, .038, M.oak, w / 2, lh / 2, -.05);
    for (const [y0, y1] of [[.12, .42], [.47, .93]]) { const ph = (y1 - y0) * lh, pw = lw - .24, y = (y0 + y1) / 2 * lh; box(g, pw, ph, .012, M.teak, w / 2, y, -.028); soft(g, pw - .05, ph - .05, .02, .008, M.oak, w / 2, y, -.022); }
    const s = m.hinge === 'right' ? -1 : 1, hx = w / 2 + s * (lw / 2 - .065); soft(g, .045, .2, .012, .005, M.steel, hx, 1.02, -.025); cyl(g, .009, .05, M.steel, hx, 1.05, 0, 'z'); soft(g, .125, .018, .018, .008, M.steel, hx - s * .05, 1.05, .028);
    for (const k of [.12, .5, .88]) cyl(g, .008, .1, M.steel, w / 2 - s * lw / 2, k * lh, -.026);
  },
  window(g, m) {
    const { w, h } = m, f = .045; const sky = add(g, new T.PlaneGeometry(w, h), M.sky, w / 2, h / 2, -.13); sky.castShadow = false;
    for (const [a, b, x, y] of [[w, f, w / 2, f / 2], [w, f, w / 2, h - f / 2], [f, h, f / 2, h / 2], [f, h, w - f / 2, h / 2]]) box(g, a, b, .1, M.alu, x, y, -.06);
    for (const [x0, z] of [[f, -.045], [w / 2 - .02, -.075]]) { const pw = w / 2 - f + .02, x = x0 + pw / 2; for (const [a, b, c, d] of [[pw, .03, x, f + .015], [pw, .03, x, h - f - .015], [.03, h - 2 * f, x0 + .015, h / 2], [.03, h - 2 * f, x0 + pw - .015, h / 2]]) box(g, a, b, .025, M.alu, c, d, z); const p = add(g, new T.PlaneGeometry(pw, h - 2 * f), M.glass, x, h / 2, z); p.castShadow = false; }
    soft(g, w + .12, .03, .17, .008, M.granite, w / 2, -.015, 0);
  },
  bed(g, m, room, depth) {
    const { w, h } = m, d = Math.min(2.02, depth - .1), c = w / 2;
    soft(g, w + .06, Math.max(.7, h), .07, .025, M.teak, c, Math.max(.7, h) / 2, .04);
    for (let i = 0; i < 3; i++) soft(g, w / 3 - .012, Math.max(.7, h) - .5, .05, .024, M.cloth, w / 6 + i * w / 3, Math.max(.7, h) / 2 + .21, .085);
    box(g, w, .2, d - .08, M.teak, c, .2, d / 2 + .06); for (const x of [.07, w - .07]) for (const z of [.2, d - .05]) box(g, .06, .1, .06, M.dark, x, .05, z);
    soft(g, w - .03, .22, d - .1, .06, M.linen, c, .4, d / 2 + .06); soft(g, w + .05, .13, d * .66, .05, M.cover, c, .475, d * .66 + .02); soft(g, w + .06, .14, .24, .05, M.linen, c, .478, d * .36);
    const n = w > 1.2 ? 2 : 1, pw = Math.min(.66, w / n - .1); for (let i = 0; i < n; i++) { const p = soft(g, pw, .15, .42, .07, M.linen, w * (i + .5) / n, .57, .34); p.rotation.x = .24; }
  },
  wardrobe(g, m) { const { w, h } = m, n = Math.max(2, Math.round(w / .5)), y0 = m.y; void y0; box(g, w, h - .08, .56, M.lam, w / 2, h / 2 + .04, .285); box(g, w - .04, .08, .5, M.dark, w / 2, .04, .26); for (let i = 0; i < n; i++) { const dw = w / n; box(g, dw - .006, h - .1, .02, M.lam, dw * (i + .5), h / 2 + .045, .576); soft(g, .014, .28, .024, .006, M.steel, dw * (i + (i % 2 ? .1 : .9)), h * .5, .598); } },
  tv(g, m) { const { w, h } = m; soft(g, w, h, .035, .008, M.dark, w / 2, h / 2, .07); box(g, w - .016, h - .02, .002, M.screen, w / 2, h / 2 + .003, .089); box(g, w * .35, h * .4, .05, M.dark, w / 2, h / 2, .03); },
  counter(g, m) { const { w, h } = m, n = Math.max(1, Math.round(w / .55)); box(g, w, h - .13, .54, M.lam, w / 2, h / 2 + .02, .28); box(g, w, .1, .48, M.dark, w / 2, .05, .25); soft(g, w + .01, .035, .62, .008, M.granite, w / 2, h - .0175, .31); box(g, w, .1, .015, M.granite, w / 2, h + .05, .008); for (let i = 0; i < n; i++) { const dw = w / n; box(g, dw - .006, h - .16, .018, M.shutter, dw * (i + .5), h / 2 + .03, .56); soft(g, Math.min(.16, dw * .5), .012, .02, .005, M.steel, dw * (i + .5), h - .13, .58); } },
  sink(g, m, room) {
    const { w, h } = m, c = w / 2, top = h;
    if (room.type === 'kitchen') { soft(g, w, .012, .44, .005, M.steel, c, top - .085, .31); box(g, w - .1, .004, .33, M.alu, c, top - .078, .32); cyl(g, .028, .006, M.dark, c, top - .073, .32); cyl(g, .013, .26, M.chrome, c, top + .05, .11); cyl(g, .01, .17, M.chrome, c, top + .18, .19, 'z'); cyl(g, .01, .05, M.chrome, c, top + .155, .275); }
    else { soft(g, w, .15, .44, .06, M.ceramic, c, top - .07, .225); const b = add(g, new T.SphereGeometry(.5, 32, 12, 0, 6.29, 0, 1.4), M.polyDim, c, top - .012, .25); b.scale.set(w * .72, .03, .3); cyl(g, .02, .006, M.steel, c, top + .006, .25); cyl(g, .06, .55, M.ceramic, c, top - .42, .15, 'y', .08); cyl(g, .014, .14, M.chrome, c, top + .07, .07); cyl(g, .01, .12, M.chrome, c, top + .13, .12, 'z'); }
  },
  hob(g, m) { const { w } = m, c = w / 2, y = .015; soft(g, w, .02, .44, .006, M.screen, c, y, .32); for (const [x, z, r] of w > .55 ? [[-.22, .3, .055], [.22, .3, .055], [0, .38, .04]] : [[-.12, .31, .05], [.12, .31, .05]]) { cyl(g, r, .018, M.steel, c + x * w / .7, y + .018, z); cyl(g, r * .65, .012, M.dark, c + x * w / .7, y + .032, z); for (let i = 0; i < 4; i++) { const b = box(g, r * 3.2, .008, .008, M.dark, c + x * w / .7, y + .044, z); b.rotation.y = i * Math.PI / 4; } } for (const x of [-.1, 0, .1]) cyl(g, .016, .02, M.steel, c + x, y + .012, .51); },
  fridge(g, m) { const { w, h } = m, k = h * .3; box(g, w, h - .04, .6, M.alu, w / 2, h / 2 + .02, .33); soft(g, w, k - .006, .06, .015, M.steel, w / 2, h - k / 2, .66); soft(g, w, h - k - .05, .06, .015, M.steel, w / 2, (h - k) / 2 + .025, .66); soft(g, .022, .3, .03, .01, M.chrome, .06, h - k * .55, .705); soft(g, .022, .5, .03, .01, M.chrome, .06, h - k - .36, .705); },
  shower(g, m) { const { w } = m, h = Math.max(2, m.h), c = w / 2; box(g, w, .03, .88, M.polyDim, c, .015, .44); const p = add(g, new T.BoxGeometry(w, h - .1, .01), M.glass, c, h / 2, .88); p.castShadow = false; box(g, w, .025, .025, M.chrome, c, h - .05, .88); cyl(g, .011, 1.05, M.chrome, c, 1.5, .05); cyl(g, .011, .3, M.chrome, c, 2.02, .19, 'z'); cyl(g, .11, .012, M.chrome, c, 2, .33); soft(g, .24, .05, .05, .02, M.chrome, c, 1, .05); for (const x of [-.09, .09]) cyl(g, .02, .04, M.chrome, c + x, 1, .09, 'z'); cyl(g, .035, .006, M.steel, c, .034, .44); },
};

Object.assign(FURNITURE, {
  arch(g, m) { const { w, h } = m; for (const x of [.02, w - .02]) box(g, .04, h, .16, M.skirt, x, h / 2, -.05); box(g, w, .04, .16, M.skirt, w / 2, h - .02, -.05); },
  desk(g, m) { const { w, h } = m; soft(g, w, .03, .58, .006, M.oak, w / 2, h - .015, .3); for (const x of [.03, w - .03]) box(g, .03, h - .03, .52, M.oak, x, (h - .03) / 2, .3); box(g, .36, .4, .5, M.lam, w - .23, h - .24, .3); soft(g, .5, .3, .025, .006, M.dark, w * .4, h + .24, .2); box(g, .48, .28, .002, M.screen, w * .4, h + .24, .2135); box(g, .05, .12, .03, M.dark, w * .4, h + .05, .19); soft(g, .4, .015, .13, .005, M.dark, w * .4, h + .01, .42); },
  sofa(g, m) { const { w, h } = m, n = Math.max(1, Math.round(w / .7)), a = .16; soft(g, w, .24, .8, .05, M.cover, w / 2, .2, .44); soft(g, w, h - .1, .2, .06, M.cover, w / 2, (h - .1) / 2 + .1, .14); for (const x of [a / 2, w - a / 2]) soft(g, a, .54, .8, .05, M.cover, x, .34, .44); const s = (w - 2 * a) / n; for (let i = 0; i < n; i++) { soft(g, s - .01, .15, .6, .05, M.cloth, a + s * (i + .5), .39, .52); const b = soft(g, s - .03, .36, .14, .06, M.cloth, a + s * (i + .5), .6, .28); b.rotation.x = -.16; } },
  washer(g, m) { const { w, h } = m; soft(g, w, h, .56, .02, M.poly, w / 2, h / 2, .32); box(g, w - .02, .1, .004, M.polyDim, w / 2, h - .08, .602); const r = add(g, new T.TorusGeometry(w * .29, .022, 12, 40), M.steel, w / 2, h * .46, .605); r.castShadow = false; cyl(g, w * .27, .012, M.screen, w / 2, h * .46, .604, 'z'); cyl(g, .025, .02, M.steel, w * .75, h - .08, .61, 'z'); },
  pillar(g, m) { box(g, m.w, m.h, .1, M.concrete, m.w / 2, m.h / 2, .05); },
  damp(g, m) { const s = add(g, new T.CircleGeometry(.5, 28), M.damp, m.w / 2, m.h / 2, .004); s.scale.set(m.w, m.h, 1); s.castShadow = false; },
});
Object.assign(FURNITURE, {
  wc(g, m) { const c = m.w / 2; soft(g, m.w, .36, .17, .03, M.ceramic, c, .6, .09); soft(g, .06, .02, .03, .005, M.chrome, c, .79, .1); const b = cyl(g, .13, .38, M.ceramic, c, .19, .38, 'y', .18); b.scale.z = 1.25; const s = cyl(g, m.w * .47, .035, M.poly, c, .4, .4); s.scale.z = 1.2; const l = cyl(g, m.w * .46, .02, M.polyDim, c, .43, .4); l.scale.z = 1.18; },
  micro(g, m) { const { w, h } = m; soft(g, w, h, .36, .012, M.dark, w / 2, h / 2, .2); box(g, w * .68, h - .05, .003, M.screen, w * .37, h / 2, .382); box(g, .012, h - .09, .025, M.steel, w * .73, h / 2, .39); cyl(g, .018, .015, M.steel, w * .87, h * .35, .386, 'z'); box(g, w * .18, .03, .003, M.glow, w * .87, h * .78, .382).castShadow = false; },
  dtable(g, m) { const { w, h } = m, d = .85; soft(g, w, .035, d, .01, M.teak, w / 2, h - .018, d / 2); for (const x of [.07, w - .07]) for (const z of [.07, d - .07]) box(g, .055, h - .035, .055, M.teak, x, (h - .035) / 2, z); const n = Math.max(1, Math.round(w / .7)); for (let i = 0; i < n; i++) for (const s of [0, 1]) { const x = w * (i + .5) / n, z = s ? d + .02 : -.02, o = s ? 1 : -1; soft(g, .4, .04, .36, .012, M.cloth, x, .45, z); soft(g, .4, .42, .03, .012, M.oak, x, .7, z + o * .17); for (const a of [-.17, .17]) for (const b of [-.15, .15]) box(g, .03, .43, .03, M.oak, x + a, .215, z + b); } },
  cooler(g, m) { const { w, h } = m; soft(g, w, h - .08, .46, .03, M.poly, w / 2, h / 2 + .04, .25); for (const x of [.07, w - .07]) for (const z of [.08, .42]) cyl(g, .025, .06, M.dark, x, .03, z); box(g, w * .8, h * .36, .004, M.dark, w / 2, h * .72, .482); for (let i = 0; i < 6; i++) { const b = box(g, w * .78, .008, .02, M.polyDim, w / 2, h * .57 + i * h * .06, .49); b.rotation.x = .5; } box(g, w * .8, h * .3, .004, M.polyDim, w / 2, h * .26, .482); cyl(g, .02, .02, M.dark, w * .8, h * .47, .488, 'z'); },
  mandir(g, m) { const { w, h } = m, k = h * .42; box(g, w, k, .4, M.teak, w / 2, k / 2, .21); for (const s of [.25, .75]) { box(g, w * .47, k - .08, .015, M.oak, w * s, k / 2, .416); cyl(g, .01, .02, M.steel, w * (s < .5 ? .45 : .55), k / 2, .43, 'z'); } box(g, w + .04, .03, .45, M.teak, w / 2, k + .015, .22); for (const x of [.04, w - .04]) for (const z of [.05, .38]) cyl(g, .022, h * .38, M.oak, x, k + h * .2, z); box(g, w, h * .38, .015, M.oak, w / 2, k + h * .2, .02); box(g, w + .06, .035, .46, M.teak, w / 2, h * .82, .22); const t = add(g, new T.ConeGeometry(w * .34, h * .18, 4), M.teak, w / 2, h * .91, .22); t.rotation.y = Math.PI / 4; t.scale.z = .6; cyl(g, .035, .02, M.steel, w / 2, k + .04, .28); },
  motor(g, m) { const { w, h } = m; box(g, w, .04, .26, M.concrete, w / 2, .02, .18); cyl(g, h * .36, w * .58, M.breaker, w * .38, h * .5, .18, 'x'); for (let i = 0; i < 6; i++) cyl(g, h * .385, .006, M.breaker, w * (.16 + i * .085), h * .5, .18, 'x'); cyl(g, h * .42, w * .16, M.alu, w * .78, h * .5, .18, 'x'); cyl(g, .025, h * .5, M.pipe, w * .78, h, .18); cyl(g, .025, w * .2, M.pipe, w * .94, h * .5, .18, 'x'); soft(g, .1, .07, .08, .01, M.dark, w * .36, h * .9, .18); },
});
const old = (g, m) => { soft(g, m.w, m.h, .018, .004, M.old, m.w / 2, m.h / 2, .009); for (const s of [-1, 1]) { const b = box(g, Math.hypot(m.w, m.h) * .8, .008, .004, M.led, m.w / 2, m.h / 2, .02); b.rotation.z = s * Math.atan2(m.h, m.w); } };
for (const k of ['oldboard', 'oldsock', 'oldpoint', 'oldheavy']) FURNITURE[k] = old;
// A straight flight along the far long wall.
export function stairs(g, r) {
  const n = 14, rise = (r.H + .1) / n, long = r.L >= r.W, len = Math.min((long ? r.L : r.W) - .5, n * .27), w = Math.min(1, (long ? r.W : r.L) * .48);
  for (let i = 0; i < n; i++) { const h = rise * (i + 1), d = len / n, at = .3 + d * (i + .5); if (long) { box(g, d, Math.min(h, .32 + rise), w, M.concrete, at, h - Math.min(h, .32 + rise) / 2, r.W - w / 2); box(g, d + .02, .025, w, M.granite, at, h, r.W - w / 2); } else { box(g, w, Math.min(h, .32 + rise), d, M.concrete, r.L - w / 2, h - Math.min(h, .32 + rise) / 2, at); box(g, w, .025, d + .02, M.granite, r.L - w / 2, h, at); } }
}

/* ---------- electrical fittings. Origin: the point itself ---------- */
const rocker = (g, x, y, w = .021, h = .044) => { const b = soft(g, w, h, .008, .003, M.poly, x, y, .0165); b.rotation.x = .1; };
const pins = (g, x, y, k = 1) => { cyl(g, .0045 * k, .004, M.hole, x, y + .013 * k, .0135, 'z'); for (const s of [-1, 1]) { cyl(g, .0034 * k, .004, M.hole, x + s * .0115 * k, y - .007 * k, .0135, 'z'); cyl(g, .0027 * k, .004, M.hole, x + s * .0095 * k, y - .017 * k, .0135, 'z'); } };
const plate = (g, w, h) => { soft(g, w, h, .012, .005, M.poly, 0, 0, .006); box(g, w - .022, h - .026, .003, M.polyDim, 0, 0, .0115); };
const outlet = (g, big) => { plate(g, .15, .09); pins(g, -.025, 0, big ? 1.25 : 1); rocker(g, .044, .003, .026); cyl(g, .002, .003, M.led, .044, -.03, .014, 'z'); };
export const FITTINGS = {
  board(g) { plate(g, .29, .15); for (let i = 0; i < 6; i++) rocker(g, -.115 + i * .025, .034); for (let i = 0; i < 6; i++) rocker(g, -.115 + i * .025, -.034); box(g, .002, .12, .004, M.polyDim, .035, 0, .013); pins(g, .065, .028); rocker(g, .112, .03); cyl(g, .021, .014, M.poly, .085, -.034, .019, 'z'); cyl(g, .003, .003, M.dark, .085, -.02, .027, 'z'); },
  bedsock: g => outlet(g), sock6: g => outlet(g), sock16: g => outlet(g, true), fridge: g => outlet(g, true), tv: g => outlet(g),
  light(g, p, room) { if (['bathroom', 'balcony', 'store', 'pooja', 'passage', 'stairs', 'kitchen'].includes(room?.type)) { cyl(g, .1, .03, M.poly, 0, 0, .015, 'z'); const b = add(g, new T.SphereGeometry(.085, 24, 12), M.glow, 0, 0, .03); b.scale.z = .5; b.castShadow = false; return; } soft(g, 1.1, .035, .04, .01, M.poly, 0, 0, .02); const t = soft(g, 1.06, .026, .02, .01, M.glow, 0, -.002, .042); t.castShadow = false; },
  mirror(g) { soft(g, .5, .04, .06, .01, M.steel, 0, 0, .03); const t = soft(g, .46, .012, .045, .005, M.glow, 0, -.023, .034); t.castShadow = false; box(g, .56, .72, .02, M.alu, 0, -.45, .01); box(g, .54, .7, .003, M.mirror, 0, -.45, .0215); },
  ac(g, p, room) { outlet(g, true); const y = Math.min(room.H - p.v - .2, .28); if (y < .2) return; soft(g, .88, .29, .21, .035, M.poly, 0, y, .108); box(g, .8, .035, .06, M.dark, 0, y - .13, .17); const f = soft(g, .8, .05, .008, .003, M.poly, 0, y - .118, .212); f.rotation.x = -.5; box(g, .86, .002, .002, M.polyDim, 0, y - .06, .214); cyl(g, .002, .002, M.led, .36, y - .04, .2145, 'z'); },
  geyser(g, p, room) { outlet(g, true); const h = .46, y = .1 + h / 2; if (p.v + y + h / 2 > room.H) return; cyl(g, .19, h, M.poly, 0, y, .21); for (const s of [-1, 1]) { const c = add(g, new T.SphereGeometry(.19, 28, 8, 0, 6.29, 0, Math.PI / 2), M.poly, 0, y + s * h / 2, .21); c.scale.y = s * .2; } cyl(g, .191, .012, M.steel, 0, y - .13, .21); cyl(g, .008, .003, M.led, 0, y - .17, .4, 'z'); for (const s of [-.07, .07]) cyl(g, .009, .16, M.chrome, s, .04, .2); },
  exhaust(g) { soft(g, .28, .28, .03, .012, M.poly, 0, 0, .015); cyl(g, .115, .02, M.dark, 0, 0, .024, 'z'); for (let i = 0; i < 5; i++) { const b = box(g, .1, .05, .004, M.polyDim, Math.cos(i * 1.257) * .058, Math.sin(i * 1.257) * .058, .036); b.rotation.set(.35, 0, i * 1.257); } cyl(g, .028, .03, M.poly, 0, 0, .034, 'z'); for (const r of [.05, .08, .112]) { add(g, new T.TorusGeometry(r, .002, 6, 32), M.poly, 0, 0, .047); } },
  chimney(g, p, room) { outlet(g); const b = -.55; box(g, .6, .06, .46, M.steel, 0, b, .235); const t = add(g, new T.CylinderGeometry(.17, .42, .2, 4, 1), M.steel, 0, b + .13, .2); t.rotation.y = Math.PI / 4; t.scale.z = .7; const top = room.H - p.v; box(g, .22, top - b - .24, .2, M.steel, .0, (top + b + .24) / 2, .13).visible = false; box(g, .5, .004, .36, M.alu, 0, b - .032, .24); },
};
Object.assign(FITTINGS, {
  db(g) { soft(g, .42, .46, .05, .01, M.poly, 0, 0, .025); box(g, .36, .38, .004, M.polyDim, 0, 0, .052); for (const [y, n] of [[.09, 9], [-.08, 9]]) { box(g, .34, .085, .012, M.poly, 0, y, .058); for (let i = 0; i < n; i++) { box(g, .032, .078, .014, M.poly, -.15 + i * .0375, y, .064); box(g, .013, .024, .014, i < 2 && y > 0 ? M.led : M.breaker, -.15 + i * .0375, y + .008, .074); } } cyl(g, .006, .01, M.dark, .19, 0, .055, 'z'); },
  washer: g => outlet(g, true), motor(g) { soft(g, .16, .2, .07, .012, M.polyDim, 0, 0, .035); for (const [y, mat] of [[.035, M.breaker], [-.035, M.led]]) cyl(g, .022, .02, mat, 0, y, .078, 'z'); }, ro: g => outlet(g), outsock(g) { outlet(g); const l = soft(g, .16, .1, .035, .01, M.glass, 0, 0, .03); l.castShadow = false; }, inverter: g => outlet(g, true),
  wifi(g) { plate(g, .15, .09); for (const x of [-.03, .03]) { box(g, .018, .014, .003, M.hole, x, 0, .0135); box(g, .026, .024, .002, M.polyDim, x, 0, .0125); } },
  bell(g) { soft(g, .11, .09, .04, .012, M.poly, 0, 0, .02); for (let i = -2; i < 3; i++) box(g, .06, .004, .002, M.dark, 0, i * .012, .041); },
  sw2(g) { plate(g, .09, .09); rocker(g, 0, 0, .026, .05); },
});
export function fan(g) {
  cyl(g, .05, .05, M.poly, 0, -.025, 0, 'y', .06); cyl(g, .011, .24, M.poly, 0, -.15, 0); cyl(g, .1, .07, M.poly, 0, -.3, 0, 'y', .085); cyl(g, .085, .03, M.polyDim, 0, -.35, 0, 'y', .1);
  const s = new T.Shape(); s.moveTo(.13, -.045); s.quadraticCurveTo(.35, -.075, .6, -.062); s.quadraticCurveTo(.625, 0, .6, .055); s.quadraticCurveTo(.35, .05, .13, .035); s.closePath();
  const geo = new T.ExtrudeGeometry(s, { depth: .006, bevelEnabled: false }); geo.rotateX(-Math.PI / 2);
  for (let i = 0; i < 3; i++) { const h = new T.Group(); h.position.y = -.31; h.rotation.y = i * 2.0944 + .3; g.add(h); const b = add(h, geo, M.poly); b.rotation.x = .16; box(h, .12, .008, .03, M.steel, .11, .002, 0); }
}
// Conduit lying in a channel cut in the wall.
export function conduit(g, s, mat, r, channel = true) {
  const a = Math.abs(s.u1 - s.u0), b = Math.abs(s.v1 - s.v0), x = (s.u0 + s.u1) / 2, y = (s.v0 + s.v1) / 2, across = a > b;
  if (channel) { const c = box(g, a + r * 4, b + r * 4, .004, M.groove, x, y, .002); c.castShadow = false; }
  cyl(g, r, Math.max(a, b), mat, x, y, mat === M.hot ? -.001 : -.002, across ? 'x' : 'y');
  for (const [u, v] of [[s.u0, s.v0], [s.u1, s.v1]]) add(g, new T.SphereGeometry(r * 1.12, 12, 8), mat, u, v, -.002);
}
