import type { CityId } from './catalog';
import type { Lang } from './i18n';

export interface Env {
  DB: D1Database;
  TELEGRAM_BOT_TOKEN: string;
  TELEGRAM_WEBHOOK_SECRET?: string;
  SUPABASE_URL: string;
  SUPABASE_SERVICE_ROLE_KEY: string;
  SITE_ORIGIN?: string;
  /** Comma-separated Telegram chat ids that get copies of new jobs, masters and reviews. */
  ADMIN_CHAT_IDS?: string;
  ADMIN_EMAILS?: string;
  ALLOWED_ORIGINS?: string;
}

export type Flow = 'menu' | 'master' | 'job' | 'review' | 'notify' | 'calc';

export type Step =
  | 'menu'
  | 'name'
  | 'phone'
  | 'specialty'
  | 'city'
  | 'district'
  | 'photos'
  | 'confirm'
  | 'job_city'
  | 'job_category'
  | 'job_description'
  | 'job_name'
  | 'job_phone'
  | 'job_budget'
  | 'job_photos'
  | 'job_confirm'
  | 'review_name'
  | 'review_kind'
  | 'review_text'
  | 'review_confirm'
  | 'notify_specs'
  | 'notify_cities'
  | 'calc_material'
  | 'calc_size'
  | 'calc_height'
  | 'calc_tile';

export interface Session {
  flow: Flow;
  step: Step;
  name?: string;
  phone?: string;
  specialties: string[];
  city?: CityId;
  district?: string;
  category?: string;
  description?: string;
  budget?: number | null;
  reviewKind?: 'review' | 'site';
  reviewText?: string;
  notifySpecs?: string[];
  calc?: { mat: string; L?: number; W?: number; H?: number };
}

export interface UserRow {
  chat_id: number;
  username: string | null;
  lang: Lang | null;
  notify: number;
  specs: string[];
  cities: string[];
}

export interface MediaRow {
  kind: 'photo' | 'video';
  file_id: string;
  file_unique_id: string;
  file_name: string | null;
}

export function emptySession(): Session {
  return { flow: 'menu', step: 'menu', specialties: [] };
}

const SCHEMA = [
  'CREATE TABLE IF NOT EXISTS sessions(chat_id INTEGER PRIMARY KEY, data TEXT NOT NULL, updated_at INTEGER NOT NULL)',
  'CREATE TABLE IF NOT EXISTS session_media(chat_id INTEGER NOT NULL, kind TEXT NOT NULL, file_id TEXT NOT NULL, file_unique_id TEXT NOT NULL, file_name TEXT, created_at INTEGER NOT NULL, PRIMARY KEY(chat_id, file_unique_id))',
  "CREATE TABLE IF NOT EXISTS users(chat_id INTEGER PRIMARY KEY, username TEXT, lang TEXT, notify INTEGER NOT NULL DEFAULT 0, specs TEXT NOT NULL DEFAULT '[]', cities TEXT NOT NULL DEFAULT '[]', created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL)",
  'CREATE TABLE IF NOT EXISTS seen_updates(update_id INTEGER PRIMARY KEY, at INTEGER NOT NULL)',
  'CREATE TABLE IF NOT EXISTS kv(key TEXT PRIMARY KEY, value TEXT NOT NULL)',
];

let schemaReady: Promise<unknown> | null = null;

/** Idempotent; runs once per worker instance so a fresh database just works. */
export function ensureSchema(db: D1Database): Promise<unknown> {
  if (!schemaReady) {
    schemaReady = db.batch(SCHEMA.map((sql) => db.prepare(sql))).catch((error) => {
      schemaReady = null;
      throw error;
    });
  }
  return schemaReady;
}

/** Telegram may resend an update; returns false if we already handled it. */
export async function markUpdate(db: D1Database, updateId: number): Promise<boolean> {
  const res = await db
    .prepare('INSERT OR IGNORE INTO seen_updates(update_id, at) VALUES (?, ?)')
    .bind(updateId, Date.now())
    .run();
  return (res.meta.changes ?? 0) > 0;
}

export async function getSession(db: D1Database, chatId: number): Promise<Session> {
  const row = await db.prepare('SELECT data FROM sessions WHERE chat_id = ?').bind(chatId).first<{ data: string }>();
  if (!row) return emptySession();
  try {
    const parsed = JSON.parse(row.data) as Session;
    return { ...emptySession(), ...parsed, specialties: parsed.specialties ?? [] };
  } catch {
    return emptySession();
  }
}

export async function saveSession(db: D1Database, chatId: number, session: Session): Promise<void> {
  await db
    .prepare(
      'INSERT INTO sessions(chat_id, data, updated_at) VALUES (?, ?, ?) ON CONFLICT(chat_id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at',
    )
    .bind(chatId, JSON.stringify(session), Date.now())
    .run();
}

/** New flow: fresh session and no leftover photos from an earlier attempt. */
export async function resetSession(db: D1Database, chatId: number, session: Session): Promise<void> {
  await db.batch([
    db.prepare('DELETE FROM session_media WHERE chat_id = ?').bind(chatId),
    db
      .prepare(
        'INSERT INTO sessions(chat_id, data, updated_at) VALUES (?, ?, ?) ON CONFLICT(chat_id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at',
      )
      .bind(chatId, JSON.stringify(session), Date.now()),
  ]);
}

export async function clearSession(db: D1Database, chatId: number): Promise<void> {
  await db.batch([
    db.prepare('DELETE FROM sessions WHERE chat_id = ?').bind(chatId),
    db.prepare('DELETE FROM session_media WHERE chat_id = ?').bind(chatId),
  ]);
}

