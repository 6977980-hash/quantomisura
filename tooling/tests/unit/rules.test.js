// Fit rules of the "Ci sta?" tool, tested with the real item data from data/items/*.json.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  levelFor,
  worstLevel,
  checkBed,
  largestComfortableBed,
  realBedsFit,
  compareBeds,
  frameSmallerThanMattress,
  frameAllowance,
  bedroomArea,
  matchMattress,
  fitShowerTrays,
  fitDoors,
  checkTable,
  checkChairTable,
  checkWardrobe,
  wardrobeDepthAdvice,
  nearestLarger,
  unpackRows,
  looksLikeMetres,
  parseCm,
} from '../../../assets/js/calc.js';
import { fitWashers, fitAppliances, CAP_MIN_MODELS, robustMax } from '../../../assets/js/appliances.js';

/** @param {string} name */
const item = (name) => JSON.parse(readFileSync(new URL(`../../../data/items/${name}.json`, import.meta.url), 'utf8'));
const bed = item('bed');
const mattress = item('mattress');
const shower = item('shower');
const door = item('door');
const table = item('table');
const chair = item('chair');
// Fixed allowance (+10 / +15 cm) keeps the expected numbers below readable; the real per-type
// allowances come from the bed-frame study and are checked in bed-study.test.js.
const bedCfg = { frame: () => ({ extraWidth: 10, extraLength: 15 }), thresholds: bed.thresholds, legal: bed.legal };
/** @param {string} id */
const bedSize = (id) => bed.sizes.find((/** @type {{id: string}} */ s) => s.id === id);
const matr = bedSize('matrimoniale'); // 160 x 190 -> footprint 170 x 205 with the test frame

test('levelFor: exact thresholds are inclusive', () => {
  const t = { ok: 60, warn: 50 };
  assert.equal(levelFor(60, t), 'ok');
  assert.equal(levelFor(59.9, t), 'warn');
  assert.equal(levelFor(50, t), 'warn');
  assert.equal(levelFor(49.9, t), 'bad');
  assert.equal(levelFor(0, t), 'bad');
  assert.equal(levelFor(-10, t), 'bad');
  assert.equal(levelFor(1e9, t), 'ok');
});

test('worstLevel', () => {
  assert.equal(worstLevel([]), 'ok');
  assert.equal(worstLevel(['ok', 'warn']), 'warn');
  assert.equal(worstLevel(['ok', 'bad', 'warn']), 'bad');
});

test('bed, headboard only: comfortable room', () => {
  // 170 wide + 2 x 60 = 290; 205 long + 70 = 275.
  const r = checkBed({ roomWidth: 290, roomDepth: 275, placement: 'testata', bed: matr }, bedCfg);
  assert.equal(r.fits, true);
  assert.equal(r.level, 'ok');
  assert.deepEqual(r.footprint, { width: 170, length: 205 });
  assert.deepEqual(r.clearances.map((c) => [c.side, c.cm, c.level]), [
    ['sinistra', 60, 'ok'],
    ['destra', 60, 'ok'],
    ['piedi', 70, 'ok'],
  ]);
});

test('bed, headboard only: tight and too tight', () => {
  const tight = checkBed({ roomWidth: 270, roomDepth: 275, placement: 'testata', bed: matr }, bedCfg);
  assert.equal(tight.level, 'warn'); // 50 per side
  const bad = checkBed({ roomWidth: 260, roomDepth: 275, placement: 'testata', bed: matr }, bedCfg);
  assert.equal(bad.fits, true);
  assert.equal(bad.level, 'bad'); // 45 per side
  const foot = checkBed({ roomWidth: 300, roomDepth: 254, placement: 'testata', bed: matr }, bedCfg);
  assert.equal(foot.clearances[2].level, 'bad'); // 49 at the foot
});

test('bed: exact fit has zero clearance and is bad; one cm less does not fit', () => {
  const exact = checkBed({ roomWidth: 170, roomDepth: 205, placement: 'testata', bed: matr }, bedCfg);
  assert.equal(exact.fits, true);
  assert.equal(exact.level, 'bad');
  const no = checkBed({ roomWidth: 169, roomDepth: 205, placement: 'testata', bed: matr }, bedCfg);
  assert.equal(no.fits, false);
  assert.equal(no.level, 'bad');
});

test('bed against one side wall: one free side gets all the width', () => {
  const r = checkBed({ roomWidth: 230, roomDepth: 280, placement: 'lato', bed: matr }, bedCfg);
  assert.deepEqual(r.clearances.map((c) => [c.side, c.cm]), [['lato', 60], ['piedi', 75]]);
  assert.equal(r.level, 'ok');
});

test('bed in the centre: space split on four sides', () => {
  const r = checkBed({ roomWidth: 290, roomDepth: 345, placement: 'centro', bed: matr }, bedCfg);
  assert.deepEqual(r.clearances.map((c) => [c.side, c.cm]), [['sinistra', 60], ['destra', 60], ['piedi', 70], ['testata', 70]]);
  assert.equal(r.level, 'ok');
});

test('bed: the real footprint replaces the estimate; decimals are kept', () => {
  const r = checkBed({ roomWidth: 306.5, roomDepth: 300, placement: 'testata', bed: matr, real: { width: 186, length: 227 } }, bedCfg);
  assert.deepEqual(r.footprint, { width: 186, length: 227 });
  assert.equal(r.clearances[0].cm, 60.3);
  assert.equal(r.clearances[2].cm, 73);
  assert.equal(r.level, 'ok');
});

