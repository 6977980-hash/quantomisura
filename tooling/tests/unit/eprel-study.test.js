// Washing machine study (data/studies/lavatrici.json, EPREL): the numbers on the page, the tool
// table in data/items/washer.json and the source quote are all computed from the study file.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  CATEGORIES, washerCategory, toCm, washerModels, median, percentile, loadStudy, studyModels,
  categoryStats, depthByCapacity, share, toolRows, GROUPS,
  FRIDGE_CATEGORIES, fridgeCategory, fridgeModels, fridgeStats, volumeByHeight, builtInHeights,
  DISHWASHER_CATEGORIES, dishwasherCategory, dishwasherModels, dishwasherStats, dishwasherHeights,
} from '../../scripts/eprel-study.js';

const root = new URL('../../../', import.meta.url);
const study = loadStudy('lavatrici');
const models = studyModels(study);
const washer = JSON.parse(readFileSync(new URL('data/items/washer.json', root), 'utf8'));
const page = readFileSync(new URL('content/pages/misure-lavatrice.md', root), 'utf8');
const sources = JSON.parse(readFileSync(new URL('content/sources.json', root), 'utf8')).sources;
/** Italian whole number with thousands dot. @param {number} n */
const it = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.');

test('helpers: category, mm typed as cm, median, percentile', () => {
  assert.equal(washerCategory({ w: 60, d: 56, h: 85, builtIn: false }), 'standard');
  assert.equal(washerCategory({ w: 60, d: 50, h: 85, builtIn: false }), 'slim');
  assert.equal(washerCategory({ w: 59.5, d: 62.5, h: 85, builtIn: false }), 'maxi');
  assert.equal(washerCategory({ w: 40, d: 60, h: 88, builtIn: false }), 'alto');
  assert.equal(washerCategory({ w: 60, d: 54, h: 82, builtIn: true }), 'incasso');
  assert.equal(washerCategory({ w: 51, d: 45, h: 70, builtIn: false }), 'altro');
  assert.equal(toCm(595), 59.5);
  assert.equal(toCm(60), 60);
  assert.equal(median([1, 3, 2, 4]), 2.5);
  assert.equal(percentile([1, 2, 3, 4, 5], 0.1), 1.4);
});

test('washerModels: Italy filter, withdrawn models, variants and bad sheets', () => {
  const base = { status: 'PUBLISHED', availabilityInEUEEACountries: 'ALL', modelAvailabilityInEUEEACountries: [], onMarketEndDate: null, supplierOrTrademark: 'Marca', ratedCapacity: 8, dimensionWidth: 60, dimensionDepth: 55, dimensionHeight: 85, energyConsPer100Cycle: 50, spinSpeedRated: 1400, type: 'FREE_STANDING' };
  const hits = [
    { ...base, modelIdentifier: 'A', eprelRegistrationNumber: '1' },
    { ...base, modelIdentifier: 'A-black', eprelRegistrationNumber: '2' }, // colour variant
    { ...base, modelIdentifier: 'B', eprelRegistrationNumber: '3', dimensionWidth: 595, dimensionDepth: 545 }, // mm
    { ...base, modelIdentifier: 'C', eprelRegistrationNumber: '4', availabilityInEUEEACountries: 'AS_SPECIFIED', modelAvailabilityInEUEEACountries: ['FR'] },
    { ...base, modelIdentifier: 'D', eprelRegistrationNumber: '5', onMarketEndDate: [2025, 1, 1] },
    { ...base, modelIdentifier: 'E', eprelRegistrationNumber: '6', dimensionDepth: 4 }, // typo
    { ...base, modelIdentifier: 'F', eprelRegistrationNumber: '7', availabilityInEUEEACountries: 'AS_SPECIFIED', modelAvailabilityInEUEEACountries: ['IT'], ratedCapacity: 6, dimensionDepth: 45 },
  ];
  const r = washerModels(hits, '2026-12-20');
  assert.equal(r.registrations, 5);
  assert.equal(r.dropped, 1);
  assert.deepEqual(r.models.map((m) => [m.model, m.w, m.d, m.cat]), [['A', 60, 55, 'standard'], ['B', 59.5, 54.5, 'standard'], ['F', 60, 45, 'slim']]);
});

