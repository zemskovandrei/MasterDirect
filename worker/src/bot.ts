import { HEIGHTS, MATERIALS, TILE_SIZES, calculate, parseHeight, parseSize } from './calc';
import { CITIES, SPECIALTIES, cityLabel, isCity, isSpecialty, specLabel, specLabels, unit, type CityId } from './catalog';
import { LANGS, guessLang, isLang, t, type Lang } from './i18n';
import { markOrderNotified, notifyAdmins, notifyOrder } from './notify';
import {
  MAX_JOB_PHOTOS,
  MAX_JOB_VIDEOS,
  MAX_PHOTOS,
  MAX_VIDEOS,
  MIN_PHOTOS,
  MIN_REVIEW_CHARS,
  jobPreview,
  masterPreview,
  publishJob,
  publishMaster,
  publishReview,
  reviewPreview,
} from './publish';
import {
  addMedia,
  clearSession,
  emptySession,
  getSession,
  getUser,
  listMedia,
  mediaCounts,
  resetSession,
  saveSession,
  upsertUser,
  type Env,
  type Session,
} from './store';
import { Supabase } from './supabase';
import { Telegram, type Keyboard, type TgCallbackQuery, type TgFile, type TgMessage, type TgPhotoSize, type TgUpdate, type TgUser } from './telegram';

export const BOT_BUILD = 'cf-worker-v1';

interface Ctx {
  env: Env;
  tg: Telegram;
  sb: Supabase;
  db: D1Database;
  chatId: number;
  username: string | null;
  lang: Lang;
  site: string;
}

export function siteOrigin(env: Env): string {
  return (env.SITE_ORIGIN || 'https://masterdirect.ge').replace(/\/$/, '');
}

// ——— keyboards ———

function menuKb(c: Ctx): Keyboard {
  const d = t(c.lang);
  return [
    [{ text: d.btnJob, callback_data: 'menu:job' }],
    [{ text: d.btnCalc, callback_data: 'menu:calc' }],
    [
      { text: d.btnMasters, url: `${c.site}/masters` },
      { text: d.btnJobs, url: `${c.site}/jobs` },
    ],
    [{ text: d.btnMaster, callback_data: 'menu:master' }],
    [
      { text: d.btnNotify, callback_data: 'menu:notify' },
      { text: d.btnReview, callback_data: 'menu:review' },
    ],
    [{ text: d.btnLang, callback_data: 'menu:lang' }],
  ];
}

const back = (c: Ctx): Keyboard => [[{ text: t(c.lang).btnMenu, callback_data: 'flow:menu' }]];

function langKb(): Keyboard {
  return [LANGS.map((l) => ({ text: l.label, callback_data: `lang:${l.key}` }))];
}

function specKb(c: Ctx, prefix: string, selected: string[] | null): Keyboard {
  const rows: Keyboard = [];
  for (let i = 0; i < SPECIALTIES.length; i += 2) {
    rows.push(
      SPECIALTIES.slice(i, i + 2).map((s) => ({
        text: `${selected?.includes(s.key) ? '✅ ' : ''}${s.label[c.lang]}`,
        callback_data: `${prefix}:${s.key}`,
      })),
    );
  }
  if (selected) rows.push([{ text: t(c.lang).btnNext, callback_data: `${prefix}:next` }]);
  rows.push(...back(c));
  return rows;
}

function cityKb(c: Ctx, prefix: string, withAll = false): Keyboard {
  const rows: Keyboard = [CITIES.map((city) => ({ text: city.label[c.lang], callback_data: `${prefix}:${city.key}` }))];
  if (withAll) rows.push([{ text: t(c.lang).notifyAllCities, callback_data: `${prefix}:all` }]);
  rows.push(...back(c));
  return rows;
}

function photosKb(c: Ctx, count: number, min: number, done: string): Keyboard {
  const d = t(c.lang);
  const rows: Keyboard = [];
  if (count >= min && (count > 0 || min > 0)) rows.push([{ text: d.btnDone, callback_data: done }]);
  if (min === 0 && count === 0) rows.push([{ text: d.btnSkipPhotos, callback_data: done }]);
  rows.push(...back(c));
  return rows;
}

