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

test('all theme JS together is under 30 KB gzipped', () => {
  const total = readdirSync(dir)
    .filter((f) => f.endsWith('.js'))
    .reduce((sum, f) => sum + gz(f), 0);
  assert.ok(total < 30 * 1024, `${total} bytes gzipped`);
});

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