test('every study row is complete and plausible', () => {
  assert.deepEqual(study.columns, ['brand', 'model', 'eprel', 'kg', 'w', 'd', 'h', 'cat']);
  assert.ok(models.length > 5000);
  const ids = new Set();
  for (const m of models) {
    assert.ok(m.brand && m.model && /^\d+$/.test(m.eprel), `${m.model}: brand, model, EPREL number`);
    assert.ok(!ids.has(m.eprel), `${m.eprel}: duplicate`);
    ids.add(m.eprel);
    assert.ok(m.w >= 35 && m.w <= 75 && m.d >= 30 && m.d <= 95 && m.h >= 55 && m.h <= 110 && m.kg >= 3 && m.kg <= 20, `${m.eprel}: size`);
    assert.equal(m.cat, washerCategory({ w: m.w, d: m.d, h: m.h, builtIn: m.cat === 'incasso' }), `${m.eprel}: category`);
  }
  assert.match(study.checked, /^\d{4}-\d{2}-\d{2}$/);
  assert.match(study.download, /^https:\/\/raw\.githubusercontent\.com\/.+\/lavatrici\.json$/);
});

test('washer.json tool table is the study, grouped', () => {
  assert.deepEqual(washer.models.rows, toolRows(models));
  assert.equal(washer.models.checked, study.checked);
  assert.deepEqual(washer.categories.map((/** @type {{id:string}} */ c) => c.id), CATEGORIES.map((c) => c.id));
  const total = washer.models.rows.reduce((/** @type {number} */ s, /** @type {any[]} */ r) => s + r[5], 0);
  assert.equal(total, models.filter((m) => m.cat !== 'altro').length);
});

test('the page and the source show the computed numbers', () => {
  const n = it(models.length);
  assert.ok(page.includes(`seo_title: Misure lavatrice: i dati di ${n} modelli`));
  assert.ok(page.includes(`**${n} lavatrici**`));
  assert.ok(page.includes(`${it(study.registrations)} schede`) && page.includes(`${study.dropped} schede`));
  assert.ok(page.includes(`Altre ${models.filter((m) => m.cat === 'altro').length} lavatrici hanno misure insolite`));
  assert.ok(sources['studio-lavatrici-eprel'].title.includes(`${n} lavatrici`));
  const quote = sources['studio-lavatrici-eprel'].quote;
  for (const s of categoryStats(models)) {
    const label = CATEGORIES.find((c) => c.id === s.id)?.label;
    const range = (/** @type {{median:number,low:number,high:number}} */ v) => (v.low === v.high ? `${v.median} cm` : `${v.median} cm (${v.low}–${v.high})`);
    const row = `| ${label} | ${range(s.w)} | ${range(s.d)} | ${range(s.h)} | ${s.kg.median} kg (${s.kg.low}–${s.kg.high}) | ${it(s.count)} |`;
    assert.ok(page.includes(row), `page row missing: ${row}`);
    assert.ok(quote.includes(`${s.w.median} × ${s.d.median} × ${s.h.median} cm (${it(s.count)}`), `${s.id} in source quote`);
  }
  for (const r of depthByCapacity(models).filter((x) => Number.isInteger(x.kg) && x.count >= 100)) {
    const row = `| ${r.kg} kg | ${r.median} cm | ${r.low}–${r.high} cm | ${it(r.count)} |`;
    assert.ok(page.includes(row), `depth row missing: ${row}`);
  }
  const front = models.filter((m) => ['standard', 'slim', 'maxi'].includes(m.cat));
  assert.ok(page.includes(`**${Math.round(share(front, (m) => m.h === 85) * 100)}% delle lavatrici a carica frontale è alto 85 cm**`));
  assert.ok(page.includes(`(il ${String(Math.round(share(front, (m) => m.h <= 85) * 1000) / 10).replace('.', ',')}%)`));
  // Built-in section: count, medians per capacity, share up to 57 cm deep.
  const builtIn = models.filter((m) => m.cat === 'incasso');
  assert.ok(page.includes(`mediana dei ${builtIn.length} modelli da incasso`));
  for (const kg of [7, 8, 9]) assert.equal(Math.round(median(builtIn.filter((m) => m.kg === kg).map((m) => m.d))), 54);
  assert.ok(page.includes(`il ${Math.round(share(builtIn, (m) => m.d <= 57) * 100)}% dei modelli non supera i 57 cm`));
  const slim = models.filter((m) => m.cat === 'slim');
  assert.ok(page.includes(`fino a 40 cm, sono solo il ${Math.round(share(slim, (m) => m.d <= 40) * 100)}%`));
});

