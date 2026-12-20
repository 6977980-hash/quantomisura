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
 * Rows are [width, depth, height, kg, category, count].
 *
 * @param {Model[]} models
 * @returns {(number|string)[][]}
 */
export function toolRows(models) {
  /** @type {Map<string, (number|string)[]>} */
  const map = new Map();
  for (const m of models) {
    if (m.cat === 'altro') continue;
    const row = [Math.ceil(m.w), Math.ceil(m.d), Math.ceil(m.h), m.kg, m.cat];
    const key = row.join('|');
    const prev = map.get(key);
    if (prev) prev[5] = Number(prev[5]) + 1;
    else map.set(key, [...row, 1]);
  }
  return [...map.values()].sort((a, b) => String(a[4]).localeCompare(String(b[4])) || Number(a[0]) - Number(b[0]) || Number(a[1]) - Number(b[1]) || Number(a[2]) - Number(b[2]) || Number(a[3]) - Number(b[3]));
}

/** Study settings per EPREL product group. */
export const GROUPS = {
  washingmachines2019: { study: 'lavatrici', item: 'washer', source: 'studio-lavatrici-eprel' },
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

/** @param {string} group @param {string} day */
function build(group, day) {
  const cfg = GROUPS[/** @type {keyof typeof GROUPS} */ (group)];
  const { models, registrations, dropped } = washerModels(cached(group), day);
  if (!models.length) throw new Error(`no cached EPREL data for ${group}: run "fetch" first`);
  const columns = ['brand', 'model', 'eprel', 'kg', 'w', 'd', 'h', 'cat'];
  const study = {
    title: 'Misure delle lavatrici in vendita in Italia (banca dati europea EPREL)',
    checked: day,
    source: { name: 'EPREL, banca dati europea dei prodotti per l\'etichettatura energetica', url: `https://eprel.ec.europa.eu/screen/product/${group}` },
    method: `Every washing machine registered in EPREL (product group ${group}), published, sold in Italy (all EU/EEA countries or Italy listed) and not withdrawn on ${day}: ${registrations} registrations. Sizes are the height, width and depth in cm of the product information sheet (Regulation (EU) 2019/2014, Annex V), as declared by the supplier. Values of 300 or more were read as millimetres. ${dropped} sheets with implausible values (width outside 35–75, depth 30–95, height 55–110 cm, capacity outside 3–20 kg) were left out. Variants with the same brand, capacity, size, spin speed, energy use and type count once. Categories: incasso = built-in; alto = free-standing up to 46 cm wide (top loader); slim = 59–61,5 cm wide, depth up to 50 cm; standard = depth 51–62 cm; maxi = deeper; altro = other sizes. Built by tooling/scripts/eprel-study.js, checked by tooling/tests/unit/eprel-study.test.js.`,
    variables: ['larghezza (cm)', 'profondità (cm)', 'altezza (cm)', 'capacità (kg)', 'tipo'],
    download: `https://raw.githubusercontent.com/6977980-hash/quantomisura/main/data/studies/${cfg.study}.json`,
    registrations,
    dropped,
    columns,
    models: models.map((m) => columns.map((c) => m[/** @type {keyof Model} */ (c)])),
  };
  writeFileSync(new URL(`data/studies/${cfg.study}.json`, root), `${JSON.stringify(study, null, 0).replace(/\],\[/g, '],\n[')}\n`);
  const itemUrl = new URL(`data/items/${cfg.item}.json`, root);
  const item = JSON.parse(readFileSync(itemUrl, 'utf8'));
  item.models = { source: cfg.source, checked: day, columns: ['w', 'd', 'h', 'kg', 'cat', 'n'], rows: toolRows(models) };
  writeFileSync(itemUrl, `${JSON.stringify(item, null, 2).replace(/\[\n\s+([^\]{}]*?)\n\s+\]/g, (_, inner) => `[${inner.replace(/\s*\n\s*/g, ' ')}]`)}\n`);
  console.log(`${models.length} models (${registrations} registrations, ${dropped} dropped)`);
}

/** @param {string} name */
function stats(name) {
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
