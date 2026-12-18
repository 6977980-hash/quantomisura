// SEO limits for every content page (real content and e2e fixtures), SPEC §6:
// <title> "<title or seo_title> | QuantoMisura" ≤ 60 characters, meta description ≤ 155.
// inc/seo.php shortens at runtime as a safety net; this test keeps the source right.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';

const root = new URL('../../../', import.meta.url);
const site = JSON.parse(readFileSync(new URL('content/site.json', root), 'utf8'));
const BRAND = site.name;
const DIRS = ['content/pages/', 'tooling/tests/fixtures/content/pages/'];

/**
 * Same front matter rules as qm_parse_front_matter() in inc/content-sync.php.
 * @param {string} raw
 * @returns {Record<string,string>|null}
 */
function frontMatter(raw) {
  const m = raw.replace(/\r\n?/g, '\n').replace(/^﻿/, '').match(/^---\n([\s\S]*?)\n---\n?/);
  if (!m) return null;
  /** @type {Record<string,string>} */
  const meta = {};
  for (const line of m[1].split('\n')) {
    if (!line.trim() || line.trim().startsWith('#')) continue;
    const pos = line.indexOf(':');
    if (pos < 0) continue;
    let value = line.slice(pos + 1).trim();
    if (value.length >= 2 && /^(["']).*\1$/.test(value)) value = value.slice(1, -1);
    meta[line.slice(0, pos).trim().toLowerCase()] = value;
  }
  return meta;
}

const pages = DIRS.flatMap((dir) =>
  existsSync(new URL(dir, root))
    ? readdirSync(new URL(dir, root)).filter((f) => f.endsWith('.md')).map((f) => ({ file: dir + f, raw: readFileSync(new URL(dir + f, root), 'utf8') }))
    : [],
);

test('there are content pages to check', () => {
  assert.ok(pages.length > 0);
});

for (const { file, raw } of pages) {
  test(`${file}: title and description fit the SEO limits`, () => {
    const meta = frontMatter(raw);
    assert.ok(meta, 'front matter missing');
    const isHome = /^(true|yes|1|si|sì)$/i.test(meta.front_page ?? '');
    const base = meta.seo_title || meta.title;
    assert.ok(base, 'title missing');
    const full = isHome ? `${BRAND} | ${meta.seo_title || 'tagline'}` : `${base} | ${BRAND}`;
    if (!isHome || meta.seo_title) {
      assert.ok([...full].length <= 60, `<title> "${full}" is ${[...full].length} characters (max 60): shorten it or add seo_title`);
    }
    if (meta.status !== 'draft') {
      assert.ok(meta.description, 'description missing');
    }
    if (meta.description) {
      assert.ok([...meta.description].length <= 155, `description is ${[...meta.description].length} characters (max 155)`);
    }
    if (meta.image) {
      assert.match(meta.image, /^assets\/img\/[a-z0-9/_-]+\.(webp|png|jpe?g)$/, 'image must be a file under assets/img/');
      assert.ok(existsSync(new URL(meta.image, root)), `image ${meta.image} does not exist`);
    }
  });
}

test('content/site.json: no invented author (name empty or a real person with a page)', () => {
  assert.equal(typeof site.author.name, 'string');
  for (const url of [...(site.same_as ?? []), ...(site.author.same_as ?? [])]) assert.match(url, /^https:\/\//);
  assert.ok(existsSync(new URL(site.logo, root)), 'logo file missing');
});

test('content/site.json: verification tokens are plain ids (or empty)', () => {
  for (const key of ['google', 'google_file', 'bing']) {
    const value = site.verification?.[key] ?? '';
    assert.match(value, /^[A-Za-z0-9_-]*$/, `verification.${key}: paste only the content="…" value`);
  }
});
