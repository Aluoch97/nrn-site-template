// Saving and reading the content document in the D1 database bound as DB. Every save is also kept in a short history
// (the newest 30), so a client who deletes something by mistake can put an earlier version back from /admin.
import { clean, starter } from './content.js';

export const HISTORY_KEEP = 30;
let ready = null;

async function setup(db) {
  if (!ready) {
    ready = db.batch([
      db.prepare('CREATE TABLE IF NOT EXISTS content (id INTEGER PRIMARY KEY CHECK (id = 1), doc TEXT NOT NULL, at INTEGER NOT NULL)'),
      db.prepare('CREATE TABLE IF NOT EXISTS history (id INTEGER PRIMARY KEY AUTOINCREMENT, doc TEXT NOT NULL, at INTEGER NOT NULL, note TEXT)'),
      db.prepare('CREATE TABLE IF NOT EXISTS login_fails (ip TEXT PRIMARY KEY, n INTEGER NOT NULL, first INTEGER NOT NULL)'),
    ]).catch((e) => { ready = null; throw e; });
  }
  return ready;
}
export const resetSetupForTests = () => { ready = null; };

export async function getContent(env) {
  const kind = env.SITE_KIND;
  if (!env.DB) return { content: starter(kind), at: 0, stored: false };
  await setup(env.DB);
  const row = await env.DB.prepare('SELECT doc, at FROM content WHERE id = 1').first();
  if (!row) return { content: starter(kind), at: 0, stored: false };
  try { return { content: clean(JSON.parse(row.doc), kind), at: row.at, stored: true }; }
  catch { return { content: starter(kind), at: row.at, stored: false }; }
}

// `expectAt` is the save time the editor started from: if someone else saved in between, the save is refused instead of
// silently wiping their changes.
export async function saveContent(env, input, { expectAt, note = 'Saved' } = {}) {
  await setup(env.DB);
  const now = await getContent(env);
  if (expectAt !== undefined && now.at !== expectAt) return { ok: false, conflict: true, at: now.at };
  const doc = clean(input, now.content.site.kind);
  const at = Math.max(Date.now(), now.at + 1);
  const body = JSON.stringify(doc);
  await env.DB.batch([
    env.DB.prepare('INSERT INTO content (id, doc, at) VALUES (1, ?, ?) ON CONFLICT(id) DO UPDATE SET doc = excluded.doc, at = excluded.at').bind(body, at),
    env.DB.prepare('INSERT INTO history (doc, at, note) VALUES (?, ?, ?)').bind(body, at, String(note).slice(0, 60)),
    env.DB.prepare(`DELETE FROM history WHERE id NOT IN (SELECT id FROM history ORDER BY id DESC LIMIT ${HISTORY_KEEP})`),
  ]);
  return { ok: true, at, content: doc };
}

export async function listHistory(env) {
  await setup(env.DB);
  const { results } = await env.DB.prepare('SELECT id, at, note FROM history ORDER BY id DESC').all();
  return results;
}

export async function restore(env, id) {
  await setup(env.DB);
  const row = await env.DB.prepare('SELECT doc, at FROM history WHERE id = ?').bind(Number(id) || 0).first();
  if (!row) return { ok: false, message: 'That saved version no longer exists.' };
  const when = new Date(row.at).toISOString().slice(0, 16).replace('T', ' ');
  return saveContent(env, JSON.parse(row.doc), { note: `Restored the version from ${when} UTC` });
}

export { setup };
