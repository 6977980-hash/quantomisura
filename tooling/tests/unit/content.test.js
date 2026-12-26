// Real site content (content/pages/*.md): structure, links and sources (CLAUDE.md "Facts").
// - every page: known template, review status, slug = file name, unique slugs
// - links between pages (parent, next, related, Markdown links) point to existing pages
// - misura pages: tool item, checked date, size chart + alt text, FAQ, sources section
// - every external link in a "## Fonti" section is recorded in content/sources.json
// - SPEC §7–8: the launch pages, hubs and legal pages exist
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';

const root = new URL('../../../', import.meta.url);
const dir = new URL('content/pages/', root);
const sources = JSON.parse(readFileSync(new URL('content/sources.json', root), 'utf8')).sources;
const sourceUrls = new Set(Object.values(sources).map((/** @type {{url:string}} */ s) => s.url).filter(Boolean));
const TEMPLATES = ['templates/page-misura.php', 'templates/page-hub.php', 'templates/page-legal.php'];
const ITEMS = ['bed', 'mattress', 'shower', 'door', 'table', 'chair', 'wardrobe', 'washer', 'fridge', 'dishwasher', 'planner'];

/**
 * Same front matter rules as qm_parse_front_matter() in inc/content-sync.php.
 * @param {string} raw
 * @returns {{meta: Record<string,string>, body: string}}
 */
function parse(raw) {
  const m = raw.replace(/\r\n?/g, '\n').match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
  assert.ok(m, 'front matter missing');
  /** @type {Record<string,string>} */
  const meta = {};
  for (const line of m[1].split('\n')) {
    const pos = line.indexOf(':');
    if (!line.trim() || line.trim().startsWith('#') || pos < 0) continue;
    let value = line.slice(pos + 1).trim();
    if (value.length >= 2 && /^(["']).*\1$/.test(value)) value = value.slice(1, -1);
    meta[line.slice(0, pos).trim().toLowerCase()] = value;
  }
  return { meta, body: m[2] };
}

const pages = readdirSync(dir)
  .filter((f) => f.endsWith('.md'))
  .map((file) => ({ file, ...parse(readFileSync(new URL(file, dir), 'utf8')) }));
const bySlug = new Map(pages.map((p) => [p.meta.slug, p]));
const isHub = (/** @type {string} */ slug) => bySlug.get(slug)?.meta.template === 'templates/page-hub.php';

test('slugs are unique and match the file names', () => {
  assert.equal(bySlug.size, pages.length, 'duplicate slug');
  for (const p of pages) assert.equal(`${p.meta.slug}.md`, p.file);
});

test('SPEC §7–8: launch pages, hubs and legal pages exist', () => {
  const required = [
    'misure-letto-matrimoniale', 'misure-letto-una-piazza-e-mezza', 'misure-letto-singolo', 'misure-letto-alla-francese',
    'misure-letto-king-size', 'misure-materassi', 'misure-piatto-doccia', 'misure-porta-standard', 'altezza-tavolo',
    'camera-da-letto', 'bagno', 'porte-e-finestre', 'soggiorno',
    'privacy-policy', 'cookie-policy', 'termini-e-condizioni', 'disclaimer', 'chi-siamo', 'contatti', 'metodologia-e-fonti',
  ];
  for (const slug of required) assert.ok(bySlug.has(slug), `missing page ${slug}`);
  assert.equal(pages.filter((p) => /^(true|yes|1)$/i.test(p.meta.front_page ?? '')).length, 1, 'exactly one front page');
});

for (const p of pages) {
  const { meta, body } = p;
  test(`${p.file}: front matter and links`, () => {
    assert.ok(['pending', 'approved'].includes(meta.review), 'review must be pending or approved');
    if (meta.template) assert.ok(TEMPLATES.includes(meta.template), `unknown template ${meta.template}`);
    if (meta.parent) assert.ok(isHub(meta.parent), `parent ${meta.parent} is not a hub page`);
    if (meta.next) assert.ok(bySlug.has(meta.next) && meta.next !== meta.slug, `next ${meta.next} does not exist`);
    for (const slug of (meta.related ?? '').split(',').map((s) => s.trim()).filter(Boolean)) {
      assert.ok(bySlug.has(slug) && slug !== meta.slug, `related ${slug} does not exist`);
    }
    for (const [, href] of body.matchAll(/\]\((\/[^)\s]*)\)/g)) {
      const slug = href.replace(/^\/|\/$/g, '');
      assert.match(href, /^\/([a-z0-9-]+\/)?$/, `internal link ${href} must look like /slug/`);
      assert.ok(slug === '' || bySlug.has(slug), `internal link ${href} points to a missing page`);
    }
    assert.ok(!/\bTODO\b|TODO-VERIFY|lorem ipsum/.test(body), 'placeholder text left in the page');
    // A table header row is the line above |---|: no empty cell (A-1).
    for (const [, head] of body.matchAll(/^\|(.*)\|\n\|[-:| ]+\|$/gm)) assert.ok(head.split('|').every((c) => c.trim()), `empty table heading: ${head}`);
  });

  if (meta.template !== 'templates/page-misura.php') continue;

  test(`${p.file}: misura page has tool, chart, FAQ and sources`, () => {
    // "chair_table" = two tools in one box (inc/tool.php qm_tool_item_types()).
    for (const part of meta.item.split('_')) assert.ok(ITEMS.includes(part.split('-')[0]), `item ${meta.item}`);
    assert.match(meta.checked, /^\d{4}-\d{2}-\d{2}$/);
    assert.ok(meta.parent, 'parent hub missing');
    assert.ok(meta.next, 'next question missing');
    assert.match(meta.image ?? '', /^assets\/img\/charts\/[a-z0-9-]+\.webp$/);
    assert.ok(existsSync(new URL(meta.image, root)), `${meta.image} missing (run tooling/scripts/charts.js)`);
    assert.ok((meta.image_alt ?? '').length >= 30, 'image_alt missing or too short');

    const answer = body.trim().split('\n\n')[0];
    assert.ok(/\d/.test(answer.split('. ')[0]), 'the first sentence must give the numbers');
    const words = answer.split(/\s+/).length;
    assert.ok(words >= 30 && words <= 75, `answer paragraph has ${words} words (aim 40–60)`);
    assert.ok(body.includes('<!-- qm:tool -->') && body.includes('<!-- qm:ad -->'), 'tool and ad markers');
    assert.ok(body.indexOf('<!-- qm:tool -->') < body.indexOf('<!-- qm:ad -->'), 'tool comes before ad 2');

    const faq = body.split(/^## Domande frequenti$/m)[1]?.split(/^## /m)[0] ?? '';
    const questions = faq.match(/^### .+\?$/gm) ?? [];
    assert.ok(questions.length >= 3 && questions.length <= 6, `FAQ has ${questions.length} questions (3–6)`);

    const fonti = body.split(/^## Fonti$/m)[1] ?? '';
    const links = [...fonti.matchAll(/\]\((https:\/\/[^)\s]+)\)/g)].map((m) => m[1]);
    assert.ok(links.length > 0, '"## Fonti" section with links missing');
    for (const url of links) assert.ok(sourceUrls.has(url), `source ${url} is not recorded in content/sources.json`);
  });
}

test('the methodology page names the planner exception to "not saved" (P-1)', () => {
  const body = bySlug.get('metodologia-e-fonti')?.body ?? '';
  assert.match(body, /non vengono inviate né salvate\. Fa eccezione la \[pianta della stanza\]\(\/progettare-camera-da-letto\/\)/);
});
