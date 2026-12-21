// Performance budget: front-end JS < 30 KB gzipped (CLAUDE.md).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { unpackRows } from '../../../assets/js/calc.js';

const dir = new URL('../../../assets/js/', import.meta.url);
const items = new URL('../../../data/items/', import.meta.url);
/** @param {string} f */
const gz = (f) => gzipSync(readFileSync(new URL(f, dir))).length;

// Each page loads its own set: tool pages calc + tool, the planner page calc + plan + planner; ads.js everywhere.
const PAGES = { 'tool page': ['ads.js', 'calc.js', 'tool.js'], 'planner page': ['ads.js', 'calc.js', 'plan.js', 'planner.js'] };

test('every theme JS file belongs to a page set', () => {
  const used = new Set(Object.values(PAGES).flat());
  for (const f of readdirSync(dir).filter((x) => x.endsWith('.js'))) assert.ok(used.has(f), `${f} is in no page budget`);
});

for (const [name, files] of Object.entries(PAGES)) {
  test(`${name} JS is under 30 KB gzipped`, () => {
    const total = files.reduce((sum, f) => sum + gz(f), 0);
    assert.ok(total < 30 * 1024, `${name}: ${total} bytes gzipped`);
  });
}

/**
 * Item data as inc/tool.php qm_tool_client_data() inlines it: model rows as columns.
 * @param {any} data
 */
function clientData(data) {
  if (!data.models?.rows) return data;
  const cols = data.models.rows[0].map((/** @type {unknown} */ _, /** @type {number} */ i) => data.models.rows.map((/** @type {unknown[]} */ r) => r[i]));
  const { rows, ...rest } = data.models;
  return { ...data, models: { ...rest, cols } };
}

// P-05: tool.js + calc.js + the inline item data of the heaviest tool page (the fridge) under 30 KB.
for (const file of readdirSync(items).filter((f) => f.endsWith('.json'))) {
  test(`tool page JS + inline ${file} data under 30 KB gzipped`, () => {
    const data = clientData(JSON.parse(readFileSync(new URL(file, items), 'utf8')));
    const inline = gzipSync(Buffer.from(JSON.stringify({ [data.type]: data }))).length;
    const total = gz('tool.js') + gz('calc.js') + inline;
    assert.ok(total < 30 * 1024, `${file}: ${total} bytes gzipped`);
  });
}

test('the column form unpacks to the same rows', () => {
  const data = JSON.parse(readFileSync(new URL('fridge.json', items), 'utf8'));
  assert.deepEqual(unpackRows(clientData(data).models), data.models.rows);
});