// Fridges (data/studies/frigoriferi.json).
const fridgeStudy = loadStudy('frigoriferi');
const fridges = /** @type {any[]} */ (studyModels(fridgeStudy));
const fridgeItem = JSON.parse(readFileSync(new URL('data/items/fridge.json', root), 'utf8'));
const fridgePage = readFileSync(new URL('content/pages/misure-frigorifero.md', root), 'utf8');

test('fridges: category and record filter', () => {
  assert.equal(fridgeCategory({ w: 59.5, h: 185, builtIn: false }), 'standard');
  assert.equal(fridgeCategory({ w: 54, h: 177, builtIn: true }), 'incasso');
  assert.equal(fridgeCategory({ w: 48, h: 85, builtIn: false }), 'sottotavolo');
  assert.equal(fridgeCategory({ w: 48, h: 143, builtIn: false }), 'stretto');
  assert.equal(fridgeCategory({ w: 70, h: 185, builtIn: false }), 'largo');
  assert.equal(fridgeCategory({ w: 91, h: 179, builtIn: false }), 'americano');
  const fresh = [{ compartmentType: 'FRESH_FOOD' }];
  const base = { status: 'PUBLISHED', availabilityInEUEEACountries: 'ALL', onMarketEndDate: null, supplierOrTrademark: 'Marca', totalVolume: 300, dimensionWidth: 595, dimensionDepth: 650, dimensionHeight: 1850, energyConsAnnualV2: 200, designType: 'FREE_STANDING', compartments: fresh };
  const r = fridgeModels([
    { ...base, modelIdentifier: 'A', eprelRegistrationNumber: '1' },
    { ...base, modelIdentifier: 'A-inox', eprelRegistrationNumber: '2' }, // variant
    { ...base, modelIdentifier: 'W', eprelRegistrationNumber: '3', wineStorageAppliance: true },
    { ...base, modelIdentifier: 'F', eprelRegistrationNumber: '4', compartments: [{ compartmentType: 'FOUR_STAR' }] }, // freezer only
    { ...base, modelIdentifier: 'X', eprelRegistrationNumber: '5', totalVolume: 900, dimensionHeight: 850 }, // volume > box
    { ...base, modelIdentifier: 'B', eprelRegistrationNumber: '6', designType: 'BUILT_IN', dimensionWidth: 540, dimensionDepth: 545, dimensionHeight: 1772 },
  ], '2026-12-20');
  assert.equal(r.registrations, 4);
  assert.equal(r.dropped, 1);
  assert.deepEqual(r.models.map((m) => [m.model, m.w, m.d, m.h, m.cat]), [['A', 59.5, 65, 185, 'standard'], ['B', 54, 54.5, 177.2, 'incasso']]);
});

test('fridges: study rows, tool table and categories', () => {
  assert.deepEqual(fridgeStudy.columns, ['brand', 'model', 'eprel', 'l', 'w', 'd', 'h', 'cat']);
  const ids = new Set();
  for (const m of fridges) {
    assert.ok(m.brand && m.model && /^\d+$/.test(m.eprel), `${m.model}: brand, model, EPREL number`);
    assert.ok(!ids.has(m.eprel), `${m.eprel}: duplicate`);
    ids.add(m.eprel);
    assert.ok(m.l <= (0.75 * m.w * m.d * m.h) / 1000, `${m.eprel}: volume`);
  }
  assert.deepEqual(fridgeItem.models.rows, toolRows(fridges, 10));
  assert.deepEqual(new Set(fridgeItem.categories.map((/** @type {{id:string}} */ c) => c.id)), new Set(FRIDGE_CATEGORIES.map((c) => c.id)));
  for (const c of fridgeItem.categories) assert.equal(c.group, FRIDGE_CATEGORIES.find((x) => x.id === c.id)?.group);
});

