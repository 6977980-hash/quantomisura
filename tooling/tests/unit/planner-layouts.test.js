// Ready layouts of the room planner (assets/js/planner-layouts.js), judged with the real "Ci sta?" rules.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { levelFor, checkWardrobe, bedroomArea } from '../../../assets/js/calc.js';
import * as planGeo from '../../../assets/js/plan.js';
import { cutOff } from '../../../assets/js/planner-route.js';
import { findLayouts, entranceNote } from '../../../assets/js/planner-layouts.js';

/** @param {string} f */
const load = (f) => JSON.parse(readFileSync(new URL(`../../../data/items/${f}.json`, import.meta.url), 'utf8'));
const bed = load('bed');
const cfg = { bed: bed.thresholds, wardrobe: load('wardrobe'), front: { desk: load('desk').chair, chest: load('chest').front, sofa: load('sofa').front, radiator: load('radiator').front }, table: load('table').clearance, legal: bed.legal };
const geo = { ...planGeo, cutOff };
/** @param {any} room @param {any[]} items @param {any} res @param {number} body */
const reachable = (room, items, res, body) => !cutOff(room, items, res, body, geo).length;
const rules = { levelFor, checkWardrobe, bedroomArea };

/** @param {string} code */
function plan(code) {
  const p = geo.decodePlan(code, 12);
  if (!p) throw new Error(code);
  for (const i of p.items) if (i.kind === 'bed') i.mattress = i.w > 150 ? 160 : 90;
  return p;
}
/** @param {string} code */
function find(code) {
  const { room, items } = plan(code);
  const search = findLayouts(room, items, cfg, rules, geo);
  for (;;) {
    const s = search.next();
    if (s.done) return { room, items, ...s.value };
  }
}
const DOUBLE = 'b,0,0,176,209,0,matrimoniale';
const STANDS = 'n,0,0,45,40,0_n,0,0,45,40,0';
const WARDROBE = 'a,0,0,200,60,0,b,50';
const ROOMS = {
  'example room': `350x400_${DOUBLE}_${STANDS}_${WARDROBE}_p,w,234,80,e`,
  'all bedroom pieces': `450x500_${DOUBLE}_${STANDS}_${WARDROBE}_s,0,0,120,60,0_k,0,0,100,45,0_f,n,115,120,s_r,135,0,80,10,0_p,s,20,80,s`,
  'crowded 14 m²': `350x400_${DOUBLE}_${STANDS}_${WARDROBE}_s,0,0,120,60,0_k,0,0,100,45,0_f,n,115,120,s_r,135,0,80,10,0_p,s,20,80,s`,
  'single room': '250x360_b,0,0,102,209,0,singolo_n,0,0,45,40,0_a,0,0,150,60,0,b,50_s,0,0,120,60,0_p,s,10,80,s_f,n,65,120,s',
  'two single beds': '350x400_b,0,0,102,209,0,singolo_b,0,0,102,209,0,singolo_a,0,0,150,60,0,b,50_p,s,10,80,s',
  '9 m²': `300x300_${DOUBLE}_${STANDS}_${WARDROBE}_p,s,10,80,s`,
  'living room': '350x500_d,70,0,210,95,0_t,115,300,120,80,0_r,135,490,80,10,180_f,s,115,120,s_p,w,190,80,e',
};
const isFixed = (/** @type {any} */ i) => geo.onWall(i) || i.kind === 'radiator';

for (const [name, code] of Object.entries(ROOMS)) {
  test(`layouts for ${name}: nothing red, reachable, different, fixed pieces untouched`, () => {
    const { room, items, layouts, change } = find(code);
    assert.ok(layouts.length >= 1 && layouts.length <= 3);
    assert.equal(new Set(layouts.map((l) => l.title)).size, layouts.length);
    for (const l of layouts) {
      const res = geo.evaluatePlan(room, l.items, cfg, rules);
      assert.notEqual(res.level, 'bad', l.title);
      assert.equal(res.level, l.res.level);
      assert.ok(reachable(room, l.items, res, cfg.bed.side.warn), l.title);
      assert.deepEqual(l.items.filter(isFixed), items.filter(isFixed));
      const sizes = (/** @type {any[]} */ list) => list.map((i) => `${i.kind} ${i.w} ${i.d}`).sort();
      if (!change) assert.deepEqual(sizes(l.items), sizes(items));
      // The plan code (how the page applies a layout) keeps the same verdict.
      const again = plan(geo.encodePlan(room, l.items));
      assert.equal(geo.evaluatePlan(room, again.items, cfg, rules).level, res.level);
    }
  });
}

test('comfortable layouts only, when there are any; a double bed keeps both sides free', () => {
  const { layouts } = find(ROOMS['all bedroom pieces']);
  assert.equal(layouts.length, 3);
  for (const l of layouts) {
    assert.equal(l.res.level, 'ok');
    assert.equal(l.res.checks.filter((c) => c.item.kind === 'bed' && c.kind === 'side').length, 2);
  }
});

