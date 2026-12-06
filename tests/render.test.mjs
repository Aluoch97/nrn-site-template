import test from 'node:test';
import assert from 'node:assert/strict';
import { clean, starter } from '../functions/_lib/content.js';
import { renderPage, sitemap, onAccent, paras } from '../functions/_lib/render.js';

const O = 'https://example.com';
const NOW = new Date('2026-12-06T18:00:00Z');

test('everything typed is escaped: no tag, attribute or script can get through', () => {
  const evil = '<script>alert(1)</script>"\'><img src=x onerror=alert(1)>';
  const c = clean({ site: { name: evil, tagline: evil, description: evil, socials: [{ label: evil, href: 'https://x.com/a"b' }] },
    sections: [{ id: 'about', on: true }, { id: 'press', on: true }, { id: 'reviews', on: true }],
    about: { short: evil, long: `**${evil}**` }, press: [{ title: evil, href: 'https://x.com', outlet: evil }],
    reviews: [{ text: evil, name: evil }] }, 'business');
  for (const p of ['/', '/about', '/press', '/reviews', '/nope']) {
    const html = renderPage(c, p, O, NOW).html.replace(/<script type="application\/ld\+json">.*?<\/script>/s, (m) => { assert.ok(!/<\/script>.*</s.test(m.slice(0, -9)), 'JSON-LD cannot close its own script'); return ''; });
    assert.ok(!html.includes('<script>alert'), p);
    assert.ok(!/<img[^>]*onerror/i.test(html), p);
    assert.ok(!html.includes('"\'>'), p);
  }
  assert.equal(paras('**<b>x</b>**'), '<p><strong>&lt;b&gt;x&lt;/b&gt;</strong></p>');
});

test('home page: one h1 (the name), the enabled sections, a canonical and a description', () => {
  const c = starter('artist');
  const { status, html } = renderPage(c, '/', O, NOW);
  assert.equal(status, 200);
  assert.equal(html.match(/<h1/g).length, 1);
  assert.match(html, /<h1>Your artist name<\/h1>/);
  assert.match(html, /<link rel="canonical" href="https:\/\/example.com\/">/);
  assert.match(html, /<meta name="description" content="[^"]+">/);
  assert.match(html, /id="about"/);
  assert.ok(!html.includes('id="shows"'), 'a section that is off stays off');
});

test('a section page has its own h1; a page that is off or empty is a real 404 and noindex', () => {
  const c = clean({ sections: [{ id: 'videos', on: true }, { id: 'shows', on: false }, { id: 'press', on: true }], videos: [{ yt: 'dQw4w9WgXcQ', title: 'Live' }] });
  const v = renderPage(c, '/videos', O, NOW);
  assert.equal(v.status, 200);
  assert.match(v.html, /<h1>Videos<\/h1>/);
  assert.match(v.html, /data-yt="dQw4w9WgXcQ"/);
  for (const p of ['/shows', '/press', '/wp-admin', '/../etc']) {
    const r = renderPage(c, p, O, NOW);
    assert.equal(r.status, 404, p);
    assert.match(r.html, /noindex/);
  }
});

test('shows: upcoming first and soonest first; past shows only on the Shows page, newest first; no ticket button on past', () => {
  const c = clean({ sections: [{ id: 'shows', on: true }], site: { timezone: 'America/Chicago' }, shows: [
    { date: '2026-12-20', title: 'Later', tickets: 'https://t.com/2' },
    { date: '2026-12-06', title: 'Tonight', tickets: 'https://t.com/1' },
    { date: '2026-11-01', title: 'Old one', tickets: 'https://t.com/0' },
    { date: '2025-05-01', title: 'Older' }] });
  const home = renderPage(c, '/', O, NOW).html;
  assert.ok(home.indexOf('Tonight') < home.indexOf('Later'));
  assert.ok(!home.includes('Old one'));
  const page = renderPage(c, '/shows', O, NOW).html;
  assert.ok(page.indexOf('Old one') < page.indexOf('Older'));
  assert.ok(!page.includes('https://t.com/0'));
});

test('button text colour always readable on the chosen accent', () => {
  assert.equal(onAccent('#c8175f'), '#ffffff');
  assert.equal(onAccent('#ffeb3b'), '#111111');
  assert.equal(onAccent('#000000'), '#ffffff');
  assert.equal(onAccent('#ffffff'), '#111111');
});

test('sitemap lists home and the pages that are on and have content', () => {
  const c = clean({ sections: [{ id: 'about', on: true }, { id: 'press', on: true }], about: { short: 'Hi' } });
  const x = sitemap(c, O, NOW);
  assert.match(x, /<loc>https:\/\/example.com\/<\/loc>/);
  assert.match(x, /\/about</);
  assert.ok(!x.includes('/press'));
});
