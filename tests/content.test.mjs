import test from 'node:test';
import assert from 'node:assert/strict';
import { clean, starter, url, youtube, SECTIONS } from '../functions/_lib/content.js';

test('links: https, e-mail, phone and site paths are kept; anything that could run code is dropped', () => {
  assert.equal(url('https://open.spotify.com/artist/x'), 'https://open.spotify.com/artist/x');
  assert.equal(url('instagram.com/someone'), 'https://instagram.com/someone');
  assert.equal(url('me@mail.com'), 'mailto:me@mail.com');
  assert.equal(url('/shows'), '/shows');
  assert.equal(url('#contact'), '#contact');
  for (const bad of ['javascript:alert(1)', 'JaVaScRiPt:alert(1)', 'data:text/html,<b>', 'http://insecure.com', '//evil.com', 'https://user:pw@x.com', 'vbscript:x', ' java\tscript:alert(1)']) assert.equal(url(bad), '', bad);
});

test('YouTube links in every common shape become the 11-letter id', () => {
  for (const l of ['https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=3', 'https://youtu.be/dQw4w9WgXcQ?si=abc', 'youtube.com/shorts/dQw4w9WgXcQ', 'https://m.youtube.com/watch?v=dQw4w9WgXcQ', 'https://www.youtube.com/embed/dQw4w9WgXcQ', 'dQw4w9WgXcQ'])
    assert.equal(youtube(l), 'dQw4w9WgXcQ', l);
  assert.equal(youtube('https://vimeo.com/123'), '');
  assert.equal(youtube('https://evil.com/watch?v=dQw4w9WgXcQ'), '');
});

test('clean() drops junk, caps sizes and never trusts the shape it is given', () => {
  const c = clean({
    site: { kind: 'business', name: 'A'.repeat(500), accent: 'red;}</style><script>', socials: [{ label: 'IG', href: 'javascript:x' }, { label: 'TT', href: 'tiktok.com/@me' }], timezone: 'Mars/Base' },
    sections: [{ id: 'services' }, { id: 'services' }, { id: 'evil' }, { id: 'music' }],
    shows: [{ date: '2026-02-30', title: 'x' }],
    photos: [{ src: '../../etc/passwd' }, { src: 'img/0123456789abcdef', alt: 'ok' }],
    videos: Array.from({ length: 80 }, () => ({ yt: 'dQw4w9WgXcQ' })),
    services: 'not a list',
  });
  assert.equal(c.site.name.length, 80);
  assert.equal(c.site.accent, '#1d4ed8');
  assert.deepEqual(c.site.socials, [{ label: 'TT', href: 'https://tiktok.com/@me' }]);
  assert.equal(c.site.timezone, 'America/New_York');
  assert.deepEqual(c.sections.filter((s) => s.id === 'services').length, 1);
  assert.ok(!c.sections.some((s) => s.id === 'evil'));
  assert.equal(c.shows.length, 0);
  assert.deepEqual(c.photos, [{ src: 'img/0123456789abcdef', alt: 'ok' }]);
  assert.equal(c.videos.length, 50);
  assert.deepEqual(c.services, []);
  assert.equal(clean(null).site.kind, 'artist');
  assert.equal(clean('x', 'business').site.kind, 'business');
});

test('clean() is stable: cleaning a cleaned document changes nothing', () => {
  for (const k of ['artist', 'business']) { const a = starter(k); assert.deepEqual(clean(JSON.parse(JSON.stringify(a)), k), a); }
});

test('every section kind for a site is listed, in the default order', () => {
  const a = starter('artist'), b = starter('business');
  for (const [doc, kind] of [[a, 'artist'], [b, 'business']]) {
    const mine = Object.keys(SECTIONS).filter((id) => SECTIONS[id].kinds.includes(kind));
    for (const id of mine) assert.ok(doc.sections.some((s) => s.id === id), `${kind} missing ${id}`);
  }
  assert.equal(a.sections[0].id, 'music');
  assert.equal(b.sections[0].id, 'services');
});
