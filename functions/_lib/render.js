// Draws the public pages from the content document. Every piece of text the client typed goes through esc(), and every
// link was already checked by content.js, so nothing typed in /admin can run as code on the site.
import { esc } from './util.js';
import { SECTIONS } from './content.js';

const img = (id, size) => `/media/${id}-${size}.jpg`;
const picture = (id, alt, cls = '', sizes = '100vw', loading = 'lazy') => id
  ? `<img class="${cls}" src="${img(id, 1600)}" srcset="${img(id, 640)} 640w, ${img(id, 1600)} 1600w" sizes="${sizes}" alt="${esc(alt)}" loading="${loading}" decoding="async">`
  : '';
const outside = (href) => /^https:/.test(href) ? ' target="_blank" rel="noopener noreferrer"' : '';
const a = (href, label, cls = '') => `<a${cls ? ` class="${cls}"` : ''} href="${esc(href)}"${outside(href)}>${esc(label)}</a>`;

// Paragraphs: an empty line starts a new paragraph, **stars** make bold. Escaped first, then the marks become tags.
export function paras(t) {
  return String(t || '').split(/\n{2,}/).map((p) => p.trim()).filter(Boolean)
    .map((p) => `<p>${esc(p).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').replace(/\n/g, '<br>')}</p>`).join('');
}

const niceDate = (d, opts = { month: 'short', day: 'numeric', year: 'numeric' }) =>
  new Date(d + 'T12:00:00Z').toLocaleDateString('en-US', { ...opts, timeZone: 'UTC' });

export function today(tz, now = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
}

