// @ts-check
/**
 * Appliance size studies from EPREL, the EU energy-label database (eprel.ec.europa.eu).
 * Every washing machine sold in the EU must be registered there with its product information
 * sheet, which includes height, width and depth in cm (Regulation (EU) 2019/2014, Annex V).
 *
 *   node scripts/eprel-study.js fetch washingmachines2019   download every model to tooling/.cache/eprel/
 *   node scripts/eprel-study.js build washingmachines2019   write data/studies/<study>.json and the
 *                                                           tool table in data/items/<item>.json
 *   node scripts/eprel-study.js stats washingmachines2019   print the numbers used on the page
 *
 * The public EPREL web API answers only with a Referer from its own site. Behind a proxy that Node's
 * fetch ignores, download the same pages with curl into tooling/.cache/eprel/<group>-<page>.json.
 * The page numbers and the tool data are recomputed here, never typed by hand
 * (tests/unit/eprel-study.test.js checks the page, the tool data and the source quote).
 * After a fridge build also run `npm run client-data` (assets/data/fridge.json, fetched by the tool).
 */
import { readFileSync, writeFileSync, mkdirSync, readdirSync, existsSync } from 'node:fs';

const root = new URL('../../', import.meta.url);
const CACHE = new URL('tooling/.cache/eprel/', root);

/**
 * @typedef {object} Model
 * @property {string} brand
 * @property {string} model
 * @property {string} eprel EPREL registration number (public page eprel.ec.europa.eu/qr/<n>).
 * @property {number} kg Rated capacity.
 * @property {number} w Width (cm).
 * @property {number} d Depth (cm).
 * @property {number} h Height (cm).
 * @property {string} cat Category id (see CATEGORIES).
 */

/** Washing machine categories, in the order the page and the tool show them. */
export const CATEGORIES = [
  { id: 'standard', label: 'Standard (carica frontale)' },
  { id: 'slim', label: 'Slim (poco profonda)' },
  { id: 'maxi', label: 'Grande capacità (profonda)' },
  { id: 'alto', label: 'Carica dall\'alto' },
  { id: 'incasso', label: 'Da incasso' },
];

/**
 * Category of a washing machine from its declared size. EPREL has no "loading" field: a free-standing
 * machine at most 46 cm wide is a top loader (front loaders are 60 cm wide). Slim = depth up to 50 cm
 * (Altroconsumo: slim models are 40–50 cm deep), maxi = deeper than 62 cm. Odd sizes (mini, extra wide)
 * get "altro" and stay out of the tables.
 *
 * @param {{ w: number, d: number, h: number, builtIn: boolean }} m
 * @returns {string}
 */
export function washerCategory(m) {
  if (m.builtIn) return 'incasso';
  if (m.w <= 46) return 'alto';
  if (m.w < 59 || m.w > 61.5 || m.h < 80) return 'altro';
  if (m.d <= 50) return 'slim';
  if (m.d <= 62) return 'standard';
  return 'maxi';
}

/**
 * Declared size in cm. A few suppliers typed millimetres (595 for 59,5 cm): values of 300 or more
 * are divided by 10.
 *
 * @param {unknown} v
 * @returns {number}
 */
export function toCm(v) {
  const n = Number(v);
  return n >= 300 ? n / 10 : n;
}

/**
 * Models on sale in Italy on the given day, one row per "family": same brand, capacity, size, spin
 * speed, energy use and type (colour or trim variants are registered as separate models; they count once).
 *
 * @param {any[]} hits Raw EPREL records.
 * @param {string} day YYYY-MM-DD
 * @returns {{ models: Model[], registrations: number, dropped: number }}
 */