const confirmKb = (c: Ctx, data: string): Keyboard => [[{ text: t(c.lang).btnPublish, callback_data: data }], ...back(c)];

// ——— screens ———

async function showMenu(c: Ctx): Promise<void> {
  await resetSession(c.db, c.chatId, emptySession());
  await c.tg.send(c.chatId, t(c.lang).greeting, menuKb(c));
}

async function startMaster(c: Ctx): Promise<void> {
  await resetSession(c.db, c.chatId, { ...emptySession(), flow: 'master', step: 'name' });
  await c.tg.send(c.chatId, t(c.lang).masterStart, back(c));
}

async function startJob(c: Ctx, category?: string): Promise<void> {
  await resetSession(c.db, c.chatId, { ...emptySession(), flow: 'job', step: 'job_city', category });
  await c.tg.send(c.chatId, t(c.lang).jobStart, cityKb(c, 'jobcity'));
}

async function startReview(c: Ctx): Promise<void> {
  await resetSession(c.db, c.chatId, { ...emptySession(), flow: 'review', step: 'review_name' });
  await c.tg.send(c.chatId, t(c.lang).reviewStart, back(c));
}

async function startCalc(c: Ctx): Promise<void> {
  await resetSession(c.db, c.chatId, { ...emptySession(), flow: 'calc', step: 'calc_material' });
  const rows: Keyboard = [];
  for (let i = 0; i < MATERIALS.length; i += 2) {
    rows.push(MATERIALS.slice(i, i + 2).map((m) => ({ text: m.label[c.lang], callback_data: `calc:${m.key}` })));
  }
  rows.push(...back(c));
  await c.tg.send(c.chatId, t(c.lang).calcAsk, rows);
}

async function startNotify(c: Ctx): Promise<void> {
  const d = t(c.lang);
  const user = await getUser(c.db, c.chatId);
  if (user?.notify) {
    const specs = user.specs.length ? specLabels(user.specs, c.lang) : '—';
    const cities = user.cities.length ? user.cities.map((x) => cityLabel(x, c.lang)).join(', ') : d.notifyAllCities;
    await c.tg.send(c.chatId, d.notifyOn(specs, cities), [
      [
        { text: d.btnNotifyChange, callback_data: 'notify:change' },
        { text: d.btnNotifyOff, callback_data: 'notify:off' },
      ],
      ...back(c),
    ]);
    return;
  }
  await askNotifySpecs(c, user?.specs ?? []);
}

async function askNotifySpecs(c: Ctx, preselected: string[]): Promise<void> {
  await resetSession(c.db, c.chatId, { ...emptySession(), flow: 'notify', step: 'notify_specs', notifySpecs: preselected });
  await c.tg.send(c.chatId, `${t(c.lang).notifyIntro}\n\n${t(c.lang).notifySpecsAsk}`, specKb(c, 'nspec', preselected));
}

async function sendCalcResult(c: Ctx, s: Session, tile?: string): Promise<void> {
  const d = t(c.lang);
  const calc = s.calc;
  const mat = MATERIALS.find((m) => m.key === calc?.mat);
  if (!calc || !mat || !calc.L || !calc.W) {
    await startCalc(c);
    return;
  }
  const result = calculate(mat.key, calc.L, calc.W, calc.H ?? 2.7, tile);
  if (!result) {
    await startCalc(c);
    return;
  }
  const fmt = (n: number) => n.toLocaleString(c.lang === 'en' ? 'en-US' : 'ru-RU', { maximumFractionDigits: 1 });
  const areaText = `${fmt(result.area)} m²`;
  const lines = [
    d.calcResult(mat.label[c.lang], areaText),
    '',
    ...result.items.map((item) => `• ${item.name[c.lang]}: ${item.qty} ${unit(item.unit, c.lang)}`),
    '',
    d.calcDefaults,
  ];
  await saveSession(c.db, c.chatId, { ...s, flow: 'calc', step: 'calc_material' });
  await c.tg.send(c.chatId, lines.join('\n'), [
    [{ text: d.btnFullCalc, url: `${c.site}/kalkulyator/` }],
    [{ text: d.btnOrderWork, callback_data: `calcorder:${mat.job}` }],
    [{ text: d.btnCalcAgain, callback_data: 'menu:calc' }],
    ...back(c),
  ]);
}

