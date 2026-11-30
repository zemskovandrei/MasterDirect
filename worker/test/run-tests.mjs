// End-to-end tests of the worker against fake Telegram and Supabase APIs and a
// SQLite-backed stand-in for D1. Run: npm test (Node 22+).
import { build } from 'esbuild';
import { DatabaseSync } from 'node:sqlite';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
const out = path.join(here, '.build', 'worker.mjs');
await build({
  entryPoints: [path.join(here, '..', 'src', 'index.ts')],
  bundle: true,
  format: 'esm',
  platform: 'neutral',
  outfile: out,
  logLevel: 'error',
});

// ——— D1 stand-in ———
class Stmt {
  constructor(db, sql) {
    this.db = db;
    this.sql = sql;
    this.values = [];
  }
  bind(...values) {
    this.values = values.map((v) => (v === undefined ? null : v));
    return this;
  }
  async first() {
    return this.db.prepare(this.sql).get(...this.values) ?? null;
  }
  async all() {
    return { results: this.db.prepare(this.sql).all(...this.values) };
  }
  async run() {
    const r = this.db.prepare(this.sql).run(...this.values);
    return { meta: { changes: Number(r.changes) } };
  }
}
class FakeD1 {
  constructor() {
    this.db = new DatabaseSync(':memory:');
  }
  prepare(sql) {
    return new Stmt(this.db, sql);
  }
  async batch(stmts) {
    const results = [];
    for (const s of stmts) results.push(await s.run());
    return results;
  }
}

// ——— fake external APIs ———
const sent = []; // telegram calls
const sb = { inserts: [], uploads: [], deletes: [], orders: [], users: { 'tok-owner': { id: 'u1', email: 'x@y.z' } } };
let orderSeq = 100;

globalThis.fetch = async (input, init = {}) => {
  const url = typeof input === 'string' ? input : input.url;
  const method = (init.method ?? 'GET').toUpperCase();
  const body = init.body && typeof init.body === 'string' ? JSON.parse(init.body) : init.body;
  const ok = (data, status = 200) =>
    new Response(status === 204 ? null : typeof data === 'string' ? data : JSON.stringify(data), { status, headers: { 'content-type': 'application/json' } });

  let m;
  if ((m = url.match(/api\.telegram\.org\/file\/bot[^/]+\/(.+)$/))) {
    return new Response(new Uint8Array([1, 2, 3]), { headers: { 'content-type': m[1].endsWith('.mp4') ? 'video/mp4' : 'image/jpeg' } });
  }
  if ((m = url.match(/api\.telegram\.org\/bot[^/]+\/(\w+)$/))) {
    const methodName = m[1];
    sent.push({ method: methodName, body });
    if (methodName === 'getFile') return ok({ ok: true, result: { file_path: `photos/${body.file_id}.jpg` } });
    if (methodName === 'getMe') return ok({ ok: true, result: { username: 'master_direct_bot' } });
    if (methodName === 'sendMessage' && body.chat_id === 999) return ok({ ok: false, error_code: 403, description: 'Forbidden: bot was blocked by the user' }, 403);
    return ok({ ok: true, result: methodName === 'getWebhookInfo' ? { url: 'x' } : true });
  }
  if (url.includes('/storage/v1/object/')) {
    sb.uploads.push(url);
    return ok({ Key: 'x' });
  }
  if (url.includes('/auth/v1/user')) {
    const token = (init.headers?.Authorization ?? '').replace('Bearer ', '');
    const user = sb.users[token];
    return user ? ok(user) : ok({ msg: 'invalid' }, 401);
  }
  if ((m = url.match(/\/rest\/v1\/([^?]+)\??(.*)$/))) {
    const table = decodeURIComponent(m[1]);
    const query = m[2];
    if (method === 'POST') {
      const rows = Array.isArray(body) ? body : [body];
      sb.inserts.push({ table, rows });
      if (table === 'order') {
        const row = { ...rows[0], id: ++orderSeq, created_at: new Date().toISOString() };
        sb.orders.push(row);
        return ok([row], 201);
      }
      return ok(init.headers?.Prefer === 'return=representation' ? rows : '', 201);
    }
    if (method === 'PATCH') return ok('', 204);
    if (method === 'DELETE') {
      sb.deletes.push({ table, query });
      return ok('', 204);
    }
    if (method === 'GET') {
      if (table === 'order' && query.includes('created_at=gt.')) {
        const since = decodeURIComponent(query.match(/created_at=gt\.([^&]+)/)[1]);
        return ok(sb.orders.filter((o) => o.created_at > since));
      }
      if (table === 'order') return ok([{ id: '5', user_id: 'u1' }]);
      if (table === 'portfolio_works') return ok([{ id: '7', specialist_id: 'someone-else' }]);
      if (table === 'specialist') return ok([]);
      return ok([]);
    }
  }
  throw new Error(`unexpected fetch ${method} ${url}`);
};

