// The /admin sign-in. One password per site, kept ONLY as the Cloudflare secret ADMIN_PASSWORD (never in the code).
// Signing in gives the browser a token that lasts 30 days, signed with the password itself: changing the password in
// Cloudflare signs every device out. Five wrong passwords from one address lock sign-in from it for 15 minutes.
import { hmac, sameText } from './util.js';
import { setup } from './store.js';

export const TOKEN_DAYS = 30;
export const MAX_FAILS = 5;
export const LOCK_MS = 15 * 60 * 1000;

export const adminOn = (env) => Boolean(env.DB && typeof env.ADMIN_PASSWORD === 'string' && env.ADMIN_PASSWORD.length >= 10);

const sign = (env, exp) => hmac(env.ADMIN_PASSWORD, `admin.${exp}`);

export async function makeToken(env, now = Date.now()) {
  const exp = now + TOKEN_DAYS * 86400000;
  return `${exp}.${await sign(env, exp)}`;
}

export async function checkToken(env, token, now = Date.now()) {
  if (!adminOn(env) || typeof token !== 'string') return false;
  const m = token.match(/^(\d{13})\.([A-Za-z0-9_-]{43})$/);
  if (!m || Number(m[1]) < now) return false;
  return sameText(m[2], await sign(env, m[1]));
}

export const bearer = (request) => (request.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
export const signedIn = (request, env) => checkToken(env, bearer(request));

const ipOf = (request) => request.headers.get('cf-connecting-ip') || 'local';

export async function login(request, env, password, now = Date.now()) {
  await setup(env.DB);
  const ip = ipOf(request);
  const row = await env.DB.prepare('SELECT n, first FROM login_fails WHERE ip = ?').bind(ip).first();
  const fresh = row && now - row.first < LOCK_MS;
  if (fresh && row.n >= MAX_FAILS) {
    const mins = Math.max(1, Math.ceil((row.first + LOCK_MS - now) / 60000));
    return { ok: false, locked: true, message: `Too many wrong passwords. Try again in ${mins} minute${mins === 1 ? '' : 's'}.` };
  }
  if (await sameText(String(password ?? ''), env.ADMIN_PASSWORD)) {
    await env.DB.prepare('DELETE FROM login_fails WHERE ip = ?').bind(ip).run();
    return { ok: true, token: await makeToken(env, now) };
  }
  if (fresh) await env.DB.prepare('UPDATE login_fails SET n = n + 1 WHERE ip = ?').bind(ip).run();
  else await env.DB.prepare('INSERT INTO login_fails (ip, n, first) VALUES (?, 1, ?) ON CONFLICT(ip) DO UPDATE SET n = 1, first = excluded.first').bind(ip, now).run();
  const left = MAX_FAILS - ((fresh ? row.n : 0) + 1);
  return { ok: false, message: left > 0 ? `That password is not right. ${left} ${left === 1 ? 'try' : 'tries'} left.` : 'That password is not right. Sign-in is locked for 15 minutes.' };
}