export function washerModels(hits, day) {
  const today = day.split('-').map(Number);
  /** @type {Map<string, Model>} */
  const fam = new Map();
  let registrations = 0;
  let dropped = 0;
  for (const r of hits) {
    const where = r.availabilityInEUEEACountries;
    if (r.status !== 'PUBLISHED' || where === 'NONE') continue;
    if (where === 'AS_SPECIFIED' && !(r.modelAvailabilityInEUEEACountries || []).includes('IT')) continue;
    const end = r.onMarketEndDate;
    if (Array.isArray(end) && (end[0] - today[0] || end[1] - today[1] || end[2] - today[2]) < 0) continue;
    registrations++;
    const w = toCm(r.dimensionWidth);
    const d = toCm(r.dimensionDepth);
    const h = toCm(r.dimensionHeight);
    const kg = Number(r.ratedCapacity);
    // Implausible sheets (typos, portable mini washers, industrial machines).
    if (!(w >= 35 && w <= 75 && d >= 30 && d <= 95 && h >= 55 && h <= 110 && kg >= 3 && kg <= 20)) {
      dropped++;
      continue;
    }
    const brand = String(r.supplierOrTrademark || '').trim();
    const builtIn = r.type === 'BUILT_IN';
    const key = [brand.toLowerCase(), kg, w, d, h, r.energyConsPer100Cycle, r.spinSpeedRated, r.type].join('|');
    if (fam.has(key)) continue;
    fam.set(key, { brand, model: String(r.modelIdentifier).trim(), eprel: String(r.eprelRegistrationNumber), kg, w, d, h, cat: washerCategory({ w, d, h, builtIn }) });
  }
  const models = [...fam.values()].sort((a, b) => a.brand.localeCompare(b.brand) || a.model.localeCompare(b.model) || a.eprel.localeCompare(b.eprel));
  return { models, registrations, dropped };
}

/**
 * True when an EPREL record is published, sold in Italy (all EU/EEA countries or Italy listed) and
 * not withdrawn on the given day.
 *
 * @param {any} r EPREL record.
 * @param {number[]} today [year, month, day]
 */
export function onSaleInItaly(r, today) {
  const where = r.availabilityInEUEEACountries;
  if (r.status !== 'PUBLISHED' || where === 'NONE') return false;
  if (where === 'AS_SPECIFIED' && !(r.modelAvailabilityInEUEEACountries || []).includes('IT')) return false;
  const end = r.onMarketEndDate;
  return !(Array.isArray(end) && (end[0] - today[0] || end[1] - today[1] || end[2] - today[2]) < 0);
}

/**
 * @typedef {object} Fridge
 * @property {string} brand
 * @property {string} model
 * @property {string} eprel
 * @property {number} l Total volume (litres).
 * @property {number} w Width (cm).
 * @property {number} d Depth (cm).
 * @property {number} h Height (cm).
 * @property {string} cat Category id (see FRIDGE_CATEGORIES).
 */

/** Fridge categories, in the order the page and the tool show them. */
export const FRIDGE_CATEGORIES = [
  { id: 'standard', label: 'Standard (largo circa 60 cm)', group: 'libero' },
  { id: 'largo', label: 'Largo (circa 70 cm)', group: 'libero' },
  { id: 'americano', label: 'Americano (side by side o multiporta)', group: 'libero' },
  { id: 'stretto', label: 'Stretto (circa 50 cm)', group: 'libero' },
  { id: 'sottotavolo', label: 'Sottotavolo (alto fino a 90 cm)', group: 'libero' },
  { id: 'incasso', label: 'Da incasso', group: 'incasso' },
];

/**
 * Category of a fridge from its declared size: built-in first, then free-standing by height (up to
 * 90 cm = under-counter) and width (under 52 cm narrow, up to 65,5 cm standard 60 cm, under 80 cm
 * wide 70 cm, else American side by side or multi-door).
 *
 * @param {{ w: number, h: number, builtIn: boolean }} m
 */
export function fridgeCategory(m) {
  if (m.builtIn) return 'incasso';
  if (m.h <= 90) return 'sottotavolo';
  if (m.w < 52) return 'stretto';
  if (m.w <= 65.5) return 'standard';
  if (m.w < 80) return 'largo';
  return 'americano';
}

