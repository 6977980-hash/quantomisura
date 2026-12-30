// Bedroom planner geometry (assets/js/plan.js) with the real "Ci sta?" rules from calc.js.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { levelFor, checkWardrobe, bedroomArea, checkBed } from '../../../assets/js/calc.js';
import { footprint, frontDir, sideDirs, overlapArea, gapFrom, swingHits, doorAt, rotate, snapRect, clampInto, evaluatePlan, resizeRoom, encodePlan, decodePlan } from '../../../assets/js/plan.js';

const items = new URL('../../../data/items/', import.meta.url);
/** @param {string} f */
const load = (f) => JSON.parse(readFileSync(new URL(f, items), 'utf8'));
const bedData = load('bed.json');
const cfg = { bed: bedData.thresholds, wardrobe: load('wardrobe.json'), front: { desk: load('desk.json').chair, chest: load('chest.json').front, sofa: load('sofa.json').front, radiator: load('radiator.json').front }, table: load('table.json').clearance, legal: bedData.legal };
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

/** @returns {import('../../../assets/js/plan.js').Furniture} */
const piece = (kind, o = {}) => ({ id: kind, kind, label: kind, x: 0, y: 0, w: 100, d: 45, rot: 0, ...o });
/** @param {any[]} items @param {string} kind */
const levels = (items, kind, r = room) => evaluatePlan(r, items, cfg, rules).checks.filter((c) => c.kind === kind).map((c) => c.level);

test('chest, sofa and radiator: free space in front, inclusive thresholds', () => {
  const at = (/** @type {string} */ kind, /** @type {number} */ gap) => levels([piece(kind)], 'front', { w: 350, d: 45 + gap })[0];
  assert.deepEqual([90, 89, 60, 59, 5].map((g) => at('chest', g)), ['ok', 'warn', 'warn', 'bad', 'bad']);
  assert.deepEqual([80, 79, 60, 59].map((g) => at('sofa', g)), ['ok', 'warn', 'warn', 'bad']);
  assert.deepEqual([50, 49, 10, 9].map((g) => at('radiator', g)), ['ok', 'warn', 'warn', 'bad']);
});

test('table: space on the four sides, a side against the wall is only noted', () => {
  const table = piece('table', { x: 100, y: 0, w: 120, d: 80 });
  assert.deepEqual(levels([table], 'wall'), [null]);
  assert.deepEqual(levels([table], 'side').sort(), ['ok', 'ok', 'ok']);
  assert.deepEqual(levels([{ ...table, y: 85 }], 'side').sort(), ['ok', 'ok', 'ok', 'warn']);
  assert.deepEqual(levels([table], 'foot'), []);
});

test('window: only a wardrobe within half the window width covers it', () => {
  const window = { id: 'f', kind: 'window', label: 'Finestra', wall: 's', pos: 100, w: 120, hinge: 'start' };
  assert.deepEqual(levels([window, wardrobe()], 'window'), ['warn']);
  assert.deepEqual(levels([window, wardrobe({ y: 280 })], 'window'), ['ok']);
  assert.deepEqual(levels([window, piece('chest', { x: 100, y: 355, rot: 180 })], 'window'), ['ok']);
  // A window is not an obstacle and never "overlaps".
  assert.deepEqual(levels([window, wardrobe()], 'overlap'), []);
});

test('plan code: same plan after encode and decode', () => {
  const window = { id: 'f', kind: 'window', label: '', wall: 'e', pos: 12.5, w: 120, hinge: 'start' };
  const items = [bed({ size: 'matrimoniale-200' }), wardrobe({ doors: 'scorrevole' }), piece('sofa', { x: 10, y: 250, rot: 90 }), piece('table', { x: 200, y: 210 }), piece('radiator'), piece('chest'), piece('desk'), piece('nightstand'), door(), window];
  const code = encodePlan(room, items);
  assert.match(code, /^350x400_b,89,0,172,199,0,matrimoniale-200_a,75,340,200,60,180,s,50_/);
  const back = decodePlan(code, 12);
  assert.deepEqual(back?.room, room);
  assert.deepEqual(back?.items.map((i) => i.kind), items.map((i) => i.kind));
  assert.equal(encodePlan(room, back?.items ?? []), code);
});

test('plan code: bad links are refused, bad rows dropped, pieces kept in the room', () => {
  for (const bad of ['', 'x', '350', '50x400', '350x9999', 'NaNxNaN', '<b>x3']) assert.equal(decodePlan(bad, 12), null, bad);
  assert.deepEqual(decodePlan('350x400_z,1,1,50,50,0_b,1,1,50_d,0,0,1e9,90,0_d,0,0,200,90,45_p,q,0,80,s_constructor,1,1,50,50,0', 12)?.items, []);
  const [far] = decodePlan('350x400_d,1900,1900,200,90,0', 12)?.items ?? [];
  assert.deepEqual([far.x, far.y], [150, 310]);
  assert.equal(decodePlan(`350x400${'_n,0,0,45,40,0'.repeat(50)}`, 12)?.items.length, 12);
});

