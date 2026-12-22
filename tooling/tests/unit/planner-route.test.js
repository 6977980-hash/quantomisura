// Route from the door to every piece of the room planner (assets/js/planner-route.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { levelFor, checkWardrobe, bedroomArea } from '../../../assets/js/calc.js';
import * as geo from '../../../assets/js/plan.js';
import { cutOff } from '../../../assets/js/planner-route.js';

/** @param {string} f */
const load = (f) => JSON.parse(readFileSync(new URL(`../../../data/items/${f}.json`, import.meta.url), 'utf8'));
const bed = load('bed');
const cfg = { bed: bed.thresholds, wardrobe: load('wardrobe'), front: { desk: load('desk').chair, chest: load('chest').front, sofa: load('sofa').front, radiator: load('radiator').front }, table: load('table').clearance, legal: bed.legal };
const rules = { levelFor, checkWardrobe, bedroomArea };

/** Kinds that cannot be reached, for a square and for a round person. @param {string} code */
function cut(code) {
  const p = geo.decodePlan(code, 12);
  if (!p) throw new Error(code);
  const res = geo.evaluatePlan(p.room, p.items, cfg, rules);
  return [false, true].map((round) => cutOff(p.room, p.items, res, cfg.bed.side.warn, geo, round).map((i) => i.kind).join());
}
const BED = 'b,110,0,180,200,0,matrimoniale';
/** Wardrobe across the room with a gap on the left. @param {number} gap */
const split = (gap) => `400x500_${BED}_a,${gap},280,${400 - gap},60,0,s_p,s,150,80,s`;

test('E-01: a wardrobe across the room cuts the bed off below 50 cm', () => {
  for (const gap of [0, 30, 49]) assert.deepEqual(cut(split(gap)), ['bed', 'bed'], `${gap}`);
  for (const gap of [50, 51, 80]) assert.deepEqual(cut(split(gap)), ['', ''], `${gap}`);
});

test('no door: nothing to check; two doors: the one cut off is named, a piece near any door is fine', () => {
  assert.deepEqual(cut(split(0).replace(/_p,.*/, '')), ['', '']);
  assert.deepEqual(cut(`${split(0)}_p,w,200,70,s`), ['door', 'door']);
  assert.deepEqual(cut(`${split(80)}_p,w,200,70,s`), ['', '']);
});

test('the first examples of the page are reachable (the page does not check the bedroom one)', () => {
  assert.deepEqual(cut('350x400_b,87,0,176,209,0,matrimoniale_n,42,0,45,40,0_n,263,0,45,40,0_a,75,340,200,60,180,b,50_p,w,235,80,e'), ['', '']);
  assert.deepEqual(cut('350x500_d,70,0,210,95,0_t,115,300,120,80,0_r,135,490,80,10,180_f,s,115,120,s_p,w,190,80,e'), ['', '']);
});

test('a diagonal passage between two corners is not blamed', () => {
  // Corners 40 cm apart sideways and 40 cm in depth: 56 cm of passage, too little only for a square.
  const plan = (/** @type {number} */ d) => `300x400_a,0,140,130,60,0,s_k,${130 + d},${200 + d},${170 - d},45,180_p,s,20,80,s`;
  assert.deepEqual(cut(plan(40))[1], '');
  assert.notEqual(cut(plan(25))[1], '');
});