// ——— text input ———

const MENU_WORDS = new Set(['/start', '/menu', '/new', 'меню', 'menu', 'მენიუ', '« в меню', '« menu', '« მენიუ']);
const CANCEL_WORDS = new Set(['/cancel', 'отмена', 'cancel', 'გაუქმება']);

async function onText(c: Ctx, raw: string, from?: TgUser): Promise<void> {
  const d = t(c.lang);
  const text = raw.trim();
  const cmd = text.toLowerCase().split(/[\s@]/)[0];

  if (cmd === '/start') {
    const user = await getUser(c.db, c.chatId);
    if (!user?.lang) {
      await c.tg.send(c.chatId, d.chooseLang, langKb());
      return;
    }
  }
  if (MENU_WORDS.has(cmd) || MENU_WORDS.has(text.toLowerCase())) return showMenu(c);
  if (CANCEL_WORDS.has(cmd)) {
    await clearSession(c.db, c.chatId);
    await c.tg.send(c.chatId, d.cancelled);
    return;
  }
  if (cmd === '/job') return startJob(c);
  if (cmd === '/master') return startMaster(c);
  if (cmd === '/review') return startReview(c);
  if (cmd === '/calc') return startCalc(c);
  if (cmd === '/notify') return startNotify(c);
  if (cmd === '/lang') {
    await c.tg.send(c.chatId, d.chooseLang, langKb());
    return;
  }
  if (cmd === '/myid') {
    await c.tg.send(c.chatId, d.myId(c.chatId));
    return;
  }

  const s = await getSession(c.db, c.chatId);
  const save = () => saveSession(c.db, c.chatId, s);

  switch (s.step) {
    // master
    case 'name':
      if (text.length < 2) return void (await c.tg.send(c.chatId, d.masterNameShort, back(c)));
      s.name = text;
      s.step = 'phone';
      await save();
      return void (await c.tg.send(c.chatId, d.masterPhoneAsk, back(c)));
    case 'phone':
      if (text.replace(/\D/g, '').length < 8) return void (await c.tg.send(c.chatId, d.phoneInvalid, back(c)));
      s.phone = text;
      s.step = 'specialty';
      await save();
      return void (await c.tg.send(c.chatId, d.masterSpecAsk, specKb(c, 'spec', s.specialties)));
    case 'district':
      if (text.length < 2) return void (await c.tg.send(c.chatId, d.districtShort, back(c)));
      s.district = text;
      s.step = 'photos';
      await save();
      return void (await c.tg.send(c.chatId, d.masterPhotosAsk(MIN_PHOTOS, MAX_PHOTOS, MAX_VIDEOS), back(c)));
    case 'photos': {
      const m = await mediaCounts(c.db, c.chatId);
      return void (await c.tg.send(c.chatId, d.masterMediaStatus(m.photos, MAX_PHOTOS, m.videos, MAX_VIDEOS), photosKb(c, m.photos, MIN_PHOTOS, 'photos:done')));
    }
    case 'confirm':
      return void (await c.tg.send(c.chatId, masterPreview(s, await mediaCounts(c.db, c.chatId), c.lang), confirmKb(c, 'pub:master')));

    // job
    case 'job_description':
      if (text.length < 10) return void (await c.tg.send(c.chatId, d.jobDescShort, back(c)));
      s.description = text;
      s.step = 'job_name';
      await save();
      return void (await c.tg.send(c.chatId, d.jobNameAsk, back(c)));
    case 'job_name':
      if (text.length < 2) return void (await c.tg.send(c.chatId, d.jobNameShort, back(c)));
      s.name = text;
      s.step = 'job_phone';
      await save();
      return void (await c.tg.send(c.chatId, d.jobPhoneAsk, back(c)));
    case 'job_phone':
      if (text.replace(/\D/g, '').length < 8) return void (await c.tg.send(c.chatId, d.phoneInvalid, back(c)));
      s.phone = text;
      s.step = 'job_budget';
      await save();
      return void (await c.tg.send(c.chatId, d.jobBudgetAsk, [[{ text: d.btnSkipBudget, callback_data: 'jobbudget:skip' }], ...back(c)]));
    case 'job_budget': {
      const value = Number(text.replace(/\s/g, '').replace(',', '.').replace(/[^\d.]/g, ''));
      if (!Number.isFinite(value) || value <= 0) {
        return void (await c.tg.send(c.chatId, d.jobBudgetInvalid, [[{ text: d.btnSkipBudget, callback_data: 'jobbudget:skip' }], ...back(c)]));
      }
      s.budget = Math.round(value);
      s.step = 'job_photos';
      await save();
      return void (await c.tg.send(c.chatId, d.jobPhotosAsk(MAX_JOB_PHOTOS, MAX_JOB_VIDEOS), photosKb(c, 0, 0, 'jobphotos:done')));
    }
    case 'job_photos': {
      const m = await mediaCounts(c.db, c.chatId);
      return void (await c.tg.send(c.chatId, d.jobMediaStatus(m.photos, MAX_JOB_PHOTOS, m.videos, MAX_JOB_VIDEOS), photosKb(c, m.photos + m.videos, 0, 'jobphotos:done')));
    }
    case 'job_confirm':
      return void (await c.tg.send(c.chatId, jobPreview(s, await mediaCounts(c.db, c.chatId), c.lang), confirmKb(c, 'pub:job')));

    // review
    case 'review_name':
      if (text.length < 2) return void (await c.tg.send(c.chatId, d.reviewNameShort, back(c)));
      s.name = text;
      s.step = 'review_kind';
      await save();
      return void (await c.tg.send(c.chatId, d.reviewKindAsk, [
        [{ text: d.reviewKindWork, callback_data: 'revkind:review' }],
        [{ text: d.reviewKindSite, callback_data: 'revkind:site' }],
        ...back(c),
      ]));
    case 'review_text':
      if (text.length < MIN_REVIEW_CHARS) return void (await c.tg.send(c.chatId, d.reviewTextShort(MIN_REVIEW_CHARS), back(c)));
      s.reviewText = text;
      s.step = 'review_confirm';
      await save();
      return void (await c.tg.send(c.chatId, reviewPreview(s, c.lang), confirmKb(c, 'pub:review')));
    case 'review_confirm':
      return void (await c.tg.send(c.chatId, reviewPreview(s, c.lang), confirmKb(c, 'pub:review')));

    // calculator
    case 'calc_size': {
      const size = parseSize(text);
      if (!size || !s.calc) return void (await c.tg.send(c.chatId, d.calcSizeInvalid, back(c)));
      s.calc = { ...s.calc, L: size[0], W: size[1] };
      const mat = MATERIALS.find((m) => m.key === s.calc?.mat);
      if (mat?.walls) {
        s.step = 'calc_height';
        await save();
        return void (await c.tg.send(c.chatId, d.calcHeightAsk, [HEIGHTS.map((h) => ({ text: h, callback_data: `calch:${h}` })), ...back(c)]));
      }
      if (mat?.tile) return askTile(c, s);
      return sendCalcResult(c, s);
    }
    case 'calc_height': {
      const h = parseHeight(text);
      if (!h || !s.calc) return void (await c.tg.send(c.chatId, d.calcHeightInvalid, back(c)));
      s.calc = { ...s.calc, H: h };
      return afterHeight(c, s);
    }

    case 'job_city':
    case 'job_category':
    case 'specialty':
    case 'city':
    case 'review_kind':
    case 'notify_specs':
    case 'notify_cities':
    case 'calc_material':
    case 'calc_tile':
      return void (await c.tg.send(c.chatId, d.chooseButton, back(c)));
    default:
      return showMenu(c);
  }
}