test('bed: outside size smaller than the mattress is impossible', () => {
  assert.deepEqual(frameSmallerThanMattress(matr, { width: 90, length: 180 }), { width: true, length: true });
  assert.deepEqual(frameSmallerThanMattress(matr, { width: 160, length: 190 }), { width: false, length: false });
  assert.deepEqual(frameSmallerThanMattress(matr, { width: 170, length: 185 }), { width: false, length: true });
});

test('bed presets include the 180 × 190 double bed shown in the articles', () => {
  assert.ok(bed.sizes.some((/** @type {{width:number,length:number}} */ s) => s.width === 180 && s.length === 190));
});

test('compare every standard bed in one room', () => {
  const list = compareBeds({ roomWidth: 300, roomDepth: 400, placement: 'testata' }, bed.sizes, bedCfg);
  assert.equal(list.length, bed.sizes.length);
  assert.equal(list[0].size.id, 'singolo');
  assert.equal(list.at(-1)?.size.id, 'king-size');
  const m = list.find((r) => r.size.id === 'matrimoniale');
  assert.equal(m?.side, 65);
  assert.equal(m?.foot, 195);
  const small = compareBeds({ roomWidth: 150, roomDepth: 300, placement: 'lato' }, bed.sizes, bedCfg);
  assert.equal(small.find((r) => r.size.id === 'king-size')?.result.fits, false);
  assert.equal(small[0].side, 60);
});

test('largest comfortable bed', () => {
  const room = { roomWidth: 290, roomDepth: 275, placement: /** @type {'testata'} */ ('testata') };
  assert.equal(largestComfortableBed(room, bed.sizes, bedCfg)?.id, 'matrimoniale');
  const big = { ...room, roomWidth: 400, roomDepth: 400 };
  assert.equal(largestComfortableBed(big, bed.sizes, bedCfg)?.id, 'king-size');
  const small = { ...room, roomWidth: 210, roomDepth: 275 };
  assert.equal(largestComfortableBed(small, bed.sizes, bedCfg)?.id, 'singolo');
  const tiny = { ...room, roomWidth: 100, roomDepth: 100 };
  assert.equal(largestComfortableBed(tiny, bed.sizes, bedCfg), null);
});

test('bedroom area vs D.M. 5 luglio 1975', () => {
  assert.deepEqual(bedroomArea(300, 300, 80, bed.legal), { area: 9, belowOne: false, belowTwo: false });
  assert.deepEqual(bedroomArea(299, 300, 80, bed.legal), { area: 8.97, belowOne: true, belowTwo: false });
  assert.deepEqual(bedroomArea(350, 350, 160, bed.legal), { area: 12.25, belowOne: false, belowTwo: true });
  assert.deepEqual(bedroomArea(350, 400, 160, bed.legal), { area: 14, belowOne: false, belowTwo: false });
  assert.equal(bedroomArea(350, 350, 90, bed.legal).belowTwo, false); // a single bed is for one person
});

test('T-23/T-24: area checked before rounding; 120 and 140 beds can be for two', () => {
  const edge = bedroomArea(350, 399.9, 160, bed.legal);
  assert.equal(edge.area, 14, 'shown rounded');
  assert.equal(edge.belowTwo, true, '13,9965 m² is still under 14');
  assert.equal(bedroomArea(300, 299.99, 80, bed.legal).belowOne, true);
  assert.equal(bedroomArea(350, 350, 140, bed.legal).belowTwo, true);
  assert.equal(bedroomArea(350, 350, 120, bed.legal).belowTwo, true);
});

test('mattress: exact frame, loose frame, too small, decimals', () => {
  const exact = matchMattress({ frameWidth: 160, frameLength: 190 }, mattress.sizes, mattress.tolerance.cm);
  assert.equal(exact[0].size.id, '160x190');
  assert.equal(exact[0].level, 'ok');
  assert.equal(exact[0].gapWidth, 0);
  const inner = matchMattress({ frameWidth: 162.5, frameLength: 202 }, mattress.sizes, mattress.tolerance.cm);
  assert.equal(inner[0].size.id, '160x200');
  assert.equal(inner[0].gapWidth, 2.5);
  const loose = matchMattress({ frameWidth: 170, frameLength: 190 }, mattress.sizes, mattress.tolerance.cm);
  assert.equal(loose[0].size.id, '160x190');
  assert.equal(loose[0].level, 'warn');
  assert.deepEqual(matchMattress({ frameWidth: 70, frameLength: 190 }, mattress.sizes, 5), []);
  assert.deepEqual(matchMattress({ frameWidth: 0, frameLength: 0 }, mattress.sizes, 5), []);
});

test('shower tray: largest first, rotation, exact fit, nothing fits', () => {
  const r = fitShowerTrays({ nicheWidth: 120, nicheDepth: 80 }, shower.sizes);
  assert.equal(r[0].size.id, '80x120');
  assert.equal(r[0].rotated, true);
  assert.equal(r[0].gapWidth, 0);
  assert.equal(r[0].gapDepth, 0);
  const sq = fitShowerTrays({ nicheWidth: 85.5, nicheDepth: 85.5 }, shower.sizes);
  assert.equal(sq[0].size.id, '80x80');
  assert.equal(sq[0].rotated, false);
  assert.equal(sq[0].gapWidth, 5.5);
  assert.deepEqual(fitShowerTrays({ nicheWidth: 60, nicheDepth: 200 }, shower.sizes), []);
  assert.equal(fitShowerTrays({ nicheWidth: 1e4, nicheDepth: 1e4 }, shower.sizes).length, shower.sizes.length);
});