test('the methodology page states the rounding the tools use', () => {
  const text = readFileSync(new URL('content/pages/metodologia-e-fonti.md', root), 'utf8');
  assert.deepEqual([GROUPS.refrigeratingappliances2019, GROUPS.washingmachines2019, GROUPS.dishwashers2019].map((g) => [g.unit, g.capStep]), [[1, 10], [1, 0], [0.5, 0]]);
  assert.ok(text.includes('**per eccesso**: al centimetro per frigoriferi e lavatrici, al mezzo centimetro per le lavastoviglie'));
  assert.ok(text.includes('per difetto alla decina di litri'));
});

test('fridges: the page and the source show the computed numbers', () => {
  const n = it(fridges.length);
  assert.ok(fridgePage.includes(`seo_title: Misure frigorifero: i dati di ${n} modelli`));
  assert.ok(fridgePage.includes(`**${n} frigoriferi**`));
  assert.ok(fridgePage.includes(`${it(fridgeStudy.registrations)} schede`) && fridgePage.includes(`${fridgeStudy.dropped} schede`));
  const src = sources['studio-frigoriferi-eprel'];
  assert.ok(src.title.includes(`${n} frigoriferi`));
  for (const s of fridgeStats(fridges)) {
    const label = FRIDGE_CATEGORIES.find((c) => c.id === s.id)?.label;
    const r = (/** @type {{median:number,low:number,high:number}} */ v, u = 'cm') => `${it(v.median)} ${u} (${v.low}–${v.high})`;
    const row = `| ${label} | ${r(s.w)} | ${r(s.d)} | ${r(s.h)} | ${r(s.l, 'litri')} | ${it(s.count)} |`;
    assert.ok(fridgePage.includes(row), `page row missing: ${row}`);
    assert.ok(src.quote.includes(`${s.w.median} × ${s.d.median} × ${s.h.median} cm (${it(s.count)}`), `${s.id} in source quote`);
  }
  for (const b of volumeByHeight(fridges)) {
    const row = `| ${b.label} | ${it(b.count)} | ${Math.round(b.share * 100)}% | ${b.l} litri |`;
    assert.ok(fridgePage.includes(row), `height row missing: ${row}`);
  }
  for (const b of builtInHeights(fridges)) {
    const row = `| ${b.h} cm | ${it(b.count)} | ${b.l} litri |`;
    assert.ok(fridgePage.includes(row), `built-in row missing: ${row}`);
  }
  const std = fridges.filter((m) => m.cat === 'standard');
  assert.ok(fridgePage.includes(`solo il ${Math.round(share(std, (m) => m.d <= 60) * 100)}% dei frigoriferi da 60 cm è profondo al massimo 60 cm, e il ${Math.round(share(std, (m) => m.d <= 65) * 100)}% al massimo 65 cm`));
});

const dishStudy = loadStudy('lavastoviglie');
const dishes = /** @type {any[]} */ (studyModels(dishStudy));
const dishItem = JSON.parse(readFileSync(new URL('data/items/dishwasher.json', root), 'utf8'));
const dishPage = readFileSync(new URL('content/pages/misure-lavastoviglie.md', root), 'utf8');
/** Italian decimal comma, thousands dot. @param {number} n */
const itd = (n) => { const [i, d] = String(n).split('.'); return it(Number(i)) + (d ? `,${d}` : ''); };

