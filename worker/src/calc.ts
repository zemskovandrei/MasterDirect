import type { Lang } from './i18n';

type Labels = Record<Lang, string>;

/** Same defaults as the calculator on masterdirect.ge/kalkulyator/. */
export const MATERIALS: Array<{ key: string; walls: boolean; tile?: boolean; job: string; label: Labels }> = [
  { key: 'tile_floor', walls: false, tile: true, job: 'tiler', label: { ru: 'Плитка на пол', ka: 'ფილა იატაკზე', en: 'Floor tiles' } },
  { key: 'tile_wall', walls: true, tile: true, job: 'tiler', label: { ru: 'Плитка на стены', ka: 'ფილა კედლებზე', en: 'Wall tiles' } },
  { key: 'laminate', walls: false, job: 'turnkey', label: { ru: 'Ламинат', ka: 'ლამინატი', en: 'Laminate' } },
  { key: 'paint', walls: true, job: 'painter', label: { ru: 'Краска для стен', ka: 'კედლის საღებავი', en: 'Wall paint' } },
  { key: 'wallpaper', walls: true, job: 'painter', label: { ru: 'Обои', ka: 'შპალერი', en: 'Wallpaper' } },
  { key: 'plaster', walls: true, job: 'painter', label: { ru: 'Штукатурка стен', ka: 'კედლის ბათქაში', en: 'Wall plaster' } },
  { key: 'screed', walls: false, job: 'turnkey', label: { ru: 'Стяжка пола', ka: 'იატაკის მოჭიმვა', en: 'Floor screed' } },
];

export const TILE_SIZES = ['30x30', '30x60', '60x60', '60x120', '20x120', '20x20'];
export const HEIGHTS = ['2.5', '2.7', '3', '3.2'];

export interface CalcItem {
  name: Labels;
  qty: number;
  unit: string;
}

export interface CalcResult {
  area: number;
  areaKind: 'floor' | 'walls';
  items: CalcItem[];
}

const DOOR = { w: 0.9, h: 2.05 };
const WINDOW = { w: 1.5, h: 1.4 };
const up = Math.ceil;

