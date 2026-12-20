// Washing machine study (data/studies/lavatrici.json, EPREL): the numbers on the page, the tool
// table in data/items/washer.json and the source quote are all computed from the study file.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  CATEGORIES, washerCategory, toCm, washerModels, median, percentile, loadStudy, studyModels,
  categoryStats, depthByCapacity, share, toolRows,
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
  const slim = models.filter((m) => m.cat === 'slim');
  assert.ok(page.includes(`fino a 40 cm, sono solo il ${Math.round(share(slim, (m) => m.d <= 40) * 100)}%`));
});
