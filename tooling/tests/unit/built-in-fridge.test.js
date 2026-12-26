// Built-in fridge niche: colour, headline and model counts must agree, and a larger niche must never get a
// worse colour. Checked on every whole-cm niche with the real EPREL table.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fitAppliances, builtInFridgeHead, builtInFridgeNotes, BUILT_IN_USUAL_WIDTH, CAP_MIN_MODELS } from '../../../assets/js/appliances.js';
import { loadStudy, studyModels } from '../../scripts/eprel-study.js';

const fridge = JSON.parse(readFileSync(new URL('../../../data/items/fridge.json', import.meta.url), 'utf8'));
const exact = { ...fridge, models: { rows: /** @type {any[]} */ (studyModels(loadStudy('frigoriferi'))).map((m) => [m.w, m.d, m.h, m.v, m.cat, 1]) } };
const rank = { bad: 0, warn: 1, ok: 2 };
/** @param {number} n */
const num = (n) => String(n);
/** @param {number} n */
const cm = (n) => `${n} cm`;
/** @param {number} width @param {number} depth @param {number} height @param {any} [cfg] */
const niche = (width, depth, height, cfg = fridge) => fitAppliances({ width, depth, height, group: 'incasso' }, cfg);

/** A made-up table with this many models with and without the recommended space. @param {number} comfy @param {number} tight */
const made = (comfy, tight) => niche(56, 56, 123, { ...fridge, models: { rows: [[54, 55, 122, 200, 'incasso', comfy], [56, 55, 122, 200, 'incasso', tight], [54, 55, 177, 250, 'incasso', 3000]] } });

/** What the headline may say for these counts. @param {import('../../../assets/js/appliances.js').ApplianceResult} r @param {string} at */
function consistent(r, at) {
  const { comfy, tight } = r.categories[0];
  const level = comfy >= CAP_MIN_MODELS ? 'ok' : comfy + tight > 0 ? 'warn' : 'bad';
  assert.equal(r.level, level, at);
  if (level === 'bad') return assert.equal(r.best, null, at);
  const head = builtInFridgeHead(r, num, cm);
  assert.equal(head.includes('senza lo spazio consigliato'), comfy === 0, `${at}: ${head}`);
  assert.equal(head.startsWith('Ci sta un frigorifero'), level === 'ok', `${at}: ${head}`);
  assert.equal(head.includes('La scelta è limitata'), level === 'ok' && comfy < 0.2 * (comfy + tight), `${at}: ${head}`);
  if (r.limited) assert.ok(head.includes(`${comfy} modelli`) && head.includes(`Altri ${tight} entrano`), `${at}: ${head}`);
}

test('built-in fridge: mandatory niches (width × depth × height), tool table and exact sizes', () => {
  /** @type {[number, number, number, boolean][]} */
  const cases = [
    ...[121, 122, 122.5, 123, 124, 178].map((h) => /** @type {[number, number, number, boolean]} */ ([56, 56, h, false])),
    ...[55.5, 65].flatMap((d) => [55, 55.5, 56, 56.5].map((w) => /** @type {[number, number, number, boolean]} */ ([w, d, 122.5, w < 56]))),
    [55, 56, 178, true],
  ];
  for (const [w, d, h, limited] of cases) {
    for (const cfg of [fridge, exact]) {
      const r = niche(w, d, h, cfg);
      assert.deepEqual([r.level, r.limited], ['ok', limited], `${w} × ${d} × ${h}`);
      consistent(r, `${w} × ${d} × ${h}`);
    }
  }
});