/**
 * Fridges on sale in Italy on the given day (appliances with a fresh-food compartment; wine coolers and
 * freezers left out), one row per family: same brand, volume, size, energy use and design type.
 *
 * @param {any[]} hits Raw EPREL records (refrigeratingappliances2019).
 * @param {string} day YYYY-MM-DD
 * @returns {{ models: Fridge[], registrations: number, dropped: number }}
 */
export function fridgeModels(hits, day) {
  const today = day.split('-').map(Number);
  /** @type {Map<string, Fridge>} */
  const fam = new Map();
  let registrations = 0;
  let dropped = 0;
  for (const r of hits) {
    if (!onSaleInItaly(r, today)) continue;
    if (r.wineStorageAppliance || !(r.compartments || []).some((/** @type {any} */ c) => c.compartmentType === 'FRESH_FOOD')) continue;
    registrations++;
    const w = toCm(r.dimensionWidth);
    const d = toCm(r.dimensionDepth);
    const h = toCm(r.dimensionHeight);
    const l = Number(r.totalVolume);
    // The inside cannot be bigger than 3/4 of the outside box (walls, insulation, compressor).
    if (!(w >= 35 && w <= 130 && d >= 35 && d <= 95 && h >= 40 && h <= 220 && l >= 20 && l <= 1000 && l <= (0.75 * w * d * h) / 1000)) {
      dropped++;
      continue;
    }
    const brand = String(r.supplierOrTrademark || '').trim();
    const key = [brand.toLowerCase(), l, w, d, h, r.energyConsAnnualV2 ?? r.energyConsAnnual, r.designType].join('|');
    if (fam.has(key)) continue;
    fam.set(key, { brand, model: String(r.modelIdentifier).trim(), eprel: String(r.eprelRegistrationNumber), l, w, d, h, cat: fridgeCategory({ w, h, builtIn: r.designType === 'BUILT_IN' }) });
  }
  const models = [...fam.values()].sort((a, b) => a.brand.localeCompare(b.brand) || a.model.localeCompare(b.model) || a.eprel.localeCompare(b.eprel));
  return { models, registrations, dropped };
}

/**
 * Per fridge category: count and median / middle 80 % of each side and of the volume.
 * @param {Fridge[]} models
 */
export function fridgeStats(models) {
  return FRIDGE_CATEGORIES.map(({ id, label }) => {
    const rows = models.filter((m) => m.cat === id);
    /** @param {'w'|'d'|'h'|'l'} k */
    const side = (k) => {
      const v = rows.map((m) => m[k]);
      return { median: round(median(v)), low: round(percentile(v, 0.1)), high: round(percentile(v, 0.9)) };
    };
    return { id, label, count: rows.length, w: side('w'), d: side('d'), h: side('h'), l: side('l') };
  });
}

/** Height bands of the standard 60 cm fridges (cm, upper bound included). */
export const HEIGHT_BANDS = [
  { label: 'fino a 150 cm', max: 150 },
  { label: 'da 151 a 175 cm', max: 175 },
  { label: 'da 176 a 190 cm', max: 190 },
  { label: 'oltre 190 cm', max: Infinity },
];

/**
 * Standard 60 cm fridges by height band: count and median volume.
 * @param {Fridge[]} models
 */
export function volumeByHeight(models) {
  const std = models.filter((m) => m.cat === 'standard');
  let min = 0;
  return HEIGHT_BANDS.map((b) => {
    const rows = std.filter((m) => m.h > min && m.h <= b.max);
    min = b.max;
    return { label: b.label, count: rows.length, l: round(median(rows.map((m) => m.l))), share: rows.length / std.length };
  });
}

/**
 * Most common heights of built-in fridges (whole cm), at least `min` models each, tallest first.
 * @param {Fridge[]} models @param {number} [min]
 */
