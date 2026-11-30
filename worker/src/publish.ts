import { cityLabel, specLabel, specLabels } from './catalog';
import { t, type Lang } from './i18n';
import type { MediaRow, Session } from './store';
import { Supabase, eq } from './supabase';
import type { Telegram } from './telegram';

export const MAX_PHOTOS = 5;
export const MIN_PHOTOS = 1;
export const MAX_VIDEOS = 3;
export const MAX_JOB_PHOTOS = 3;
export const MAX_JOB_VIDEOS = 2;
export const MIN_REVIEW_CHARS = 20;
const SITE_FEEDBACK_PREFIX = '【site-feedback】';

export interface PublishResult {
  ok: boolean;
  url?: string;
  id?: string | number;
  error?: string;
  warning?: string;
}

function fileType(kind: 'photo' | 'video', contentType: string, path: string): { contentType: string; ext: string } {
  if (kind === 'video') {
    const type = contentType.startsWith('video/')
      ? contentType
      : path.endsWith('.webm')
        ? 'video/webm'
        : path.endsWith('.mov')
          ? 'video/quicktime'
          : 'video/mp4';
    const ext = type.includes('webm') ? 'webm' : type.includes('quicktime') ? 'mov' : 'mp4';
    return { contentType: type, ext };
  }
  const type = ['image/png', 'image/webp', 'image/gif'].includes(contentType) ? contentType : 'image/jpeg';
  const ext = type === 'image/png' ? 'png' : type === 'image/webp' ? 'webp' : type === 'image/gif' ? 'gif' : 'jpg';
  return { contentType: type, ext };
}

async function transfer(
  tg: Telegram,
  sb: Supabase,
  bucket: string,
  pathPrefix: string,
  media: MediaRow,
): Promise<{ url: string; path: string }> {
  const file = await tg.download(media.file_id);
  const { contentType, ext } = fileType(media.kind, file.contentType, file.path);
  const path = `${pathPrefix}.${ext}`;
  const url = await sb.upload(bucket, path, file.bytes, contentType);
  return { url, path };
}

function list(lines: Array<string | false | undefined | null>): string {
  return lines.filter(Boolean).join('\n');
}

export function masterPreview(s: Session, media: { photos: number; videos: number }, lang: Lang): string {
  const d = t(lang);
  return list([
    d.checkMaster,
    '',
    `${d.fName}: ${s.name ?? '—'}`,
    `${d.fPhone}: ${s.phone ?? '—'}`,
    `${d.fSpecialty}: ${specLabels(s.specialties, lang) || '—'}`,
    `${d.fCity}: ${s.city ? cityLabel(s.city, lang) : '—'}`,
    `${d.fDistrict}: ${s.district || '—'}`,
    `${d.fPhotos}: ${media.photos}`,
    `${d.fVideos}: ${media.videos}`,
  ]);
}

export function jobPreview(s: Session, media: { photos: number; videos: number }, lang: Lang): string {
  const d = t(lang);
  return list([
    d.checkJob,
    '',
    `${d.fClient}: ${s.name ?? '—'}`,
    `${d.fPhone}: ${s.phone ?? '—'}`,
    `${d.fCity}: ${s.city ? cityLabel(s.city, lang) : '—'}`,
    `${d.fCategory}: ${s.category ? specLabel(s.category, lang) : '—'}`,
    `${d.fDescription}: ${s.description ?? '—'}`,
    `${d.fBudget}: ${s.budget != null ? `${s.budget} ₾` : d.budgetNone}`,
    `${d.fPhotos}: ${media.photos}`,
    `${d.fVideos}: ${media.videos}`,
  ]);
}

export function reviewPreview(s: Session, lang: Lang): string {
  const d = t(lang);
  return list([
    d.checkReview,
    '',
    `${d.fName}: ${s.name ?? '—'}`,
    `${d.fType}: ${s.reviewKind === 'site' ? d.reviewKindSite : d.reviewKindWork}`,
    `${d.fText}: ${s.reviewText ?? '—'}`,
    '',
    d.reviewModerationNote,
  ]);
}