test('T-25: bed foot, same level as the bed tool, also against the wall', () => {
  for (const [gap, level] of /** @type {[number, string][]} */ ([[0, 'bad'], [4, 'bad'], [6, 'bad'], [20, 'bad'], [50, 'warn'], [70, 'ok']])) {
    const r = { w: 350, d: 199 + gap };
    const plan = evaluatePlan(r, [bed()], cfg, rules);
    const tool = checkBed({ roomWidth: r.w, roomDepth: r.d, placement: 'testata', bed: { id: 'm', width: 160, length: 190 }, real: { width: 172, length: 199 } }, { frame: () => ({ extraWidth: 0, extraLength: 0 }), thresholds: bedData.thresholds, legal: bedData.legal });
    const foot = plan.checks.find((c) => c.kind === 'foot');
    assert.deepEqual([foot?.cm, foot?.level, plan.level, tool.level], [gap, level, level, level]);
  }
});

test('T-30: doors and windows on top of each other on the same wall', () => {
  const at = (/** @type {any} */ o) => door({ wall: 's', w: 90, ...o });
  const win = { id: 'f', kind: 'window', label: 'Finestra', wall: 's', pos: 110, w: 90, hinge: 'start' };
  const r = { w: 400, d: 400 };
  assert.deepEqual(levels([at({ pos: 100 }), win], 'openings', r), ['warn']);
  assert.deepEqual(levels([at({ pos: 100 }), at({ id: 'q', pos: 150 })], 'openings', r), ['warn']);
  assert.deepEqual(levels([win, { ...win, id: 'g' }], 'openings', r), ['warn']);
  assert.deepEqual(levels([at({ pos: 20 }), win], 'openings', r), []); // side by side
  assert.deepEqual(levels([at({ pos: 100, wall: 'n' }), win], 'openings', r), []);
});

test('T-31: a door or window wider than its wall is an error, also from a link and after a room change', () => {
  const r = { w: 400, d: 400 };
  assert.deepEqual(levels([door({ wall: 's', pos: 0, w: 450 })], 'outside', r), ['bad']);
  assert.deepEqual(levels([door({ wall: 's', pos: 0, w: 400 })], 'outside', r), []);
  const link = decodePlan('400x400_p,s,0,450,s', 12);
  assert.equal(evaluatePlan(link?.room ?? r, link?.items ?? [], cfg, rules).level, 'bad');
  const list = [door({ wall: 's', pos: 10, w: 350 })];
  resizeRoom(list, r, { w: 300, d: 400 });
  assert.deepEqual([list[0].pos, ...levels(list, 'outside', { w: 300, d: 400 })], [0, 'bad']);
});

test('T-37: no opening verdict for a door or window wider than its wall, back once it fits', () => {
  const kinds = (/** @type {any[]} */ list, r = { w: 400, d: 400 }) => evaluatePlan(r, list, cfg, rules).checks.map((c) => `${c.kind} ${c.level}`);
  const wide = door({ wall: 's', pos: 0, w: 450 });
  assert.deepEqual(kinds([wide]), ['outside bad']);
  assert.deepEqual(kinds([{ ...wide, kind: 'window' }]), ['outside bad']);
  assert.deepEqual(kinds([{ ...wide, w: 400 }]), ['door ok']); // as wide as the wall
  // The room shrinks under the door, then grows back.
  const list = [door({ wall: 's', pos: 100, w: 150 })];
  assert.deepEqual(kinds(list), ['door ok']);
  resizeRoom(list, { w: 400, d: 400 }, { w: 120, d: 400 });
  assert.deepEqual(kinds(list, { w: 120, d: 400 }), ['outside bad']);
  resizeRoom(list, { w: 120, d: 400 }, { w: 400, d: 400 });
  assert.deepEqual(kinds(list), ['door ok']);
  // A valid door still reports what it hits, also next to a wrong one.
  const hit = [wide, door({ id: 'q', wall: 'n', pos: 100, w: 80 }), bed()];
  assert.deepEqual(evaluatePlan({ w: 400, d: 400 }, hit, cfg, rules).checks.filter((c) => c.kind === 'door').map((c) => [c.item.id, c.level]), [['q', 'bad']]);
});

test('U-02: pieces against a wall stay on it when the room changes', () => {
  const w = wardrobe();
  const b = bed();
  const chest = piece('chest', { x: 305, y: 100, rot: 90 }); // 45 deep, against the right wall
  resizeRoom([b, w, chest], room, { w: 380, d: 450 });
  assert.deepEqual([[b.x, b.y], [w.x, w.y], [chest.x, chest.y]], [[89, 0], [75, 390], [335, 100]]);
  resizeRoom([b, w, chest], { w: 380, d: 450 }, { w: 300, d: 320 });
  assert.deepEqual([[b.x, b.y], [w.x, w.y], [chest.x, chest.y]], [[89, 0], [75, 260], [255, 100]]);
});

