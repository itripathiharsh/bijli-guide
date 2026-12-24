// Draws the app icon (no image library needed): node android/icons.mjs
import { deflateSync, crc32 } from 'node:zlib';
import { writeFileSync } from 'node:fs';
const bolt = [[58, 14], [26, 56], [47, 56], [40, 86], [74, 42], [52, 42]], root = import.meta.dirname + '/../';
const hit = (x, y) => { let c = false; for (let i = 0, j = 5; i < 6; j = i++) { const [a, b] = bolt[i], [p, q] = bolt[j]; if (b > y !== q > y && x < (p - a) * (y - b) / (q - b) + a) c = !c; } return c; };
function png(n) {
  const raw = Buffer.alloc((n * 3 + 1) * n), s = 4;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    let k = 0; for (let i = 0; i < s * s; i++) { const u = (x + (i % s + .5) / s) / n * 100, v = (y + ((i / s | 0) + .5) / s) / n * 100; if (hit(50 + (u - 50) / .8, 50 + (v - 50) / .8)) k++; }
    [[23, 238], [25, 144], [27, 88]].forEach(([a, b], c) => { raw[y * (n * 3 + 1) + 1 + x * 3 + c] = a + (b - a) * k / s / s; });
  }
  const part = (t, d) => { const b = Buffer.concat([Buffer.from(t), d]), o = Buffer.alloc(b.length + 8); o.writeUInt32BE(d.length); b.copy(o, 4); o.writeUInt32BE(crc32(b), b.length + 4); return o; };
  const head = Buffer.alloc(13); head.writeUInt32BE(n); head.writeUInt32BE(n, 4); head[8] = 8; head[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), part('IHDR', head), part('IDAT', deflateSync(raw)), part('IEND', Buffer.alloc(0))]);
}
for (const n of [192, 512]) writeFileSync(`${root}icons/${n}.png`, png(n));
writeFileSync(root + 'android/res/mipmap-xxhdpi/icon.png', png(144));