export function builtInHeights(models, min = 100) {
  /** @type {Map<number, Fridge[]>} */
  const by = new Map();
  for (const m of models.filter((x) => x.cat === 'incasso')) {
    const h = Math.round(m.h);
    by.set(h, [...(by.get(h) || []), m]);
  }
  return [...by.entries()]
    .filter(([, rows]) => rows.length >= min)
    .map(([h, rows]) => ({ h, count: rows.length, l: round(median(rows.map((m) => m.l))) }))
    .sort((a, b) => b.h - a.h);
}

/**
 * @typedef {object} Dishwasher
 * @property {string} brand
 * @property {string} model
 * @property {string} eprel
 * @property {number} c Rated capacity (place settings, "coperti").
 * @property {number} w Width (cm).
 * @property {number} d Depth (cm).
 * @property {number} h Height (cm).
 * @property {string} cat Category id (see DISHWASHER_CATEGORIES).
 */

/** Dishwasher categories, in the order the page and the tool show them. */
export const DISHWASHER_CATEGORIES = [
  { id: 'incasso-60', label: 'Da incasso 60 cm', group: 'incasso' },
  { id: 'incasso-45', label: 'Da incasso 45 cm (slim)', group: 'incasso' },
  { id: 'libera-60', label: 'Libera installazione 60 cm', group: 'libero' },
  { id: 'libera-45', label: 'Libera installazione 45 cm (slim)', group: 'libero' },
  { id: 'compatta', label: 'Compatta (da appoggio)', group: 'libero' },
];

/**
 * Category of a dishwasher: under 70 cm high = compact (table-top), else built-in or free-standing,
 * 60 cm (52 cm wide or more) or 45 cm (slim).
 *
 * @param {{ w: number, h: number, builtIn: boolean }} m
 */
export function dishwasherCategory(m) {
  if (m.h < 70) return 'compatta';
  const size = m.w >= 52 ? '60' : '45';
  return `${m.builtIn ? 'incasso' : 'libera'}-${size}`;
}

/**
 * Dishwashers on sale in Italy on the given day, one row per family: same brand, place settings, size
 * and type. Energy use is not compared (unlike washers and fridges): the pages say so.
 *
 * @param {any[]} hits Raw EPREL records (dishwashers2019).
 * @param {string} day YYYY-MM-DD
 * @returns {{ models: Dishwasher[], registrations: number, dropped: number }}
 */
export function dishwasherModels(hits, day) {
  const today = day.split('-').map(Number);
  /** @type {Map<string, Dishwasher>} */
  const fam = new Map();
  let registrations = 0;
  let dropped = 0;
  for (const r of hits) {
    if (!onSaleInItaly(r, today)) continue;
    registrations++;
    const w = toCm(r.dimensionWidth);
    const d = toCm(r.dimensionDepth);
    const h = toCm(r.dimensionHeight);
    const c = Number(r.ratedCapacity);
    if (!(w >= 35 && w <= 90 && d >= 35 && d <= 75 && h >= 35 && h <= 95 && c >= 2 && c <= 17)) {
      dropped++;
      continue;
    }
    const brand = String(r.supplierOrTrademark || '').trim();
    const key = [brand.toLowerCase(), c, w, d, h, r.type].join('|');
    if (fam.has(key)) continue;
    fam.set(key, { brand, model: String(r.modelIdentifier).trim(), eprel: String(r.eprelRegistrationNumber), c, w, d, h, cat: dishwasherCategory({ w, h, builtIn: r.type === 'BUILT_IN' }) });
  }
  const models = [...fam.values()].sort((a, b) => a.brand.localeCompare(b.brand) || a.model.localeCompare(b.model) || a.eprel.localeCompare(b.eprel));
  return { models, registrations, dropped };
}

/**
 * Per dishwasher category: count and median / middle 80 % of each side and of the place settings.
 * Sizes keep one decimal (59,8 cm), place settings whole.
 * @param {Dishwasher[]} models
 */
