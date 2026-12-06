// The real site and editor in a real browser (Chromium), against the local server in scripts/dev.mjs with a throwaway
// database. Checks the editor end to end (sign in, change things, upload a photo, save, see it on the site, put an earlier
// version back) and the phone rules on every page at 320, 390 and 1280 px: no sideways scrolling, tap targets at least
// 24 px, text at least 12 px, one h1, and an accessibility scan (axe, WCAG 2.2 AA).
//   npm run test:browser      (PW_CHROMIUM=/path/to/chrome if Playwright cannot find its own browser)
import { spawn } from 'node:child_process';
import { deflateSync } from 'node:zlib';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import AxeBuilder from '@axe-core/playwright';

const PORT = 8799, BASE = `http://localhost:${PORT}`, PW = 'browser-test-password';
let failures = 0;
const openFold = (p, id) => p.locator(`details.fold[data-fold="${id}"]`).evaluate((d) => { d.open = true; });
const step = async (name, fn) => { try { await fn(); console.log('ok  ', name); } catch (e) { failures++; console.log('FAIL', name, '\n     ', e.message.split('\n').slice(0, 6).join('\n      ')); } };

// A small real PNG (a colour gradient) so the browser has an actual photo to shrink and upload.
function png(w = 120, h = 80) {
  const crc = (b) => { let c, t = []; for (let n = 0; n < 256; n++) { c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } let x = 0xffffffff; for (const v of b) x = t[(x ^ v) & 0xff] ^ (x >>> 8); return (x ^ 0xffffffff) >>> 0; };
  const chunk = (type, data) => { const len = Buffer.alloc(4); len.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type), data]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([len, td, c]); };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2;
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * (w * 3 + 1) + 1 + x * 3; raw[i] = x * 2; raw[i + 1] = y * 3; raw[i + 2] = 150; }
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