export async function clearMedia(db: D1Database, chatId: number): Promise<void> {
  await db.prepare('DELETE FROM session_media WHERE chat_id = ?').bind(chatId).run();
}

export async function mediaCounts(db: D1Database, chatId: number): Promise<{ photos: number; videos: number }> {
  const rows = await db
    .prepare('SELECT kind, COUNT(*) AS n FROM session_media WHERE chat_id = ? GROUP BY kind')
    .bind(chatId)
    .all<{ kind: string; n: number }>();
  const counts = { photos: 0, videos: 0 };
  for (const r of rows.results ?? []) {
    if (r.kind === 'photo') counts.photos = r.n;
    if (r.kind === 'video') counts.videos = r.n;
  }
  return counts;
}

/**
 * Albums arrive as several updates at once, so media go to their own table:
 * each insert is atomic and none overwrite each other.
 */
export async function addMedia(
  db: D1Database,
  chatId: number,
  item: { kind: 'photo' | 'video'; fileId: string; fileUniqueId: string; fileName?: string },
): Promise<boolean> {
  const res = await db
    .prepare(
      'INSERT OR IGNORE INTO session_media(chat_id, kind, file_id, file_unique_id, file_name, created_at) VALUES (?, ?, ?, ?, ?, ?)',
    )
    .bind(chatId, item.kind, item.fileId, item.fileUniqueId, item.fileName ?? null, Date.now())
    .run();
  return (res.meta.changes ?? 0) > 0;
}

export async function listMedia(db: D1Database, chatId: number): Promise<MediaRow[]> {
  const rows = await db
    .prepare('SELECT kind, file_id, file_unique_id, file_name FROM session_media WHERE chat_id = ? ORDER BY created_at, rowid')
    .bind(chatId)
    .all<MediaRow>();
  return rows.results ?? [];
}

function parseList(raw: unknown): string[] {
  try {
    const v = JSON.parse(String(raw ?? '[]'));
    return Array.isArray(v) ? v.map(String) : [];
  } catch {
    return [];
  }
}

export async function getUser(db: D1Database, chatId: number): Promise<UserRow | null> {
  const row = await db
    .prepare('SELECT chat_id, username, lang, notify, specs, cities FROM users WHERE chat_id = ?')
    .bind(chatId)
    .first<{ chat_id: number; username: string | null; lang: string | null; notify: number; specs: string; cities: string }>();
  if (!row) return null;
  return {
    chat_id: row.chat_id,
    username: row.username,
    lang: (row.lang as Lang | null) ?? null,
    notify: row.notify,
    specs: parseList(row.specs),
    cities: parseList(row.cities),
  };
}

export async function upsertUser(
  db: D1Database,
  chatId: number,
  patch: { username?: string | null; lang?: Lang; notify?: boolean; specs?: string[]; cities?: string[] },
): Promise<void> {
  const now = Date.now();
  await db
    .prepare('INSERT OR IGNORE INTO users(chat_id, username, lang, created_at, updated_at) VALUES (?, ?, NULL, ?, ?)')
    .bind(chatId, patch.username ?? null, now, now)
    .run();
  const sets: string[] = ['updated_at = ?'];
  const values: unknown[] = [now];
  if (patch.username) {
    sets.push('username = ?');
    values.push(patch.username);
  }
  if (patch.lang) {
    sets.push('lang = ?');
    values.push(patch.lang);
  }
  if (patch.notify !== undefined) {
    sets.push('notify = ?');
    values.push(patch.notify ? 1 : 0);
  }
  if (patch.specs) {
    sets.push('specs = ?');
    values.push(JSON.stringify(patch.specs));
  }
  if (patch.cities) {
    sets.push('cities = ?');
    values.push(JSON.stringify(patch.cities));
  }
  await db
    .prepare(`UPDATE users SET ${sets.join(', ')} WHERE chat_id = ?`)
    .bind(...values, chatId)
    .run();
}

export async function listSubscribers(db: D1Database): Promise<UserRow[]> {
  const rows = await db
    .prepare('SELECT chat_id, username, lang, notify, specs, cities FROM users WHERE notify = 1')
    .all<{ chat_id: number; username: string | null; lang: string | null; notify: number; specs: string; cities: string }>();
  return (rows.results ?? []).map((row) => ({
    chat_id: row.chat_id,
    username: row.username,
    lang: (row.lang as Lang | null) ?? null,
    notify: row.notify,
    specs: parseList(row.specs),
    cities: parseList(row.cities),
  }));
}

export async function kvGet(db: D1Database, key: string): Promise<string | null> {
  const row = await db.prepare('SELECT value FROM kv WHERE key = ?').bind(key).first<{ value: string }>();
  return row?.value ?? null;
}

export async function kvSet(db: D1Database, key: string, value: string): Promise<void> {
  await db
    .prepare('INSERT INTO kv(key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value')
    .bind(key, value)
    .run();
}

/** Drop abandoned dialogs after 7 days and remembered update ids after 2 days. */
export async function cleanup(db: D1Database): Promise<void> {
  const now = Date.now();
  await db.batch([
    db.prepare('DELETE FROM sessions WHERE updated_at < ?').bind(now - 7 * 86_400_000),
    db.prepare('DELETE FROM session_media WHERE created_at < ?').bind(now - 7 * 86_400_000),
    db.prepare('DELETE FROM seen_updates WHERE at < ?').bind(now - 2 * 86_400_000),
  ]);
}