const worker = (await import(out)).default;
const env = {
  DB: new FakeD1(),
  TELEGRAM_BOT_TOKEN: '123:abc',
  TELEGRAM_WEBHOOK_SECRET: 's3cret',
  SUPABASE_URL: 'https://proj.supabase.co/rest/v1',
  SUPABASE_SERVICE_ROLE_KEY: 'eyJkey',
  SITE_ORIGIN: 'https://masterdirect.ge',
  ADMIN_CHAT_IDS: '42',
  ADMIN_EMAILS: 'admin@smartbuild.tech',
  ALLOWED_ORIGINS: 'https://masterdirect.ge',
};
const ctx = { waitUntil: (p) => p, passThroughOnException() {} };

let updateId = 1;
async function post(update, secret = 's3cret') {
  const res = await worker.fetch(
    new Request('https://bot.example.workers.dev/telegram/webhook', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Telegram-Bot-Api-Secret-Token': secret },
      body: JSON.stringify({ update_id: update.update_id ?? updateId++, ...update }),
    }),
    env,
    ctx,
  );
  return res;
}
const from = (id, extra = {}) => ({ id, username: `user${id}`, language_code: 'ru', ...extra });
const text = (chat, t, extra) => post({ message: { message_id: 1, chat: { id: chat, type: 'private' }, from: from(chat, extra), text: t } });
const click = (chat, data, extra) =>
  post({ callback_query: { id: `cb${updateId}`, from: from(chat, extra), data, message: { message_id: 1, chat: { id: chat, type: 'private' } } } });
const photo = (chat, uid, extra = {}) =>
  post({
    message: {
      message_id: 1,
      chat: { id: chat, type: 'private' },
      from: from(chat),
      ...extra,
      photo: [
        { file_id: `${uid}-small`, file_unique_id: `${uid}s`, width: 90, height: 90 },
        { file_id: uid, file_unique_id: uid, width: 1280, height: 960 },
      ],
    },
  });
const lastTo = (chat) => [...sent].reverse().find((s) => s.method === 'sendMessage' && s.body.chat_id === chat)?.body;
const messagesTo = (chat) => sent.filter((s) => s.method === 'sendMessage' && s.body.chat_id === chat).map((s) => s.body);
const buttons = (msg) => (msg?.reply_markup?.inline_keyboard ?? []).flat();

let passed = 0;
async function test(name, fn) {
  try {
    await fn();
    passed += 1;
    console.log(`  ✓ ${name}`);
  } catch (error) {
    console.error(`  ✗ ${name}\n    ${error.stack}`);
    process.exitCode = 1;
  }
}

console.log('Telegram bot');

await test('rejects webhook calls without the secret', async () => {
  const res = await post({ message: { message_id: 1, chat: { id: 1, type: 'private' }, text: '/start' } }, 'wrong');
  assert.equal(res.status, 401);
});

await test('first /start asks for a language, Georgian switches texts', async () => {
  await text(10, '/start');
  assert.match(lastTo(10).text, /Choose language/);
  await click(10, 'lang:ka');
  const msgs = messagesTo(10);
  assert.match(msgs.at(-1).text, /გამარჯობა/);
  assert.ok(buttons(msgs.at(-1)).some((b) => b.text.includes('შეკვეთის')));
  await text(10, '/start');
  assert.match(lastTo(10).text, /გამარჯობა/, 'language is remembered');
});

await test('ignores a repeated update (Telegram retry)', async () => {
  const before = sent.length;
  await post({ update_id: 5000, message: { message_id: 1, chat: { id: 10, type: 'private' }, from: from(10), text: '/myid' } });
  await post({ update_id: 5000, message: { message_id: 1, chat: { id: 10, type: 'private' }, from: from(10), text: '/myid' } });
  assert.equal(sent.length - before, 1);
});

await test('master subscribes to tiling jobs in Tbilisi', async () => {
  await click(20, 'lang:en');
  await click(20, 'menu:notify');
  await click(20, 'nspec:tiler');
  await click(20, 'nspec:next');
  await click(20, 'ncity:tbilisi');
  assert.match(lastTo(20).text, /Subscribed[\s\S]*Tiling[\s\S]*Tbilisi/);
  // another master: plumbing, Batumi — must not get a tiling job in Tbilisi
  await click(21, 'lang:ru');
  await click(21, 'menu:notify');
  await click(21, 'nspec:plumber');
  await click(21, 'nspec:next');
  await click(21, 'ncity:batumi');
});

