// The editor at /admin. Everything is built with DOM calls and .value / .textContent, so nothing typed here can run as code.
// The server cleans everything again on save (functions/_lib/content.js).
(() => {
  'use strict';
  const KEY = 'site_admin';
  const $ = (id) => document.getElementById(id);
  const VIEWS = ['v-loading', 'v-off', 'v-login', 'v-edit'];
  const show = (id) => VIEWS.forEach((v) => { $(v).hidden = v !== id; });
  const token = { get: () => { try { return localStorage.getItem(KEY) || ''; } catch { return ''; } }, set: (t) => { try { t ? localStorage.setItem(KEY, t) : localStorage.removeItem(KEY); } catch { /* private mode */ } } };

  function h(tag, props = {}, ...kids) {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(props)) {
      if (v == null || v === false) continue;
      if (k === 'text') e.textContent = v;
      else if (k === 'class') e.className = v;
      else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
      else if (k in e && typeof v !== 'string') e[k] = v;
      else e.setAttribute(k, v === true ? '' : v);
    }
    for (const k of kids.flat()) if (k != null && k !== false) e.append(k);
    return e;
  }

  async function api(action, data = {}) {
    const r = await fetch('/api/admin', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + token.get() }, body: JSON.stringify({ action, ...data }) });
    const j = await r.json().catch(() => ({ ok: false, message: 'The server did not answer properly. Try again.' }));
    if (r.status === 401 && j.signedOut) { token.set(''); show('v-login'); }
    return j;
  }

  // ---------- state ----------
  let doc = null, at = 0, dirty = false;
  const SECTION_HELP = {
    about: 'Your story. The short bio shows on the home page; the full story on the About page.',
    music: 'A few words, one video to feature, and buttons to your music on each service.',
    services: 'What you offer. One card per service, with a price if you want one shown.',
    videos: 'YouTube videos. Paste the link from YouTube (the Share button gives you one).',
    shows: 'Your dates. Upcoming shows appear first; past ones move to "Past shows" by themselves the day after.',
    photos: 'Your photos. They are made smaller for phones automatically.',
    reviews: 'What customers said. Only add a name if the customer agreed to it being shown.',
    press: 'Articles, interviews and features about you.',
    contact: 'How people reach you. The e-mail, phone, place and hours are in "Name, look and contact".',
  };
  const NAMES = { about: 'About', music: 'Music', services: 'Services', videos: 'Videos', shows: 'Shows', photos: 'Photos', reviews: 'Reviews', press: 'Press', contact: 'Contact' };
  const KINDS = {
    about: ['artist', 'business'], music: ['artist'], services: ['business'], videos: ['artist', 'business'], shows: ['artist'],
    photos: ['artist', 'business'], reviews: ['business'], press: ['artist', 'business'], contact: ['artist', 'business'],
  };

  function markDirty() {
    dirty = true;
    $('save').disabled = false;
    $('status').textContent = 'Changes not saved yet';
    $('status').className = 'dirty';
  }
  function markSaved(text = 'All changes saved') {
    dirty = false;
    $('save').disabled = true;
    $('status').textContent = text;
    $('status').className = '';
  }
  addEventListener('beforeunload', (e) => { if (dirty) { e.preventDefault(); e.returnValue = ''; } });

  // A link the way people type it. Mirrors the server's check, only to warn early; the server decides.
  const looksLikeLink = (s) => !s || /^(https:\/\/|mailto:|tel:|\/|#)/i.test(s) || /^[a-z0-9-]+(\.[a-z0-9-]+)+(\/|$|\?)/i.test(s) || /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(s);
  const looksLikeYoutube = (s) => !s || /^[A-Za-z0-9_-]{11}$/.test(s) || /(youtube\.com|youtu\.be)\//i.test(s);

  let uid = 0;
  // One input bound to obj[key].
  function field(obj, key, label, { type = 'text', help = '', max, rows, onchange, placeholder } = {}) {
    const id = 'f' + (++uid);
    const lab = h('label', { for: id, text: label });
    const helpEl = help ? h('span', { class: 'help', id: id + 'h', text: help }) : null;
    let input;
    if (type === 'textarea' || type === 'long') input = h('textarea', { id, class: type === 'long' ? 'long' : '', rows: rows || 5 });
    else input = h('input', { id, type: type === 'link' || type === 'youtube' ? 'url' : type, inputmode: type === 'link' || type === 'youtube' ? 'url' : null, autocomplete: 'off', placeholder: placeholder || null });
    if (max) input.maxLength = max;
    if (helpEl) input.setAttribute('aria-describedby', id + 'h');
    input.value = obj[key] ?? '';
    const warn = h('p', { class: 'warn', hidden: true });
    const check = () => {
      const v = input.value.trim();
      const bad = (type === 'link' && !looksLikeLink(v)) || (type === 'youtube' && !looksLikeYoutube(v));
      input.classList.toggle('bad', bad);
      warn.hidden = !bad;
      warn.textContent = type === 'youtube' ? 'This does not look like a YouTube link. Copy it from the Share button on YouTube.' : 'This does not look like a web address. It should start with https:// (for example https://instagram.com/yourname).';
    };
    input.addEventListener('input', () => { obj[key] = input.value; markDirty(); if (onchange) onchange(input.value); });
    input.addEventListener('blur', check);
    return h('div', {}, lab, helpEl, input, warn);
  }

  function check(obj, key, label, onchange) {
    const input = h('input', { type: 'checkbox' });
    input.checked = obj[key] !== false;
    input.addEventListener('change', () => { obj[key] = input.checked; markDirty(); if (onchange) onchange(input.checked); });
    return h('label', { class: 'check' }, input, h('span', { text: label }));
  }

  // ---------- photos ----------
  const randomId = () => [...crypto.getRandomValues(new Uint8Array(8))].map((b) => b.toString(16).padStart(2, '0')).join('');
  async function toJpeg(file, width, maxBytes) {
    const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' }).catch(() => createImageBitmap(file));
    const scale = Math.min(1, width / bmp.width);
    const c = document.createElement('canvas');
    c.width = Math.round(bmp.width * scale); c.height = Math.round(bmp.height * scale);
    const g = c.getContext('2d');
    g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
    g.drawImage(bmp, 0, 0, c.width, c.height);
    for (const q of [0.85, 0.75, 0.62, 0.5]) {
      const blob = await new Promise((r) => c.toBlob(r, 'image/jpeg', q));
      if (blob && blob.size <= maxBytes) return blob;
    }
    throw new Error('That photo could not be made small enough. Try a smaller photo.');
  }
  async function uploadPhoto(file) {
    if (!/^image\//.test(file.type)) throw new Error(`"${file.name}" is not a photo.`);
    const id = randomId();
    for (const [size, max] of [[1600, 1_450_000], [640, 380_000]]) {
      const blob = await toJpeg(file, size, max);
      const r = await fetch(`/api/upload?id=${id}&size=${size}`, { method: 'PUT', headers: { 'content-type': 'image/jpeg', authorization: 'Bearer ' + token.get() }, body: blob });
      const j = await r.json().catch(() => ({}));
      if (r.status === 401) { token.set(''); show('v-login'); throw new Error('Please sign in again.'); }
      if (!r.ok || !j.ok) throw new Error(j.message || 'The photo could not be uploaded.');
    }
    return 'img/' + id;
  }
  const preview = (img) => `/media/${img}-640.jpg`;

  function imageField(obj, key, label, help) {
    const box = h('div', { class: 'img-field' });
    const msg = h('p', { class: 'progress', role: 'status' });
    const draw = () => {
      box.replaceChildren();
      if (obj[key]) box.append(h('img', { src: preview(obj[key]), alt: '' }));
      const file = h('input', { type: 'file', accept: 'image/*', hidden: true });
      const pick = h('button', { type: 'button', class: 'btn', text: obj[key] ? 'Change photo' : 'Choose a photo', onclick: () => file.click() });
      file.addEventListener('change', async () => {
        const f = file.files[0]; if (!f) return;
        msg.textContent = 'Uploading…'; pick.disabled = true;
        try { obj[key] = await uploadPhoto(f); markDirty(); msg.textContent = 'Uploaded. Press Save to put it on your site.'; draw(); }
        catch (e) { msg.textContent = e.message; pick.disabled = false; }
      });
      box.append(pick, file);
      if (obj[key]) box.append(h('button', { type: 'button', class: 'btn danger', text: 'Remove', onclick: () => { obj[key] = ''; markDirty(); draw(); } }));
    };
    draw();
    return h('div', {}, h('span', { class: 'lab', text: label }), help ? h('span', { class: 'help', text: help }) : null, box, msg);
  }

  // ---------- lists ----------
  // A list of items, each drawn by `draw(item)`. Move up / Move down / Remove on each, "Add" at the bottom.
  function listEditor(arr, { addLabel, blank, draw, max, name }) {
    const wrap = h('div');
    const redraw = () => {
      wrap.replaceChildren();
      arr.forEach((item, i) => {
        const tools = h('div', { class: 'item-tools' },
          h('button', { type: 'button', class: 'btn', text: 'Move up', disabled: i === 0, onclick: () => { [arr[i - 1], arr[i]] = [arr[i], arr[i - 1]]; markDirty(); redraw(); } }),
          h('button', { type: 'button', class: 'btn', text: 'Move down', disabled: i === arr.length - 1, onclick: () => { [arr[i + 1], arr[i]] = [arr[i], arr[i + 1]]; markDirty(); redraw(); } }),
          h('button', { type: 'button', class: 'btn danger', text: 'Remove', onclick: () => { if (confirm(`Remove this ${name}?`)) { arr.splice(i, 1); markDirty(); redraw(); } } }));
        wrap.append(h('div', { class: 'item' }, draw(item), tools));
      });
      if (!arr.length) wrap.append(h('p', { class: 'hint', text: 'Nothing here yet.' }));
      if (arr.length < max) wrap.append(h('button', { type: 'button', class: 'btn', text: addLabel, onclick: () => { arr.push(blank()); markDirty(); redraw(); const ins = wrap.querySelectorAll('.item'); ins[ins.length - 1]?.querySelector('input, textarea')?.focus(); } }));
    };
    redraw();
    return wrap;
  }
  const linkItem = (labelHelp, hrefHelp) => (x) => h('div', { class: 'row2' },
    field(x, 'label', 'Button text', { help: labelHelp, max: 40 }),
    field(x, 'href', 'Link', { type: 'link', help: hrefHelp }));

  function photosEditor(arr) {
    const wrap = h('div');
    const msg = h('p', { class: 'progress', role: 'status' });
    const grid = h('div', { class: 'thumbs' });
    const redraw = () => {
      grid.replaceChildren(...arr.map((p, i) => h('div', { class: 'thumb' },
        h('img', { src: preview(p.src), alt: '' }),
        (() => { const inp = h('input', { type: 'text', placeholder: 'Describe the photo', 'aria-label': `Description of photo ${i + 1}`, maxLength: 160 }); inp.value = p.alt || ''; inp.addEventListener('input', () => { p.alt = inp.value; markDirty(); }); return inp; })(),
        h('div', { class: 'item-tools' },
          h('button', { type: 'button', class: 'btn', text: '←', 'aria-label': 'Move earlier', disabled: i === 0, onclick: () => { [arr[i - 1], arr[i]] = [arr[i], arr[i - 1]]; markDirty(); redraw(); } }),
          h('button', { type: 'button', class: 'btn', text: '→', 'aria-label': 'Move later', disabled: i === arr.length - 1, onclick: () => { [arr[i + 1], arr[i]] = [arr[i], arr[i + 1]]; markDirty(); redraw(); } }),
          h('button', { type: 'button', class: 'btn danger', text: 'Remove', onclick: () => { if (confirm('Remove this photo from your site?')) { arr.splice(i, 1); markDirty(); redraw(); } } })))));
    };
    const file = h('input', { type: 'file', accept: 'image/*', multiple: true, hidden: true });
    const add = h('button', { type: 'button', class: 'btn primary', text: 'Add photos', onclick: () => file.click() });
    file.addEventListener('change', async () => {
      const files = [...file.files].slice(0, 60 - arr.length);
      add.disabled = true;
      let failed = 0;
      for (let i = 0; i < files.length; i++) {
        msg.textContent = `Uploading photo ${i + 1} of ${files.length}…`;
        try { arr.push({ src: await uploadPhoto(files[i]), alt: '' }); markDirty(); redraw(); }
        catch { failed++; }
      }
      msg.textContent = (failed ? `${failed} photo${failed === 1 ? '' : 's'} could not be uploaded. ` : '') + (files.length > failed ? 'Add a short description to each photo, then press Save.' : '');
      add.disabled = false; file.value = '';
    });
    redraw();
    wrap.append(grid, add, file, msg, h('p', { class: 'hint', text: 'Descriptions help people who use screen readers, and help search engines.' }));
    return wrap;
  }

  // ---------- folders ----------
  function fold(id, title, body, note) {
    return h('details', { class: 'fold', 'data-fold': id }, h('summary', {}, h('span', { text: title }), note ? h('small', { text: note }) : null), h('div', { class: 'fold-in' }, body));
  }

  function basics() {
    const s = doc.site;
    return [
      field(s, 'name', s.kind === 'artist' ? 'Artist name' : 'Business name', { max: 80, onchange: (v) => { $('site-name').textContent = v || 'Your site'; } }),
      field(s, 'tagline', 'Tagline', { help: 'One line under your name on the home page.', max: 160 }),
      field(s, 'description', 'Description for Google', { type: 'textarea', rows: 3, help: 'One or two sentences. Search engines and link previews show this. Up to 165 characters.', max: 165 }),
      imageField(s, 'logo', 'Logo', 'A square logo works best. It shows next to your name at the top.'),
      imageField(s, 'hero', 'Big photo on the home page', 'A wide photo looks best. Your name is written over it.'),
      h('div', { class: 'row2' },
        field(s, 'ctaLabel', 'Main button text', { help: s.kind === 'artist' ? 'For example: Listen now' : 'For example: Book now', max: 40 }),
        field(s, 'ctaHref', 'Main button link', { type: 'link', help: 'Where the button goes. #contact jumps to your contact section.' })),
      h('label', { for: 'f-theme', text: 'Look' }),
      (() => {
        const sel = h('select', { id: 'f-theme' }, h('option', { value: 'dark', text: 'Dark' }), h('option', { value: 'light', text: 'Light' }));
        sel.value = s.theme; sel.addEventListener('change', () => { s.theme = sel.value; markDirty(); });
        return sel;
      })(),
      h('label', { for: 'f-accent', text: 'Accent colour' }),
      h('span', { class: 'help', text: 'Used for buttons. The text on them turns white or black by itself so it stays readable.' }),
      (() => { const c = h('input', { type: 'color', id: 'f-accent' }); c.value = s.accent; c.addEventListener('input', () => { s.accent = c.value; markDirty(); }); return c; })(),
      h('div', { class: 'row2' },
        field(s, 'email', 'E-mail', { type: 'email', help: 'Shown on your site so people can write to you.' }),
        field(s, 'phone', 'Phone (optional)', { type: 'tel', help: 'Leave empty to keep it off your site.' })),
      field(s, 'location', s.kind === 'artist' ? 'Based in (optional)' : 'Address or area you serve (optional)', { max: 120 }),
      s.kind === 'business' ? field(s, 'hours', 'Opening hours (optional)', { type: 'textarea', rows: 3, help: 'One line per day or group of days.', max: 300 }) : null,
      check(s, 'credit', 'Show "Site by NuRenaissance Media" at the bottom'),
    ];
  }

  function pagesEditor() {
    const wrap = h('div');
    const redraw = () => {
      wrap.replaceChildren(h('p', { class: 'hint', text: 'Tick a page to show it on your site. A page with nothing in it yet stays hidden until you add something. The order here is the order on your site.' }));
      const list = doc.sections.filter((x) => KINDS[x.id].includes(doc.site.kind));
      list.forEach((sec, i) => {
        const box = h('input', { type: 'checkbox', 'aria-label': `Show ${sec.title}` }); box.checked = sec.on;
        box.addEventListener('change', () => { sec.on = box.checked; markDirty(); });
        const name = h('input', { type: 'text', maxLength: 40, 'aria-label': `Name of the ${NAMES[sec.id]} page` }); name.value = sec.title;
        name.addEventListener('input', () => { sec.title = name.value; markDirty(); });
        const move = (d) => { const a = doc.sections.indexOf(sec), b = doc.sections.indexOf(list[i + d]); [doc.sections[a], doc.sections[b]] = [doc.sections[b], doc.sections[a]]; markDirty(); redraw(); };
        wrap.append(h('div', { class: 'sec-row' }, h('label', { class: 'check' }, box), name,
          h('div', { class: 'item-tools' },
            h('button', { type: 'button', class: 'btn', text: 'Move up', disabled: i === 0, onclick: () => move(-1) }),
            h('button', { type: 'button', class: 'btn', text: 'Move down', disabled: i === list.length - 1, onclick: () => move(1) }))));
      });
    };
    redraw();
    return wrap;
  }

  const EDITORS = {
    about: () => [
      field(doc.about, 'short', 'Short bio', { type: 'textarea', rows: 4, help: '2 or 3 sentences for the home page.', max: 600 }),
      field(doc.about, 'long', 'Full story', { type: 'long', help: 'As long as you like. Leave an empty line between paragraphs. Put **two stars** around words to make them bold.', max: 8000 }),
      imageField(doc.about, 'photo', 'Photo (optional)'),
    ],
    music: () => [
      field(doc.music, 'intro', 'A few words (optional)', { type: 'textarea', rows: 3, help: 'For example: "My new single is out now."', max: 600 }),
      field(doc.music, 'featured', 'Featured video (optional)', { type: 'youtube', help: 'Paste a YouTube link. It plays on your site.' }),
      h('span', { class: 'lab', text: 'Where to listen' }),
      listEditor(doc.music.links, { name: 'link', addLabel: 'Add a music link', max: 20, blank: () => ({ label: '', href: '' }), draw: linkItem('For example: Spotify', 'Copy the link from the app (Share > Copy link).') }),
    ],
    services: () => [listEditor(doc.services, { name: 'service', addLabel: 'Add a service', max: 40, blank: () => ({ name: '', price: '', text: '', photo: '' }), draw: (x) => h('div', {},
      h('div', { class: 'row2' }, field(x, 'name', 'Service name', { max: 80 }), field(x, 'price', 'Price (optional)', { help: 'For example: From $150', max: 40 })),
      field(x, 'text', 'What is included', { type: 'textarea', rows: 4, max: 800 }),
      imageField(x, 'photo', 'Photo (optional)')) })],
    videos: () => [listEditor(doc.videos, { name: 'video', addLabel: 'Add a video', max: 50, blank: () => ({ yt: '', title: '' }), draw: (x) => h('div', {},
      field(x, 'yt', 'YouTube link', { type: 'youtube', help: 'On YouTube: Share > Copy, then paste here.' }),
      field(x, 'title', 'Title (optional)', { max: 120 })) })],
    shows: () => [listEditor(doc.shows, { name: 'show', addLabel: 'Add a show', max: 200, blank: () => ({ date: '', title: '', venue: '', city: '', tickets: '' }), draw: (x) => h('div', {},
      h('div', { class: 'row2' }, field(x, 'date', 'Date', { type: 'date' }), field(x, 'title', 'Name of the show (optional)', { max: 120 })),
      h('div', { class: 'row2' }, field(x, 'venue', 'Venue', { max: 120 }), field(x, 'city', 'City', { max: 80 })),
      field(x, 'tickets', 'Ticket link (optional)', { type: 'link' })) })],
    photos: () => [photosEditor(doc.photos)],
    reviews: () => [listEditor(doc.reviews, { name: 'review', addLabel: 'Add a review', max: 40, blank: () => ({ text: '', name: '', detail: '' }), draw: (x) => h('div', {},
      field(x, 'text', 'What they said', { type: 'textarea', rows: 4, max: 800 }),
      h('div', { class: 'row2' }, field(x, 'name', 'Their name', { max: 80 }), field(x, 'detail', 'Detail (optional)', { help: 'For example: Wedding client, 2026', max: 80 }))) })],
    press: () => [listEditor(doc.press, { name: 'article', addLabel: 'Add an article', max: 100, blank: () => ({ title: '', href: '', outlet: '', date: '' }), draw: (x) => h('div', {},
      field(x, 'title', 'Headline', { max: 160 }), field(x, 'href', 'Link to the article', { type: 'link' }),
      h('div', { class: 'row2' }, field(x, 'outlet', 'Publication (optional)', { max: 80 }), field(x, 'date', 'Date (optional)', { type: 'date' }))) })],
    contact: () => [field(doc.contact, 'text', 'A few words above your contact details', { type: 'textarea', rows: 3, max: 1200 })],
  };

  async function historyFolder() {
    const box = h('div', {}, h('p', { class: 'hint', text: 'Every save is kept (the newest 30). Putting an earlier version back saves it as a new version, so you can always undo that too.' }));
    const ul = h('ul', { class: 'hist' });
    box.append(ul);
    const load = async () => {
      ul.replaceChildren(h('li', { text: 'Loading…' }));
      const j = await api('history');
      if (!j.ok) { ul.replaceChildren(h('li', { text: j.message || 'Could not load.' })); return; }
      ul.replaceChildren(...j.history.map((x, i) => h('li', {},
        h('span', { text: `${new Date(x.at).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}${i === 0 ? ' (what your site shows now)' : ''}${x.note && x.note !== 'Saved' ? ' · ' + x.note : ''}` }),
        i === 0 ? null : h('button', { type: 'button', class: 'btn', text: 'Put this back', onclick: async () => {
          if (dirty && !confirm('You have changes that are not saved. They will be lost. Continue?')) return;
          if (!confirm('Put this version back on your site?')) return;
          const r = await api('restore', { id: x.id });
          if (!r.ok) { alert(r.message || 'That did not work.'); return; }
          doc = r.content; at = r.at; draw(); markSaved('Earlier version put back');
        } }))));
      if (!j.history.length) ul.replaceChildren(h('li', { text: 'Nothing saved yet.' }));
    };
    const f = fold('history', 'Earlier versions', box);
    f.addEventListener('toggle', () => { if (f.open) load(); });
    return f;
  }

  async function draw() {
    const open = new Set([...document.querySelectorAll('details.fold[open]')].map((d) => d.dataset.fold));
    $('site-name').textContent = doc.site.name || 'Your site';
    const folders = [
      fold('basics', 'Name, look and contact', basics()),
      fold('pages', 'Pages on your site', pagesEditor()),
      ...doc.sections.filter((x) => KINDS[x.id].includes(doc.site.kind)).map((x) =>
        fold(x.id, x.title || NAMES[x.id], [h('p', { class: 'hint', text: SECTION_HELP[x.id] }), ...EDITORS[x.id]()], x.on ? '' : 'Hidden')),
      fold('socials', 'Social links', [h('p', { class: 'hint', text: 'Shown at the bottom of every page.' }),
        listEditor(doc.site.socials, { name: 'link', addLabel: 'Add a social link', max: 12, blank: () => ({ label: '', href: '' }), draw: linkItem('For example: Instagram', 'Your profile address, like instagram.com/yourname') })]),
      await historyFolder(),
    ];
    $('folders').replaceChildren(...folders);
    for (const d of document.querySelectorAll('details.fold')) if (open.has(d.dataset.fold)) d.open = true;
  }

  async function save() {
    const btn = $('save');
    btn.disabled = true; $('status').textContent = 'Saving…';
    const r = await api('save', { content: doc, at });
    if (!r.ok) { $('status').textContent = r.message || 'Not saved. Try again.'; $('status').className = 'dirty'; btn.disabled = false; return; }
    const before = JSON.stringify(doc);
    doc = r.content; at = r.at;
    const changed = before !== JSON.stringify(doc);
    markSaved(changed ? 'Saved. Empty rows and links that were not valid were left out.' : 'All changes saved');
    if (changed) draw();
  }

  async function openEditor() {
    show('v-loading');
    const j = await api('get');
    if (!j.ok) { if (!j.signedOut) { $('v-loading').textContent = j.message || 'Could not load your site.'; } return; }
    doc = j.content; at = j.at;
    await draw();
    markSaved();
    show('v-edit');
    const want = location.hash.slice(1);
    const d = want && document.querySelector(`details.fold[data-fold="${CSS.escape(want)}"]`);
    if (d) { d.open = true; d.scrollIntoView(); }
  }

  $('save').addEventListener('click', save);
  document.addEventListener('keydown', (e) => { if ((e.metaKey || e.ctrlKey) && e.key === 's') { e.preventDefault(); if (dirty) save(); } });
  $('signout').addEventListener('click', () => { if (dirty && !confirm('You have changes that are not saved. Sign out anyway?')) return; dirty = false; token.set(''); location.reload(); });
  $('login-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    $('login-msg').textContent = '';
    const r = await api('login', { password: $('pw').value });
    if (!r.ok) { $('login-msg').textContent = r.message || 'That did not work.'; return; }
    token.set(r.token); $('pw').value = '';
    openEditor();
  });

  (async () => {
    try {
      const s = await (await fetch('/api/admin', { cache: 'no-store' })).json();
      if (!s.on) return show('v-off');
      if (!token.get()) return show('v-login');
      const c = await api('check');
      if (c.ok) openEditor(); else show('v-login');
    } catch { $('v-loading').textContent = 'Could not reach your site. Check your connection and reload.'; }
  })();
})();