async function askTile(c: Ctx, s: Session): Promise<void> {
  s.step = 'calc_tile';
  await saveSession(c.db, c.chatId, s);
  const rows: Keyboard = [];
  for (let i = 0; i < TILE_SIZES.length; i += 3) {
    rows.push(TILE_SIZES.slice(i, i + 3).map((size) => ({ text: size.replace('x', '×'), callback_data: `calct:${size}` })));
  }
  await c.tg.send(c.chatId, t(c.lang).calcTileAsk, [...rows, ...back(c)]);
}

async function afterHeight(c: Ctx, s: Session): Promise<void> {
  const mat = MATERIALS.find((m) => m.key === s.calc?.mat);
  if (mat?.tile) return askTile(c, s);
  return sendCalcResult(c, s);
}

// ——— media ———

async function onMedia(c: Ctx, kind: 'photo' | 'video', file: { file_id: string; file_unique_id: string; file_name?: string }): Promise<void> {
  const d = t(c.lang);
  const s = await getSession(c.db, c.chatId);
  const master = s.flow === 'master' && s.step === 'photos';
  const job = s.flow === 'job' && s.step === 'job_photos';
  if (!master && !job) {
    await c.tg.send(c.chatId, d.mediaNotNeeded);
    return;
  }
  const maxP = master ? MAX_PHOTOS : MAX_JOB_PHOTOS;
  const maxV = master ? MAX_VIDEOS : MAX_JOB_VIDEOS;
  const done = master ? 'photos:done' : 'jobphotos:done';
  const before = await mediaCounts(c.db, c.chatId);
  if (kind === 'photo' && before.photos >= maxP) {
    await c.tg.send(c.chatId, d.maxPhotos(maxP), photosKb(c, before.photos, master ? MIN_PHOTOS : 0, done));
    return;
  }
  if (kind === 'video' && before.videos >= maxV) {
    await c.tg.send(c.chatId, d.maxVideos(maxV), photosKb(c, before.photos + before.videos, master ? MIN_PHOTOS : 0, done));
    return;
  }
  const added = await addMedia(c.db, c.chatId, { kind, fileId: file.file_id, fileUniqueId: file.file_unique_id, fileName: file.file_name });
  if (!added) {
    await c.tg.send(c.chatId, kind === 'photo' ? d.photoAlready : d.videoAlready);
    return;
  }
  const m = await mediaCounts(c.db, c.chatId);
  const status = kind === 'photo' ? d.photoAccepted(Math.min(m.photos, maxP), maxP) : d.videoAccepted(Math.min(m.videos, maxV), maxV, m.photos);
  await c.tg.send(c.chatId, status, photosKb(c, master ? m.photos : m.photos + m.videos, master ? MIN_PHOTOS : 0, done));
}

