// Bedroom planner geometry (assets/js/plan.js) with the real "Ci sta?" rules from calc.js.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { levelFor, checkWardrobe, bedroomArea } from '../../../assets/js/calc.js';
import { footprint, frontDir, sideDirs, overlapArea, gapFrom, swingHits, doorAt, rotate, snapRect, clampInto, evaluatePlan } from '../../../assets/js/plan.js';

const items = new URL('../../../data/items/', import.meta.url);
/** @param {string} f */
const load = (f) => JSON.parse(readFileSync(new URL(f, items), 'utf8'));
const bedData = load('bed.json');
const cfg = { bed: bedData.thresholds, wardrobe: load('wardrobe.json'), desk: load('desk.json').chair, legal: bedData.legal };
const rules = { levelFor, checkWardrobe, bedroomArea };
const room = { w: 350, d: 400 };

/** @returns {import('../../../assets/js/plan.js').Furniture} */
const bed = (o = {}) => ({ id: 'b', kind: 'bed', label: 'Letto', x: 89, y: 0, w: 172, d: 199, rot: 0, mattress: 160, ...o });
/** @returns {import('../../../assets/js/plan.js').Furniture} */
const wardrobe = (o = {}) => ({ id: 'a', kind: 'wardrobe', label: 'Armadio', x: 75, y: 340, w: 200, d: 60, rot: 180, doors: 'battente', leaf: 50, ...o });
/** @returns {import('../../../assets/js/plan.js').Door} */
const door = (o = {}) => ({ id: 'p', kind: 'door', label: 'Porta', wall: 'w', pos: 229, w: 80, hinge: 'end', ...o });

test('footprint and front follow the rotation', () => {
  assert.deepEqual(footprint(bed(), room), { x: 89, y: 0, w: 172, h: 199 });
  assert.deepEqual(footprint(bed({ rot: 90 }), room), { x: 89, y: 0, w: 199, h: 172 });
  assert.deepEqual([0, 90, 180, 270].map((rot) => frontDir(bed({ rot }))), ['s', 'w', 'n', 'e']);
  assert.deepEqual(sideDirs(bed()), ['w', 'e']);
  assert.deepEqual(sideDirs(bed({ rot: 270 })), ['n', 's']);
});

test('overlap: touching is not overlapping', () => {
  assert.equal(overlapArea({ x: 0, y: 0, w: 10, h: 10 }, { x: 10, y: 0, w: 10, h: 10 }), 0);
  assert.equal(overlapArea({ x: 0, y: 0, w: 10, h: 10 }, { x: 5, y: 5, w: 10, h: 10 }), 25);
});

test('gap to the wall or to the nearest facing obstacle', () => {
  const r = { x: 89, y: 0, w: 172, h: 199 };
  assert.equal(gapFrom(r, 'w', room, []).cm, 89);
  assert.equal(gapFrom(r, 'e', room, []).cm, 89);
  const g = gapFrom(r, 's', room, [{ x: 75, y: 340, w: 200, h: 60 }]);
  assert.equal(g.cm, 141);
  assert.equal(g.wall, false);
  assert.deepEqual(g.zone, { x: 89, y: 199, w: 172, h: 141 });
  // An obstacle that does not face this side does not count.
  assert.equal(gapFrom(r, 's', room, [{ x: 0, y: 300, w: 80, h: 40 }]).cm, 201);
});

test('door swing: quarter circle, not the whole square', () => {
  const d = door();
  assert.equal(swingHits(d, room, { x: 0, y: 229, w: 10, h: 10 }), true);
  // Corner of the swing square far from the hinge (0, 309): outside the arc.
  assert.equal(swingHits(d, room, { x: 70, y: 229, w: 10, h: 10 }), false);
  assert.equal(swingHits(d, room, { x: 81, y: 229, w: 10, h: 10 }), false);
});

test('door dragged to the nearest wall, kept inside it', () => {
  assert.deepEqual(doorAt({ x: 5, y: 100 }, 80, room), { wall: 'w', pos: 60 });
  assert.deepEqual(doorAt({ x: 340, y: 390 }, 80, room), { wall: 's', pos: 270 });
});

test('rotate turns around the centre and stays in the room', () => {
  const r = rotate(bed({ x: 0, y: 0 }), room);
  assert.equal(r.rot, 90);
  const fp = footprint(r, room);
  assert.ok(fp.x >= 0 && fp.y >= 0 && fp.x + fp.w <= room.w && fp.y + fp.h <= room.d);
});

