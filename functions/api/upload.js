// Photo uploads from /admin. The browser makes two JPEG sizes (1600 and 640 px wide) and sends each here:
// PUT /api/upload?id=<16 hex>&size=1600|640 with the sign-in token. Stored in the R2 bucket bound as MEDIA at
// img/<id>-<size>.jpg. Only real JPEG bytes are accepted, a file is never overwritten, and the size is capped.
import { json } from '../_lib/util.js';
import { signedIn } from '../_lib/auth.js';

export const MAX_BYTES = { 1600: 1_500_000, 640: 400_000 };

export async function onRequest({ request, env }) {
  if (request.method !== 'PUT') return json({ ok: false, message: 'Method not allowed' }, 405);
  const o = request.headers.get('origin');
  if (o && o !== new URL(request.url).origin) return json({ ok: false, message: 'Not allowed from another site.' }, 403);
  if (!(await signedIn(request, env))) return json({ ok: false, signedOut: true, message: 'Please sign in again.' }, 401);
  if (!env.MEDIA) return json({ ok: false, message: 'Photo storage is not connected yet (R2 binding MEDIA).' }, 503);
  const u = new URL(request.url);
  const id = u.searchParams.get('id') || '', size = u.searchParams.get('size') || '';
  if (!/^[0-9a-f]{16}$/.test(id) || !MAX_BYTES[size]) return json({ ok: false, message: 'Bad upload.' }, 400);
  const buf = await request.arrayBuffer();
  const b = new Uint8Array(buf);
  if (buf.byteLength > MAX_BYTES[size]) return json({ ok: false, message: 'That photo is too large.' }, 413);
  if (b.length < 4 || b[0] !== 0xff || b[1] !== 0xd8 || b[2] !== 0xff) return json({ ok: false, message: 'That is not a JPEG photo.' }, 415);
  const key = `img/${id}-${size}.jpg`;
  if (await env.MEDIA.head(key)) return json({ ok: false, message: 'That photo already exists.' }, 409);
  await env.MEDIA.put(key, buf, { httpMetadata: { contentType: 'image/jpeg', cacheControl: 'public, max-age=31536000, immutable' } });
  return json({ ok: true, image: `img/${id}` });
}
