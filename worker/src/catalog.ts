import type { Lang } from './i18n';

type Labels = Record<Lang, string>;

/** Keys match the site's specialist.skills; `ru` is what goes into the database. */
export const SPECIALTIES: Array<{ key: string; label: Labels }> = [
  { key: 'tiler', label: { ru: 'Плитка', ka: 'ფილა', en: 'Tiling' } },
  { key: 'plumber', label: { ru: 'Сантехника', ka: 'სანტექნიკა', en: 'Plumbing' } },
  { key: 'electrician', label: { ru: 'Электрика', ka: 'ელექტროობა', en: 'Electrics' } },
  { key: 'painter', label: { ru: 'Отделка', ka: 'მოპირკეთება', en: 'Finishing' } },
  { key: 'drywall', label: { ru: 'Гипсокартон', ka: 'თაბაშირ-მუყაო', en: 'Drywall' } },
  { key: 'turnkey', label: { ru: 'Под ключ', ka: 'სრული რემონტი', en: 'Turnkey' } },
  { key: 'furnitureAssembly', label: { ru: 'Сборка мебели', ka: 'ავეჯის აწყობა', en: 'Furniture assembly' } },
  { key: 'kitchenInstall', label: { ru: 'Кухни', ka: 'სამზარეულოები', en: 'Kitchens' } },
  { key: 'cabinetMaking', label: { ru: 'Корпусная мебель', ka: 'კორპუსული ავეჯი', en: 'Cabinet furniture' } },
];

export type CityId = 'batumi' | 'tbilisi';

export const CITIES: Array<{ key: CityId; label: Labels }> = [
  { key: 'batumi', label: { ru: 'Батуми', ka: 'ბათუმი', en: 'Batumi' } },
  { key: 'tbilisi', label: { ru: 'Тбилиси', ka: 'თბილისი', en: 'Tbilisi' } },
];

export function isSpecialty(key: string): boolean {
  return SPECIALTIES.some((s) => s.key === key);
}

export function isCity(key: string): key is CityId {
  return CITIES.some((c) => c.key === key);
}

export function specLabel(key: string, lang: Lang): string {
  return SPECIALTIES.find((s) => s.key === key)?.label[lang] ?? key;
}

export function specLabels(keys: string[], lang: Lang): string {
  return keys.map((k) => specLabel(k, lang)).join(', ');
}

export function cityLabel(key: string, lang: Lang): string {
  return CITIES.find((c) => c.key === key)?.label[lang] ?? key;
}

/** Map any stored category text (Russian label from the bot, key, or free text from the site) to a specialty key. */
export function specialtyFromText(text: string | null | undefined): string | null {
  const v = (text ?? '').trim().toLowerCase();
  if (!v) return null;
  for (const s of SPECIALTIES) {
    if (v === s.key.toLowerCase()) return s.key;
    for (const label of Object.values(s.label)) {
      if (v === label.toLowerCase()) return s.key;
    }
  }
  return null;
}

/** Map stored city text ("Батуми", "batumi", "Тбилиси · Ваке") to a city key. */
export function cityFromText(text: string | null | undefined): CityId | null {
  const v = (text ?? '').toLowerCase();
  if (/батуми|batumi|ბათუმ/.test(v)) return 'batumi';
  if (/тбилиси|tbilisi|თბილის/.test(v)) return 'tbilisi';
  return null;
}

export const UNITS: Record<string, Labels> = {
  pcs: { ru: 'шт', ka: 'ც', en: 'pcs' },
  box: { ru: 'кор.', ka: 'ყუთი', en: 'boxes' },
  bag: { ru: 'меш.', ka: 'ტომარა', en: 'bags' },
  pack: { ru: 'уп.', ka: 'შეფ.', en: 'packs' },
  roll: { ru: 'рул.', ka: 'რულონი', en: 'rolls' },
  can: { ru: 'кан.', ka: 'კანისტრა', en: 'cans' },
  bucket: { ru: 'вед.', ka: 'ვედრო', en: 'buckets' },
  l: { ru: 'л', ka: 'ლ', en: 'L' },
};

export function unit(key: string, lang: Lang): string {
  return UNITS[key]?.[lang] ?? key;
}