test('door: needs the opening allowance; widest first', () => {
  const r = fitDoors({ openingWidth: 90, openingHeight: 215 }, door.sizes, door.opening);
  assert.deepEqual(r.map((f) => f.size.id), ['80x210', '80x200', '70x210', '70x200', '60x210', '60x200']);
  assert.equal(r[0].needWidth, 90);
  assert.equal(r[0].needHeight, 215);
  assert.deepEqual(fitDoors({ openingWidth: 89.9, openingHeight: 215 }, door.sizes, door.opening).map((f) => f.size.id), ['70x210', '70x200', '60x210', '60x200']);
  assert.deepEqual(fitDoors({ openingWidth: 200, openingHeight: 204 }, door.sizes, door.opening), []);
  assert.deepEqual(fitDoors({ openingWidth: 0, openingHeight: 0 }, door.sizes, door.opening), []);
});

test('table: suggested size and clearance with the long side on the long wall', () => {
  // 4 people rectangular 120 x 80; room 300 x 260 -> (300-120)/2 = 90, (260-80)/2 = 90.
  const ok = checkTable({ people: 4, shape: 'rettangolare', roomWidth: 260, roomLength: 300 }, table);
  assert.deepEqual(ok.table, [120, 80]);
  assert.equal(ok.clearance, 90);
  assert.equal(ok.level, 'ok');
  const warn = checkTable({ people: 4, shape: 'rettangolare', roomWidth: 240, roomLength: 300 }, table);
  assert.equal(warn.clearance, 80);
  assert.equal(warn.level, 'warn');
  const bad = checkTable({ people: 8, shape: 'rotondo', roomWidth: 300, roomLength: 300 }, table);
  assert.equal(bad.clearance, 75);
  assert.equal(bad.level, 'bad');
  const none = checkTable({ people: 6, shape: 'rettangolare', roomWidth: 85, roomLength: 400 }, table);
  assert.equal(none.fits, false);
});

test('table: unsupported shape / people count', () => {
  assert.equal(checkTable({ people: 8, shape: 'quadrato', roomWidth: 500, roomLength: 500 }, table).supported, false);
  assert.equal(checkTable({ people: 5, shape: 'rettangolare', roomWidth: 500, roomLength: 500 }, table).supported, false);
  assert.equal(checkTable({ people: 4, shape: 'ovale', roomWidth: 500, roomLength: 500 }, table).supported, false);
});

const wardrobe = item('wardrobe');
/** @param {Partial<{ roomDepth: number, bedLength: number, wardrobeDepth: number, doors: 'battente' | 'scorrevole', doorWidth: number }>} o */
const war = (o) => checkWardrobe({ roomDepth: 320, bedLength: 205, wardrobeDepth: 60, doors: 'battente', doorWidth: 50, ...o }, wardrobe);

test('wardrobe: hinged doors, passage, missing cm and max depth', () => {
  const r = war({});
  assert.equal(r.passage, 55);
  assert.equal(r.level, 'warn');
  assert.equal(r.need, 80);
  assert.equal(r.missing, 25);
  assert.equal(r.doorsOpen, true);
  assert.equal(r.maxDepth, 35);
  assert.equal(r.slidingLevel, 'warn');
  assert.equal(war({ roomDepth: 345 }).level, 'ok');
  assert.equal(war({ roomDepth: 345 }).missing, 0);
  const blocked = war({ roomDepth: 300 });
  assert.equal(blocked.passage, 35);
  assert.equal(blocked.doorsOpen, false);
  assert.equal(blocked.level, 'bad');
  assert.equal(war({ doorWidth: 90, roomDepth: 360 }).need, 115); // 90 + 25 in front of the open door
});

test('wardrobe: sliding doors and no room at all', () => {
  assert.equal(war({ doors: 'scorrevole', roomDepth: 335 }).level, 'ok');
  assert.equal(war({ doors: 'scorrevole', roomDepth: 334.5 }).level, 'warn');
  assert.equal(war({ doors: 'scorrevole', roomDepth: 300 }).level, 'bad');
  assert.equal(war({ doors: 'scorrevole' }).need, 70);
  const none = war({ roomDepth: 250 });
  assert.equal(none.fits, false);
  assert.equal(none.level, 'bad');
  assert.equal(none.passage, -15);
});

/* Audit 2026-12-18, phase 1 (T-01 … T-10, S-01). */

test('T-01/S-01: 200 cm mattresses are exact matches', () => {
  for (const [w, l] of [[90, 200], [120, 200], [140, 200]]) {
    const r = matchMattress({ frameWidth: w, frameLength: l }, mattress.sizes, mattress.tolerance.cm);
    assert.equal(r[0].size.id, `${w}x${l}`);
    assert.equal(r[0].level, 'ok');
    assert.equal(r[0].gapWidth, 0);
    assert.equal(r[0].gapLength, 0);
  }
});

