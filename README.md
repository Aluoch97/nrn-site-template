# NuRenaissance website template

The custom website NuRenaissance Media builds for clients: one template for **artists** and **businesses**, with an
editor at **/admin** so the client can change their own site (words, photos, links, shows, services, reviews) with no
technical knowledge. It runs on Cloudflare Pages in the **client's own** Cloudflare account, from a copy of this
repository in the **client's own** GitHub account.

The step-by-step setup for a new client (for the NuRenaissance team) is the SOP **"Set up a client website"** on
nrnszn.com/team. This file explains how the template works.

## How it works
- Every public page (`/`, `/about`, `/shows` ...) is drawn by `functions/[[path]].js` from ONE content document saved in
  the D1 database (binding `DB`). Saving in /admin changes the site at once: no rebuild, no deploy.
- `/admin` (`public/admin/`) is a plain page: sign in with the site password, open a folder, edit, press Save.
  Every save is kept (the newest 30) under **Earlier versions**, so mistakes can be undone.
- Photos are made smaller in the browser (1600 and 640 px JPEGs) and stored in the R2 bucket bound as `MEDIA`, served
  at `/media/img/<id>-<size>.jpg`.
- With no database yet, the site shows starter text that tells the client where to change it.

## Cloudflare settings (per client, in the client's account)
| Name | Kind | What it is |
| --- | --- | --- |
| `DB` | D1 database binding | The site's content. Tables are made on first use. |
| `MEDIA` | R2 bucket binding | Photos. Keep the bucket private; the site serves the photos itself. |
| `ADMIN_PASSWORD` | Secret | The /admin password, 10+ characters. Changing it signs every device out. |
| `SITE_KIND` | Text variable | `artist` or `business`: which starter content a brand-new site shows. |

## Safety rules (keep them)
- Everything typed in /admin is cleaned on the server (`functions/_lib/content.js`): links must be https (or e-mail,
  phone, a page on the site), YouTube links become an id, sizes are capped. Pages escape every piece of text
  (`functions/_lib/render.js`). Never add `innerHTML` with client text, in the pages or in the editor.
- The admin password lives only in Cloudflare. Five wrong tries lock that address for 15 minutes.
- Requests to the editor API from another website are refused.
- Strict Content-Security-Policy (`functions/_middleware.js` for pages, `public/_headers` for files): scripts only from
  this site; YouTube plays from youtube-nocookie.com only after a tap.

## Commands
```
npm install             # once (test tools only; the site itself has no dependencies)
npm run dev             # the site at http://localhost:8788, editor at /admin/ (password: local-test-password)
npm test                # unit tests: cleaning, escaping, sign-in, lockout, history, uploads, pages (about 1 second)
npm run test:browser    # the real editor and site in Chromium at 320 / 390 / 1280 px, with an accessibility scan
npm run check           # both; GitHub runs it on every push
```
Set `SITE_KIND=business` for `npm run dev` to try the business version.

## Changing the template
Change it HERE, then bring the change to clients' copies (each client's repository was made from this template; copy
the changed files over in a pull request). Clients' content is in their database, never in the code, so updating the
code never touches their words or photos.
