// @ts-check
/**
 * Write assets/data/<type>.json: the item data that the home page's universal tool fetches only
 * when the type is chosen (inc/tool.php qm_tool_lazy_types(); the .htaccess blocks /data). Same
 * form as qm_tool_client_data() inlines on the item's own page: model rows as columns.
 *
 *   npm run client-data          after any change to data/items/fridge.json
 *
 * tests/unit/client-data.test.js fails when a file is out of date.
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';

export const LAZY_TYPES = ['fridge'];

/**
 * Item data without the "source" and "note" keys, like qm_tool_without_sources() in inc/tool.php.
 * @param {any} data
 * @returns {any}
 */
const withoutSources = (data) => {
  if (Array.isArray(data)) return data.map(withoutSources);
  if (!data || typeof data !== 'object') return data;
  return Object.fromEntries(Object.entries(data).filter(([k]) => k !== 'source' && k !== 'note').map(([k, v]) => [k, withoutSources(v)]));
};

/**
 * Model rows as columns ({"cols": [[widths], [depths], …]}), like qm_tool_client_data().
 * @param {any} raw Item data from data/items/<type>.json.
 * @returns {any}
 */
export function clientData(raw) {
  const data = withoutSources(raw);
  if (!Array.isArray(data.models?.rows) || !data.models.rows.length) return data;
  const rows = data.models.rows;
  const cols = rows[0].map((/** @type {unknown} */ _, /** @type {number} */ i) => rows.map((/** @type {unknown[]} */ r) => r[i]));
  const { rows: _rows, ...rest } = data.models;
  return { ...data, models: { ...rest, cols } };
}

/** @param {string} type */
export const itemUrl = (type) => new URL(`../../data/items/${type}.json`, import.meta.url);
/** @param {string} type */
export const assetUrl = (type) => new URL(`../../assets/data/${type}.json`, import.meta.url);

if (import.meta.url === `file://${process.argv[1]}`) {
  mkdirSync(new URL('../../assets/data/', import.meta.url), { recursive: true });
  for (const type of LAZY_TYPES) {
    const data = clientData(JSON.parse(readFileSync(itemUrl(type), 'utf8')));
    writeFileSync(assetUrl(type), `${JSON.stringify(data)}\n`);
    console.log(`assets/data/${type}.json written`);
  }
}
