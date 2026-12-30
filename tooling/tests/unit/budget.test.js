// Performance budget: front-end JS < 30 KB gzipped (CLAUDE.md).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { unpackRows } from '../../../assets/js/calc.js';
import { clientData, LAZY_TYPES } from '../../scripts/client-data.js';

const dir = new URL('../../../assets/js/', import.meta.url);
const items = new URL('../../../data/items/', import.meta.url);
/** @param {string} f */
const gz = (f) => gzipSync(readFileSync(new URL(f, dir))).length;

// Each page loads its own set: tool pages calc + tool, the planner page calc + plan + planner; ads.js everywhere.
// planner-png.js and planner-layouts.js are imported only when the user asks for the image or the layouts, planner-route.js when the plan is changed or opened from a link, planner-panel.js when a piece is selected, appliances.js only when an appliance is chosen.
const ON_CLICK = ['planner-png.js', 'planner-layouts.js', 'planner-route.js', 'planner-panel.js', 'appliances.js'];
const APPLIANCES = ['washer', 'fridge', 'dishwasher'];
const PAGES = { 'tool page': ['ads.js', 'calc.js', 'tool.js'], 'planner page': ['ads.js', 'calc.js', 'plan.js', 'planner.js'] };

test('every theme JS file belongs to a page set', () => {
  const used = new Set([...Object.values(PAGES).flat(), ...ON_CLICK]);
  for (const f of readdirSync(dir).filter((x) => x.endsWith('.js'))) assert.ok(used.has(f), `${f} is in no page budget`);
});

for (const [name, files] of Object.entries(PAGES)) {
  test(`${name} JS is under 30 KB gzipped`, () => {
    const total = files.reduce((sum, f) => sum + gz(f), 0);
    assert.ok(total < 30 * 1024, `${name}: ${total} bytes gzipped`);
  });
}

const read = (/** @type {string} */ f) => JSON.parse(readFileSync(new URL(f, items), 'utf8'));
/** Gzipped size of the inline JSON of some item data. @param {any[]} list */
const inline = (list) => gzipSync(Buffer.from(JSON.stringify(Object.fromEntries(list.map((d) => [d.type, d]))))).length;

// P-05: tool.js + calc.js + the item data inlined on each tool page under 30 KB. The fridge data
// (LAZY_TYPES) is not inlined: tool.js fetches it as JSON when the user starts on that panel (I-03).
for (const file of readdirSync(items).filter((f) => f.endsWith('.json'))) {
  test(`tool page JS + inline ${file} data under 30 KB gzipped`, () => {
    const data = clientData(read(file));
    const total = gz('tool.js') + gz('calc.js') + (APPLIANCES.includes(data.type) ? gz('appliances.js') : 0) + (LAZY_TYPES.includes(data.type) ? 0 : inline([data]));
    assert.ok(total < 30 * 1024, `${file}: ${total} bytes gzipped`);
  });
}

test('table height page (chair + table tools in one box) under 30 KB gzipped', () => {
  const total = gz('tool.js') + gz('calc.js') + inline(['chair.json', 'table.json'].map((f) => clientData(read(f))));
  assert.ok(total < 30 * 1024, `${total} bytes gzipped`);
});

/** Item data used only by the planner, never inlined on the home page (inc/tool.php qm_tool_types()). */
const PLANNER_ONLY = ['nightstand', 'desk', 'chest', 'sofa', 'radiator', 'window'];

test('home page: tool JS + the inline data of every non-lazy type under 30 KB gzipped', () => {
  const all = readdirSync(items).filter((f) => f.endsWith('.json')).map((f) => clientData(read(f)));
  const total = gz('tool.js') + gz('calc.js') + inline(all.filter((d) => d.type && !PLANNER_ONLY.includes(d.type) && !LAZY_TYPES.includes(d.type)));
  assert.ok(total < 30 * 1024, `${total} bytes gzipped`);
});

test('fetched item data stays small (under 12 KB gzipped)', () => {
  for (const type of LAZY_TYPES) {
    const size = gzipSync(readFileSync(new URL(`../../../assets/data/${type}.json`, import.meta.url))).length;
    assert.ok(size < 12 * 1024, `${type}: ${size} bytes gzipped`);
  }
});

test('the column form unpacks to the same rows', () => {
  const data = JSON.parse(readFileSync(new URL('fridge.json', items), 'utf8'));
  assert.deepEqual(unpackRows(clientData(data).models), data.models.rows);
});
