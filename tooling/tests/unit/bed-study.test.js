// Bed-frame study (data/studies/bed-frames.json, audit suggestion S-03): the medians are computed
// here, not by hand, and must match the tool data (data/items/bed.json), the study page and the source.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { TYPES, loadStudy, median, percentile, allowanceByType, outerBySize, modelCount } from '../../scripts/bed-study.js';

const root = new URL('../../../', import.meta.url);
const study = loadStudy();
const bed = JSON.parse(readFileSync(new URL('data/items/bed.json', root), 'utf8'));
const page = readFileSync(new URL('content/pages/ingombro-letto.md', root), 'utf8');
const sources = JSON.parse(readFileSync(new URL('content/sources.json', root), 'utf8')).sources;
/** @type {Record<string,string>} */
const LABEL = { semplice: 'Struttura semplice', contenitore: 'Con contenitore o cassetti', imbottito: 'Imbottito' };

test('median and percentile helpers', () => {
  assert.equal(median([3, 1, 2]), 2);
  assert.equal(median([4, 1, 2, 3]), 2.5);
  assert.equal(percentile([1, 2, 3, 4, 5], 0.25), 2);
  assert.equal(percentile([10, 20], 0.5), 15);
});

test('every row is a complete, plausible fact', () => {
  assert.ok(study.beds.length >= 50, 'at least 50 beds');
  const keys = new Set();
  for (const b of study.beds) {
    const id = `${b.brand} ${b.model} ${b.mattress.width}x${b.mattress.length}`;
    assert.ok(b.brand && b.model, `${id}: brand and model`);
    assert.ok(TYPES.includes(b.type), `${id}: type ${b.type}`);
    assert.match(b.url, /^https:\/\//, `${id}: url`);
    assert.match(b.checked, /^\d{4}-\d{2}-\d{2}$/, `${id}: checked`);
    assert.ok(b.outer.width >= b.mattress.width && b.outer.length >= b.mattress.length, `${id}: outer smaller than mattress`);
    assert.ok(b.outer.width - b.mattress.width <= 120 && b.outer.length - b.mattress.length <= 60, `${id}: implausible allowance`);
    const key = `${id} ${b.type} ${b.outer.width}x${b.outer.length}`;
    assert.ok(!keys.has(key), `${key}: duplicate row`);
    keys.add(key);
    assert.ok(study.retailers.some((r) => r.brand === b.brand), `${id}: retailer listed`);
  }
});

test('bed.json frame types are the study medians', () => {
  const stats = allowanceByType(study.beds);
  assert.deepEqual(bed.frame.types.map((/** @type {{id:string}} */ t) => t.id), TYPES);
  assert.ok(TYPES.includes(bed.frame.default));
  for (const s of stats) {
    const t = bed.frame.types.find((/** @type {{id:string}} */ x) => x.id === s.type);
    assert.equal(t.extraWidth, s.extraWidth, `${s.type} extraWidth`);
    assert.equal(t.extraLength, s.extraLength, `${s.type} extraLength`);
  }
  assert.equal(bed.frame.source, 'studio-ingombro-letti');
  const src = sources['studio-ingombro-letti'];
  assert.equal(src.status, 'ok');
  for (const s of stats) assert.ok(src.quote.includes(`+${s.extraWidth}`) && src.quote.includes(`+${s.extraLength}`), `${s.type} in source quote`);
  assert.ok(src.title.includes(`${study.beds.length} letti`) && src.title.includes(`${modelCount(study.beds)} modelli`));
});

test('the study page shows the computed numbers', () => {
  const n = study.beds.length;
  assert.ok(page.includes(`title: Quanto è grande un letto con la struttura? Dati di ${n} letti`));
  assert.ok(page.includes(`**${n} letti**`) && page.includes(`${n} letti di ${modelCount(study.beds)} modelli`));
  for (const s of allowanceByType(study.beds)) {
    const row = `| ${LABEL[s.type]} | ${s.count} | +${s.extraWidth} cm | +${s.extraLength} cm | da +${s.lowWidth} a +${s.highWidth} cm | da +${s.lowLength} a +${s.highLength} cm |`;
    assert.ok(page.includes(row), `missing row: ${row}`);
  }
  const sizes = outerBySize(study.beds);
  const table = page.split('| Materasso | Tipo di letto | Letti | Ingombro mediano |')[1].split('\n\n')[0];
  assert.equal(table.match(/^\| \d/gm)?.length, sizes.length, 'one row per size group');
  for (const s of sizes) {
    const row = `| ${s.width} × ${s.length} | ${LABEL[s.type]} | ${s.count} | ${s.outerWidth} × ${s.outerLength} cm |`;
    assert.ok(table.includes(row), `missing row: ${row}`);
  }
  for (const r of study.retailers) {
    const count = study.beds.filter((b) => b.brand === r.brand).length;
    assert.ok(page.includes(`${r.name} (${count}`), `${r.name}: count ${count}`);
  }
});

test('bed.json bySize rows are the study medians per size and type (K-01/K-02 tool hints)', () => {
  const rows = outerBySize(study.beds).map((r) => [r.width, r.length, r.type, r.count, r.outerWidth, r.outerLength]);
  assert.deepEqual(bed.frame.bySize.rows, rows);
  assert.equal(bed.frame.bySize.source, 'studio-ingombro-letti');
  const find = (/** @type {string} */ type) => rows.find((r) => r[0] === 160 && r[1] === 190 && r[2] === type);
  assert.deepEqual(find('contenitore')?.slice(4), [176, 209], 'wardrobe tool hint: 160 × 190 with storage');
  assert.deepEqual(find('imbottito')?.slice(4), [194, 210], 'padded 160 × 190 note');
});