// ——— buttons ———

async function onCallback(c: Ctx, q: TgCallbackQuery): Promise<void> {
  const data = q.data ?? '';
  const [key, arg = ''] = data.split(':');
  const d = t(c.lang);

  if (key === 'lang' && isLang(arg)) {
    await c.tg.answer(q.id);
    await upsertUser(c.db, c.chatId, { lang: arg, username: c.username });
    const next = { ...c, lang: arg };
    await c.tg.send(c.chatId, t(arg).langSet);
    return showMenu(next);
  }
  if (data === 'flow:menu') {
    await c.tg.answer(q.id);
    return showMenu(c);
  }
  if (key === 'menu') {
    await c.tg.answer(q.id);
    if (arg === 'job') return startJob(c);
    if (arg === 'master') return startMaster(c);
    if (arg === 'review') return startReview(c);
    if (arg === 'calc') return startCalc(c);
    if (arg === 'notify') return startNotify(c);
    if (arg === 'lang') return void (await c.tg.send(c.chatId, d.chooseLang, langKb()));
    return showMenu(c);
  }

  const s = await getSession(c.db, c.chatId);
  const save = () => saveSession(c.db, c.chatId, s);

  // master profile
  if (key === 'spec' && s.flow === 'master') {
    if (arg === 'next') {
      if (!s.specialties.length) return c.tg.answer(q.id, d.specNeedOne);
      s.step = 'city';
      await save();
      await c.tg.answer(q.id);
      return void (await c.tg.send(c.chatId, d.chooseCity, cityKb(c, 'city')));
    }
    if (!isSpecialty(arg)) return c.tg.answer(q.id);
    s.specialties = s.specialties.includes(arg) ? s.specialties.filter((x) => x !== arg) : [...s.specialties, arg];
    await save();
    await c.tg.answer(q.id);
    return void (await c.tg.send(c.chatId, d.specSelected(specLabels(s.specialties, c.lang)), specKb(c, 'spec', s.specialties)));
  }
  if (key === 'city' && s.flow === 'master' && isCity(arg)) {
    s.city = arg;
    s.step = 'district';
    await save();
    await c.tg.answer(q.id);
    return void (await c.tg.send(c.chatId, d.districtAsk, back(c)));
  }
  if (data === 'photos:done' && s.flow === 'master') {
    const m = await mediaCounts(c.db, c.chatId);
    if (m.photos < MIN_PHOTOS) return c.tg.answer(q.id, d.photosNeedMin(MIN_PHOTOS));
    s.step = 'confirm';
    await save();
    await c.tg.answer(q.id);
    return void (await c.tg.send(c.chatId, masterPreview(s, m, c.lang), confirmKb(c, 'pub:master')));
  }
  if (data === 'pub:master' && s.flow === 'master' && s.step === 'confirm') {
    await c.tg.answer(q.id);
    await c.tg.send(c.chatId, d.publishingMaster);
    const result = await publishMaster({ tg: c.tg, sb: c.sb, session: s, media: await listMedia(c.db, c.chatId), username: c.username, siteOrigin: c.site });
    if (!result.ok) return void (await c.tg.send(c.chatId, d.publishFailed(result.error ?? '—'), confirmKb(c, 'pub:master')));
    await clearSession(c.db, c.chatId);
    // A master who joined the catalog gets matching jobs automatically.
    const existing = await getUser(c.db, c.chatId);
    if (!existing?.notify) {
      await upsertUser(c.db, c.chatId, { notify: true, specs: s.specialties, cities: s.city ? [s.city] : [], username: c.username });
    }
    const lines = [d.masterPublished, result.url ? `${d.link}: ${result.url}` : '', result.warning ? `⚠️ ${result.warning}` : ''].filter(Boolean);
    if (!existing?.notify) lines.push('', d.autoSubscribed);
    await c.tg.send(c.chatId, lines.join('\n'), menuKb(c));
    await notifyAdmins(c.env, c.tg, `${t('ru').adminNewMaster}\n${s.name}, ${s.phone}\n${specLabels(s.specialties, 'ru')} · ${cityLabel(s.city ?? '', 'ru')}`, result.url);
    return;
  }

  // job
  if (key === 'jobcity' && s.flow === 'job' && isCity(arg)) {
    s.city = arg as CityId;
    await c.tg.answer(q.id);
    if (s.category && isSpecialty(s.category)) {
      s.step = 'job_description';
      await save();
      return void (await c.tg.send(c.chatId, d.jobCategoryChosen(specLabel(s.category, c.lang)), back(c)));
    }
    s.step = 'job_category';
    await save();
    return void (await c.tg.send(c.chatId, d.jobCategoryAsk, specKb(c, 'jobcat', null)));
  }
  if (key === 'jobcat' && s.flow === 'job' && isSpecialty(arg)) {
    s.category = arg;
    s.step = 'job_description';
    await save();
    await c.tg.answer(q.id, specLabel(arg, c.lang));
    return void (await c.tg.send(c.chatId, d.jobCategoryChosen(specLabel(arg, c.lang)), back(c)));
  }
  if (data === 'jobbudget:skip' && s.flow === 'job') {
    s.budget = null;
    s.step = 'job_photos';
    await save();
    await c.tg.answer(q.id);
    return void (await c.tg.send(c.chatId, d.jobPhotosAsk(MAX_JOB_PHOTOS, MAX_JOB_VIDEOS), photosKb(c, 0, 0, 'jobphotos:done')));
  }
  if (data === 'jobphotos:done' && s.flow === 'job') {
    s.step = 'job_confirm';
    await save();
    await c.tg.answer(q.id);
    return void (await c.tg.send(c.chatId, jobPreview(s, await mediaCounts(c.db, c.chatId), c.lang), confirmKb(c, 'pub:job')));
  }
  if (data === 'pub:job' && s.flow === 'job' && s.step === 'job_confirm') {
    await c.tg.answer(q.id);
    await c.tg.send(c.chatId, d.publishingJob);
    const result = await publishJob({ tg: c.tg, sb: c.sb, session: s, media: await listMedia(c.db, c.chatId), username: c.username, siteOrigin: c.site });
    if (!result.ok) return void (await c.tg.send(c.chatId, d.publishFailed(result.error ?? '—'), confirmKb(c, 'pub:job')));
    await clearSession(c.db, c.chatId);
    await c.tg.send(c.chatId, [d.jobPublished, result.warning ? `⚠️ ${result.warning}` : ''].filter(Boolean).join('\n'), [
      [{ text: d.btnJobs, url: `${c.site}/jobs` }],
      ...menuKb(c),
    ]);
    if (result.order) {
      await markOrderNotified(c.env, result.order.id);
      await notifyOrder(c.env, c.tg, result.order, c.site);
    }
    return;
  }

  // review
  if (key === 'revkind' && s.flow === 'review' && (arg === 'review' || arg === 'site')) {
    s.reviewKind = arg;
    s.step = 'review_text';
    await save();
    await c.tg.answer(q.id);
    return void (await c.tg.send(c.chatId, arg === 'site' ? d.reviewTextAskSite : d.reviewTextAsk(MIN_REVIEW_CHARS), back(c)));
  }
  if (data === 'pub:review' && s.flow === 'review' && s.step === 'review_confirm') {
    await c.tg.answer(q.id);
    const result = await publishReview(c.sb, s);
    if (!result.ok) return void (await c.tg.send(c.chatId, d.publishFailed(result.error ?? '—'), confirmKb(c, 'pub:review')));
    await clearSession(c.db, c.chatId);
    await c.tg.send(c.chatId, d.reviewSent, menuKb(c));
    await notifyAdmins(c.env, c.tg, `${t('ru').adminNewReview}\n${s.name}: ${s.reviewText}`);
    return;
  }

  // job notifications
  if (data === 'notify:off') {
    await upsertUser(c.db, c.chatId, { notify: false });
    await c.tg.answer(q.id);
    return void (await c.tg.send(c.chatId, d.notifyOff, menuKb(c)));
  }
  if (data === 'notify:change') {
    await c.tg.answer(q.id);
    const user = await getUser(c.db, c.chatId);
    return askNotifySpecs(c, user?.specs ?? []);
  }
  if (key === 'nspec' && s.flow === 'notify') {
    const selected = s.notifySpecs ?? [];
    if (arg === 'next') {
      if (!selected.length) return c.tg.answer(q.id, d.specNeedOne);
      s.step = 'notify_cities';
      await save();
      await c.tg.answer(q.id);
      return void (await c.tg.send(c.chatId, d.notifyCitiesAsk, cityKb(c, 'ncity', true)));
    }
    if (!isSpecialty(arg)) return c.tg.answer(q.id);
    s.notifySpecs = selected.includes(arg) ? selected.filter((x) => x !== arg) : [...selected, arg];
    await save();
    await c.tg.answer(q.id);
    return void (await c.tg.send(c.chatId, d.specSelected(specLabels(s.notifySpecs, c.lang)), specKb(c, 'nspec', s.notifySpecs)));
  }
  if (key === 'ncity' && s.flow === 'notify' && (arg === 'all' || isCity(arg))) {
    const cities = arg === 'all' ? [] : [arg];
    const specs = s.notifySpecs ?? [];
    await upsertUser(c.db, c.chatId, { notify: true, specs, cities, username: c.username });
    await clearSession(c.db, c.chatId);
    await c.tg.answer(q.id);
    const cityText = cities.length ? cityLabel(cities[0], c.lang) : d.notifyAllCities;
    return void (await c.tg.send(c.chatId, d.notifyOn(specLabels(specs, c.lang), cityText), menuKb(c)));
  }

  // calculator
  if (key === 'calc' && s.flow === 'calc' && MATERIALS.some((m) => m.key === arg)) {
    s.calc = { mat: arg };
    s.step = 'calc_size';
    await save();
    await c.tg.answer(q.id);
    return void (await c.tg.send(c.chatId, d.calcSizeAsk, back(c)));
  }
  if (key === 'calch' && s.flow === 'calc' && s.calc) {
    const h = parseHeight(arg);
    if (!h) return c.tg.answer(q.id);
    s.calc = { ...s.calc, H: h };
    await c.tg.answer(q.id);
    return afterHeight(c, s);
  }
  if (key === 'calct' && s.flow === 'calc' && s.calc && TILE_SIZES.includes(arg)) {
    await c.tg.answer(q.id);
    return sendCalcResult(c, s, arg);
  }
  if (key === 'calcorder') {
    await c.tg.answer(q.id);
    return startJob(c, isSpecialty(arg) ? arg : undefined);
  }

  // A button from an old message: just bring the user back to the menu.
  await c.tg.answer(q.id);
  await showMenu(c);
}