test('T-01/S-01: bed presets include 90, 120 and 140 × 200', () => {
  for (const [w, l] of [[90, 200], [120, 200], [140, 200]]) {
    assert.ok(bed.sizes.some((/** @type {{width:number,length:number}} */ s) => s.width === w && s.length === l), `${w}x${l}`);
  }
  assert.equal(bedSize('singolo-largo-200')?.label, 'Singolo largo lungo');
  assert.equal(bedSize('francese-200')?.label, 'Alla francese lunga');
});

test('T-02: comparison "ai lati" ignores the head gap in the centre', () => {
  // Una piazza e mezza case from the audit (B5): room 300 x 350, centre.
  const list = compareBeds({ roomWidth: 300, roomDepth: 350, placement: 'centro' }, bed.sizes, bedCfg);
  const single = list.find((r) => r.size.id === 'singolo');
  assert.equal(single?.side, 105); // (300 - 90) / 2
  assert.equal(single?.head, 72.5); // (350 - 205) / 2
  const king = compareBeds({ roomWidth: 300, roomDepth: 300, placement: 'centro' }, bed.sizes, bedCfg).find((r) => r.size.id === 'king-size');
  assert.equal(king?.side, 55);
  assert.equal(king?.head, 42.5);
  const wall = compareBeds({ roomWidth: 300, roomDepth: 350, placement: 'testata' }, bed.sizes, bedCfg);
  assert.equal(wall[0].head, null);
  const side = compareBeds({ roomWidth: 300, roomDepth: 350, placement: 'lato' }, bed.sizes, bedCfg);
  assert.equal(side[0].side, 210);
});

test('T-03: door 200 cm high fits a 90 × 208 opening', () => {
  const r = fitDoors({ openingWidth: 90, openingHeight: 208 }, door.sizes, door.opening);
  assert.deepEqual(r.map((f) => f.size.id), ['80x200', '70x200', '60x200']);
  assert.deepEqual(fitDoors({ openingWidth: 80, openingHeight: 210 }, door.sizes, door.opening).map((f) => f.size.id), ['70x200', '60x200']);
  assert.ok(door.sizes.some((/** @type {{width:number,height:number}} */ s) => s.width === 80 && s.height === 210));
});

test('T-04: Italian thousands and metres typed by mistake', () => {
  assert.equal(parseCm('1.600'), 1600);
  assert.equal(parseCm('1.600,5'), 1600.5);
  assert.equal(parseCm('3,50'), 3.5);
  assert.equal(looksLikeMetres(3.5), true);
  assert.equal(looksLikeMetres(29.9), true);
  assert.equal(looksLikeMetres(30), false);
  assert.equal(looksLikeMetres(350), false);
  assert.equal(looksLikeMetres(0), false);
});

test('T-05: the chosen row uses the real footprint', () => {
  const room = { roomWidth: 300, roomDepth: 300, placement: /** @type {'testata'} */ ('testata') };
  const list = compareBeds(room, bed.sizes, bedCfg, { id: 'matrimoniale', real: { width: 186, length: 227 } });
  const m = list.find((r) => r.size.id === 'matrimoniale');
  assert.equal(m?.real, true);
  assert.equal(m?.side, 57); // (300 - 186) / 2, same as the headline
  assert.equal(m?.foot, 73);
  assert.equal(list.filter((r) => r.real).length, 1);
  const est = compareBeds(room, bed.sizes, bedCfg, { id: 'matrimoniale', real: null });
  assert.equal(est.find((r) => r.size.id === 'matrimoniale')?.side, 65);
});

test('T-06: mattress frame typed as length × width', () => {
  const r = matchMattress({ frameWidth: 190, frameLength: 160 }, mattress.sizes, mattress.tolerance.cm);
  assert.equal(r[0].size.id, '160x190');
  assert.equal(r[0].level, 'ok');
});

test('T-07: table clearance 80 cm is the minimum, 90 cm comfortable', () => {
  assert.equal(table.clearance.warn, 80);
  assert.equal(table.clearance.ok, 90);
});

test('T-08: wardrobe depth advice', () => {
  assert.equal(wardrobeDepthAdvice(15, wardrobe), 'none');
  assert.equal(wardrobeDepthAdvice(39.9, wardrobe), 'none');
  assert.equal(wardrobeDepthAdvice(40, wardrobe), 'shallow');
  assert.equal(wardrobeDepthAdvice(55, wardrobe), 'shallow');
  assert.equal(wardrobeDepthAdvice(60, wardrobe), 'standard');
  // W3 from the audit: room 290, bed 205 -> max depth 5 cm -> another wall.
  assert.equal(wardrobeDepthAdvice(war({ roomDepth: 290 }).maxDepth, wardrobe), 'none');
});

test('T-09: shower 75 × 75, 80 × 90 and a long niche', () => {
  assert.equal(fitShowerTrays({ nicheWidth: 76, nicheDepth: 76 }, shower.sizes)[0].size.id, '75x75');
  assert.equal(fitShowerTrays({ nicheWidth: 80, nicheDepth: 90 }, shower.sizes)[0].size.id, '80x90');
  const long = fitShowerTrays({ nicheWidth: 170, nicheDepth: 80 }, shower.sizes);
  assert.equal(long[0].size.id, '80x140');
  assert.equal(long[0].rotated, true);
  assert.ok(shower.longer.fromDepth === 140 && shower.longer.upTo === 190);
});

