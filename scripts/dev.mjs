// Runs the site on this computer with a throwaway database and photo store, the same way Cloudflare Pages runs it:
// static files from public/, then the functions. For trying changes and for the browser tests.
//   node scripts/dev.mjs [port]   (env: ADMIN_PASSWORD, SITE_KIND = artist | business)
import http from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { join, extname, normalize } from 'node:path';
import { fakeD1 } from '../tests/_d1.mjs';
import { fakeR2 } from '../tests/_r2.mjs';
import * as pages from '../functions/[[path]].js';
import * as admin from '../functions/api/admin.js';
import * as upload from '../functions/api/upload.js';
import * as media from '../functions/media/[[key]].js';
import * as mw from '../functions/_middleware.js';

const PORT = Number(process.argv[2] || process.env.PORT || 8788);
const env = {
  DB: process.env.NO_DB ? undefined : fakeD1(),
  MEDIA: fakeR2(),
  ADMIN_PASSWORD: process.env.ADMIN_PASSWORD ?? 'local-test-password',
  SITE_KIND: process.env.SITE_KIND || 'artist',
};
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.json': 'application/json' };
const PUBLIC = new URL('../public/', import.meta.url).pathname;

async function staticFile(path) {
  if (!/^\/(assets|admin)\//.test(path)) return null;
  let p = normalize(join(PUBLIC, decodeURIComponent(path)));
  if (!p.startsWith(PUBLIC)) return null;
  try { if ((await stat(p)).isDirectory()) p = join(p, 'index.html'); return new Response(await readFile(p), { headers: { 'content-type': TYPES[extname(p)] || 'application/octet-stream' } }); }
  catch { return null; }
}

function route(path) {
  if (path === '/api/admin') return [admin, {}];
  if (path === '/api/upload') return [upload, {}];
  if (path.startsWith('/media/')) return [media, { key: path.slice(7).split('/') }];
  return [pages, { path: path.slice(1).split('/') }];
}

http.createServer(async (req, res) => {
  const url = `http://localhost:${PORT}${req.url}`;
  const chunks = []; for await (const c of req) chunks.push(c);
  const request = new Request(url, { method: req.method, headers: { ...req.headers, 'cf-connecting-ip': '127.0.0.1' }, body: ['GET', 'HEAD'].includes(req.method) ? undefined : Buffer.concat(chunks) });
  const path = new URL(url).pathname;
  let out = await staticFile(path);
  if (!out) {
    const [mod, params] = route(path);
    out = await mw.onRequest({ request, env, params, next: () => mod.onRequest({ request, env, params }) }).catch((e) => new Response(String(e?.stack || e), { status: 500 }));
  }
  res.writeHead(out.status, Object.fromEntries(out.headers));
  res.end(Buffer.from(await out.arrayBuffer()));
}).listen(PORT, () => console.log(`Site running at http://localhost:${PORT}  (editor: /admin/, password: ${env.ADMIN_PASSWORD})`));