await test('client posts a job with an album of photos; matching master and admin are notified', async () => {
  await click(30, 'lang:ru');
  await click(30, 'menu:job');
  await click(30, 'jobcity:tbilisi');
  await click(30, 'jobcat:tiler');
  await text(30, 'Положить плитку в ванной 6 м², срок неделя');
  await text(30, 'Нино');
  await text(30, '+995 555 12 34 56');
  await text(30, '800 лари');
  // album: three photos arrive at the same time
  await Promise.all([photo(30, 'p1', { media_group_id: 'g' }), photo(30, 'p2', { media_group_id: 'g' })]);
  await photo(30, 'p1'); // duplicate
  assert.match(lastTo(30).text, /уже добавлено/);
  await photo(30, 'p3');
  await photo(30, 'p4');
  assert.match(lastTo(30).text, /Уже 3 фото/);
  await click(30, 'jobphotos:done');
  assert.match(lastTo(30).text, /Фото: 3/);
  sent.length = 0;
  await click(30, 'pub:job');
  const order = sb.inserts.find((i) => i.table === 'order').rows[0];
  assert.equal(order.city, 'Тбилиси');
  assert.equal(order.category, 'Плитка');
  assert.equal(order.budget, 800);
  assert.match(order.description, /Фото объекта: https:\/\/proj\.supabase\.co\/storage\/v1\/object\/public\/orders-files\/bot_/);
  assert.equal(sb.inserts.find((i) => i.table === 'order_files').rows.length, 3);
  assert.match(messagesTo(30).at(-1).text, /Заказ на сайте/);
  assert.match(lastTo(20).text, /New job[\s\S]*Tbilisi[\s\S]*Tiling[\s\S]*800 ₾/, 'subscribed master gets it in English');
  assert.doesNotMatch(lastTo(20).text, /555 12 34/, 'no client phone in the notification');
  assert.ok(lastTo(42), 'admin is notified');
  assert.equal(lastTo(21), undefined, 'plumber in Batumi is not notified');
});

await test('master joins the catalog with photos and video; auto-subscribed', async () => {
  await click(40, 'lang:ru');
  await click(40, 'menu:master');
  await text(40, 'Гиорги Беридзе');
  await text(40, '555 11 22 33');
  await click(40, 'spec:electrician');
  await click(40, 'spec:drywall');
  await click(40, 'spec:next');
  await click(40, 'city:batumi');
  await text(40, 'Старый Батуми');
  await click(40, 'photos:done');
  assert.ok(sent.some((s) => s.method === 'answerCallbackQuery' && /минимум 1 фото/.test(s.body.text ?? '')));
  await Promise.all([photo(40, 'm1'), photo(40, 'm2')]);
  await post({ message: { message_id: 2, chat: { id: 40, type: 'private' }, from: from(40), video: { file_id: 'v1', file_unique_id: 'v1', mime_type: 'video/mp4' } } });
  await click(40, 'photos:done');
  assert.match(lastTo(40).text, /Фото: 2[\s\S]*Видео: 1/);
  await click(40, 'pub:master');
  const spec = sb.inserts.find((i) => i.table === 'specialist').rows[0];
  assert.deepEqual(spec.skills, ['electrician', 'drywall']);
  assert.equal(spec.city, 'Батуми · Старый Батуми');
  assert.equal(sb.inserts.find((i) => i.table === 'portfolio_works').rows.length, 2);
  assert.ok(sb.inserts.some((i) => i.table === 'work_videos'));
  assert.match(lastTo(40).text, /уже в каталоге[\s\S]*Новые заказы/);
  await text(40, '/notify');
  assert.match(lastTo(40).text, /Электрика, Гипсокартон[\s\S]*Батуми/);
});

await test('calculator: floor tiles 4×3 m, 60×60 → 37 tiles (same as the site)', async () => {
  await click(50, 'lang:ru');
  await click(50, 'menu:calc');
  await click(50, 'calc:tile_floor');
  await text(50, '4 x 3');
  await click(50, 'calct:60x60');
  const msg = lastTo(50);
  assert.match(msg.text, /Плитка 60×60 \(\+10%\): 37 шт/);
  assert.ok(buttons(msg).some((b) => b.url === 'https://masterdirect.ge/kalkulyator/'));
  await click(50, 'calcorder:tiler');
  await click(50, 'jobcity:batumi');
  assert.match(lastTo(50).text, /Вид работ: Плитка/, 'order flow skips the category question');
});

await test('calculator: wallpaper asks for ceiling height, accepts typed value', async () => {
  await click(50, 'menu:calc');
  await click(50, 'calc:wallpaper');
  await text(50, '4,5 3');
  assert.match(lastTo(50).text, /Высота потолка/);
  await text(50, '2,8');
  assert.match(lastTo(50).text, /Обои 1,06×10,05 м: \d+ рул\./);
});