test('T-10: every table shape/people pair offered has a size, except the ones the UI disables', () => {
  assert.equal(table.shapes.quadrato.sizes['8'], undefined);
  for (const shape of Object.values(table.shapes)) {
    for (const size of Object.values(shape.sizes)) assert.equal(size.length, 2);
  }
});

test('frameAllowance: each bed type, unknown id falls back to the default type', () => {
  const def = bed.frame.types.find((/** @type {{id: string}} */ t) => t.id === bed.frame.default);
  assert.ok(def, 'default type exists');
  for (const t of bed.frame.types) assert.deepEqual(frameAllowance(bed.frame, t.id), { extraWidth: t.extraWidth, extraLength: t.extraLength, beds: 0 });
  assert.deepEqual(frameAllowance(bed.frame, 'nope'), { extraWidth: def.extraWidth, extraLength: def.extraLength, beds: 0 });
  assert.deepEqual(frameAllowance(bed.frame), { extraWidth: def.extraWidth, extraLength: def.extraLength, beds: 0 });
  const imb = checkBed({ roomWidth: 400, roomDepth: 400, placement: 'testata', bed: matr }, { ...bedCfg, frame: () => frameAllowance(bed.frame, 'imbottito') });
  const sem = checkBed({ roomWidth: 400, roomDepth: 400, placement: 'testata', bed: matr }, { ...bedCfg, frame: () => frameAllowance(bed.frame, 'semplice') });
  assert.ok(imb.footprint.width > sem.footprint.width && imb.footprint.length > sem.footprint.length);
});

// Washing machines: a small hand-made table keeps the expected numbers readable; the real table
// (data/items/washer.json) is checked against the EPREL study in eprel-study.test.js.
const washerCfg = {
  clearance: { side: 2.5, back: 5, front: 55 },
  categories: ['standard', 'slim', 'maxi', 'alto', 'incasso'].map((id) => ({ id, label: id, short: id })),
  models: {
    rows: [
      [60, 56, 85, 9, 'standard', 10],
      [60, 60, 85, 10, 'standard', 5],
      [60, 47, 85, 7, 'slim', 8],
      [60, 40, 85, 6, 'slim', 2],
      [60, 64, 85, 12, 'maxi', 4],
      [40, 60, 88, 7, 'alto', 3],
      [60, 54, 82, 8, 'incasso', 2],
      [60, 55, 85, 9, 'unknown', 99],
    ],
  },
};
/** @param {{ width: number, depth: number, height?: number }} s @param {string} id */
const wcat = (s, id) => fitWashers(s, washerCfg).categories.find((c) => c.id === id);

test('washer: comfortable fit, counts and capacity', () => {
  const r = fitWashers({ width: 65, depth: 65 }, washerCfg);
  assert.equal(r.level, 'ok');
  assert.deepEqual(r.best, { id: 'standard', comfy: true });
  assert.equal(r.total, 34, 'unknown categories are ignored');
  assert.equal(r.maxWidth, 60);
  assert.equal(r.maxDepth, 60);
  const std = wcat({ width: 65, depth: 65 }, 'standard');
  assert.deepEqual([std?.comfy, std?.tight, std?.maxKgComfy], [15, 0, 9], '10 kg: only 5 models, 9 kg: 10 models');
  assert.deepEqual([wcat({ width: 65, depth: 65 }, 'maxi')?.comfy, wcat({ width: 65, depth: 65 }, 'maxi')?.tight], [0, 4]);
});

test('washer: exact margins are inclusive; 60 cm niche fits only without margin', () => {
  assert.equal(wcat({ width: 65, depth: 61 }, 'standard')?.comfy, 10);
  assert.equal(wcat({ width: 64.9, depth: 61 }, 'standard')?.comfy, 0);
  const niche = fitWashers({ width: 60, depth: 60 }, washerCfg);
  assert.equal(niche.level, 'warn');
  assert.deepEqual(niche.best, { id: 'standard', comfy: false });
  assert.equal(niche.comfy, 0, 'no margin behind for anything 60 cm deep');
  assert.equal(niche.tight, 3 + 2 + 2 + 8 + 10 + 5, 'everything up to 60 cm deep fits without margin');
});

test('washer: shallow space -> slim; narrow space -> top loader; nothing fits', () => {
  const shallow = fitWashers({ width: 65, depth: 53 }, washerCfg);
  assert.deepEqual(shallow.best, { id: 'slim', comfy: true });
  assert.equal(shallow.categories.find((c) => c.id === 'slim')?.maxKgComfy, 6, '7 kg: 8 models; 10 models reach 6 kg');
  const narrow = fitWashers({ width: 50, depth: 70 }, washerCfg);
  assert.deepEqual(narrow.best, { id: 'alto', comfy: true });
  assert.equal(narrow.few, true, 'only 3 top loaders in this table');
  assert.equal(narrow.level, 'warn', 'a handful of models is never "comodo"');
  const none = fitWashers({ width: 39, depth: 39 }, washerCfg);
  assert.equal(none.level, 'bad');
  assert.equal(none.best, null);
  assert.equal(none.comfy + none.tight, 0);
});

