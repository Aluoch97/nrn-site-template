// The whole site is ONE content document (saved in the D1 database by /admin). This file says what it may contain, cleans
// anything sent to it (so a mistake or a bad actor can never store something that breaks the site), and holds the starter
// content a new site shows before the client has edited anything.

export const KINDS = ['artist', 'business'];

// Every kind of section the template can show. `kinds` says which kind of site offers it in /admin.
export const SECTIONS = {
  about: { title: 'About', kinds: ['artist', 'business'] },
  music: { title: 'Music', kinds: ['artist'] },
  services: { title: 'Services', kinds: ['business'] },
  videos: { title: 'Videos', kinds: ['artist', 'business'] },
  shows: { title: 'Shows', kinds: ['artist'] },
  photos: { title: 'Photos', kinds: ['artist', 'business'] },
  reviews: { title: 'Reviews', kinds: ['business'] },
  press: { title: 'Press', kinds: ['artist', 'business'] },
  contact: { title: 'Contact', kinds: ['artist', 'business'] },
};

export const DEFAULT_ORDER = {
  artist: ['music', 'about', 'videos', 'shows', 'photos', 'press', 'contact'],
  business: ['services', 'about', 'photos', 'reviews', 'videos', 'press', 'contact'],
};

export const LIMITS = { links: 20, socials: 12, videos: 50, shows: 200, press: 100, photos: 60, services: 40, reviews: 40 };

// ---- cleaners ----------------------------------------------------------------------------------------------------------
export const text = (v, max = 200) => String(v ?? '')
  .replace(/\r\n?/g, '\n')
  .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f‪-‮⁦-⁩]/g, '')
  .replace(/\n{3,}/g, '\n\n')
  .trim()
  .slice(0, max);
const line = (v, max = 200) => text(v, max).replace(/\s*\n\s*/g, ' ');

