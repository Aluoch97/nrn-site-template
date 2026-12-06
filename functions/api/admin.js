// The editor's server side. GET says whether /admin is switched on; everything else is a POST {action, ...} that needs the
// token from signing in (sent as "Authorization: Bearer <token>"). Requests from another website are refused.
import { json } from '../_lib/util.js';
import { adminOn, login, signedIn } from '../_lib/auth.js';
import { getContent, saveContent, listHistory, restore } from '../_lib/store.js';

const sameSite = (request) => {
  const o = request.headers.get('origin');
  return !o || o === new URL(request.url).origin;
};

export async function onRequest({ request, env }) {
  if (request.method === 'GET') return json({ on: adminOn(env), media: Boolean(env.MEDIA) });
  if (request.method !== 'POST') return json({ ok: false, message: 'Method not allowed' }, 405);
  if (!sameSite(request)) return json({ ok: false, message: 'Not allowed from another site.' }, 403);
  if (!adminOn(env)) return json({ ok: false, message: 'The editor is not switched on yet.' }, 503);
  if (Number(request.headers.get('content-length') || 0) > 400000) return json({ ok: false, message: 'That is too much to save at once.' }, 413);
  let body;
  try { body = await request.json(); } catch { return json({ ok: false, message: 'Bad request.' }, 400); }
  const action = String(body?.action || '');

  if (action === 'login') {
    const r = await login(request, env, body.password);
    return json(r, r.ok ? 200 : (r.locked ? 429 : 401));
  }
  if (!(await signedIn(request, env))) return json({ ok: false, signedOut: true, message: 'Please sign in again.' }, 401);

  if (action === 'get') { const r = await getContent(env); return json({ ok: true, content: r.content, at: r.at }); }
  if (action === 'save') {
    const r = await saveContent(env, body.content, { expectAt: typeof body.at === 'number' ? body.at : undefined });
    if (r.conflict) return json({ ok: false, conflict: true, message: 'Someone else saved changes while you were editing. Reload to see them, then make your change again.' }, 409);
    return json(r);
  }
  if (action === 'history') return json({ ok: true, history: await listHistory(env) });
  if (action === 'restore') { const r = await restore(env, body.id); return json(r, r.ok ? 200 : 404); }
  if (action === 'check') return json({ ok: true });
  return json({ ok: false, message: 'Unknown action.' }, 400);
}