test('washer: height limit (under a worktop) and the top loader lid', () => {
  const under = fitWashers({ width: 65, depth: 65, height: 84 }, washerCfg);
  assert.deepEqual(under.best, { id: 'incasso', comfy: true });
  assert.equal(under.categories.find((c) => c.id === 'standard')?.comfy, 0);
  const top = wcat({ width: 50, depth: 70, height: 100 }, 'alto');
  assert.deepEqual([top?.comfy, top?.tight, top?.lidBlocked], [0, 0, true]);
  assert.equal(fitWashers({ width: 50, depth: 70, height: 100 }, washerCfg).level, 'bad');
  assert.equal(wcat({ width: 65, depth: 65, height: 85 }, 'standard')?.comfy, 15);
});

// Fridges (generic appliance fit): hand-made table; the real one is checked in eprel-study.test.js.
const fridgeCfg = {
  margins: { libero: { side: 5, back: 5, top: 10 }, incasso: { side: 1, back: 0, top: 0 } },
  categories: [
    { id: 'americano', label: 'a', group: 'libero' },
    { id: 'standard', label: 's', group: 'libero' },
    { id: 'stretto', label: 'n', group: 'libero' },
    { id: 'incasso', label: 'i', group: 'incasso' },
  ],
  models: {
    rows: [
      [91, 70, 179, 530, 'americano', 10],
      [60, 60, 180, 300, 'standard', 8],
      [60, 65, 201, 370, 'standard', 2],
      [52, 60, 180, 250, 'standard', 1],
      [48, 53, 143, 150, 'stretto', 5],
      [54, 55, 177, 250, 'incasso', 6],
      [56, 55, 88, 120, 'incasso', 4],
    ],
  },
};
/** @param {number} width @param {number} height @param {number} depth @param {string} [group] */
const fr = (width, height, depth, group = 'libero') => fitAppliances({ width, height, depth, group }, fridgeCfg);

test('appliances: groups, margins, counts and capacity', () => {
  const r = fr(70, 200, 70);
  assert.deepEqual(r.categories.map((c) => c.id), ['americano', 'standard', 'stretto']);
  assert.equal(r.total, 26);
  assert.deepEqual(r.best, { id: 'standard', comfy: true });
  assert.equal(r.few, true, '9 models: fewer than CAP_MIN_MODELS');
  assert.equal(r.level, 'warn');
  const std = r.categories.find((c) => c.id === 'standard');
  assert.deepEqual([std?.comfy, std?.tight, std?.maxCapComfy, std?.maxHeightComfy], [9, 0, 0, 180], 'no "fino a" from 9 sheets');
  assert.deepEqual([r.maxWidth, r.maxDepth, r.maxHeight], [60, 65, 190]);
  assert.equal(fr(69.9, 200, 70).categories.find((c) => c.id === 'standard')?.comfy, 1, 'exact margin inclusive');
});

test('appliances: a few odd models do not make a type fit (TYPICAL_SHARE)', () => {
  // 62 cm: only the 52 cm "standard" (1 of 11) has the margin; the 48 cm narrow ones all do.
  const r = fr(62, 200, 70);
  assert.deepEqual(r.best, { id: 'stretto', comfy: true }, 'a type that fits comfortably comes first');
  const std = r.categories.find((c) => c.id === 'standard');
  assert.deepEqual([std?.comfy, std?.tight], [1, 8], 'the UI adds: a 60 cm one fits without margin');
  const tight = fr(55, 200, 70);
  assert.deepEqual(tight.best, { id: 'stretto', comfy: false }, 'only without margin');
  assert.equal(tight.level, 'warn');
});

test('appliances: built-in niche and nothing fits', () => {
  const r = fr(56, 178, 55, 'incasso');
  assert.deepEqual(r.categories.map((c) => c.id), ['incasso']);
  assert.deepEqual(r.best, { id: 'incasso', comfy: true });
  assert.equal(r.categories[0].maxHeightComfy, 177);
  assert.equal(r.categories[0].comfy, 6, 'the 56 cm wide one needs 58 cm');
  assert.equal(r.categories[0].tight, 4);
  const none = fr(40, 80, 40);
  assert.equal(none.best, null);
  assert.equal(none.level, 'bad');
});

// Dishwashers: built-in niche needs a minimum depth (the sheet depth can include the door), and the
// largest capacity needs CAP_MIN_MODELS models.
const dishRows = [
  ...Array.from({ length: 12 }, () => [60, 55, 82, 14, 'incasso-60', 1]),
  [60, 57, 82, 16, 'incasso-60', 3],
  [60, 60, 85, 13, 'libera-60', 5],
];
const dishCfg = {
  margins: { incasso: { side: 0, back: 0, top: 0, minDepth: 55 }, libero: { side: 0, back: 0, top: 0 } },
  categories: [{ id: 'incasso-60', label: 'i', group: 'incasso' }, { id: 'libera-60', label: 'l', group: 'libero' }],
  models: { rows: dishRows },
};

test('appliances: minDepth niche and capacity held by enough models', () => {
  const r = fitAppliances({ width: 60, height: 82, depth: 55, group: 'incasso' }, dishCfg);
  const c = r.categories[0];
  assert.equal(c.comfy, 15, 'the 57 cm deep sheet (door included) still fits a 55 cm niche');
  assert.equal(CAP_MIN_MODELS, 10);
  assert.equal(c.maxCapComfy, 14, 'only 3 models have 16 place settings');
  assert.deepEqual([r.level, r.few], ['ok', false]);
  assert.equal(fitAppliances({ width: 60, height: 82, depth: 54, group: 'incasso' }, dishCfg).level, 'bad');
  const free = fitAppliances({ width: 60, height: 85, depth: 58, group: 'libero' }, dishCfg);
  assert.equal(free.best, null, 'free-standing still uses the model depth');
  assert.equal(fitAppliances({ width: 60, height: 85, depth: 60, group: 'libero' }, dishCfg).categories[0].maxCapComfy, 0, 'fewer than 10 models: no "fino a"');
});