test('T-33: tenths of a centimetre survive the plan code', () => {
  assert.equal(encodePlan(room, decodePlan('350x400_b,89.5,0,176.5,209.3,0,matrimoniale', 12)?.items ?? []), '350x400_b,89.5,0,176.5,209.3,0,matrimoniale');
});

test('T-34: a nightstand counts as an obstacle unless it stands beside the bed head', () => {
  const big = { w: 400, d: 400 };
  const b = bed({ x: 110, w: 180, d: 200 });
  const stand = (/** @type {any} */ o) => piece('nightstand', { w: 45, d: 40, ...o });
  /** @param {any[]} items */
  const right = (items, r = big) => evaluatePlan(r, items, cfg, rules).checks.find((c) => (c.kind === 'side' || c.kind === 'wall') && c.dir === 'e');
  assert.equal(right([b, stand({ x: 290 })])?.cm, 110); // at the head
  assert.equal(right([b, stand({ x: 290, y: 30 })])?.cm, 110); // ends 70 cm from the head
  assert.deepEqual([right([b, stand({ x: 310, y: 100 })])?.cm, right([b, stand({ x: 310, y: 100 })])?.level], [20, 'bad']);
  assert.equal(right([b, stand({ x: 290, y: 100 })])?.level, 'warn'); // touches the bed halfway
  // The only free side closed halfway: no way in or out.
  assert.ok(evaluatePlan({ w: 245, d: 400 }, [{ ...b, x: 0 }, stand({ x: 180, y: 100 })], cfg, rules).checks.some((c) => c.kind === 'blocked'));
  // The head is found for every rotation.
  for (const [rot, head, middle] of /** @type {[number, number[], number[]][]} */ ([[90, [250, 65], [150, 65]], [180, [55, 260], [55, 160]], [270, [100, 65], [180, 65]]])) {
    const turned = bed({ x: rot === 180 ? 110 : 100, y: rot === 180 ? 100 : 110, w: 180, d: 200, rot });
    const narrow = (/** @type {number[]} */ at) => evaluatePlan(big, [turned, stand({ x: at[0], y: at[1] - 5 })], cfg, rules).checks.some((c) => c.kind === 'side' && c.level === 'bad');
    assert.deepEqual([narrow(head), narrow(middle)], [false, true], `rot ${rot}`);
  }
  // Around a table it always counts.
  assert.ok(levels([piece('table', { x: 100, y: 150, w: 120, d: 80 }), stand({ x: 240, y: 160 })], 'side').includes('bad'));
});

test('T-35: a side closed by furniture is a warning for a bed for two, a wall is only noted', () => {
  const at = (/** @type {any} */ b, /** @type {any[]} */ more) => evaluatePlan({ w: 400, d: 400 }, [bed(b), ...more], cfg, rules).checks.filter((c) => c.kind === 'wall').map((c) => [c.wall, c.level]);
  assert.deepEqual(at({ x: 0 }, []), [[true, null]]);
  assert.deepEqual(at({ x: 100 }, [piece('chest', { x: 275, y: 60, w: 45, d: 100 })]), [[false, 'warn']]);
  assert.deepEqual(at({ x: 100, w: 92, mattress: 80 }, [piece('chest', { x: 195, y: 60, w: 45, d: 100 })]), [[false, null]]);
});

test('PL-10: a piece that overlaps and sticks out leaves no free space on that side', () => {
  const r = { x: 0, y: 0, w: 80, h: 10 };
  const room = { w: 350, d: 400 };
  assert.equal(gapFrom(r, 's', room, [{ x: 0, y: 5, w: 120, h: 60 }]).cm, 0);
  // Overlap that does not pass the edge: the space in front is real.
  assert.equal(gapFrom(r, 's', room, [{ x: 0, y: 0, w: 20, h: 8 }]).cm, 390);
  assert.equal(gapFrom(r, 's', room, [{ x: 0, y: 20, w: 120, h: 60 }]).cm, 10);
});

test('PL-5: the clear opening of a door counts for passing, the leaf for the swing; old codes stay as they are', () => {
  const narrow = (/** @type {string} */ door) => {
    const p = decodePlan(`400x400_p,s,100,${door}`, 12);
    if (!p) throw new Error(door);
    const c = evaluatePlan(p.room, p.items, { ...cfg, door: { small: 60 } }, rules).checks.find((x) => x.kind === 'narrow');
    return [c ? c.level : 'none', encodePlan(p.room, p.items).split(`100,`)[1]];
  };
  assert.deepEqual(narrow('40,s'), ['warn', '40,s']);
  assert.deepEqual(narrow('49,s'), ['warn', '49,s']);
  assert.deepEqual(narrow('50,s'), [null, '50,s']);
  assert.deepEqual(narrow('59,s'), [null, '59,s']);
  assert.deepEqual(narrow('60,s'), ['none', '60,s']);
  assert.deepEqual(narrow('55,s,50'), ['none', '55,s,50']);
  assert.deepEqual(narrow('80,s,49.5'), ['warn', '80,s,49.5']);
  assert.deepEqual(narrow('80,s,90'), ['none', '80,s']); // Wider than the leaf: ignored.
});