test('nightstands stand beside the bed head', () => {
  for (const l of find(ROOMS['example room']).layouts) {
    const b = l.items.find((i) => i.kind === 'bed');
    for (const n of l.items.filter((i) => i.kind === 'nightstand')) {
      assert.ok(b && !geo.onWall(b) && !geo.onWall(n));
      assert.equal(n.rot, b.rot);
      const r = geo.footprint(n, plan(ROOMS['example room']).room);
      assert.ok(geo.overlapArea({ x: r.x - 1, y: r.y - 1, w: r.w + 2, h: r.h + 2 }, geo.footprint(b, plan(ROOMS['example room']).room)) > 0);
    }
  }
});

test('an arrangement that already works is not proposed again', () => {
  const good = `350x400_b,87,0,176,209,0,matrimoniale_n,42,0,45,40,0_n,263,0,45,40,0_a,75,340,200,60,180,b,50_p,w,234,80,e`;
  assert.ok(find(good).layouts.every((l) => l.title !== 'Letto in alto, armadio in basso'));
});

test('too many pieces: says what changed; impossible room: nothing', () => {
  const small = find(ROOMS['9 m²']);
  assert.equal(small.change, 'senza comodini');
  assert.ok(small.layouts.every((l) => l.items.every((i) => i.kind !== 'nightstand')));
  // 176 + 70 + 60 = 306 cm: only sliding doors leave a comfortable or tight passage here.
  const slide = find(`176x${209 + 60 + 55}_b,0,0,90,209,0,singolo_a,0,0,176,60,0,b,60`);
  assert.equal(slide.change, "con ante scorrevoli per l'armadio");
  assert.deepEqual(find(`200x250_${DOUBLE}_${WARDROBE}_p,s,0,80,s`).layouts, []);
});

test('T-38: nightstands without a bed are left out for that reason, not for lack of space', () => {
  for (const code of ['400x400_n,0,0,45,40,0', `400x400_${STANDS}_p,s,10,80,s`]) {
    const r = find(code);
    assert.deepEqual([r.layouts.length, r.noBed, r.fixed], [0, true, false]);
  }
  const r = find(`400x400_n,0,0,45,40,0_${WARDROBE}`);
  assert.deepEqual([r.layouts.length, r.change, r.noBed], [3, '', true]);
  assert.ok(r.layouts.every((l) => l.items.length === 1 && l.items[0].kind === 'wardrobe'));
  // With a bed nothing changes, and a room that is really too small still says so.
  const one = find(`400x400_${DOUBLE}_n,0,0,45,40,0`);
  assert.deepEqual([one.layouts.length, one.change, !!one.noBed], [3, '', false]);
  assert.deepEqual([find(`180x210_${DOUBLE}_n,0,0,45,40,0`)].map((x) => [x.layouts.length, !!x.noBed]), [[0, false]]);
  assert.deepEqual([find('150x100_a,0,0,200,60,0,b,50_n,0,0,45,40,0')].map((x) => [x.layouts.length, !!x.noBed]), [[0, false]]);
});

test('note about the entrance: no door, or a door narrower than the passage', () => {
  const note = (/** @type {string} */ doors) => entranceNote(plan(`400x400_${DOUBLE}${doors}`).items, cfg.bed.side.warn);
  assert.match(note(''), /non verificato/);
  assert.match(note('_p,s,0,35,s'), /^La porta è larga solo 35 cm\..*minimo di 50 cm/);
  assert.match(note('_p,s,0,49.5,s'), /solo 49,5 cm/);
  for (const w of [50, 51, 80]) assert.equal(note(`_p,s,0,${w},s`), '');
  assert.match(note('_p,s,0,80,s_p,n,300,35,s'), /^Una porta è larga solo 35 cm/);
});

test('doors or radiators that already clash are reported first', () => {
  const r = find(`350x400_${DOUBLE}_p,s,100,80,s_r,100,390,80,10,180`);
  assert.deepEqual([r.fixed, r.layouts.length], [true, 0]);
});

test('reachable: 50 cm is enough, 49 is not', () => {
  // The wardrobe stands behind a row of furniture with one gap.
  const check = (/** @type {number} */ gap) => {
    const { room, items } = plan(`400x400_a,0,0,400,60,0,s,50_k,0,200,${400 - gap},45,0_p,s,10,80,s`);
    return reachable(room, items, geo.evaluatePlan(room, items, cfg, rules), 50);
  };
  assert.deepEqual([check(60), check(50), check(49), check(0)], [true, true, false, false]);
  const { room, items } = plan('400x400_a,0,0,400,60,0,s,50');
  assert.equal(reachable(room, items, geo.evaluatePlan(room, items, cfg, rules), 50), true);
});