function errorText(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export async function publishJob(opts: {
  tg: Telegram;
  sb: Supabase;
  session: Session;
  media: MediaRow[];
  username?: string | null;
  siteOrigin: string;
}): Promise<PublishResult & { order?: OrderRow }> {
  const { tg, sb, session: s, media, username, siteOrigin } = opts;
  if (!s.name || !s.phone || !s.city || !s.category || !s.description) {
    return { ok: false, error: 'missing fields' };
  }
  const city = cityLabel(s.city, 'ru');
  const category = specLabel(s.category, 'ru');
  const stamp = Date.now();

  const photoUrls: string[] = [];
  const videoUrls: string[] = [];
  const paths: string[] = [];
  let warning: string | undefined;
  const photos = media.filter((m) => m.kind === 'photo').slice(0, MAX_JOB_PHOTOS);
  const videos = media.filter((m) => m.kind === 'video').slice(0, MAX_JOB_VIDEOS);
  for (const [i, item] of [...photos, ...videos].entries()) {
    try {
      const up = await transfer(tg, sb, 'orders-files', `bot_${stamp}_${i}`, item);
      (item.kind === 'photo' ? photoUrls : videoUrls).push(up.url);
      paths.push(up.path);
    } catch (error) {
      warning = errorText(error);
      console.error('[bot] job media upload failed:', warning);
      break;
    }
  }

  const description = list([
    `Заказчик: ${s.name}`,
    `Контакт: ${s.phone}`,
    username ? `Telegram: @${username}` : '',
    `Состав работ:\n${s.description}`,
    ...photoUrls.map((url) => `Фото объекта: ${url}`),
    ...videoUrls.map((url) => `Видео объекта: ${url}`),
    'Направлено: Telegram-бот',
  ]);

  try {
    const rows = await sb.insert<OrderRow>(
      'order',
      {
        user_id: null,
        title: `${category} — ${city}`,
        client_name: s.name,
        client_phone: s.phone,
        city,
        category,
        budget: s.budget ?? null,
        description,
        status: 'active',
      },
      true,
    );
    const order = rows[0];
    if (order?.id != null && paths.length) {
      try {
        await sb.insert(
          'order_files',
          paths.map((file_path) => ({ order_id: order.id, file_path })),
        );
      } catch (error) {
        console.error('[bot] order_files insert failed:', errorText(error));
      }
    }
    return { ok: true, id: order?.id ?? undefined, order, url: `${siteOrigin}/jobs`, warning };
  } catch (error) {
    return { ok: false, error: errorText(error) };
  }
}

export async function publishMaster(opts: {
  tg: Telegram;
  sb: Supabase;
  session: Session;
  media: MediaRow[];
  username?: string | null;
  siteOrigin: string;
}): Promise<PublishResult> {
  const { tg, sb, session: s, media, username, siteOrigin } = opts;
  if (!s.name || !s.phone || !s.city || !s.specialties.length) {
    return { ok: false, error: 'missing fields' };
  }
  const id = crypto.randomUUID();
  const parts = s.name.trim().split(/\s+/);
  const name = parts[0] || 'Мастер';
  const surname = parts.slice(1).join(' ') || '-';
  const cityName = cityLabel(s.city, 'ru');
  const city = s.district ? `${cityName} · ${s.district}` : cityName;
  const skillsRu = specLabels(s.specialties, 'ru');

  try {
    await sb.insert('specialist', {
      id,
      name,
      surname,
      phone: s.phone,
      avatar_url: null,
      skills: s.specialties,
      city,
      role: 'master',
      account_type: 'worker',
      whatsapp_phone: s.phone,
      tg_username: username || null,
      is_verified: false,
      is_archive: false,
      is_pro: false,
    });
  } catch (error) {
    return { ok: false, error: errorText(error) };
  }

  let warning: string | undefined;
  const photoUrls: string[] = [];
  const safeId = id.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32);
  const stamp = Date.now();
  const photos = media.filter((m) => m.kind === 'photo').slice(0, MAX_PHOTOS);
  for (const [i, item] of photos.entries()) {
    try {
      const up = await transfer(tg, sb, 'portfolio', `public/bot_${safeId}_${stamp}_${i}`, item);
      photoUrls.push(up.url);
    } catch (error) {
      warning = errorText(error);
      console.error('[bot] master photo upload failed:', warning);
      break;
    }
  }

  try {
    if (photoUrls.length) {
      await sb.update('specialist', `id=${eq(id)}`, { avatar_url: photoUrls[0] });
      await sb.insert(
        'portfolio_works',
        photoUrls.map((url, i) => ({
          before_image_url: url,
          after_image_url: url,
          description: `${skillsRu} — фото ${i + 1}`,
          specialist_id: id,
          owner_type: 'worker',
          status: 'verified',
        })),
      );
    }
  } catch (error) {
    warning = errorText(error);
  }

  const videos = media.filter((m) => m.kind === 'video').slice(0, MAX_VIDEOS);
  for (const [i, item] of videos.entries()) {
    try {
      const up = await transfer(tg, sb, 'portfolio', `videos/bot_${safeId}_${stamp}_${i}`, item);
      await sb.insert('work_videos', {
        id: crypto.randomUUID(),
        specialist_id: id,
        title: `${skillsRu} — видео ${i + 1}`,
        video_url: up.url,
        created_at: new Date().toISOString(),
      });
    } catch (error) {
      warning = errorText(error);
      console.error('[bot] master video upload failed:', warning);
      break;
    }
  }

  return { ok: true, id, url: `${siteOrigin}/masters/${id}`, warning };
}

export async function publishReview(sb: Supabase, s: Session): Promise<PublishResult> {
  const text = s.reviewText?.trim() ?? '';
  if (!s.name || text.length < MIN_REVIEW_CHARS) return { ok: false, error: 'missing fields' };
  const reviewText = s.reviewKind === 'site' ? `${SITE_FEEDBACK_PREFIX}\n${text}` : text;
  try {
    await sb.insert('site_reviews', { user_name: s.name, review_text: reviewText, status: 'pending', is_approved: false });
    return { ok: true };
  } catch (error) {
    // Older schema without the status column.
    if (errorText(error).toLowerCase().includes('status')) {
      try {
        await sb.insert('site_reviews', { user_name: s.name, review_text: reviewText, is_approved: false });
        return { ok: true };
      } catch (retry) {
        return { ok: false, error: errorText(retry) };
      }
    }
    return { ok: false, error: errorText(error) };
  }
}

export interface OrderRow {
  id: number | string;
  title?: string | null;
  city?: string | null;
  category?: string | null;
  budget?: number | string | null;
  description?: string | null;
  status?: string | null;
  created_at?: string | null;
}