await test('review goes to moderation and admin is told', async () => {
  await click(60, 'lang:ru');
  await click(60, 'menu:review');
  await text(60, 'Лаша');
  await click(60, 'revkind:review');
  await text(60, 'коротко');
  assert.match(lastTo(60).text, /минимум 20/);
  await text(60, 'Отличный мастер, всё сделал быстро и аккуратно');
  await click(60, 'pub:review');
  const review = sb.inserts.find((i) => i.table === 'site_reviews').rows[0];
  assert.equal(review.is_approved, false);
  assert.match(lastTo(42).text, /отзыв/i);
});

await test('session survives "restart" (state lives in the database)', async () => {
  await click(70, 'lang:ru');
  await click(70, 'menu:job');
  await click(70, 'jobcity:batumi');
  // a brand-new worker instance would only have the database
  const fresh = (await import(`${out}?again`)).default;
  await fresh.fetch(
    new Request('https://x/telegram/webhook', {
      method: 'POST',
      headers: { 'X-Telegram-Bot-Api-Secret-Token': 's3cret' },
      body: JSON.stringify({ update_id: updateId++, callback_query: { id: 'c', from: from(70), data: 'jobcat:plumber', message: { message_id: 1, chat: { id: 70, type: 'private' } } } }),
    }),
    env,
    ctx,
  );
  assert.match(lastTo(70).text, /Вид работ: Сантехника/);
});

await test('cron: first run only sets a starting point, then notifies about site orders', async () => {
  sent.length = 0;
  await worker.scheduled({}, env, ctx);
  sb.orders.push({ id: 900, title: 'Косметический ремонт — квартира', city: 'batumi', category: 'Косметический', budget: null, description: 'Покраска стен', status: 'active', created_at: new Date(Date.now() + 1000).toISOString() });
  await worker.scheduled({}, env, ctx);
  assert.match(lastTo(21).text, /Новый заказ[\s\S]*Батуми/, 'Batumi master gets a site order of an unknown work type');
  assert.equal(lastTo(20), undefined, 'Tbilisi-only master does not');
  const count = messagesTo(21).length;
  await worker.scheduled({}, env, ctx);
  assert.equal(messagesTo(21).length, count, 'no repeats');
});

await test('blocked user is unsubscribed', async () => {
  await click(999, 'lang:ru').catch(() => {});
  await env.DB.prepare("INSERT OR REPLACE INTO users(chat_id, lang, notify, specs, cities, created_at, updated_at) VALUES (999, 'ru', 1, '[]', '[]', 0, 0)").run();
  sb.orders.push({ id: 901, title: 'x', city: 'Тбилиси', category: 'Плитка', status: 'active', created_at: new Date(Date.now() + 5000).toISOString() });
  await worker.scheduled({}, env, ctx);
  const row = await env.DB.prepare('SELECT notify FROM users WHERE chat_id = 999').first();
  assert.equal(row.notify, 0);
});

console.log('Site API');

await test('owner can delete own order, CORS allowed for the site', async () => {
  const res = await worker.fetch(
    new Request('https://x/api/orders/5', { method: 'DELETE', headers: { Authorization: 'Bearer tok-owner', Origin: 'https://masterdirect.ge' } }),
    env,
    ctx,
  );
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('Access-Control-Allow-Origin'), 'https://masterdirect.ge');
  assert.deepEqual(sb.deletes.at(-1), { table: 'order', query: 'id=eq.5' });
});

await test('cannot delete someone else’s portfolio work; no token → 401', async () => {
  const forbidden = await worker.fetch(new Request('https://x/api/portfolio-works/7', { method: 'DELETE', headers: { Authorization: 'Bearer tok-owner' } }), env, ctx);
  assert.equal(forbidden.status, 403);
  const anon = await worker.fetch(new Request('https://x/api/portfolio-works/7', { method: 'DELETE' }), env, ctx);
  assert.equal(anon.status, 401);
});

await test('/setup needs the key and registers webhook + commands in 3 languages', async () => {
  const no = await worker.fetch(new Request('https://bot.example.workers.dev/setup?key=nope'), env, ctx);
  assert.equal(no.status, 403);
  sent.length = 0;
  const yes = await worker.fetch(new Request('https://bot.example.workers.dev/setup?key=s3cret'), env, ctx);
  assert.equal(yes.status, 200);
  const hook = sent.find((s) => s.method === 'setWebhook').body;
  assert.equal(hook.url, 'https://bot.example.workers.dev/telegram/webhook');
  assert.equal(hook.secret_token, 's3cret');
  assert.equal(sent.filter((s) => s.method === 'setMyCommands').length, 3);
});

console.log(`\n${passed} passed${process.exitCode ? ', some FAILED' : ''}`);
