import { cityFromText, cityLabel, specLabel, specialtyFromText } from './catalog';
import { t, type Lang } from './i18n';
import type { OrderRow } from './publish';
import { kvGet, kvSet, listSubscribers, upsertUser, type Env } from './store';
import type { Supabase } from './supabase';
import { Telegram, TelegramError } from './telegram';

const NOISE = /^(Заказчик|Контакт|Telegram|Фото объекта|Видео объекта|Направлено|Телефон|Имя):/i;

function snippet(description: string | null | undefined): string {
  const text = (description ?? '')
    .split('\n')
    .filter((line) => !NOISE.test(line.trim()))
    .join('\n')
    .replace(/^Состав работ:\s*/im, '')
    .trim();
  return text.length > 400 ? `${text.slice(0, 400)}…` : text;
}

export function orderMessage(order: OrderRow, lang: Lang): string {
  const d = t(lang);
  const specKey = specialtyFromText(order.category);
  const cityKey = cityFromText(order.city);
  const budget = order.budget != null && String(order.budget).trim() !== '' ? `${order.budget} ₾` : d.budgetNone;
  return [
    `${d.newOrder}: ${order.title ?? ''}`.trim(),
    '',
    `${d.fCity}: ${cityKey ? cityLabel(cityKey, lang) : order.city ?? '—'}`,
    `${d.fCategory}: ${specKey ? specLabel(specKey, lang) : order.category ?? '—'}`,
    `${d.fBudget}: ${budget}`,
    snippet(order.description) ? `\n${snippet(order.description)}` : '',
  ]
    .filter((line) => line !== undefined)
    .join('\n')
    .trim();
}

function adminIds(env: Env): number[] {
  return (env.ADMIN_CHAT_IDS ?? '')
    .split(',')
    .map((s) => Number(s.trim()))
    .filter((n) => Number.isFinite(n) && n !== 0);
}

/** Send to admins, and to subscribed masters whose work types and cities match. */
export async function notifyOrder(env: Env, tg: Telegram, order: OrderRow, siteOrigin: string): Promise<number> {
  const specKey = specialtyFromText(order.category);
  const cityKey = cityFromText(order.city);
  const recipients = new Map<number, Lang>();

  for (const sub of await listSubscribers(env.DB)) {
    const specOk = !specKey || sub.specs.length === 0 || sub.specs.includes(specKey);
    const cityOk = !cityKey || sub.cities.length === 0 || sub.cities.includes(cityKey);
    if (specOk && cityOk) recipients.set(sub.chat_id, sub.lang ?? 'ru');
  }
  for (const id of adminIds(env)) {
    if (!recipients.has(id)) recipients.set(id, 'ru');
  }

  let sent = 0;
  for (const [chatId, lang] of recipients) {
    try {
      await tg.send(chatId, orderMessage(order, lang), [[{ text: t(lang).btnOpenJobs, url: `${siteOrigin}/jobs` }]]);
      sent += 1;
    } catch (error) {
      // The user blocked the bot or deleted the chat: stop sending.
      if (error instanceof TelegramError && (error.code === 403 || error.code === 400)) {
        await upsertUser(env.DB, chatId, { notify: false });
      } else {
        console.error('[notify] send failed', chatId, error);
      }
    }
  }
  return sent;
}

export async function notifyAdmins(env: Env, tg: Telegram, text: string, url?: string): Promise<void> {
  for (const id of adminIds(env)) {
    try {
      await tg.send(id, text, url ? [[{ text: '↗', url }]] : undefined);
    } catch (error) {
      console.error('[notify] admin send failed', id, error);
    }
  }
}

async function rememberNotified(env: Env, id: string | number): Promise<void> {
  const raw = await kvGet(env.DB, 'orders_notified');
  const ids: string[] = raw ? (JSON.parse(raw) as string[]) : [];
  ids.push(String(id));
  await kvSet(env.DB, 'orders_notified', JSON.stringify(ids.slice(-200)));
}

export async function markOrderNotified(env: Env, id: string | number): Promise<void> {
  await rememberNotified(env, id);
}

const ORDER_FIELDS = 'id,title,city,category,budget,description,status,created_at';

/**
 * Every few minutes: look for orders created since the last run — on the site or in
 * the bot — and notify. The first run only sets the starting point (no old spam).
 */
export async function pollNewOrders(env: Env, sb: Supabase, tg: Telegram, siteOrigin: string): Promise<number> {
  const cursor = await kvGet(env.DB, 'orders_cursor');
  if (!cursor) {
    await kvSet(env.DB, 'orders_cursor', new Date().toISOString());
    return 0;
  }
  const notifiedRaw = await kvGet(env.DB, 'orders_notified');
  const notified = new Set<string>(notifiedRaw ? (JSON.parse(notifiedRaw) as string[]) : []);

  const rows = await sb.select<OrderRow>(
    'order',
    `select=${ORDER_FIELDS}&created_at=gt.${encodeURIComponent(cursor)}&order=created_at.asc&limit=25`,
  );
  let count = 0;
  let newest = cursor;
  for (const order of rows) {
    if (order.created_at && order.created_at > newest) newest = order.created_at;
    const status = String(order.status ?? 'active').toLowerCase();
    if (notified.has(String(order.id)) || (status && status !== 'active')) continue;
    count += await notifyOrder(env, tg, order, siteOrigin);
    await rememberNotified(env, order.id);
  }
  if (newest !== cursor) await kvSet(env.DB, 'orders_cursor', newest);
  return count;
}
