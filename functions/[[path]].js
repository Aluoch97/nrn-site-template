// Every public page (/, /about, /shows ...) plus /sitemap.xml and /robots.txt. Pages are drawn from the saved content on
// each visit, so a change saved in /admin shows at once with no rebuild. Static files (/assets, /admin) never reach here
// (see public/_routes.json).
import { getContent } from './_lib/store.js';
import { renderPage, sitemap } from './_lib/render.js';

const HTML = { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=0, must-revalidate' };

export async function onRequest({ request, env }) {
  const u = new URL(request.url);
  if (request.method !== 'GET' && request.method !== 'HEAD') return new Response('Method not allowed', { status: 405, headers: { allow: 'GET, HEAD' } });
  if (u.pathname === '/admin') return Response.redirect(u.origin + '/admin/', 301);
  if (u.pathname.length > 1 && u.pathname.endsWith('/')) return Response.redirect(u.origin + u.pathname.replace(/\/+$/, '') + u.search, 301);
  let content;
  try { ({ content } = await getContent(env)); }
  catch { const { starter } = await import('./_lib/content.js'); content = starter(env.SITE_KIND); }
  if (u.pathname === '/robots.txt') return new Response(`User-agent: *\nDisallow: /admin/\nDisallow: /api/\nSitemap: ${u.origin}/sitemap.xml\n`, { headers: { 'content-type': 'text/plain; charset=utf-8' } });
  if (u.pathname === '/sitemap.xml') return new Response(sitemap(content, u.origin), { headers: { 'content-type': 'application/xml; charset=utf-8' } });
  const { status, html } = renderPage(content, u.pathname, u.origin);
  return new Response(request.method === 'HEAD' ? null : html, { status, headers: HTML });
}
