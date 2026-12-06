import test from 'node:test';
import assert from 'node:assert/strict';
import { fakeD1 } from './_d1.mjs';
import { fakeR2 } from './_r2.mjs';
import * as admin from '../functions/api/admin.js';
import * as upload from '../functions/api/upload.js';
import * as media from '../functions/media/[[key]].js';
import * as pages from '../functions/[[path]].js';
import { resetSetupForTests, HISTORY_KEEP } from '../functions/_lib/store.js';
import { makeToken, checkToken, LOCK_MS } from '../functions/_lib/auth.js';

const PW = 'correct horse battery';
const mkEnv = (o = {}) => { resetSetupForTests(); return { DB: fakeD1(), MEDIA: fakeR2(), ADMIN_PASSWORD: PW, SITE_KIND: 'business', ...o }; };
const post = (env, body, { tok, origin, ip = '1.1.1.1' } = {}) => admin.onRequest({ env, request: new Request('https://site.com/api/admin', {
  method: 'POST', body: JSON.stringify(body),
  headers: { 'content-type': 'application/json', 'cf-connecting-ip': ip, ...(tok ? { authorization: 'Bearer ' + tok } : {}), ...(origin ? { origin } : {}) } }) });
const page = (env, path) => pages.onRequest({ env, request: new Request('https://site.com' + path) });
const jpeg = (n = 100) => { const b = new Uint8Array(n); b.set([0xff, 0xd8, 0xff, 0xe0]); return b; };

test('switched off without a password (or a short one), and says so', async () => {
  for (const env of [mkEnv({ ADMIN_PASSWORD: undefined }), mkEnv({ ADMIN_PASSWORD: 'short' }), mkEnv({ DB: undefined })]) {
    assert.deepEqual(await (await admin.onRequest({ env, request: new Request('https://site.com/api/admin') })).json(), { on: false, media: true });
    assert.equal((await post(env, { action: 'login', password: 'short' })).status, 503);
  }
});

test('sign in, then read and save; nothing works without the token, and another site is refused', async () => {
  const env = mkEnv();
  assert.equal((await post(env, { action: 'get' })).status, 401);
  const bad = await post(env, { action: 'login', password: 'nope' });
  assert.equal(bad.status, 401);
  assert.match((await bad.json()).message, /4 tries left/);
  const { token } = await (await post(env, { action: 'login', password: PW })).json();
  assert.ok(await checkToken(env, token));
  assert.equal((await post(env, { action: 'login', password: PW }, { origin: 'https://evil.com' })).status, 403);
  const g = await (await post(env, { action: 'get' }, { tok: token })).json();
  assert.equal(g.content.site.kind, 'business');
  assert.equal(g.at, 0);
  g.content.site.name = 'Acme <Plumbing>';
  const s = await (await post(env, { action: 'save', content: g.content, at: 0 }, { tok: token })).json();
  assert.ok(s.ok);
  const html = await (await page(env, '/')).text();
  assert.match(html, /<h1>Acme &lt;Plumbing&gt;<\/h1>/);
  assert.equal((await post(env, { action: 'save', content: g.content, at: 0 }, { tok: token })).status, 409, 'a save from an older copy is refused');
  assert.equal((await post(env, { action: 'save', content: g.content, at: s.at }, { tok: token, origin: 'https://evil.com' })).status, 403);
});

test('a changed password signs every device out; an expired or forged token is refused', async () => {
  const env = mkEnv();
  const tok = await makeToken(env);
  assert.ok(await checkToken(env, tok));
  assert.equal(await checkToken({ ...env, ADMIN_PASSWORD: 'a brand new password' }, tok), false);
  assert.equal(await checkToken(env, await makeToken(env, Date.now() - 31 * 86400000)), false);
  assert.equal(await checkToken(env, tok.replace(/.$/, (c) => (c === 'A' ? 'B' : 'A'))), false);
  assert.equal(await checkToken(env, '9999999999999.' + 'A'.repeat(43)), false);
});

