// The /studi/ research hub (content/pages/studi.md) lists every data study in data/studies/
// with its sample size, date, download link and licence, and every study page links back to it.
// Keeps the hub in step with the JSON files when a study is added or refreshed.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const root = new URL('../../../', import.meta.url);
const hub = readFileSync(new URL('content/pages/studi.md', root), 'utf8');
const MONTHS = ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre'];

/** @param {number} n */
const it = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
/** @param {string} ymd */
const dateIt = (ymd) => {
  const [y, m, d] = ymd.split('-').map(Number);
  return `${d} ${MONTHS[m - 1]} ${y}`;
};

const studies = readdirSync(new URL('data/studies/', root))
  .filter((f) => f.endsWith('.json'))
  .map((f) => ({ file: f, data: JSON.parse(readFileSync(new URL(`data/studies/${f}`, root), 'utf8')) }));

/** Pages whose front matter names the study (dataset: <name>). */
const pages = readdirSync(new URL('content/pages/', root))
  .filter((f) => f.endsWith('.md'))
  .map((f) => ({ file: f, raw: readFileSync(new URL(`content/pages/${f}`, root), 'utf8') }));

test('the hub lists 4 studies or more', () => {
  assert.ok(studies.length >= 4);
});

for (const { file, data } of studies) {
  const name = file.replace(/\.json$/, '');
  test(`hub: ${file} has count, date, download and licence`, () => {
    const rows = data.beds ?? data.models;
    assert.ok(Array.isArray(rows) && rows.length > 0);
    assert.ok(hub.includes(it(rows.length)), `count ${it(rows.length)} missing`);
    assert.ok(hub.includes(dateIt(data.checked)), `date ${dateIt(data.checked)} missing`);
    assert.ok(hub.includes(`(${data.download})`), 'download link missing');
    assert.ok(data.license, 'study has no licence');
    const licence = String(data.license).replace(/\/$/, '');
    assert.ok(hub.includes(licence), `licence ${licence} missing`);
    if (data.registrations) assert.ok(hub.includes(it(data.registrations)), 'EPREL registrations missing');
    if (data.dropped) assert.ok(hub.includes(`| ${it(data.dropped)} |`), 'dropped count missing');
  });

  test(`study page for ${file} links to the hub and the hub links to it`, () => {
    const page = pages.find((p) => new RegExp(`^dataset:\\s*${name}\\s*$`, 'm').test(p.raw));
    assert.ok(page, `no page has dataset: ${name}`);
    assert.ok(page.raw.includes('](/studi/)'), `${page.file} does not link to /studi/`);
    assert.ok(hub.includes(`](/${page.file.replace(/\.md$/, '')}/)`), `hub does not link to ${page.file}`);
  });
}