test('snap to walls and edges within the tolerance, else whole cm', () => {
  assert.deepEqual(snapRect({ x: 3.4, y: 50.6, w: 45, h: 40 }, room, [], 5), { x: 0, y: 51 });
  assert.deepEqual(snapRect({ x: 263, y: 2, w: 45, h: 40 }, room, [{ x: 89, y: 0, w: 172, h: 199 }], 5), { x: 261, y: 0 });
  assert.deepEqual(clampInto({ x: 330, y: -5, w: 45, h: 40 }, room), { x: 305, y: 0 });
});

test('example bedroom: all passages comfortable, 14 m²', () => {
  const stands = [
    { id: 'c1', kind: 'nightstand', label: 'Comodino', x: 44, y: 0, w: 45, d: 40, rot: 0 },
    { id: 'c2', kind: 'nightstand', label: 'Comodino', x: 261, y: 0, w: 45, d: 40, rot: 0 },
  ];
  const res = evaluatePlan(room, [bed(), .../** @type {any[]} */ (stands), wardrobe(), door()], cfg, rules);
  assert.equal(res.level, 'ok');
  const sides = res.checks.filter((c) => c.kind === 'side').map((c) => c.cm);
  assert.deepEqual(sides, [89, 89]); // nightstands beside the head do not narrow the passage
  assert.equal(res.checks.find((c) => c.kind === 'foot')?.cm, 141);
  assert.equal(res.checks.find((c) => c.kind === 'front')?.level, 'ok');
  assert.equal(res.area.area, 14);
  assert.equal(res.area.belowTwo, false);
});

test('same colours as the tool: bed sides 60/50, wardrobe hinged doors need more than one leaf', () => {
  // Bed side against the wall, other side 55 cm: warn (50–59).
  const narrow = { w: 172 + 55, d: 400 };
  let res = evaluatePlan(narrow, [bed({ x: 0 })], cfg, rules);
  assert.deepEqual(res.checks.filter((c) => c.kind === 'wall' || c.kind === 'side').map((c) => [c.kind, c.level]), [['wall', null], ['side', 'warn']]);
  assert.equal(res.level, 'warn');
  // Wardrobe 50 cm from the bed with 50 cm hinged leaves: the open door touches the bed (PR 24 rule).
  res = evaluatePlan({ w: 350, d: 199 + 50 + 60 }, [bed(), wardrobe({ y: 249 })], cfg, rules);
  const front = res.checks.find((c) => c.kind === 'front');
  assert.equal(front?.cm, 50);
  assert.equal(front?.doorTouches, true);
  assert.equal(front?.level, checkWardrobe({ roomDepth: 309, bedLength: 199, wardrobeDepth: 60, doors: 'battente', doorWidth: 50 }, cfg.wardrobe).level);
  // Sliding doors: 70 cm is comfortable.
  res = evaluatePlan({ w: 350, d: 199 + 70 + 60 }, [bed(), wardrobe({ y: 269, doors: 'scorrevole' })], cfg, rules);
  assert.equal(res.checks.find((c) => c.kind === 'front')?.level, 'ok');
});

test('problems: overlap, outside the room, door hitting a piece, no free bed side, desk chair space', () => {
  let res = evaluatePlan(room, [bed(), wardrobe({ y: 150 })], cfg, rules);
  assert.ok(res.checks.some((c) => c.kind === 'overlap' && c.level === 'bad'));
  res = evaluatePlan(room, [bed({ x: 300 })], cfg, rules);
  assert.ok(res.checks.some((c) => c.kind === 'outside'));
  res = evaluatePlan(room, [bed({ x: 0, y: 200 }), door()], cfg, rules);
  assert.equal(res.checks.find((c) => c.kind === 'door')?.level, 'bad');
  res = evaluatePlan({ w: 172, d: 400 }, [bed({ x: 0 })], cfg, rules);
  assert.ok(res.checks.some((c) => c.kind === 'blocked'));
  const desk = { id: 's', kind: 'desk', label: 'Scrivania', x: 0, y: 0, w: 120, d: 60, rot: 0 };
  res = evaluatePlan({ w: 300, d: 145 }, [/** @type {any} */ (desk)], cfg, rules);
  assert.deepEqual([res.checks[0].cm, res.checks[0].level], [85, 'warn']);
  assert.equal(res.level, 'warn');
});

test('legal note: double bed in less than 14 m²', () => {
  const res = evaluatePlan({ w: 320, d: 400 }, [bed()], cfg, rules);
  assert.equal(res.area.belowTwo, true);
});