// ——— entry ———

export async function handleUpdate(env: Env, update: TgUpdate): Promise<void> {
  const message: TgMessage | undefined = update.message ?? update.callback_query?.message;
  const from: TgUser | undefined = update.callback_query?.from ?? update.message?.from;
  const chatId = message?.chat.id;
  if (!chatId) return;
  // Only private chats: the bot collects phone numbers and drafts.
  if (message?.chat.type && message.chat.type !== 'private') return;

  const tg = new Telegram(env.TELEGRAM_BOT_TOKEN);
  const user = await getUser(env.DB, chatId);
  const c: Ctx = {
    env,
    tg,
    sb: new Supabase(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY),
    db: env.DB,
    chatId,
    username: from?.username ?? null,
    lang: user?.lang ?? guessLang(from?.language_code),
    site: siteOrigin(env),
  };
  if (from?.username && user?.username !== from.username) {
    await upsertUser(env.DB, chatId, { username: from.username });
  }

  try {
    if (update.callback_query) {
      await onCallback(c, update.callback_query);
      return;
    }
    const msg = update.message!;
    if (msg.photo?.length) {
      const best: TgPhotoSize | undefined = [...msg.photo].sort((a, b) => b.width * b.height - a.width * a.height)[0];
      if (!best) return void (await tg.send(chatId, t(c.lang).photoUnreadable));
      await onMedia(c, 'photo', best);
      return;
    }
    const video: TgFile | undefined = msg.video ?? (msg.document?.mime_type?.startsWith('video/') ? msg.document : undefined);
    if (video) {
      await onMedia(c, 'video', video);
      return;
    }
    if (msg.text) await onText(c, msg.text, from);
  } catch (error) {
    console.error('[bot] update failed', error);
    try {
      await tg.send(chatId, t(c.lang).error);
    } catch {
      /* ignore */
    }
  }
}

