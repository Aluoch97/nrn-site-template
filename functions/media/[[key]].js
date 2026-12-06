// Serves uploaded photos from the R2 bucket MEDIA: /media/img/<id>-<size>.jpg. A photo's address never changes content,
// so browsers may keep it for a year.
export async function onRequest({ request, env, params }) {
  const key = [].concat(params.key || []).join('/');
  if (!/^img\/[0-9a-f]{16}-(1600|640)\.jpg$/.test(key) || !env.MEDIA) return new Response('Not found', { status: 404 });
  const obj = await env.MEDIA.get(key);
  if (!obj) return new Response('Not found', { status: 404 });
  return new Response(request.method === 'HEAD' ? null : obj.body, {
    headers: { 'content-type': 'image/jpeg', 'cache-control': 'public, max-age=31536000, immutable', 'x-content-type-options': 'nosniff' },
  });
}