export function calculate(mat: string, L: number, W: number, H = 2.7, tile = '60x60'): CalcResult | null {
  if (!(L > 0 && W > 0 && H > 0)) return null;
  const P = 2 * (L + W);
  const A = L * W;
  const Aw = Math.max(0, P * H - DOOR.w * DOOR.h - WINDOW.w * WINDOW.h);

  switch (mat) {
    case 'tile_floor':
    case 'tile_wall': {
      const S = mat === 'tile_wall' ? Aw : A;
      const [a, b] = tile.split('x').map(Number);
      const tileArea = (a * b) / 1e4;
      const count = up((S * 1.1) / tileArea);
      const glueKg = S * 5.5;
      const am = a * 10;
      const bm = b * 10;
      const groutKg = (S * (am + bm)) / (am * bm) * 9 * 2 * 1.6;
      return {
        area: S,
        areaKind: mat === 'tile_wall' ? 'walls' : 'floor',
        items: [
          { name: { ru: `Плитка ${a}×${b} (+10%)`, ka: `ფილა ${a}×${b} (+10%)`, en: `Tiles ${a}×${b} (+10%)` }, qty: count, unit: 'pcs' },
          { name: { ru: 'Плиточный клей, 25 кг', ka: 'ფილის წებო, 25 კგ', en: 'Tile adhesive, 25 kg' }, qty: up(glueKg / 25), unit: 'bag' },
          { name: { ru: 'Затирка, 2 кг', ka: 'ფუგა, 2 კგ', en: 'Grout, 2 kg' }, qty: up(groutKg / 2), unit: 'pack' },
        ],
      };
    }
    case 'laminate':
      return {
        area: A,
        areaKind: 'floor',
        items: [
          { name: { ru: 'Ламинат, уп. 2,13 м² (+5%)', ka: 'ლამინატი, შეფ. 2,13 მ² (+5%)', en: 'Laminate, 2.13 m² pack (+5%)' }, qty: up((A * 1.05) / 2.13), unit: 'pack' },
          { name: { ru: 'Подложка, рулон 10 м²', ka: 'ქვესაგები, რულონი 10 მ²', en: 'Underlay, 10 m² roll' }, qty: up((A * 1.1) / 10), unit: 'roll' },
          { name: { ru: 'Плинтус 2,5 м', ka: 'პლინტუსი 2,5 მ', en: 'Skirting 2.5 m' }, qty: up((Math.max(0, P - DOOR.w) * 1.05) / 2.5), unit: 'pcs' },
        ],
      };
    case 'paint': {
      const litres = ((Aw * 2) / 8) * 1.1;
      return {
        area: Aw,
        areaKind: 'walls',
        items: [
          { name: { ru: `Краска, 2 слоя (≈${Math.round(litres * 10) / 10} л), ведро 10 л`, ka: `საღებავი, 2 ფენა (≈${Math.round(litres * 10) / 10} ლ), ვედრო 10 ლ`, en: `Paint, 2 coats (≈${Math.round(litres * 10) / 10} L), 10 L bucket` }, qty: up(litres / 10), unit: 'bucket' },
          { name: { ru: 'Грунтовка, 10 л', ka: 'გრუნტი, 10 ლ', en: 'Primer, 10 L' }, qty: up((Aw * 0.15) / 10), unit: 'can' },
        ],
      };
    }
    case 'wallpaper': {
      const per = Math.max(1, Math.floor(10.05 / (H + 0.1)));
      const strips = up(Math.max(0, P - DOOR.w - WINDOW.w) / 1.06);
      return {
        area: Aw,
        areaKind: 'walls',
        items: [
          { name: { ru: 'Обои 1,06×10,05 м', ka: 'შპალერი 1,06×10,05 მ', en: 'Wallpaper 1.06×10.05 m' }, qty: up(strips / per), unit: 'roll' },
          { name: { ru: 'Клей для обоев (≈25 м²)', ka: 'შპალერის წებო (≈25 მ²)', en: 'Wallpaper paste (≈25 m²)' }, qty: up(Aw / 25), unit: 'pack' },
        ],
      };
    }
    case 'plaster': {
      const kg = Aw * 15 * 0.9 * 1.05;
      return {
        area: Aw,
        areaKind: 'walls',
        items: [
          { name: { ru: 'Гипсовая штукатурка 30 кг, слой 15 мм', ka: 'თაბაშირის ბათქაში 30 კგ, ფენა 15 მმ', en: 'Gypsum plaster 30 kg, 15 mm layer' }, qty: up(kg / 30), unit: 'bag' },
          { name: { ru: 'Маяки 10 мм, 3 м', ka: 'შუქურები 10 მმ, 3 მ', en: 'Plaster beads 10 mm, 3 m' }, qty: (up(P / 1.5) + 4) * up(H / 3), unit: 'pcs' },
          { name: { ru: 'Грунтовка, 10 л', ka: 'გრუნტი, 10 ლ', en: 'Primer, 10 L' }, qty: up((Aw * 0.15) / 10), unit: 'can' },
        ],
      };
    }
    case 'screed': {
      const kg = A * 50 * 2 * 1.05;
      return {
        area: A,
        areaKind: 'floor',
        items: [
          { name: { ru: 'ЦПС 25 кг, слой 50 мм', ka: 'ქვიშა-ცემენტი 25 კგ, ფენა 50 მმ', en: 'Sand-cement mix 25 kg, 50 mm layer' }, qty: up(kg / 25), unit: 'bag' },
          { name: { ru: 'Демпферная лента, 25 м', ka: 'დემპფერის ლენტი, 25 მ', en: 'Edge strip, 25 m' }, qty: up(P / 25), unit: 'roll' },
          { name: { ru: 'Грунтовка, 10 л', ka: 'გრუნტი, 10 ლ', en: 'Primer, 10 L' }, qty: up((A * 0.2) / 10), unit: 'can' },
        ],
      };
    }
    default:
      return null;
  }
}

/** "4 3.5", "4x3,5", "4 на 3" → [4, 3.5] */
export function parseSize(text: string): [number, number] | null {
  const nums = (text.replace(/,/g, '.').match(/\d+(?:\.\d+)?/g) ?? []).map(Number);
  if (nums.length < 2) return null;
  const [L, W] = nums;
  if (!(L > 0 && W > 0 && L <= 100 && W <= 100)) return null;
  return [L, W];
}

export function parseHeight(text: string): number | null {
  const n = Number((text.replace(',', '.').match(/\d+(?:\.\d+)?/) ?? [])[0]);
  return n >= 1.8 && n <= 10 ? n : null;
}