export function dishwasherStats(models) {
  const r1 = (/** @type {number} */ n) => Math.round(n * 10) / 10;
  return DISHWASHER_CATEGORIES.map(({ id, label }) => {
    const rows = models.filter((m) => m.cat === id);
    /** @param {'w'|'d'|'h'|'c'} k */
    const side = (k) => {
      const v = rows.map((m) => m[k]);
      const f = k === 'c' ? round : r1;
      return { median: f(median(v)), low: f(percentile(v, 0.1)), high: f(percentile(v, 0.9)) };
    };
    return { id, label, count: rows.length, w: side('w'), d: side('d'), h: side('h'), c: side('c') };
  });
}

/**
 * Most common heights of 60 cm built-in dishwashers (one decimal), at least `min` models each.
 * @param {Dishwasher[]} models @param {number} [min]
 */
export function dishwasherHeights(models, min = 30) {
  const rows = models.filter((m) => m.cat === 'incasso-60');
  /** @type {Map<number, number>} */
  const by = new Map();
  for (const m of rows) by.set(m.h, (by.get(m.h) || 0) + 1);
  return [...by.entries()].filter(([, n]) => n >= min).map(([h, count]) => ({ h, count, share: count / rows.length })).sort((a, b) => a.h - b.h);
}

/** @param {number[]} values */
export function median(values) {
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

/** Percentile, linear interpolation between closest ranks (p in 0..1). @param {number[]} values @param {number} p */
export function percentile(values, p) {
  const s = [...values].sort((a, b) => a - b);
  const i = (s.length - 1) * p;
  const lo = Math.floor(i);
  return s[lo] + (s[Math.min(lo + 1, s.length - 1)] - s[lo]) * (i - lo);
}

/** Whole cm, .5 up. @param {number} n */
export const round = (n) => Math.round(n);

/**
 * Per category: count, median and middle 80 % (10th–90th percentile) of each side, most common capacities.
 * @param {Model[]} models
 */
export function categoryStats(models) {
  return CATEGORIES.map(({ id, label }) => {
    const rows = models.filter((m) => m.cat === id);
    /** @param {'w'|'d'|'h'|'kg'} k */
    const side = (k) => {
      const v = rows.map((m) => m[k]);
      return { median: round(median(v)), low: round(percentile(v, 0.1)), high: round(percentile(v, 0.9)) };
    };
    return { id, label, count: rows.length, w: side('w'), d: side('d'), h: side('h'), kg: side('kg') };
  });
}

/**
 * Depth of 60 cm front loaders (standard, slim, maxi) by capacity, for capacities with ≥ 20 models.
 * @param {Model[]} models
 */
export function depthByCapacity(models) {
  const front = models.filter((m) => ['standard', 'slim', 'maxi'].includes(m.cat));
  const caps = [...new Set(front.map((m) => m.kg))].sort((a, b) => a - b);
  return caps
    .map((kg) => {
      const rows = front.filter((m) => m.kg === kg);
      const d = rows.map((m) => m.d);
      return { kg, count: rows.length, median: round(median(d)), low: round(percentile(d, 0.1)), high: round(percentile(d, 0.9)) };
    })
    .filter((r) => r.count >= 20);
}

/**
 * Share (0..1) of models with a property.
 * @param {Model[]} models @param {(m: Model) => boolean} fn
 */
export const share = (models, fn) => models.filter(fn).length / models.length;

/**
 * Tool table: identical sizes grouped, sizes rounded UP to whole cm (a 59,5 cm machine needs 60 cm).
 * Rows are [width, depth, height, capacity (kg or litres), category, count]. `step` rounds the
 * capacity DOWN (litres to 10: fewer rows, and "fino a 300 litri" never overstates).
 *
 * @param {{ w: number, d: number, h: number, cat: string, kg?: number, l?: number, c?: number }[]} models
 * @param {number} [step]
 * @param {number} [unit] Sizes are rounded up to this many cm (0,5 keeps the 81,5 cm dishwashers).
 * @returns {(number|string)[][]}
 */
export function toolRows(models, step = 0, unit = 1) {
  const up = (/** @type {number} */ n) => Math.ceil(n / unit) * unit;
  /** @type {Map<string, (number|string)[]>} */
  const map = new Map();
  for (const m of models) {
    if (m.cat === 'altro') continue;
    const cap = Number(m.kg ?? m.l ?? m.c);
    const row = [up(m.w), up(m.d), up(m.h), step ? Math.floor(cap / step) * step : cap, m.cat];
    const key = row.join('|');
    const prev = map.get(key);
    if (prev) prev[5] = Number(prev[5]) + 1;
    else map.set(key, [...row, 1]);
  }
  return [...map.values()].sort((a, b) => String(a[4]).localeCompare(String(b[4])) || Number(a[0]) - Number(b[0]) || Number(a[1]) - Number(b[1]) || Number(a[2]) - Number(b[2]) || Number(a[3]) - Number(b[3]));
}

/** Study settings per EPREL product group. */
export const GROUPS = {
  washingmachines2019: { study: 'lavatrici', item: 'washer', source: 'studio-lavatrici-eprel', capStep: 0, unit: 1 },
  refrigeratingappliances2019: { study: 'frigoriferi', item: 'fridge', source: 'studio-frigoriferi-eprel', capStep: 10, unit: 1 },
  dishwashers2019: { study: 'lavastoviglie', item: 'dishwasher', source: 'studio-lavastoviglie-eprel', capStep: 0, unit: 0.5 },
};

/** @param {string} group */
function cached(group) {
  if (!existsSync(CACHE)) return [];
  return readdirSync(CACHE)
    .filter((f) => f.startsWith(`${group}-`) && f.endsWith('.json'))
    .flatMap((f) => JSON.parse(readFileSync(new URL(f, CACHE), 'utf8')).hits);
}

/** @param {string} group */
async function fetchGroup(group) {
  mkdirSync(CACHE, { recursive: true });
  for (let page = 1; ; page++) {
    const url = `https://eprel.ec.europa.eu/api/products/${group}?_page=${page}&_limit=100`;
    const res = await fetch(url, { headers: { Accept: 'application/json', Referer: `https://eprel.ec.europa.eu/screen/product/${group}` } });
    if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
    const body = await res.json();
    writeFileSync(new URL(`${group}-${page}.json`, CACHE), JSON.stringify(body));
    console.log(`page ${page}: ${body.hits.length}`);
    if (body.hits.length < 100) break;
    await new Promise((r) => setTimeout(r, 500));
  }
}

/** @param {string} name */
export function loadStudy(name) {
  return JSON.parse(readFileSync(new URL(`data/studies/${name}.json`, root), 'utf8'));
}

/**
 * Study rows back to Model objects.
 * @param {{ columns: string[], models: any[][] }} study
 * @returns {Model[]}
 */
export function studyModels(study) {
  return study.models.map((row) => /** @type {Model} */ (Object.fromEntries(study.columns.map((c, i) => [c, row[i]]))));
}

/**
 * Study file contents per group (title, method, columns) and the models.
 * @param {string} group @param {string} day
 */
function studyFor(group, day) {
  const source = { name: 'EPREL, banca dati europea dei prodotti per l\'etichettatura energetica', url: `https://eprel.ec.europa.eu/screen/product/${group}` };
  const tail = 'Built by tooling/scripts/eprel-study.js, checked by tooling/tests/unit/eprel-study.test.js.';
  if (group === 'dishwashers2019') {
    const { models, registrations, dropped } = dishwasherModels(cached(group), day);
    return {
      models, registrations, dropped,
      columns: ['brand', 'model', 'eprel', 'c', 'w', 'd', 'h', 'cat'],
      title: 'Misure delle lavastoviglie in vendita in Italia (banca dati europea EPREL)',
      source,
      method: `Every household dishwasher registered in EPREL (product group ${group}), published, sold in Italy (all EU/EEA countries or Italy listed) and not withdrawn on ${day}: ${registrations} registrations. Sizes are the height, width and depth in cm of the product information sheet (Regulation (EU) 2019/2017, Annex V), as declared by the supplier (values of 300 or more read as mm). ${dropped} sheets with implausible values (width outside 35–90, depth 35–75, height 35–95 cm, place settings outside 2–17) were left out. Variants with the same brand, place settings, size and type count once. Categories: compatta = under 70 cm high; otherwise built-in (incasso) or free-standing (libera), 60 cm (52 cm or wider) or 45 cm. ${tail}`,
      variables: ['larghezza (cm)', 'profondità (cm)', 'altezza (cm)', 'coperti', 'tipo'],
    };
  }
  if (group === 'refrigeratingappliances2019') {
    const { models, registrations, dropped } = fridgeModels(cached(group), day);
    return {
      models, registrations, dropped,
      columns: ['brand', 'model', 'eprel', 'l', 'w', 'd', 'h', 'cat'],
      title: 'Misure dei frigoriferi in vendita in Italia (banca dati europea EPREL)',
      source,
      method: `Every refrigerating appliance registered in EPREL (product group ${group}) with a fresh-food compartment (wine coolers and freezers left out), published, sold in Italy (all EU/EEA countries or Italy listed) and not withdrawn on ${day}: ${registrations} registrations. Sizes are the height, width and depth of the product information sheet (Regulation (EU) 2019/2016, Annex V), declared in mm and converted to cm (values under 300 were already in cm). ${dropped} sheets with implausible values (width outside 35–130, depth 35–95, height 40–220 cm, volume outside 20–1000 litres or more than 3/4 of the outer box) were left out. Variants with the same brand, total volume, size, energy use and design type count once. Categories: incasso = built-in; sottotavolo = free-standing up to 90 cm high; stretto = under 52 cm wide; standard = 52–65,5 cm; largo = up to 80 cm; americano = 80 cm or wider. ${tail}`,
      variables: ['larghezza (cm)', 'profondità (cm)', 'altezza (cm)', 'volume totale (litri)', 'tipo'],
    };
  }
  const { models, registrations, dropped } = washerModels(cached(group), day);
  return {
    models, registrations, dropped,
    columns: ['brand', 'model', 'eprel', 'kg', 'w', 'd', 'h', 'cat'],
    title: 'Misure delle lavatrici in vendita in Italia (banca dati europea EPREL)',
    source,
    method: `Every washing machine registered in EPREL (product group ${group}), published, sold in Italy (all EU/EEA countries or Italy listed) and not withdrawn on ${day}: ${registrations} registrations. Sizes are the height, width and depth in cm of the product information sheet (Regulation (EU) 2019/2014, Annex V), as declared by the supplier. Values of 300 or more were read as millimetres. ${dropped} sheets with implausible values (width outside 35–75, depth 30–95, height 55–110 cm, capacity outside 3–20 kg) were left out. Variants with the same brand, capacity, size, spin speed, energy use and type count once. Categories: incasso = built-in; alto = free-standing up to 46 cm wide (top loader); slim = 59–61,5 cm wide, depth up to 50 cm; standard = depth 51–62 cm; maxi = deeper; altro = other sizes. ${tail}`,
    variables: ['larghezza (cm)', 'profondità (cm)', 'altezza (cm)', 'capacità (kg)', 'tipo'],
  };
}

/** EPREL public-data reuse terms (API terms and conditions, in force since 3 June 2024): the licence of every EPREL study. */
const EPREL_LICENSE = 'https://ec.europa.eu/assets/move-ener/eprel/EPREL%20Public/Public%20API%20Term%20and%20Conditions/API_TERMS_AND_CONDITIONS_EN.pdf';

/** @param {string} group @param {string} day */
function build(group, day) {
  const cfg = GROUPS[/** @type {keyof typeof GROUPS} */ (group)];
  const s = studyFor(group, day);
  if (!s.models.length) throw new Error(`no cached EPREL data for ${group}: run "fetch" first`);
  const study = {
    title: s.title,
    checked: day,
    source: s.source,
    method: s.method,
    variables: s.variables,
    download: `https://raw.githubusercontent.com/6977980-hash/quantomisura/main/data/studies/${cfg.study}.json`,
    license: EPREL_LICENSE,
    registrations: s.registrations,
    dropped: s.dropped,
    columns: s.columns,
    models: s.models.map((m) => s.columns.map((c) => /** @type {any} */ (m)[c])),
  };
  writeFileSync(new URL(`data/studies/${cfg.study}.json`, root), `${JSON.stringify(study, null, 0).replace(/\],\[/g, '],\n[')}\n`);
  const itemUrl = new URL(`data/items/${cfg.item}.json`, root);
  const item = JSON.parse(readFileSync(itemUrl, 'utf8'));
  item.models = { source: cfg.source, checked: day, columns: ['w', 'd', 'h', s.columns[3], 'cat', 'n'], rows: toolRows(s.models, cfg.capStep, cfg.unit) };
  writeFileSync(itemUrl, `${JSON.stringify(item, null, 2).replace(/\[\n\s+([^\]{}]*?)\n\s+\]/g, (_, inner) => `[${inner.replace(/\s*\n\s*/g, ' ')}]`)}\n`);
  console.log(`${s.models.length} models (${s.registrations} registrations, ${s.dropped} dropped)`);
}

/** @param {string} name */
function stats(name) {
  if (name === 'lavastoviglie') {
    const dws = /** @type {Dishwasher[]} */ (/** @type {unknown} */ (studyModels(loadStudy(name))));
    console.log(`${dws.length} dishwashers`);
    console.table(dishwasherStats(dws).map((s) => ({ id: s.id, n: s.count, w: `${s.w.median} (${s.w.low}-${s.w.high})`, d: `${s.d.median} (${s.d.low}-${s.d.high})`, h: `${s.h.median} (${s.h.low}-${s.h.high})`, c: `${s.c.median} (${s.c.low}-${s.c.high})` })));
    console.table(dishwasherHeights(dws));
    return;
  }
  if (name === 'frigoriferi') {
    const fridges = /** @type {Fridge[]} */ (/** @type {unknown} */ (studyModels(loadStudy(name))));
    console.log(`${fridges.length} fridges`);
    console.table(fridgeStats(fridges).map((s) => ({ id: s.id, n: s.count, w: `${s.w.median} (${s.w.low}-${s.w.high})`, d: `${s.d.median} (${s.d.low}-${s.d.high})`, h: `${s.h.median} (${s.h.low}-${s.h.high})`, l: `${s.l.median} (${s.l.low}-${s.l.high})` })));
    console.table(volumeByHeight(fridges));
    console.table(builtInHeights(fridges));
    return;
  }
  const models = studyModels(loadStudy(name));
  console.log(`${models.length} models`);
  console.table(categoryStats(models).map((s) => ({ id: s.id, n: s.count, w: `${s.w.median} (${s.w.low}-${s.w.high})`, d: `${s.d.median} (${s.d.low}-${s.d.high})`, h: `${s.h.median} (${s.h.low}-${s.h.high})`, kg: `${s.kg.median} (${s.kg.low}-${s.kg.high})` })));
  console.table(depthByCapacity(models));
  const front = models.filter((m) => ['standard', 'slim', 'maxi'].includes(m.cat));
  console.log('front loaders 85 cm high:', share(front, (m) => m.h === 85), 'max 85:', share(front, (m) => m.h <= 85));
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split('/').pop() || '')) {
  const [cmd, group = 'washingmachines2019', day = new Date().toISOString().slice(0, 10)] = process.argv.slice(2);
  const cfg = GROUPS[/** @type {keyof typeof GROUPS} */ (group)];
  if (!cfg) throw new Error(`unknown group ${group}`);
  if (cmd === 'fetch') await fetchGroup(group);
  else if (cmd === 'build') build(group, day);
  else if (cmd === 'stats') stats(cfg.study);
  else console.log('usage: node scripts/eprel-study.js fetch|build|stats [group] [YYYY-MM-DD]');
}
