// Every number in data/items/*.json must point to a source in content/sources.json.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const root = new URL('../../../', import.meta.url);
const sources = JSON.parse(readFileSync(new URL('content/sources.json', root), 'utf8')).sources;
const files = readdirSync(new URL('data/items/', root)).filter((f) => f.endsWith('.json'));

/**
 * Collect every "source" value in a JSON tree.
 * @param {unknown} node
 * @param {string[]} out
 */
function collect(node, out = []) {
  if (Array.isArray(node)) node.forEach((n) => collect(n, out));
  else if (node && typeof node === 'object') {
    for (const [k, v] of Object.entries(node)) {
      if (k === 'source' && typeof v === 'string') out.push(...v.split(/\s+/));
      else collect(v, out);
    }
  }
  return out;
}

test('the ten tool items and the six planner-only items exist', () => {
  assert.deepEqual(files.sort(), ['bed.json', 'chair.json', 'chest.json', 'desk.json', 'dishwasher.json', 'door.json', 'fridge.json', 'mattress.json', 'nightstand.json', 'radiator.json', 'shower.json', 'sofa.json', 'table.json', 'wardrobe.json', 'washer.json', 'window.json']);
});

for (const file of files) {
  test(`${file}: every size and rule has a known source`, () => {
    const data = JSON.parse(readFileSync(new URL(`data/items/${file}`, root), 'utf8'));
    assert.equal(`${data.type}.json`, file);
    const ids = collect(data);
    assert.ok(ids.length > 0);
    for (const id of ids) assert.ok(sources[id], `${file}: unknown source "${id}"`);
    for (const size of data.sizes ?? []) assert.ok(size.source, `${file}: size ${size.id} has no source`);
  });
}

test('sources are complete', () => {
  for (const [id, s] of Object.entries(sources)) {
    assert.ok(['ok', 'default', 'TODO-VERIFY'].includes(s.status), `${id}: status`);
    assert.match(s.checked, /^\d{4}-\d{2}-\d{2}$/, `${id}: checked date`);
    assert.ok(s.title && s.quote, `${id}: title and quote`);
    if (s.status === 'ok') assert.match(s.url, /^https:\/\//, `${id}: url`);
    if (s.status === 'default') assert.ok(s.decision, `${id}: decision`);
  }
});