test('five wrong passwords lock that address for 15 minutes, even with the right one; other addresses are fine', async () => {
  const env = mkEnv();
  for (let i = 0; i < 5; i++) await post(env, { action: 'login', password: 'wrong' + i });
  const r = await post(env, { action: 'login', password: PW });
  assert.equal(r.status, 429);
  assert.match((await r.json()).message, /Try again in 15 minutes/);
  assert.equal((await post(env, { action: 'login', password: PW }, { ip: '2.2.2.2' })).status, 200);
  await env.DB.prepare('UPDATE login_fails SET first = ?').bind(Date.now() - LOCK_MS - 1000).run();
  assert.equal((await post(env, { action: 'login', password: PW })).status, 200, 'unlocked after 15 minutes');
});

test('history keeps the newest saves, and putting an earlier one back works', async () => {
  const env = mkEnv();
  const { token } = await (await post(env, { action: 'login', password: PW })).json();
  let at = 0, first;
  for (let i = 1; i <= HISTORY_KEEP + 3; i++) {
    const g = (await (await post(env, { action: 'get' }, { tok: token })).json()).content;
    g.site.name = 'Name ' + i;
    const s = await (await post(env, { action: 'save', content: g, at }, { tok: token })).json();
    at = s.at;
  }
  const h = (await (await post(env, { action: 'history' }, { tok: token })).json()).history;
  assert.equal(h.length, HISTORY_KEEP);
  first = h[h.length - 1];
  const r = await (await post(env, { action: 'restore', id: first.id }, { tok: token })).json();
  assert.ok(r.ok);
  assert.equal(r.content.site.name, 'Name 4');
  assert.match((await (await page(env, '/')).text()), /<h1>Name 4<\/h1>/);
  assert.equal((await post(env, { action: 'restore', id: 99999 }, { tok: token })).status, 404);
});

test('photo upload: signed in only, real JPEG only, size capped, never overwritten; served with a long cache', async () => {
  const env = mkEnv();
  const tok = await makeToken(env);
  const put = (q, body, t = tok, origin) => upload.onRequest({ env, request: new Request('https://site.com/api/upload?' + q, { method: 'PUT', body, headers: { ...(t ? { authorization: 'Bearer ' + t } : {}), ...(origin ? { origin } : {}) } }) });
  const id = '0123456789abcdef';
  assert.equal((await put(`id=${id}&size=1600`, jpeg(), '')).status, 401);
  assert.equal((await put(`id=${id}&size=1600`, jpeg(), tok, 'https://evil.com')).status, 403);
  assert.equal((await put(`id=../x&size=1600`, jpeg())).status, 400);
  assert.equal((await put(`id=${id}&size=99`, jpeg())).status, 400);
  assert.equal((await put(`id=${id}&size=1600`, new TextEncoder().encode('<svg onload=alert(1)>'))).status, 415);
  assert.equal((await put(`id=${id}&size=640`, jpeg(500_000))).status, 413);
  assert.equal((await put(`id=${id}&size=1600`, jpeg())).status, 200);
  assert.equal((await put(`id=${id}&size=1600`, jpeg())).status, 409);
  const got = await media.onRequest({ env, request: new Request(`https://site.com/media/img/${id}-1600.jpg`), params: { key: ['img', `${id}-1600.jpg`] } });
  assert.equal(got.status, 200);
  assert.equal(got.headers.get('content-type'), 'image/jpeg');
  assert.match(got.headers.get('cache-control'), /immutable/);
  const miss = await media.onRequest({ env, request: new Request('https://site.com/media/x'), params: { key: ['..', 'secret'] } });
  assert.equal(miss.status, 404);
});

test('pages: starter content with no database, 404 for unknown pages, sitemap, robots, trailing slash and /admin redirects', async () => {
  const none = mkEnv({ DB: undefined, SITE_KIND: 'artist' });
  const home = await page(none, '/');
  assert.equal(home.status, 200);
  assert.match(await home.text(), /Your artist name/);
  assert.equal((await page(none, '/nothing-here')).status, 404);
  assert.match(await (await page(none, '/robots.txt')).text(), /Sitemap: https:\/\/site.com\/sitemap.xml/);
  assert.match(await (await page(none, '/sitemap.xml')).text(), /<urlset/);
  const r = await page(none, '/about/');
  assert.equal(r.status, 301);
  assert.equal(r.headers.get('location'), 'https://site.com/about');
  assert.equal((await page(none, '/admin')).headers.get('location'), 'https://site.com/admin/');
  const p = await pages.onRequest({ env: none, request: new Request('https://site.com/', { method: 'POST' }) });
  assert.equal(p.status, 405);
});
