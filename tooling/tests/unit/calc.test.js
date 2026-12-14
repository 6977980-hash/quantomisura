import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseCm, formatCm } from '../../../assets/js/calc.js';

test('parseCm accepts whole numbers and both decimal separators', () => {
  assert.equal(parseCm('160'), 160);
  assert.equal(parseCm('80,5'), 80.5);
  assert.equal(parseCm('80.5'), 80.5);
  assert.equal(parseCm(' 190 cm '), 190);
  assert.equal(parseCm('0'), 0);
  assert.equal(parseCm(42), 42);
});

test('parseCm rejects empty, negative, non-numeric and absurd values', () => {
  for (const bad of ['', '   ', '-10', 'abc', '1,2,3', '12cmx', 'NaN', '1e3']) {
    assert.equal(parseCm(bad), null, `"${bad}" should be rejected`);
  }
  assert.equal(parseCm(null), null);
  assert.equal(parseCm(undefined), null);
  assert.equal(parseCm(-1), null);
  assert.equal(parseCm(Number.NaN), null);
  assert.equal(parseCm(Number.POSITIVE_INFINITY), null);
  assert.equal(parseCm('100000'), null);
  assert.equal(parseCm('500', { max: 400 }), null);
});

test('formatCm uses Italian number format', () => {
  assert.equal(formatCm(160), '160 cm');
  assert.equal(formatCm(80.5), '80,5 cm');
  assert.equal(formatCm(80.25, { decimals: 2 }), '80,25 cm');
  assert.equal(formatCm(80.26), '80,3 cm');
  assert.equal(formatCm(16000), '16.000 cm');
  assert.equal(formatCm(90, { unit: false }), '90');
});