export async function setupBot(env: Env, workerOrigin: string): Promise<Record<string, unknown>> {
  const tg = new Telegram(env.TELEGRAM_BOT_TOKEN);
  const me = await tg.call<{ username: string }>('getMe');
  await tg.call('setWebhook', {
    url: `${workerOrigin}/telegram/webhook`,
    allowed_updates: ['message', 'callback_query'],
    drop_pending_updates: false,
    max_connections: 20,
    ...(env.TELEGRAM_WEBHOOK_SECRET ? { secret_token: env.TELEGRAM_WEBHOOK_SECRET } : {}),
  });
  for (const lang of ['ru', 'ka', 'en'] as Lang[]) {
    const d = t(lang);
    await tg.call('setMyCommands', {
      commands: [
        { command: 'start', description: d.cmdStart },
        { command: 'job', description: d.cmdJob },
        { command: 'calc', description: d.cmdCalc },
        { command: 'master', description: d.cmdMaster },
        { command: 'notify', description: d.cmdNotify },
        { command: 'review', description: d.cmdReview },
        { command: 'lang', description: d.cmdLang },
        { command: 'cancel', description: d.cmdCancel },
      ],
      ...(lang === 'ru' ? {} : { language_code: lang }),
    });
  }
  const info = await tg.call<Record<string, unknown>>('getWebhookInfo');
  return { bot: me.username, webhook: info };
}