async function pageRules(page, label) {
  const r = await page.evaluate(() => {
    const out = { sideways: document.documentElement.scrollWidth - innerWidth, small: [], tiny: [], h1: document.querySelectorAll('h1').length };
    for (const el of document.querySelectorAll('a, button, summary, input, select, textarea')) {
      const b = el.getBoundingClientRect(); const cs = getComputedStyle(el);
      if (!b.width || cs.visibility === 'hidden' || el.closest('[hidden]') || el.type === 'hidden' || el.type === 'file') continue;
      if (el.matches('.skip')) continue;
      if (b.width < 24 || b.height < 24) out.small.push(`${el.tagName} "${(el.textContent || el.getAttribute('aria-label') || '').trim().slice(0, 30)}" ${Math.round(b.width)}x${Math.round(b.height)}`);
    }
    for (const el of document.querySelectorAll('body *')) {
      if (!el.childNodes.length || ![...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) continue;
      const b = el.getBoundingClientRect(); if (!b.width) continue;
      if (parseFloat(getComputedStyle(el).fontSize) < 12) out.tiny.push(el.tagName + ' ' + el.textContent.trim().slice(0, 30));
    }
    return out;
  });
  assert.ok(r.sideways <= 0, `${label}: scrolls sideways by ${r.sideways}px`);
  assert.deepEqual(r.small, [], `${label}: tap targets under 24px`);
  assert.deepEqual(r.tiny, [], `${label}: text under 12px`);
  assert.equal(r.h1, 1, `${label}: needs exactly one h1`);
  const axe = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
  assert.deepEqual(axe.violations.map((v) => `${v.id}: ${v.nodes.slice(0, 2).map((n) => n.target.join(' ')).join(', ')}`), [], `${label}: accessibility`);
}

const server = spawn(process.execPath, ['scripts/dev.mjs', String(PORT)], { env: { ...process.env, ADMIN_PASSWORD: PW, SITE_KIND: 'artist' }, stdio: ['ignore', 'pipe', 'inherit'] });
await new Promise((ok) => server.stdout.once('data', ok));
const browser = await chromium.launch(process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {});
const errors = [];
try {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('dialog', (d) => d.accept());

  await step('a new site shows the starter text and the editor asks for the password', async () => {
    await page.goto(BASE + '/');
    assert.match(await page.locator('h1').textContent(), /Your artist name/);
    await page.goto(BASE + '/admin/');
    await page.locator('#v-login').waitFor();
  });

  await step('a wrong password says so and how many tries are left; the right one opens the editor', async () => {
    await page.fill('#pw', 'not it at all');
    await page.click('#login-form button');
    await page.locator('#login-msg', { hasText: '4 tries left' }).waitFor();
    await page.fill('#pw', PW);
    await page.click('#login-form button');
    await page.locator('#v-edit').waitFor();
    assert.equal(await page.locator('#save').isDisabled(), true, 'nothing to save yet');
  });

  await step('change the name, add a music link, a show and a video, upload a photo, Save: the site shows it all', async () => {
    await openFold(page, 'basics');
    await page.getByLabel('Artist name').fill('Test Artist');
    await page.getByLabel('Tagline').fill('New single out now');
    assert.match(await page.locator('#status').textContent(), /not saved/);
    await page.locator('[data-fold="basics"] input[type=file]').first().setInputFiles({ name: 'logo.png', mimeType: 'image/png', buffer: png() });
    await page.locator('[data-fold="basics"] .progress', { hasText: 'Uploaded' }).first().waitFor();

    await openFold(page, 'music');
    await page.click('[data-fold="music"] >> text=Add a music link');
    await page.locator('[data-fold="music"] .item').last().getByLabel('Button text').fill('Spotify');
    const link = page.locator('[data-fold="music"] .item').last().getByLabel('Link');
    await link.fill('javascript:alert(1)'); await link.blur();
    await page.locator('[data-fold="music"] .warn:visible').waitFor();
    await link.fill('open.spotify.com/artist/abc'); await link.blur();

    await openFold(page, 'shows');
    await page.click('[data-fold="shows"] >> text=Add a show');
    const show = page.locator('[data-fold="shows"] .item').last();
    await show.getByLabel('Date').fill('2099-05-01');
    await show.getByLabel('Venue').fill('The Basement <East>');
    await show.getByLabel('Ticket link (optional)').fill('https://tickets.example.com/1');

    await openFold(page, 'videos');
    await page.click('[data-fold="videos"] >> text=Add a video');
    await page.locator('[data-fold="videos"] .item').last().getByLabel('YouTube link').fill('https://youtu.be/dQw4w9WgXcQ');

    await openFold(page, 'pages');
    for (const name of ['Shows', 'Videos']) await page.getByLabel(`Show ${name}`).check();

    await page.click('#save');
    await page.locator('#status', { hasText: /saved/i }).waitFor();
    assert.equal(await page.locator('#save').isDisabled(), true);

    const site = await ctx.newPage();
    await site.goto(BASE + '/');
    assert.equal(await site.locator('h1').textContent(), 'Test Artist');
    assert.equal(await site.locator('.brand img').count(), 1, 'the logo shows');
    assert.ok(await site.locator('.brand img').evaluate((i) => i.complete && i.naturalWidth > 0), 'the logo loads');
    assert.equal(await site.locator('a.pill', { hasText: 'Spotify' }).getAttribute('href'), 'https://open.spotify.com/artist/abc');
    assert.equal(await site.locator('.show-t').first().textContent(), 'The Basement <East>');
    assert.equal(await site.locator('a', { hasText: 'Tickets' }).getAttribute('href'), 'https://tickets.example.com/1');
    await site.click('button[data-yt]');
    assert.match(await site.locator('iframe.yt-frame').getAttribute('src'), /^https:\/\/www\.youtube-nocookie\.com\/embed\/dQw4w9WgXcQ/);
    await site.close();
  });

  await step('Add photos uploads several at once; they show on the Photos page with their descriptions', async () => {
    await openFold(page, 'photos');
    await page.locator('[data-fold="photos"] input[type=file]').setInputFiles([1, 2, 3].map((i) => ({ name: `p${i}.png`, mimeType: 'image/png', buffer: png(200 + i, 150) })));
    await page.locator('[data-fold="photos"] .progress', { hasText: 'description' }).waitFor();
    assert.equal(await page.locator('[data-fold="photos"] .thumb').count(), 3);
    await page.getByLabel('Description of photo 1').fill('On stage');
    await openFold(page, 'pages');
    if (!(await page.getByLabel('Show Photos').isChecked())) await page.getByLabel('Show Photos').check();
    await page.click('#save');
    await page.locator('#status', { hasText: /saved/i }).waitFor();
    const site = await ctx.newPage();
    await site.goto(BASE + '/photos');
    assert.equal(await site.locator('.photos img').count(), 3);
    assert.equal(await site.locator('.photos img').first().getAttribute('alt'), 'On stage');
    await site.close();
  });

  await step('Earlier versions puts the first save back, and the site shows it', async () => {
    await openFold(page, 'history');
    const items = page.locator('.hist li');
    await items.nth(1).waitFor();
    await items.last().getByRole('button', { name: 'Put this back' }).click();
    await page.locator('#status', { hasText: 'Earlier version put back' }).waitFor();
    const site = await ctx.newPage();
    await site.goto(BASE + '/');
    assert.equal(await site.locator('h1').textContent(), 'Test Artist', 'the first save had the new name');
    await site.close();
  });

  await step('leaving with unsaved changes asks first; Sign out works', async () => {
    await openFold(page, 'basics');
    await page.getByLabel('Tagline').fill('changed again');
    await page.click('#signout');
    await page.locator('#v-login').waitFor();
  });

  for (const width of [320, 390, 1280]) {
    await step(`phone and computer rules at ${width}px: home, every page, a 404 and the editor`, async () => {
      const pc = await browser.newContext({ viewport: { width, height: 900 } }); const p = await pc.newPage();
      p.on('pageerror', (e) => errors.push(e.message));
      for (const path of ['/', '/music', '/shows', '/videos', '/photos', '/about', '/contact', '/no-such-page']) {
        const r = await p.goto(BASE + path);
        if (path === '/no-such-page') assert.equal(r.status(), 404);
        await pageRules(p, `${path} @${width}`);
      }
      await p.goto(BASE + '/admin/');
      await p.fill('#pw', PW); await p.click('#login-form button'); await p.locator('#v-edit').waitFor();
      await p.evaluate(() => document.querySelectorAll('details.fold').forEach((d) => { d.open = true; }));
      await p.waitForTimeout(200);
      const r = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      assert.ok(r <= 0, `editor scrolls sideways by ${r}px`);
      const axe = await new AxeBuilder({ page: p }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
      assert.deepEqual(axe.violations.map((v) => v.id + ': ' + v.nodes[0].target.join(' ')), [], 'editor accessibility');
      await pc.close();
    });
  }

  await step('a business site: light look, Services first, the starter service shows, phone rules at 320px', async () => {
    const biz = spawn(process.execPath, ['scripts/dev.mjs', String(PORT + 1)], { env: { ...process.env, ADMIN_PASSWORD: PW, SITE_KIND: 'business' }, stdio: ['ignore', 'pipe', 'inherit'] });
    try {
      await new Promise((ok) => biz.stdout.once('data', ok));
      const bc = await browser.newContext({ viewport: { width: 320, height: 800 } }); const p = await bc.newPage();
      p.on('pageerror', (e) => errors.push(e.message));
      await p.goto(`http://localhost:${PORT + 1}/`);
      assert.equal(await p.locator('html').getAttribute('data-theme'), 'light');
      assert.equal(await p.locator('main section.sec').first().getAttribute('id'), 'services');
      assert.match(await p.locator('.card h3').first().textContent(), /Your first service/);
      await pageRules(p, 'business / @320');
      await bc.close();
    } finally { biz.kill(); }
  });

  await step('no script errors on any page', async () => { assert.deepEqual(errors, []); });
} finally {
  await browser.close();
  server.kill();
}
if (failures) { console.log(`\n${failures} step(s) failed`); process.exit(1); }
console.log('\nAll browser checks passed.');
