import { tr } from './lang.js';
// Wall photos: shrink, straighten, convert.
import { homography, project, goodCorners } from './core.js';
const canvas = (w, h) => Object.assign(document.createElement('canvas'), { width: Math.max(1, Math.round(w)), height: Math.max(1, Math.round(h)) });
export async function shrink(file, max = 1600, quality = .82) {
  let bmp;
  try { bmp = await createImageBitmap(file); } catch { throw new Error(tr("This photo cannot be opened. Use a JPG or PNG file.", "यह फ़ोटो नहीं खुल रही है। JPG या PNG फ़ोटो दें।")); }
  const k = Math.min(1, max / Math.max(bmp.width, bmp.height)), c = canvas(bmp.width * k, bmp.height * k);
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height); bmp.close();
  return c.toDataURL('image/jpeg', quality);
}
export const loadImage = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error(tr("The photo cannot be opened.", "फ़ोटो नहीं खुल रही है।"))); i.src = src; });
// Pull the four marked corners out to a straight, front-on picture of the wall.
export function warp(src, q, W, H) {
  const h = homography(q.map(([x, y]) => [x * (src.width - 1), y * (src.height - 1)])), out = new ImageData(W, H), a = src.data, b = out.data, sw = src.width;
  for (let y = 0, o = 0; y < H; y++) for (let x = 0; x < W; x++, o += 4) {
    const [px, py] = project(h, (x + .5) / W, (y + .5) / H);
    const fx = Math.min(src.width - 1.001, Math.max(0, px)), fy = Math.min(src.height - 1.001, Math.max(0, py)), ix = fx | 0, iy = fy | 0, u = fx - ix, v = fy - iy, i = (iy * sw + ix) * 4;
    for (let c = 0; c < 3; c++) b[o + c] = (a[i + c] * (1 - u) + a[i + 4 + c] * u) * (1 - v) + (a[i + sw * 4 + c] * (1 - u) + a[i + sw * 4 + 4 + c] * u) * v;
    b[o + 3] = 255;
  }
  return out;
}
export async function flatten(photo, corners, aspect) {
  if (!goodCorners(corners)) throw new Error(tr("The corners are not valid. Place all four markers on the corners of the wall.", "कोने सही नहीं हैं। चारों निशान दीवार के कोनों पर रखें।"));
  const im = await loadImage(photo), c = canvas(im.naturalWidth, im.naturalHeight), g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(im, 0, 0);
  const W = aspect >= 1 ? 1024 : Math.round(1024 * aspect), H = Math.max(1, Math.round(W / aspect)), out = canvas(W, H);
  out.getContext('2d').putImageData(warp(g.getImageData(0, 0, c.width, c.height), corners, W, H), 0, 0);
  return out.toDataURL('image/jpeg', .85);
}
// A 0-100 grid over the straightened wall, numbered in a margin outside it, so nothing on the wall is covered.
export async function withGrid(url) {
  const im = await loadImage(url), W = im.naturalWidth, H = im.naturalHeight, pad = Math.round(Math.max(26, W / 28)), c = canvas(W + pad * 2, H + pad * 2), g = c.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(im, pad, pad); g.font = `bold ${Math.round(pad * .55)}px sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
  for (let i = 0; i <= 100; i += 5) {
    const x = pad + W * i / 100, y = pad + H * i / 100, big = i % 10 === 0; g.strokeStyle = big ? '#e0007a99' : '#e0007a44'; g.lineWidth = 1; g.beginPath(); g.moveTo(x, pad); g.lineTo(x, pad + H); g.moveTo(pad, y); g.lineTo(pad + W, y); g.stroke();
    if (big) { g.fillStyle = '#000'; for (const v of [pad / 2, H + pad * 1.5]) g.fillText(i, x, v); for (const u of [pad / 2, W + pad * 1.5]) g.fillText(i, u, y); }
  }
  return c.toDataURL('image/jpeg', .9);
}
export function toBlob(url) {
  const [head, data] = url.split(','), bin = atob(data), a = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i);
  return new Blob([a], { type: head.slice(5, head.indexOf(';')) });
}