// Audit 2026-12-21 (T-11, T-12, T-13, T-20), with the real data.
test('robustMax: enough models per capacity, else the capacity 10 models reach, else nothing', () => {
  assert.equal(robustMax(new Map([[12, 1], [9, 2], [8, 40]])), 8, 'one 12 kg sheet does not count');
  assert.equal(robustMax(new Map([[9, 6], [8, 4], [7, 5]])), 8, 'no single capacity has 10: 6 + 4 models reach 8');
  assert.equal(robustMax(new Map([[12, 3]])), 0, 'fewer than CAP_MIN_MODELS fit: no "fino a"');
  assert.equal(robustMax(new Map()), 0);
});

test('unpackRows: columns back to rows; rows pass through', () => {
  assert.deepEqual(unpackRows({ cols: [[60, 70], [55, 60], ['a', 'b']] }), [[60, 55, 'a'], [70, 60, 'b']]);
  const rows = [[1, 2]];
  assert.equal(unpackRows({ rows }), rows);
  assert.deepEqual(unpackRows({}), []);
});

const washerReal = item('washer');
const dishReal = item('dishwasher');

test('T-11: washer 60 × 45 and 60 × 50 under a worktop: up to 8–9 kg, not 12', () => {
  for (const [depth, kg] of [[45, 8], [50, 9]]) {
    const r = fitWashers({ width: 60, depth, height: 90 }, washerReal);
    assert.equal(r.level, 'warn');
    assert.equal(r.few, false);
    const tightKg = Math.max(0, ...r.categories.filter((c) => c.id !== 'alto').map((c) => c.maxKgTight));
    assert.equal(tightKg, kg, `60 × ${depth}`);
  }
});

test('T-12: dishwasher built-in 59 × 55 × 80: a few odd sheets, not a 60 cm fit', () => {
  const r = fitAppliances({ width: 59, depth: 55, height: 80, group: 'incasso' }, dishReal);
  assert.equal(r.few, true);
  assert.equal(r.level, 'warn');
  const c = r.categories.find((x) => x.id === r.best?.id);
  assert.ok(c && c.comfy < CAP_MIN_MODELS);
  assert.equal(c?.maxCapComfy, 0, 'no "fino a N coperti"');
  const std = fitAppliances({ width: 60, depth: 57, height: 82, group: 'incasso' }, dishReal);
  assert.deepEqual([std.best?.id, std.level, std.few], ['incasso-60', 'ok', false]);
});

test('T-13: 90 × 190 and 80 × 200 beds; 90 × 200 is "Singolo largo lungo"', () => {
  assert.deepEqual([bedSize('singolo-largo')?.width, bedSize('singolo-largo')?.length, bedSize('singolo-largo')?.label], [90, 190, 'Singolo largo']);
  assert.deepEqual([bedSize('singolo-200')?.width, bedSize('singolo-200')?.length, bedSize('singolo-200')?.label], [80, 200, 'Singolo lungo']);
  const ids = bed.sizes.map((/** @type {{id: string}} */ s) => s.id);
  assert.equal(new Set(ids).size, ids.length, 'unique ids');
});

test('T-20: hinged door as wide as the passage touches the bed: never "comodo"', () => {
  const cfg = item('wardrobe');
  const run = (/** @type {number} */ room, /** @type {number} */ doorWidth) => checkWardrobe({ roomDepth: room, bedLength: 200, wardrobeDepth: 60, doors: 'battente', doorWidth }, cfg);
  const equal = run(350, 90);
  assert.deepEqual([equal.passage, equal.doorsOpen, equal.doorTouches, equal.level], [90, true, true, 'warn']);
  // T-28: passage 90; a wide open door must leave 25 cm in front of it.
  assert.deepEqual([90, 89, 80, 66, 65, 55, 45].map((d) => run(350, d).level), ['warn', 'warn', 'warn', 'warn', 'ok', 'ok', 'ok']);
  assert.deepEqual([run(350, 89).openGap, run(350, 89).need, run(350, 89).missing], [1, 114, 24]);
  assert.deepEqual([run(340, 55).level, run(339, 55).level, run(340, 60).level], ['ok', 'warn', 'warn']);
  assert.deepEqual([run(350, 95).openGap, run(350, 95).doorsOpen, run(350, 95).level], [-5, false, 'bad']);
  const usual = run(350, 50);
  assert.deepEqual([usual.doorTouches, usual.level], [false, 'ok']);
});

