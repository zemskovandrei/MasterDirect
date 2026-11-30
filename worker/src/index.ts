import { BOT_BUILD, handleUpdate, setupBot, siteOrigin } from './bot';
import { pollNewOrders } from './notify';
import { cleanup, ensureSchema, markUpdate, type Env } from './store';
import { Supabase, eq } from './supabase';
import { Telegram, type TgUpdate } from './telegram';

function json(body: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', ...headers },
  });
}

function corsHeaders(env: Env, request: Request): Record<string, string> {
  const origin = request.headers.get('Origin') ?? '';
  const allowed = (env.ALLOWED_ORIGINS ?? '').split(',').map((s) => s.trim()).filter(Boolean);
  const ok = !origin || allowed.length === 0 || allowed.includes(origin) || /^http:\/\/localhost(:\d+)?$/.test(origin);
  return ok && origin
    ? {
        'Access-Control-Allow-Origin': origin,
        'Access-Control-Allow-Methods': 'GET, DELETE, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type, Authorization',
        'Access-Control-Max-Age': '86400',
        Vary: 'Origin',
      }
    : {};
}

/** Constant-time-ish comparison for the webhook secret. */
function sameSecret(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

async function isAdmin(env: Env, sb: Supabase, user: { id: string; email: string | null }): Promise<boolean> {
  const emails = (env.ADMIN_EMAILS ?? '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
  if (user.email && emails.includes(user.email)) return true;
  try {
    const rows = await sb.select<{ role?: string | null }>('specialist', `select=role&id=${eq(user.id)}&limit=1`);
    return String(rows[0]?.role ?? '').trim().toLowerCase() === 'admin';
  } catch {
    return false;
  }
}

/** DELETE /api/orders/:id and /api/portfolio-works/:id — the site's owner/admin deletes. */
async function handleDelete(env: Env, request: Request, kind: 'orders' | 'portfolio-works', id: string): Promise<Response> {
  const cors = corsHeaders(env, request);
  const token = request.headers.get('Authorization')?.match(/^Bearer\s+(.+)$/i)?.[1]?.trim();
  const sb = new Supabase(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY);
  const user = token ? await sb.getUser(token) : null;
  if (!user) return json({ ok: false, error: 'Unauthorized' }, 401, cors);

  const table = kind === 'orders' ? 'order' : 'portfolio_works';
  const ownerColumn = kind === 'orders' ? 'user_id' : 'specialist_id';
  let allowed = await isAdmin(env, sb, user);
  if (!allowed) {
    const rows = await sb.select<Record<string, string | null>>(table, `select=id,${ownerColumn}&id=${eq(id)}&limit=1`);
    allowed = !!rows[0] && String(rows[0][ownerColumn] ?? '').trim() === user.id;
  }
  if (!allowed) return json({ ok: false, error: 'Forbidden' }, 403, cors);

  try {
    await sb.remove(table, `id=${eq(id)}`);
    return json({ ok: true }, 200, cors);
  } catch (error) {
    return json({ ok: false, error: error instanceof Error ? error.message : 'error' }, 500, cors);
  }
}

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);
    const path = url.pathname.replace(/\/+$/, '') || '/';

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: corsHeaders(env, request) });
    }

    if (path === '/telegram/webhook' && request.method === 'POST') {
      const secret = env.TELEGRAM_WEBHOOK_SECRET ?? '';
      if (secret && !sameSecret(request.headers.get('X-Telegram-Bot-Api-Secret-Token') ?? '', secret)) {
        return json({ ok: false }, 401);
      }
      let update: TgUpdate;
      try {
        update = (await request.json()) as TgUpdate;
      } catch {
        return json({ ok: false }, 400);
      }
      await ensureSchema(env.DB);
      if (typeof update.update_id === 'number' && !(await markUpdate(env.DB, update.update_id))) {
        return json({ ok: true, duplicate: true });
      }
      // Handled before answering: Telegram keeps the order of a chat's messages
      // and Workers has no wall-clock limit while the request is open.
      await handleUpdate(env, update);
      return json({ ok: true });
    }

    if (path === '/health' || path === '/api/health') {
      let telegram: unknown = null;
      if (url.searchParams.get('key') && env.TELEGRAM_WEBHOOK_SECRET && sameSecret(url.searchParams.get('key')!, env.TELEGRAM_WEBHOOK_SECRET)) {
        telegram = await new Telegram(env.TELEGRAM_BOT_TOKEN).call('getWebhookInfo').catch((e: Error) => e.message);
      }
      return json({ ok: true, service: 'masterdirect-bot', build: BOT_BUILD, telegram }, 200, corsHeaders(env, request));
    }

    // One-time (and safe to repeat) registration of the webhook and command menu.
    if (path === '/setup') {
      const key = url.searchParams.get('key') ?? '';
      if (!env.TELEGRAM_WEBHOOK_SECRET || !sameSecret(key, env.TELEGRAM_WEBHOOK_SECRET)) {
        return json({ ok: false, error: 'forbidden' }, 403);
      }
      await ensureSchema(env.DB);
      try {
        return json({ ok: true, ...(await setupBot(env, url.origin)) });
      } catch (error) {
        return json({ ok: false, error: error instanceof Error ? error.message : String(error) }, 500);
      }
    }

    const del = path.match(/^\/api\/(orders|portfolio-works)\/([^/]+)$/);
    if (del && request.method === 'DELETE') {
      return handleDelete(env, request, del[1] as 'orders' | 'portfolio-works', decodeURIComponent(del[2]));
    }

    if (path === '/') {
      return Response.redirect('https://t.me/master_direct_bot', 302);
    }
    return json({ ok: false, error: 'not found' }, 404, corsHeaders(env, request));
  },

  async scheduled(_event: ScheduledController, env: Env, ctx: ExecutionContext): Promise<void> {
    await ensureSchema(env.DB);
    const sb = new Supabase(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY);
    const tg = new Telegram(env.TELEGRAM_BOT_TOKEN);
    try {
      await pollNewOrders(env, sb, tg, siteOrigin(env));
    } catch (error) {
      console.error('[cron] orders poll failed', error);
    }
    ctx.waitUntil(cleanup(env.DB));
  },
} satisfies ExportedHandler<Env>;