// A link people can type the way they think of it ("instagram.com/me", "me@mail.com", "615-555-0100" for phone fields).
// Only https web addresses, e-mail, phone and paths on this site are kept; anything else (javascript:, data:, http:) is dropped.
export function url(v) {
  let s = line(v, 500);
  if (!s) return '';
  if (/^mailto:[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/i.test(s)) return s;
  if (/^tel:\+?[0-9 ().-]{3,24}$/.test(s)) return s.replace(/\s/g, '');
  if (/^\/(?!\/)[A-Za-z0-9\-._~/#?=&%]*$/.test(s)) return s;
  if (/^#[A-Za-z0-9-]{1,40}$/.test(s)) return s;
  if (/^[^\s@<>"/:]+@[^\s@<>"/:]+\.[a-z]{2,}$/i.test(s)) return 'mailto:' + s;
  if (!/^[a-z][a-z0-9+.-]*:/i.test(s) && /^[a-z0-9-]+(\.[a-z0-9-]+)+(\/|$|\?)/i.test(s)) s = 'https://' + s;
  try {
    const u = new URL(s);
    if (u.protocol !== 'https:' || u.username || u.password || !u.hostname.includes('.')) return '';
    return u.href;
  } catch { return ''; }
}

export const email = (v) => { const s = line(v, 120).replace(/^mailto:/i, ''); return /^[^\s@<>"/:]+@[^\s@<>"/:]+\.[a-z]{2,}$/i.test(s) ? s : ''; };
export const phone = (v) => { const s = line(v, 30); return /^\+?[0-9 ().-]{7,24}$/.test(s) ? s : ''; };
export const date = (v) => { const s = line(v, 10); if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return ''; const d = new Date(s + 'T12:00:00Z'); return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s ? s : ''; };
export const color = (v, dflt) => { const s = line(v, 7); return /^#[0-9a-f]{6}$/i.test(s) ? s.toLowerCase() : dflt; };
export const image = (v) => { const s = line(v, 40); return /^img\/[0-9a-f]{16}$/.test(s) ? s : ''; };

// A YouTube video id from any of the ways people copy a link (watch, youtu.be, shorts, embed, live), or the bare id.
export function youtube(v) {
  const s = line(v, 300);
  if (/^[A-Za-z0-9_-]{11}$/.test(s)) return s;
  try {
    const u = new URL(/^https?:\/\//i.test(s) ? s : 'https://' + s);
    const host = u.hostname.replace(/^(www|m|music)\./, '');
    if (host === 'youtu.be') return /^[A-Za-z0-9_-]{11}$/.test(u.pathname.slice(1, 12)) ? u.pathname.slice(1, 12) : '';
    if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
      const id = u.searchParams.get('v') || (u.pathname.match(/^\/(?:shorts|embed|live)\/([A-Za-z0-9_-]{11})/) || [])[1] || '';
      return /^[A-Za-z0-9_-]{11}$/.test(id) ? id : '';
    }
  } catch { /* not a link */ }
  return '';
}

const list = (v, max, fn) => (Array.isArray(v) ? v : []).slice(0, max).map(fn).filter(Boolean);
const link = (x) => { const label = line(x?.label, 40), href = url(x?.href); return label && href ? { label, href } : null; };

function validTz(tz) { try { new Intl.DateTimeFormat('en-US', { timeZone: tz }); return true; } catch { return false; } }

export function clean(input, fallbackKind = 'artist') {
  const c = input && typeof input === 'object' ? input : {};
  const s = c.site || {};
  const kind = KINDS.includes(s.kind) ? s.kind : (KINDS.includes(fallbackKind) ? fallbackKind : 'artist');
  const tz = line(s.timezone, 60);
  const site = {
    kind,
    name: line(s.name, 80) || 'Your name',
    tagline: line(s.tagline, 160),
    description: line(s.description, 165),
    theme: s.theme === 'light' || s.theme === 'dark' ? s.theme : (kind === 'artist' ? 'dark' : 'light'),
    accent: color(s.accent, kind === 'artist' ? '#c8175f' : '#1d4ed8'),
    logo: image(s.logo),
    hero: image(s.hero),
    ctaLabel: line(s.ctaLabel, 40),
    ctaHref: url(s.ctaHref),
    email: email(s.email),
    phone: phone(s.phone),
    location: line(s.location, 120),
    hours: text(s.hours, 300),
    timezone: tz && validTz(tz) ? tz : 'America/New_York',
    socials: list(s.socials, LIMITS.socials, link),
    credit: s.credit !== false,
  };

  const seen = new Set();
  const sections = [];
  for (const x of Array.isArray(c.sections) ? c.sections : []) {
    const id = String(x?.id || '');
    if (!SECTIONS[id] || seen.has(id)) continue;
    seen.add(id);
    sections.push({ id, on: x.on !== false, title: line(x.title, 40) || SECTIONS[id].title });
  }
  for (const id of DEFAULT_ORDER[kind]) if (!seen.has(id)) { seen.add(id); sections.push({ id, on: false, title: SECTIONS[id].title }); }
  for (const id of Object.keys(SECTIONS)) if (!seen.has(id) && SECTIONS[id].kinds.includes(kind)) sections.push({ id, on: false, title: SECTIONS[id].title });

  const a = c.about || {}, m = c.music || {};
  return {
    v: 1,
    site,
    sections,
    about: { short: text(a.short, 600), long: text(a.long, 8000), photo: image(a.photo) },
    music: { intro: text(m.intro, 600), featured: youtube(m.featured), links: list(m.links, LIMITS.links, link) },
    services: list(c.services, LIMITS.services, (x) => {
      const name = line(x?.name, 80);
      return name ? { name, price: line(x.price, 40), text: text(x.text, 800), photo: image(x.photo) } : null;
    }),
    videos: list(c.videos, LIMITS.videos, (x) => { const yt = youtube(x?.yt); return yt ? { yt, title: line(x.title, 120) } : null; }),
    shows: list(c.shows, LIMITS.shows, (x) => {
      const d = date(x?.date), title = line(x?.title, 120);
      return d && (title || x?.venue) ? { date: d, title, venue: line(x.venue, 120), city: line(x.city, 80), tickets: url(x.tickets) } : null;
    }),
    photos: list(c.photos, LIMITS.photos, (x) => { const src = image(x?.src); return src ? { src, alt: line(x.alt, 160) } : null; }),
    reviews: list(c.reviews, LIMITS.reviews, (x) => {
      const t = text(x?.text, 800), name = line(x?.name, 80);
      return t && name ? { text: t, name, detail: line(x.detail, 80) } : null;
    }),
    press: list(c.press, LIMITS.press, (x) => {
      const title = line(x?.title, 160), href = url(x?.href);
      return title && href ? { title, href, outlet: line(x.outlet, 80), date: date(x.date) } : null;
    }),
    contact: { text: text(c.contact?.text, 1200) },
  };
}

// What a brand-new site shows before anyone has edited it. Every line says where to change it, so a client who opens
// the site early understands what they are looking at.
export function starter(kind = 'artist') {
  const k = KINDS.includes(kind) ? kind : 'artist';
  const artist = k === 'artist';
  return clean({
    site: {
      kind: k,
      name: artist ? 'Your artist name' : 'Your business name',
      tagline: artist ? 'A line about your sound. Change it at /admin.' : 'One sentence on what you do and who it is for. Change it at /admin.',
      description: artist ? 'The official website of a new artist.' : 'The official website of a new business.',
      ctaLabel: artist ? 'Listen now' : 'Get in touch',
      ctaHref: artist ? '#music' : '#contact',
    },
    sections: DEFAULT_ORDER[k].map((id) => ({ id, on: ['about', 'contact', artist ? 'music' : 'services'].includes(id) })),
    about: {
      short: 'This is your short bio: two or three sentences that tell people who you are. Open /admin to write yours.',
      long: 'This is your full story. Write as much as you like, in paragraphs.\n\nLeave an empty line between paragraphs, and put **two stars** around words you want in bold.',
    },
    music: { intro: artist ? 'Add your streaming links in /admin, under Music.' : '' },
    services: artist ? [] : [{ name: 'Your first service', price: 'From $100', text: 'Describe what is included. Change it in /admin, under Services.' }],
    contact: { text: artist ? 'For bookings and press, send an e-mail.' : 'Questions or a quote? Send us a message.' },
  }, k);
}
