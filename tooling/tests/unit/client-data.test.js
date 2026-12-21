// The data the home page fetches for the fridge (assets/data/) matches data/items (I-03).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { LAZY_TYPES, clientData, itemUrl, assetUrl } from '../../scripts/client-data.js';
import { unpackRows } from '../../../assets/js/calc.js';

for (const type of LAZY_TYPES) {
  test(`assets/data/${type}.json is up to date (run npm run client-data)`, () => {
    const item = JSON.parse(readFileSync(itemUrl(type), 'utf8'));
    const asset = JSON.parse(readFileSync(assetUrl(type), 'utf8'));
    assert.deepEqual(asset, clientData(item));
    assert.deepEqual(unpackRows(asset.models), item.models.rows);
  });
}

test('inc/tool.php fetches the same types lazily', () => {
  const php = readFileSync(new URL('../../../inc/tool.php', import.meta.url), 'utf8');
  const list = php.match(/function qm_tool_lazy_types\(\) \{\s*return array\(([^)]*)\)/);
  assert.ok(list, 'qm_tool_lazy_types() not found');
  assert.deepEqual([...list[1].matchAll(/'([a-z]+)'/g)].map((m) => m[1]), LAZY_TYPES);
});
