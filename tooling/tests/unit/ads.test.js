// assets/js/ads.js: consent rules for GA4 and settings validation (pure functions).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { analyticsAllowed, readSettings, TCF_GOOGLE_VENDOR } from '../../../assets/js/ads.js';

/**
 * @param {Partial<{gdpr: boolean, status: string, p1: boolean, google: boolean}>} o
 */
const tc = ({ gdpr = true, status = 'useractioncomplete', p1 = true, google = true } = {}) => ({
  gdprApplies: gdpr,
  eventStatus: status,
  purpose: { consents: { 1: p1, 7: true } },
  vendor: { consents: { [TCF_GOOGLE_VENDOR]: google } },
});

test('GA4: consent to purpose 1 and Google is required', () => {
  assert.equal(analyticsAllowed(tc()), true);
  assert.equal(analyticsAllowed(tc({ status: 'tcloaded' })), true);
  assert.equal(analyticsAllowed(tc({ p1: false })), false);
  assert.equal(analyticsAllowed(tc({ google: false })), false);
  assert.equal(analyticsAllowed(tc({ p1: false, google: false })), false);
});

test('GA4: no decision while the banner is open or the data is missing', () => {
  assert.equal(analyticsAllowed(tc({ status: 'cmpuishown' })), null);
  assert.equal(analyticsAllowed(tc({ status: '' })), null);
  assert.equal(analyticsAllowed(null), null);
  assert.equal(analyticsAllowed(undefined), null);
  assert.equal(analyticsAllowed({ gdprApplies: true }), null);
  assert.equal(analyticsAllowed({ gdprApplies: true, eventStatus: 'useractioncomplete' }), false);
});

test('GA4: allowed when GDPR does not apply to the visitor', () => {
  assert.equal(analyticsAllowed(tc({ gdpr: false, status: 'cmpuishown', p1: false, google: false })), true);
});

test('settings: only valid publisher and GA4 ids are used', () => {
  assert.deepEqual(readSettings({ client: 'ca-pub-1234567890123456', ga4: 'G-ABC123DEF4' }), {
    client: 'ca-pub-1234567890123456',
    ga4: 'G-ABC123DEF4',
  });
  assert.deepEqual(readSettings({ client: 'ca-pub-1234567890123456', ga4: 'UA-1-1' }), {
    client: 'ca-pub-1234567890123456',
    ga4: '',
  });
  assert.deepEqual(readSettings({ client: 'ca-pub-1234567890123456' }), { client: 'ca-pub-1234567890123456', ga4: '' });
  for (const bad of [null, undefined, 'x', 42, {}, { client: '' }, { client: 'pub-1234567890123456' }, { client: 'ca-pub-123' }, { client: 'ca-pub-1234567890123456"><script>' }]) {
    assert.equal(readSettings(bad), null, JSON.stringify(bad));
  }
});
