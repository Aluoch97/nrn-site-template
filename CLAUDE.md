# NuRenaissance website template: notes for Claude Code

Owner: Nick (NuRenaissance Media). Explain in plain words. Say what is untested.
Read README.md first: what this is, the Cloudflare settings, the safety rules and the commands.

- One template, two kinds (`site.kind`: artist | business). Sections and their editors are listed in
  `functions/_lib/content.js` (`SECTIONS`, `DEFAULT_ORDER`), drawn in `functions/_lib/render.js` (`DRAW`) and edited in
  `public/admin/admin.js` (`EDITORS`). A new section needs all three plus tests.
- `npm run check` must pass before a push (CI runs it). `tests/api.test.mjs` uses a real SQLite database (`tests/_d1.mjs`)
  and an in-memory bucket (`tests/_r2.mjs`); `tests/browser.mjs` runs `scripts/dev.mjs` and the real editor.
- Client-facing wording: "we" / "NuRenaissance Media", never "I". The client owns their accounts; never put a client's
  password or secret in the repository.
- Template changes reach existing clients only when copied into their own repositories (see README, Changing the template).
