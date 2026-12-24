// Tiny local server: node serve.js, then open http://localhost:5188
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
const root = import.meta.dirname, types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
http.createServer(async (q, a) => {
  try {
    const p = path.join(root, decodeURIComponent(new URL(q.url, 'http://x').pathname).replace(/\/$/, '/index.html'));
    if (!p.startsWith(root + path.sep) || !types[path.extname(p)] || p.startsWith(path.join(root, 'android'))) throw 0;
    const body = await readFile(p);
    a.writeHead(200, { 'content-type': types[path.extname(p)], 'cache-control': 'no-store' }).end(body);
  } catch { a.writeHead(404).end('Not found'); }
}).listen(5188, '127.0.0.1', () => console.log('http://localhost:5188'));