// Text colour for buttons in the client's accent colour: white or near-black, whichever reads better (WCAG contrast).
export function onAccent(hex) {
  const ch = (i) => { const v = parseInt(hex.slice(i, i + 2), 16) / 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  const L = 0.2126 * ch(1) + 0.7152 * ch(3) + 0.0722 * ch(5);
  return (1.05) / (L + 0.05) >= (L + 0.05) / 0.05 ? '#ffffff' : '#111111';
}

const ytCard = (v) => `<figure class="video">
  <button type="button" class="yt" data-yt="${esc(v.yt)}" aria-label="Play video${v.title ? ': ' + esc(v.title) : ''}">
    <img src="https://i.ytimg.com/vi/${esc(v.yt)}/hqdefault.jpg" alt="" loading="lazy" width="480" height="360"><span class="play" aria-hidden="true"></span>
  </button>${v.title ? `<figcaption>${esc(v.title)}</figcaption>` : ''}</figure>`;

const more = (id, label, show) => show ? `<p class="more"><a href="/${id}">${esc(label)}</a></p>` : '';

// Each section: (content, full page?, today) -> HTML, or '' when there is nothing to show yet.
const DRAW = {
  about(c, full) {
    const ab = c.about;
    if (!ab.short && !ab.long) return '';
    const body = full ? paras(ab.short) + paras(ab.long) : paras(ab.short || ab.long.split(/\n{2,}/)[0]);
    return `<div class="about${ab.photo ? ' has-photo' : ''}">${ab.photo ? picture(ab.photo, `${c.site.name}`, 'about-photo', '(min-width: 800px) 360px, 100vw') : ''}<div class="prose">${body}</div></div>${more('about', 'Read more', !full && ab.long)}`;
  },
  music(c, full) {
    const m = c.music;
    if (!m.intro && !m.featured && !m.links.length) return '';
    return `${m.intro ? `<div class="prose">${paras(m.intro)}</div>` : ''}
      ${m.featured ? `<div class="featured">${ytCard({ yt: m.featured, title: '' })}</div>` : ''}
      ${m.links.length ? `<ul class="pills">${m.links.map((l) => `<li>${a(l.href, l.label, 'pill')}</li>`).join('')}</ul>` : ''}`;
  },
  services(c, full) {
    if (!c.services.length) return '';
    return `<ul class="cards">${c.services.map((s) => `<li class="card">${s.photo ? picture(s.photo, s.name, 'card-photo', '(min-width: 800px) 33vw, 100vw') : ''}
      <h3>${esc(s.name)}</h3>${s.price ? `<p class="price">${esc(s.price)}</p>` : ''}${s.text ? `<div class="prose">${paras(s.text)}</div>` : ''}</li>`).join('')}</ul>`;
  },
  videos(c, full) {
    if (!c.videos.length) return '';
    const shown = full ? c.videos : c.videos.slice(0, 2);
    return `<div class="videos">${shown.map(ytCard).join('')}</div>${more('videos', 'All videos', !full && c.videos.length > 2)}`;
  },
  shows(c, full, day) {
    if (!c.shows.length) return '';
    const up = c.shows.filter((s) => s.date >= day).sort((x, y) => x.date.localeCompare(y.date));
    const past = c.shows.filter((s) => s.date < day).sort((x, y) => y.date.localeCompare(x.date));
    const row = (s, upcoming) => `<li class="show"><time datetime="${s.date}"><b>${esc(niceDate(s.date, { month: 'short', day: 'numeric' }))}</b><span>${s.date.slice(0, 4)}</span></time>
      <div><p class="show-t">${esc(s.title || s.venue)}</p><p class="show-w">${esc([s.title ? s.venue : '', s.city].filter(Boolean).join(' · '))}</p></div>
      ${upcoming && s.tickets ? a(s.tickets, 'Tickets', 'btn small') : ''}</li>`;
    const upList = up.length ? `<ul class="shows">${(full ? up : up.slice(0, 3)).map((s) => row(s, true)).join('')}</ul>` : '<p class="muted">No upcoming shows right now. Check back soon.</p>';
    const pastList = full && past.length ? `<h3 class="sub">Past shows</h3><ul class="shows past">${past.map((s) => row(s, false)).join('')}</ul>` : '';
    return upList + pastList + more('shows', past.length && !full ? 'All shows, including past ones' : 'All upcoming shows', !full && (up.length > 3 || past.length));
  },
  photos(c, full) {
    if (!c.photos.length) return '';
    const shown = full ? c.photos : c.photos.slice(0, 6);
    return `<ul class="photos">${shown.map((p) => `<li><a href="${img(p.src, 1600)}">${picture(p.src, p.alt, '', '(min-width: 800px) 33vw, 50vw')}</a></li>`).join('')}</ul>${more('photos', 'All photos', !full && c.photos.length > 6)}`;
  },
  reviews(c, full) {
    if (!c.reviews.length) return '';
    const shown = full ? c.reviews : c.reviews.slice(0, 3);
    return `<ul class="reviews">${shown.map((r) => `<li><blockquote><div class="prose">${paras(r.text)}</div></blockquote><p class="who">${esc(r.name)}${r.detail ? `<span>, ${esc(r.detail)}</span>` : ''}</p></li>`).join('')}</ul>${more('reviews', 'All reviews', !full && c.reviews.length > 3)}`;
  },
  press(c, full) {
    if (!c.press.length) return '';
    const sorted = [...c.press].sort((x, y) => (y.date || '').localeCompare(x.date || ''));
    const shown = full ? sorted : sorted.slice(0, 3);
    return `<ul class="press">${shown.map((p) => `<li>${a(p.href, p.title)}<span class="muted">${esc([p.outlet, p.date ? niceDate(p.date) : ''].filter(Boolean).join(' · '))}</span></li>`).join('')}</ul>${more('press', 'All press', !full && c.press.length > 3)}`;
  },
  contact(c) {
    const s = c.site;
    const rows = [
      s.email && `<li><span class="lbl">E-mail</span>${a('mailto:' + s.email, s.email)}</li>`,
      s.phone && `<li><span class="lbl">Phone</span>${a('tel:' + s.phone.replace(/[^\d+]/g, ''), s.phone)}</li>`,
      s.location && `<li><span class="lbl">Where</span><span>${esc(s.location)}</span></li>`,
      s.hours && `<li><span class="lbl">Hours</span><span>${esc(s.hours).replace(/\n/g, '<br>')}</span></li>`,
    ].filter(Boolean).join('');
    if (!rows && !c.contact.text) return '';
    return `${c.contact.text ? `<div class="prose">${paras(c.contact.text)}</div>` : ''}${rows ? `<ul class="contact">${rows}</ul>` : ''}
      ${s.email ? `<p>${a('mailto:' + s.email, 'Send an e-mail', 'btn')}</p>` : ''}`;
  },
};

export const visibleSections = (c, day) => c.sections.filter((s) => s.on && SECTIONS[s.id].kinds.includes(c.site.kind) && DRAW[s.id](c, true, day));

function jsonLd(c, origin) {
  const s = c.site;
  const data = {
    '@context': 'https://schema.org',
    '@type': s.kind === 'artist' ? 'MusicGroup' : 'Organization',
    name: s.name, url: origin + '/',
    ...(s.description ? { description: s.description } : {}),
    ...(s.logo ? { logo: origin + img(s.logo, 640) } : {}),
    ...(s.email ? { email: s.email } : {}),
    ...(s.socials.length ? { sameAs: s.socials.map((x) => x.href).filter((h) => h.startsWith('https:')) } : {}),
  };
  return JSON.stringify(data).replace(/</g, '\\u003c');
}

const ICON = {
  menu: '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
};

function layout(c, { title, description, path, origin, main, status = 200, noindex = false, day }) {
  const s = c.site;
  const nav = visibleSections(c, day);
  const navLinks = [`<a href="/"${path === '/' ? ' aria-current="page"' : ''}>Home</a>`]
    .concat(nav.map((x) => `<a href="/${x.id}"${path === '/' + x.id ? ' aria-current="page"' : ''}>${esc(x.title)}</a>`)).join('');
  const socials = s.socials.length ? `<ul class="socials">${s.socials.map((x) => `<li>${a(x.href, x.label)}</li>`).join('')}</ul>` : '';
  const canonical = origin + path;
  const share = s.hero ? origin + img(s.hero, 1600) : (s.logo ? origin + img(s.logo, 640) : '');
  return `<!doctype html>
<html lang="en" data-theme="${s.theme}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
${noindex ? '<meta name="robots" content="noindex">' : `<link rel="canonical" href="${esc(canonical)}">`}
<meta property="og:type" content="website">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${esc(canonical)}">
${share ? `<meta property="og:image" content="${esc(share)}"><meta name="twitter:card" content="summary_large_image">` : '<meta name="twitter:card" content="summary">'}
${s.logo ? `<link rel="icon" href="${img(s.logo, 640)}">` : '<link rel="icon" href="/assets/icon.svg" type="image/svg+xml">'}
<link rel="stylesheet" href="/assets/site.css">
<style>:root{--accent:${s.accent};--on-accent:${onAccent(s.accent)}}</style>
<script type="application/ld+json">${jsonLd(c, origin)}</script>
<script src="/assets/site.js" defer></script>
</head>
<body>
<a class="skip" href="#main">Skip to content</a>
<header class="top">
  <a class="brand" href="/">${s.logo ? `<img src="${img(s.logo, 640)}" alt="" width="40" height="40">` : ''}<span>${esc(s.name)}</span></a>
  <details class="menu"><summary aria-label="Menu">${ICON.menu}<span>Menu</span></summary><nav aria-label="Main">${navLinks}</nav></details>
  <nav class="wide" aria-label="Main">${navLinks}</nav>
</header>
<main id="main">${main}</main>
<footer class="foot">
  ${socials}
  <p>© ${new Date().getFullYear()} ${esc(s.name)}</p>
  ${s.credit ? '<p class="credit">Site by <a href="https://www.nrnszn.com/" target="_blank" rel="noopener noreferrer">NuRenaissance Media</a></p>' : ''}
</footer>
</body>
</html>`;
}

const sectionBlock = (c, sec, day, full = false) =>
  `<section class="sec sec-${sec.id}" id="${sec.id}" aria-labelledby="h-${sec.id}"><div class="wrap">
    <h2 id="h-${sec.id}">${full ? '' : `<a href="/${sec.id}">`}${esc(sec.title)}${full ? '' : '</a>'}</h2>${DRAW[sec.id](c, false, day)}</div></section>`;

export function renderPage(c, path, origin, now = new Date()) {
  const s = c.site;
  const day = today(s.timezone, now);
  const desc = s.description || s.tagline || `The official website of ${s.name}.`;
  if (path === '/') {
    const hero = `<section class="hero${s.hero ? ' has-img' : ''}">${s.hero ? picture(s.hero, '', 'hero-img', '100vw', 'eager') : ''}
      <div class="wrap hero-in"><h1>${esc(s.name)}</h1>${s.tagline ? `<p class="tagline">${esc(s.tagline)}</p>` : ''}
      ${s.ctaLabel && s.ctaHref ? `<p>${a(s.ctaHref, s.ctaLabel, 'btn big')}</p>` : ''}</div></section>`;
    const body = visibleSections(c, day).map((sec) => sectionBlock(c, sec, day)).join('');
    return { status: 200, html: layout(c, { title: s.tagline ? `${s.name} | ${s.tagline}`.slice(0, 70) : s.name, description: desc, path, origin, main: hero + body, day }) };
  }
  const id = path.replace(/^\/|\/$/g, '');
  const sec = visibleSections(c, day).find((x) => x.id === id);
  if (sec) {
    const main = `<div class="wrap page"><h1>${esc(sec.title)}</h1>${DRAW[sec.id](c, true, day)}</div>`;
    return { status: 200, html: layout(c, { title: `${sec.title} | ${s.name}`, description: `${sec.title}: ${desc}`.slice(0, 165), path: '/' + id, origin, main, day }) };
  }
  const main = `<div class="wrap page"><h1>Page not found</h1><p>There is no page at this address. It may have moved.</p><p><a class="btn" href="/">Go to the home page</a></p></div>`;
  return { status: 404, html: layout(c, { title: `Page not found | ${s.name}`, description: desc, path, origin, main, noindex: true, day }) };
}

export function sitemap(c, origin, now = new Date()) {
  const day = today(c.site.timezone, now);
  const paths = ['/'].concat(visibleSections(c, day).map((s) => '/' + s.id));
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${paths.map((p) => `<url><loc>${esc(origin + p)}</loc></url>`).join('')}</urlset>`;
}