test('realBedsFit checks each study bed of the chosen mattress with its own outer size (I-06)', () => {
  const room = { roomWidth: 300, roomDepth: 300, placement: /** @type {const} */ ('testata') };
  const rows = [
    [160, 190, 170, 200], // sides 65, foot 100: comfortable
    [160, 190, 185, 230], // sides 57.5, foot 70: tight
    [160, 190, 194, 250], // foot 50, sides 53: tight
    [160, 190, 200, 260], // foot 40: no
    [160, 200, 170, 210], // other mattress: not counted
  ];
  assert.deepEqual(realBedsFit(room, bedSize('matrimoniale'), rows, bedCfg), { total: 4, ok: 1, warn: 2, bad: 1 });
  assert.deepEqual(realBedsFit(room, bedSize('singolo'), rows, bedCfg), { total: 0, ok: 0, warn: 0, bad: 0 });
  // Real data, 292 × 269 room: the estimate of this size (contenitore, 176 × 209) is tight, like the real beds (D-1).
  const cfg = { frame: (/** @type {any} */ b) => frameAllowance(bed.frame, 'contenitore', b), thresholds: bed.thresholds, legal: bed.legal };
  const real = realBedsFit({ roomWidth: 292, roomDepth: 269, placement: 'testata' }, bedSize('matrimoniale'), bed.frame.real.rows, cfg);
  assert.deepEqual(real, { total: 19, ok: 0, warn: 12, bad: 7 });
  const estimate = checkBed({ roomWidth: 292, roomDepth: 269, placement: 'testata', bed: matr }, cfg);
  assert.deepEqual([estimate.footprint, estimate.level], [{ width: 176, length: 209 }, 'warn']);
});

test('chair and table: seat–top gap levels follow the sourced thresholds', () => {
  const cfg = { gap: chair.gap, thigh: chair.thigh };
  assert.deepEqual([chair.gap.warn, chair.gap.ok, chair.gap.high], [25, 30, 35]);
  const r = (/** @type {number} */ t, /** @type {number} */ s) => checkChairTable({ table: t, seat: s }, cfg);
  assert.deepEqual([r(75, 45).gap, r(75, 45).gapKind, r(75, 45).level], [30, 'ok', 'ok']);
  assert.deepEqual([r(80, 45).gapKind, r(80, 45).level], ['ok', 'ok']); // 35: still standard
  assert.deepEqual([r(80.5, 45).gapKind, r(80.5, 45).level], ['high', 'warn']);
  assert.deepEqual([r(74.5, 45).gapKind, r(74.5, 45).level], ['tight', 'warn']);
  assert.deepEqual([r(70, 45).gapKind, r(70, 45).level], ['tight', 'warn']); // 25: lower end of 25–30
  assert.deepEqual([r(69.5, 45).gapKind, r(69.5, 45).level], ['low', 'bad']);
  assert.equal(r(110, 75).level, 'ok'); // bar counter and stool
  assert.equal(r(75, 45).thigh, null);
  assert.equal(r(75, 45).arms, null);
});

test('chair and table: space under the apron and armrests', () => {
  const cfg = { gap: chair.gap, thigh: chair.thigh };
  const fine = checkChairTable({ table: 76, seat: 46, under: 68, arms: 66 }, cfg);
  assert.deepEqual([fine.thigh, fine.arms, fine.armsKnownEdge, fine.level], [22, 2, true, 'warn']);
  const arms = checkChairTable({ table: 76, seat: 46, under: 68, arms: 68 }, cfg);
  assert.deepEqual([arms.arms, arms.level], [0, 'warn']); // touching = does not slide under
  const legs = checkChairTable({ table: 76, seat: 46, under: 46 }, cfg);
  assert.deepEqual([legs.thigh, legs.level], [0, 'bad']);
  const top = checkChairTable({ table: 75, seat: 45, arms: 74.5 }, cfg);
  assert.deepEqual([top.arms, top.armsKnownEdge, top.level], [0.5, false, 'ok']);
});

test('T-26: less than 25 cm between the seat and the edge under the table is never "comodo"', () => {
  const at = (/** @type {number} */ under) => checkChairTable({ table: 75, seat: 45, under }, { gap: chair.gap, thigh: chair.thigh }).level;
  assert.deepEqual([45, 46, 50, 69.9, 70].map(at), ['bad', 'warn', 'warn', 'warn', 'ok']);
});

test('T-27: a standard mattress a few cm too big is named when it is the nearest', () => {
  const near = (/** @type {number} */ w, /** @type {number} */ l) => nearestLarger({ frameWidth: w, frameLength: l }, mattress.sizes, mattress.tolerance.cm);
  assert.deepEqual([near(159, 190)?.size.id, near(159, 190)?.overWidth, near(159, 190)?.overLength], ['160x190', 1, 0]);
  assert.equal(near(190, 159)?.size.id, '160x190');
  assert.equal(near(79, 189)?.size.id, '80x190');
  assert.equal(near(156, 197)?.size.id, '160x200');
  assert.equal(near(150, 190), null);
  assert.equal(near(180, 200), null);
});

test('D-1: allowance of the mattress size from 8 study beds, else the median of all sizes', () => {
  const of = (/** @type {string} */ type, /** @type {number} */ width, /** @type {number} */ length) => Object.values(frameAllowance(bed.frame, type, { width, length }));
  assert.deepEqual(of('contenitore', 160, 190), [16, 19, 8]);
  assert.deepEqual(of('contenitore', 160, 200), [14, 9, 18]);
  assert.deepEqual(of('contenitore', 180, 200), [12, 9, 0]); // 6 beds only
  assert.deepEqual(of('contenitore', 80, 190), [12, 9, 0]);
  assert.deepEqual(of('imbottito', 160, 190), [34, 20, 10]);
});