test('built-in fridge: zero, few, limited and exactly 20%', () => {
  const got = (/** @type {number} */ c, /** @type {number} */ t) => { const r = made(c, t); consistent(r, `${c}+${t}`); return [r.level, r.few, r.limited]; };
  assert.deepEqual(got(0, 0), ['bad', false, false], 'nothing goes in');
  assert.deepEqual(got(0, 500), ['warn', false, false], 'goes in, never with the space');
  assert.deepEqual(got(0, 1), ['warn', true, false]);
  assert.deepEqual(got(1, 0), ['warn', true, false]);
  assert.deepEqual(got(9, 500), ['warn', true, false]);
  assert.deepEqual(got(10, 0), ['ok', false, false]);
  assert.deepEqual(got(20, 80), ['ok', false, false], 'exactly 20%: not limited');
  assert.deepEqual(got(19, 81), ['ok', false, true]);
  assert.equal(builtInFridgeHead(made(9, 1), num, cm), 'Con lo spazio consigliato ci stanno solo pochi modelli (9): controlla bene la scheda prima di comprare. Un altro entra solo senza margine.');
  assert.equal(builtInFridgeHead(made(0, 1), num, cm), 'Ci entra un solo modello, ma senza lo spazio consigliato intorno.');
});

test('built-in fridge: a larger niche never gets a worse colour (every whole cm, each side on its own)', () => {
  const rows = fridge.models.rows.filter((/** @type {any[]} */ r) => r[4] === 'incasso');
  const side = fridge.margins.incasso.side;
  // From below the smallest model to above the largest: outside this range nothing changes.
  const [lo, hi] = [Math.min, Math.max].map((f) => [0, 1, 2].map((i) => f(...rows.map((/** @type {number[]} */ r) => r[i]))));
  const heights = hi[2] - lo[2] + 3;
  /** @type {Map<string, number[]>} */
  const seen = new Map();
  let checked = 0;
  for (let w = lo[0] - 1; w <= hi[0] + 2 * side + 1; w++) {
    for (let d = lo[1] - 1; d <= hi[1] + 1; d++) {
      // Models that go in by width and depth; the real function then runs on the height steps where a count changes.
      const near = rows.filter((/** @type {number[]} */ r) => r[0] <= w && r[1] <= d);
      const cfg = { ...fridge, models: { rows: near } };
      const steps = new Set(near.map((/** @type {number[]} */ r) => r[2]));
      /** @type {number[]} */
      const line = [];
      let level = 0;
      for (let i = 0; i < heights; i++) {
        const h = lo[2] - 1 + i;
        if (steps.has(h)) {
          const r = niche(w, d, h, cfg);
          consistent(r, `${w} × ${d} × ${h}`);
          assert.ok(rank[r.level] >= level, `height ${h - 1} → ${h} at ${w} × ${d}`);
          level = rank[r.level];
        }
        line.push(level);
        checked++;
      }
      for (const [key, what] of [[`${w - 1}|${d}`, 'width'], [`${w}|${d - 1}`, 'depth']]) {
        const before = seen.get(key);
        if (before) for (let i = 0; i < heights; i++) assert.ok(line[i] >= before[i], `${what}: ${key} → ${w}|${d} at height ${lo[2] - 1 + i}`);
      }
      seen.set(`${w}|${d}`, line);
    }
  }
  assert.ok(checked > 700000, `${checked} niches`);
});

test('built-in fridge notes: 2 cm is our caution, not a rule; air; a very wide niche (F-1, F-3)', () => {
  const side = fridge.margins.incasso.side;
  const usual = builtInFridgeNotes(56, side, cm);
  assert.equal(usual.length, 2);
  assert.ok(usual[0].includes('Per prudenza calcoliamo 2 cm') && !/\bdeve\b/.test(usual.join(' ')));
  assert.ok(usual[1].includes('200 cm²'));
  for (const w of [90, 120]) assert.ok(builtInFridgeNotes(w, side, cm)[2].includes(`larga ${w} cm`));
  assert.equal(builtInFridgeNotes(60, side, cm).length, 2);
  const widths = /** @type {any[]} */ (studyModels(loadStudy('frigoriferi'))).filter((m) => m.cat === 'incasso').map((m) => m.w);
  assert.ok(widths.filter((w) => w <= BUILT_IN_USUAL_WIDTH).length / widths.length >= 0.9, '9 out of 10');
});
