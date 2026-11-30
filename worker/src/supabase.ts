/** Minimal Supabase REST client: PostgREST, Storage and Auth over fetch, no SDK. */
export class Supabase {
  readonly url: string;

  constructor(
    rawUrl: string,
    private readonly key: string,
  ) {
    this.url = normalizeSupabaseUrl(rawUrl);
  }

  private headers(extra?: Record<string, string>): Record<string, string> {
    return { apikey: this.key, Authorization: `Bearer ${this.key}`, ...extra };
  }

  private async rest<T>(method: string, path: string, body?: unknown, prefer?: string): Promise<T> {
    const res = await fetch(`${this.url}/rest/v1/${path}`, {
      method,
      headers: this.headers({
        'Content-Type': 'application/json',
        Accept: 'application/json',
        ...(prefer ? { Prefer: prefer } : {}),
      }),
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await res.text();
    if (text.trimStart().startsWith('<')) {
      throw new Error(`Supabase вернул HTML (HTTP ${res.status}): проверьте SUPABASE_URL`);
    }
    if (!res.ok) {
      let message = text.slice(0, 200);
      try {
        message = (JSON.parse(text) as { message?: string }).message ?? message;
      } catch {
        /* keep raw text */
      }
      throw new Error(`${path.split('?')[0]}: ${message}`);
    }
    return (text ? JSON.parse(text) : null) as T;
  }

  select<T>(table: string, query: string): Promise<T[]> {
    return this.rest<T[]>('GET', `${encodeURIComponent(table)}?${query}`);
  }

  async insert<T = unknown>(table: string, rows: object | object[], returning = false): Promise<T[]> {
    const result = await this.rest<T[] | null>(
      'POST',
      encodeURIComponent(table),
      rows,
      returning ? 'return=representation' : 'return=minimal',
    );
    return result ?? [];
  }

  async update(table: string, filter: string, patch: object): Promise<void> {
    await this.rest('PATCH', `${encodeURIComponent(table)}?${filter}`, patch, 'return=minimal');
  }

  async remove(table: string, filter: string): Promise<void> {
    await this.rest('DELETE', `${encodeURIComponent(table)}?${filter}`, undefined, 'return=minimal');
  }

  async upload(bucket: string, path: string, bytes: ArrayBuffer, contentType: string): Promise<string> {
    const res = await fetch(`${this.url}/storage/v1/object/${bucket}/${path}`, {
      method: 'POST',
      headers: this.headers({ 'Content-Type': contentType, 'x-upsert': 'false', 'cache-control': 'max-age=3600' }),
      body: bytes,
    });
    if (!res.ok) {
      throw new Error(`Storage HTTP ${res.status}: ${(await res.text()).slice(0, 160)}`);
    }
    return `${this.url}/storage/v1/object/public/${bucket}/${path}`;
  }

  /** Validate a site user's access token. */
  async getUser(accessToken: string): Promise<{ id: string; email: string | null } | null> {
    const res = await fetch(`${this.url}/auth/v1/user`, {
      headers: { apikey: this.key, Authorization: `Bearer ${accessToken}` },
    });
    if (!res.ok) return null;
    const user = (await res.json()) as { id?: string; email?: string | null };
    if (!user.id) return null;
    return { id: user.id, email: user.email?.trim().toLowerCase() ?? null };
  }
}

export function normalizeSupabaseUrl(raw: string): string {
  const cleaned = (raw ?? '').trim().replace(/^['"]|['"]$/g, '');
  try {
    return new URL(cleaned).origin;
  } catch {
    return cleaned.replace(/\/+$/, '');
  }
}

export function eq(value: string | number): string {
  return `eq.${encodeURIComponent(String(value))}`;
}
