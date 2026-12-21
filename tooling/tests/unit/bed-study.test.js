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

// Audit S-13 (K-01…K-03): bed footprints quoted on other pages are the study's per-size medians.
test('footprints on the king, distanza and ingombro pages come from the study', () => {
  const read = (/** @type {string} */ slug) => readFileSync(new URL(`content/pages/${slug}.md`, root), 'utf8');
  const sizes = outerBySize(study.beds);
  const row = (/** @type {number} */ w, /** @type {number} */ l, /** @type {string} */ type) => {
    const r = sizes.find((s) => s.width === w && s.length === l && s.type === type);
    assert.ok(r, `study row ${w}x${l} ${type}`);
    return /** @type {NonNullable<typeof r>} */ (r);
  };
  const m190 = row(160, 190, 'contenitore');
  const k200 = row(180, 200, 'contenitore');
  const i190 = row(160, 190, 'imbottito');

  const king = read('misure-letto-king-size');
  assert.ok(king.includes(`| Ingombro con contenitore (mediana del nostro studio) | ${m190.outerWidth} × ${m190.outerLength} cm | ${k200.outerWidth} × ${k200.outerLength} cm |`), 'king: footprint row');
  assert.ok(king.includes(`| circa ${m190.outerWidth + 120} cm | circa ${k200.outerWidth + 120} cm |`), 'king: room width = footprint + 2 × 60 cm');
  assert.ok(king.includes(`(${m190.count} letti 160 × 190 e ${k200.count} letti 180 × 200)`), 'king: counts');

  const dist = read('distanza-letto-armadio');
  const ex = dist.match(/stanza profonda (\d+) cm, un matrimoniale 160 × 190 con contenitore è lungo circa (\d+) cm/);
  assert.ok(ex, 'distanza: example sentence');
  const [room, len] = [Number(ex[1]), Number(ex[2])];
  assert.equal(len, m190.outerLength, 'distanza: bed length');
  assert.ok(dist.includes(`${room} − ${len} − 60 = **${room - len - 60} cm**`), 'distanza: subtraction');
  assert.ok(dist.includes(`mancano ${70 - (room - len - 60)} cm`) && dist.includes(`ne mancano ${80 - (room - len - 60)}`), 'distanza: missing cm');
  assert.ok(dist.includes(`imbottito della stessa misura è lungo in mediana ${i190.outerLength} cm: ne restano ${room - i190.outerLength - 60}.`), 'distanza: imbottito');
  assert.ok(dist.includes(`con contenitore lungo ${m190.outerLength} cm`), 'distanza: image_alt');

  assert.ok(page.includes(`un matrimoniale 160 × 190 imbottito occupa in mediana ${i190.outerWidth} × ${i190.outerLength} cm`), 'ingombro: intro example');
  assert.ok(page.includes(`Con un materasso 160 × 190 l'ingombro mediano dei letti con contenitore del campione è ${m190.outerWidth} × ${m190.outerLength} cm`), 'ingombro: FAQ');
  const m200 = row(160, 200, 'contenitore');
  assert.ok(page.includes(`con un materasso 160 × 200 è ${m200.outerWidth} × ${m200.outerLength} cm`), 'ingombro: FAQ 160 × 200');

  const plan = read('progettare-camera-da-letto');
  assert.ok(plan.includes(`un matrimoniale 160 × 190 diventa circa **${m190.outerWidth} × ${m190.outerLength} cm**`), 'planner: example bed (K-06)');

  const mat = read('misure-letto-matrimoniale');
  assert.ok(mat.includes(`I matrimoniali 160 × 190 imbottiti del campione occupano in mediana **${i190.outerWidth} × ${i190.outerLength} cm**`), 'matrimoniale: imbottito');
});

test('bed.json bySize rows are the study medians per size and type (K-01/K-02 tool hints)', () => {
  const rows = outerBySize(study.beds).map((r) => [r.width, r.length, r.type, r.count, r.outerWidth, r.outerLength]);
  assert.deepEqual(bed.frame.bySize.rows, rows);
  assert.equal(bed.frame.bySize.source, 'studio-ingombro-letti');
  const find = (/** @type {string} */ type) => rows.find((r) => r[0] === 160 && r[1] === 190 && r[2] === type);
  assert.deepEqual(find('contenitore')?.slice(4), [176, 209], 'wardrobe tool hint: 160 × 190 with storage');
  assert.deepEqual(find('imbottito')?.slice(4), [194, 210], 'padded 160 × 190 note');
});

test('bed.json frame.real rows are every bed of the study, footprints only (I-06)', () => {
  const rows = study.beds
    .map((b) => [b.mattress.width, b.mattress.length, b.outer.width, b.outer.length])
    .sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2] || a[3] - b[3]);
  assert.equal(rows.length, 154);
  assert.deepEqual(bed.frame.real.rows, rows);
  assert.equal(bed.frame.real.source, 'studio-ingombro-letti');
});