test('dishwashers: category and record filter', () => {
  assert.equal(dishwasherCategory({ w: 59.8, h: 81.5, builtIn: true }), 'incasso-60');
  assert.equal(dishwasherCategory({ w: 44.8, h: 82, builtIn: true }), 'incasso-45');
  assert.equal(dishwasherCategory({ w: 60, h: 85, builtIn: false }), 'libera-60');
  assert.equal(dishwasherCategory({ w: 45, h: 85, builtIn: false }), 'libera-45');
  assert.equal(dishwasherCategory({ w: 55, h: 44.8, builtIn: false }), 'compatta');
  const base = { supplierOrTrademark: 'B', modelIdentifier: 'X1', eprelRegistrationNumber: '1', ratedCapacity: 14, dimensionWidth: 60, dimensionDepth: 55, dimensionHeight: 82, energyCons100: 70, type: 'BUILT_IN', status: 'PUBLISHED', onMarketStartDate: [2022, 1, 1], placementCountries: [{ country: 'IT' }] };
  const r = dishwasherModels([
    base,
    { ...base, modelIdentifier: 'X1-white', eprelRegistrationNumber: '2' },
    { ...base, eprelRegistrationNumber: '3', dimensionHeight: 820 },
    { ...base, eprelRegistrationNumber: '4', dimensionHeight: 820, energyCons100: 75 },
    { ...base, eprelRegistrationNumber: '6', type: 'FREE_STANDING' },
    { ...base, eprelRegistrationNumber: '5', ratedCapacity: 40 },
  ], '2026-12-20');
  assert.equal(r.registrations, 6);
  assert.equal(r.dropped, 1, '40 place settings is not plausible');
  assert.equal(r.models.length, 2, 'variants, mm typed as cm and other energy use count once; another type does not');
  // The page, the hub and the data file must describe this rule (D-2).
  assert.ok(dishPage.includes('stessa marca, coperti, misure e tipo') && !dishPage.includes('misure e consumi'));
  assert.ok(readFileSync(new URL('content/pages/studi.md', root), 'utf8').includes('per le lavastoviglie no'));
  assert.ok(dishStudy.method.includes('same brand, place settings, size and type count once'));
});

test('dishwashers: study rows, tool table and categories', () => {
  assert.deepEqual(dishStudy.columns, ['brand', 'model', 'eprel', 'c', 'w', 'd', 'h', 'cat']);
  for (const m of dishes) assert.ok(DISHWASHER_CATEGORIES.some((c) => c.id === m.cat), m.eprel);
  assert.deepEqual(dishItem.models.rows, toolRows(dishes, 0, 0.5));
  assert.deepEqual(dishItem.categories.map((/** @type {{id:string,group:string}} */ c) => [c.id, c.group]), DISHWASHER_CATEGORIES.map((c) => [c.id, c.group]));
});

test('dishwashers: the page and the source show the computed numbers', () => {
  const n = it(dishes.length);
  assert.ok(dishPage.includes(`seo_title: Misure lavastoviglie: i dati di ${n} modelli`));
  assert.ok(dishPage.includes(`**${n} lavastoviglie**`));
  assert.ok(dishPage.includes(`${it(dishStudy.registrations)} schede`) && dishPage.includes(`${dishStudy.dropped} schede`));
  const src = sources['studio-lavastoviglie-eprel'];
  assert.ok(src.title.includes(`${n} lavastoviglie`));
  for (const s of dishwasherStats(dishes)) {
    const r = (/** @type {{median:number,low:number,high:number}} */ v, u = ' cm') => `${itd(v.median)}${u} (${itd(v.low)}–${itd(v.high)})`;
    const row = `| ${s.label} | ${r(s.w)} | ${r(s.d)} | ${r(s.h)} | ${r(s.c, '')} | ${it(s.count)} |`;
    assert.ok(dishPage.includes(row), `page row missing: ${row}`);
    assert.ok(src.quote.includes(`${itd(s.w.median)} × ${itd(s.d.median)} × ${itd(s.h.median)} cm (${it(s.count)}`), `${s.id} in source quote`);
  }
  const heights = dishwasherHeights(dishes);
  for (const b of heights) {
    const row = `| ${itd(b.h)} cm | ${it(b.count)} | ${Math.round(b.share * 100)}% |`;
    assert.ok(dishPage.includes(row), `height row missing: ${row}`);
  }
  const in60 = dishes.filter((m) => m.cat === 'incasso-60');
  const l60 = dishes.filter((m) => m.cat === 'libera-60');
  assert.ok(dishPage.includes(`L'${Math.round(share(in60, (m) => m.h <= 82) * 100)}% delle lavastoviglie da incasso da 60 cm è alto al massimo 82 cm`));
  assert.ok(dishPage.includes(`Di solito 82 cm (${Math.round(share(in60, (m) => m.h === 82) * 100)}% dei modelli da 60 cm)`));
  assert.ok(dishPage.includes(`**85 cm** (il ${Math.round(share(l60, (m) => m.h === 85) * 100)}% dei modelli da 60 cm)`));
});
