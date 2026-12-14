// Performance budget: front-end JS < 30 KB gzipped (CLAUDE.md).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { gzipSync } from 'node:zlib';

test('all theme JS together is under 30 KB gzipped', () => {
  const dir = new URL('../../../assets/js/', import.meta.url);
  const total = readdirSync(dir)
    .filter((f) => f.endsWith('.js'))
    .reduce((sum, f) => sum + gzipSync(readFileSync(new URL(f, dir))).length, 0);
  assert.ok(total < 30 * 1024, `${total} bytes gzipped`);
});
