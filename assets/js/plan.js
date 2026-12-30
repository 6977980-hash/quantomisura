// @ts-check
/**
 * Pure geometry for the room planner (/progettare-camera-da-letto/). No DOM here (unit-tested in Node).
 * All lengths in cm. Room origin = top-left corner of the drawing, x to the right, y down.
 * The passage rules are not repeated here: evaluatePlan() gets the "Ci sta?" functions from calc.js
 * (levelFor, checkWardrobe, bedroomArea), so the planner and the tool always give the same colour.
 */

/** @typedef {import('./calc.js').Level} Level */
/** @typedef {import('./calc.js').Threshold} Threshold */
/** @typedef {'n' | 'e' | 's' | 'w'} Dir */
/** @typedef {{ x: number, y: number, w: number, h: number }} Rect */
/** @typedef {{ w: number, d: number }} Room */

/**
 * A piece of furniture. w = width along its front, d = depth; rot turns it clockwise in 90° steps.
 * At rot 0 the front faces down in the drawing (bed: foot down, head against the top wall).
 * x, y = top-left corner of the turned footprint.
 *
 * @typedef {object} Furniture
 * @property {string} id
 * @property {'bed' | 'nightstand' | 'wardrobe' | 'desk' | 'chest' | 'sofa' | 'table' | 'radiator'} kind
 * @property {string} label
 * @property {number} x
 * @property {number} y
 * @property {number} w
 * @property {number} d
 * @property {0 | 90 | 180 | 270} rot
 * @property {string} [size] Bed: size id in bed.json (kept in the plan code).
 * @property {number} [mattress] Bed: mattress width (cm), for the legal room size note.
 * @property {'battente' | 'scorrevole'} [doors] Wardrobe doors.
 * @property {number} [leaf] Wardrobe: width of one hinged door leaf (cm).
 */

/**
 * The room door (opening into the room) or a window, on a wall. pos = distance of the opening from the left end
 * (top and bottom walls) or the top end (left and right walls); hinge at the start or the end of the opening.
 *
 * @typedef {object} Door
 * @property {string} id
 * @property {'door' | 'window'} kind
 * @property {string} label
 * @property {Dir} wall
 * @property {number} pos
 * @property {number} w
 * @property {'start' | 'end'} hinge Door only.
 * @property {number} [clear] Door: clear opening (luce netta) typed by the user, never more than the leaf w.
 */

/** @typedef {Furniture | Door} Item */

/**
 * @typedef {object} PlanRules Functions from calc.js.
 * @property {(cm: number, t: Threshold) => Level} levelFor
 * @property {(input: { roomDepth: number, bedLength: number, wardrobeDepth: number, doors: 'battente' | 'scorrevole', doorWidth: number }, cfg: any) => { level: Level, doorTouches: boolean, doorsOpen: boolean, need: number }} checkWardrobe
 * @property {(w: number, d: number, bedWidth: number, legal: any) => { area: number, belowOne: boolean, belowTwo: boolean }} bedroomArea
 */

/**
 * @typedef {object} PlanConfig Thresholds from data/items/*.json.
 * @property {{ side: Threshold, foot: Threshold }} bed
 * @property {any} wardrobe data/items/wardrobe.json
 * @property {Record<string, Threshold>} front Free space in front of a desk (chair), chest (drawers), sofa and radiator.
 * @property {Threshold} table Free space around a dining table (chairs).
 * @property {any} legal bed.json "legal"
 * @property {{ small: number }} [door] Smallest standard door leaf (door.json).
 */

/**
 * One result row. kind: what was checked; dir: where the passage is (drawing directions); cm: free space.
 * 'route' (no way from the door) is added by planner.js, see planner-route.js.
 *
 * @typedef {object} Check
 * @property {'outside' | 'overlap' | 'openings' | 'door' | 'side' | 'foot' | 'wall' | 'front' | 'blocked' | 'window' | 'route' | 'narrow'} kind
 * @property {Level | null} level null = information only (side against the wall).
 * @property {Item} item
 * @property {Item} [other] Overlap / door: the other item.
 * @property {Dir} [dir]
 * @property {number} [cm]
 * @property {Rect} [zone] Passage area to colour in the drawing.
 * @property {boolean} [wall] kind 'wall': true = the room wall, false = another piece of furniture.
 * @property {boolean} [doorTouches] Wardrobe: an open hinged door reaches the furniture in front.
 */

/** Gaps up to this size count as "against the wall / furniture", not as a passage (cm). */
export const AGAINST = 5;
/** A nightstand that ends within this distance from the head of the bed stands beside the head (cm). */
const HEAD = 70;
/** Tolerance for rounding (cm). */
const EPS = 0.5;

/** Front direction for rot 0, 90, 180, 270 (clockwise). @type {Dir[]} */
const FRONT = ['s', 'w', 'n', 'e'];

/** Depth of the strip where a window can be grabbed (cm). */
const WINDOW_GRAB = 20;

/** Round to one decimal. @param {number} n */
const r1 = (n) => Math.round(n * 10) / 10;

/**
 * Doors and windows sit on a wall, everything else stands in the room.
 * @param {Item} item
 * @returns {item is Door}
 */
export function onWall(item) {
  return item.kind === 'door' || item.kind === 'window';
}

/**
 * Length of a wall.
 * @param {Dir} wall
 * @param {Room} room
 */
export const wallLength = (wall, room) => (wall === 'n' || wall === 's' ? room.w : room.d);

/**
 * Area of the room in front of a door or window, depth cm deep.
 * @param {Door} item
 * @param {Room} room
 * @param {number} depth
 * @returns {Rect}
 */
export function wallStrip({ wall, pos, w }, room, depth) {
  return wall === 'n' || wall === 's'
    ? { x: pos, y: wall === 'n' ? 0 : room.d - depth, w, h: depth }
    : { x: wall === 'w' ? 0 : room.w - depth, y: pos, w: depth, h: w };
}

/**
 * Turned footprint of a piece of furniture, the swing square of a door, or the wall strip of a window.
 *
 * @param {Item} item
 * @param {Room} room
 * @returns {Rect}
 */
export function footprint(item, room) {
  if (onWall(item)) return wallStrip(item, room, item.kind === 'door' ? item.w : WINDOW_GRAB);
  const turned = item.rot === 90 || item.rot === 270;
  return { x: item.x, y: item.y, w: turned ? item.d : item.w, h: turned ? item.w : item.d };
}

/**
 * Direction the front of a piece of furniture faces (bed: the foot).
 * @param {Furniture} item
 * @returns {Dir}
 */
export function frontDir(item) {
  return FRONT[(item.rot / 90) % 4];
}

/**
 * The two long sides of a bed (perpendicular to the front).
 * @param {Furniture} item
 * @returns {[Dir, Dir]}
 */
export function sideDirs(item) {
  const f = frontDir(item);
  return f === 'n' || f === 's' ? ['w', 'e'] : ['n', 's'];
}

/**
 * Does this rectangle stand beside the head of the bed (its normal place for a nightstand)?
 * @param {Rect} o
 * @param {Rect} r Footprint of the bed.
 * @param {Dir} foot Direction the foot of the bed faces.
 */
function besideHead(o, r, foot) {
  return { s: o.y + o.h - r.y, n: r.y + r.h - o.y, e: o.x + o.w - r.x, w: r.x + r.w - o.x }[foot] <= HEAD;
}

/**
 * Overlap area of two rectangles (0 = touching or apart).
 * @param {Rect} a
 * @param {Rect} b
 */
export function overlapArea(a, b) {
  const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
  const h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
  return w > EPS && h > EPS ? w * h : 0;
}

/**
 * Door swing: hinge point, radius (= door width) and the square the leaf sweeps inside the room.
 *
 * @param {Door} door
 * @param {Room} room
 * @returns {{ hinge: { x: number, y: number }, free: { x: number, y: number }, r: number, box: Rect }}
 */
export function doorSwing(door, room) {
  const r = door.w;
  const a = door.pos;
  const b = door.pos + door.w;
  const h = door.hinge === 'start' ? a : b;
  const f = door.hinge === 'start' ? b : a;
  const box = wallStrip(door, room, r);
  /** @param {number} t */
  const at = (t) => ({ n: { x: t, y: 0 }, s: { x: t, y: room.d }, w: { x: 0, y: t }, e: { x: room.w, y: t } })[door.wall];
  return { hinge: at(h), free: at(f), r, box };
}

/**
 * Does the opening door leaf hit this rectangle? (quarter circle around the hinge)
 *
 * @param {Door} door
 * @param {Room} room
 * @param {Rect} rect
 */
export function swingHits(door, room, rect) {
  const { hinge, r, box } = doorSwing(door, room);
  const x1 = Math.max(rect.x, box.x);
  const x2 = Math.min(rect.x + rect.w, box.x + box.w);
  const y1 = Math.max(rect.y, box.y);
  const y2 = Math.min(rect.y + rect.h, box.y + box.h);
  if (x2 - x1 <= EPS || y2 - y1 <= EPS) return false;
  const cx = Math.min(Math.max(hinge.x, x1), x2);
  const cy = Math.min(Math.max(hinge.y, y1), y2);
  return Math.hypot(cx - hinge.x, cy - hinge.y) < r - EPS;
}

/**
 * Free space from one side of a rectangle to the nearest wall or obstacle in that direction.
 * Only obstacles that face this side (overlap on the other axis) count.
 *
 * @param {Rect} r
 * @param {Dir} dir
 * @param {Room} room
 * @param {Rect[]} obstacles
 * @returns {{ cm: number, wall: boolean, zone: Rect }}
 */
export function gapFrom(r, dir, room, obstacles) {
  const vertical = dir === 'n' || dir === 's';
  const lo = vertical ? r.x : r.y;
  const hi = vertical ? r.x + r.w : r.y + r.h;
  /** @type {Record<Dir, number>} */
  const edge = { n: r.y, s: r.y + r.h, w: r.x, e: r.x + r.w };
  /** @type {Record<Dir, number>} */
  const wall = { n: 0, s: room.d, w: 0, e: room.w };
  const sign = dir === 's' || dir === 'e' ? 1 : -1;
  let cm = (wall[dir] - edge[dir]) * sign;
  let isWall = true;
  for (const o of obstacles) {
    const olo = vertical ? o.x : o.y;
    const ohi = vertical ? o.x + o.w : o.y + o.h;
    if (Math.min(hi, ohi) - Math.max(lo, olo) <= EPS) continue;
    /** @type {Record<Dir, number>} */
    const near = { n: o.y + o.h, s: o.y, w: o.x + o.w, e: o.x };
    const d = (near[dir] - edge[dir]) * sign;
    /** @type {Record<Dir, number>} */
    const far = { n: o.y, s: o.y + o.h, w: o.x, e: o.x + o.w };
    // Also a piece that overlaps this one and sticks out on this side: no free space there.
    if (d < cm && (d >= -EPS || (far[dir] - edge[dir]) * sign > EPS)) {
      cm = Math.max(0, d);
      isWall = false;
    }
  }
  cm = r1(Math.max(0, cm));
  const zone = vertical
    ? { x: r.x, y: dir === 's' ? edge.s : edge.n - cm, w: r.w, h: cm }
    : { x: dir === 'e' ? edge.e : edge.w - cm, y: r.y, w: cm, h: r.h };
  return { cm, wall: isWall, zone };
}

/**
 * Keep a rectangle inside the room (moves it, never resizes it).
 * @param {Rect} r
 * @param {Room} room
 * @returns {{ x: number, y: number }}
 */
export function clampInto(r, room) {
  return {
    x: Math.min(Math.max(0, r.x), Math.max(0, room.w - r.w)),
    y: Math.min(Math.max(0, r.y), Math.max(0, room.d - r.h)),
  };
}

/**
 * Room size changed: pieces against the right or bottom wall stay against it, everything is kept inside.
 * @param {Item[]} items Changed in place.
 * @param {Room} from
 * @param {Room} to
 */
export function resizeRoom(items, from, to) {
  for (const item of items) {
    if (onWall(item)) {
      item.pos = Math.min(item.pos, Math.max(0, wallLength(item.wall, to) - item.w));
      continue;
    }
    const r = footprint(item, from);
    if (r.x > AGAINST && r.x + r.w >= from.w - AGAINST) r.x += to.w - from.w;
    if (r.y > AGAINST && r.y + r.h >= from.d - AGAINST) r.y += to.d - from.d;
    Object.assign(item, clampInto(r, to));
  }
}

/**
 * Snap a dragged rectangle to the walls and to the edges of other furniture when it is within tol cm,
 * otherwise to whole centimetres.
 *
 * @param {Rect} r
 * @param {Room} room
 * @param {Rect[]} others
 * @param {number} tol
 * @returns {{ x: number, y: number }}
 */
export function snapRect(r, room, others, tol) {
  const xs = [0, room.w];
  const ys = [0, room.d];
  for (const o of others) {
    xs.push(o.x, o.x + o.w);
    ys.push(o.y, o.y + o.h);
  }
  /** @param {number} start @param {number} size @param {number[]} lines */
  const best = (start, size, lines) => {
    let out = Math.round(start);
    let dist = tol;
    for (const l of lines) {
      for (const cand of [l, l - size]) {
        const d = Math.abs(cand - start);
        if (d < dist) {
          dist = d;
          out = cand;
        }
      }
    }
    return out;
  };
  return { x: best(r.x, r.w, xs), y: best(r.y, r.h, ys) };
}

/**
 * Door dragged to a point: nearest wall, opening centred on the point, kept inside the wall.
 *
 * @param {{ x: number, y: number }} p
 * @param {number} width Door width (cm).
 * @param {Room} room
 * @returns {{ wall: Dir, pos: number }}
 */
export function doorAt(p, width, room) {
  /** @type {[Dir, number][]} */
  const dists = [['n', p.y], ['s', room.d - p.y], ['w', p.x], ['e', room.w - p.x]];
  dists.sort((a, b) => a[1] - b[1]);
  const wall = dists[0][0];
  const len = wallLength(wall, room);
  const along = wall === 'n' || wall === 's' ? p.x : p.y;
  return { wall, pos: Math.round(Math.min(Math.max(0, along - width / 2), Math.max(0, len - width))) };
}

/**
 * Turn a piece of furniture 90° clockwise around its centre, kept inside the room.
 * @param {Furniture} item
 * @param {Room} room
 * @returns {Furniture}
 */
export function rotate(item, room) {
  const before = footprint(item, room);
  const rot = /** @type {Furniture['rot']} */ ((item.rot + 90) % 360);
  const cx = before.x + before.w / 2;
  const cy = before.y + before.h / 2;
  const after = footprint({ ...item, rot }, room);
  const pos = clampInto({ ...after, x: Math.round(cx - after.w / 2), y: Math.round(cy - after.h / 2) }, room);
  return { ...item, rot, ...pos };
}

/**
 * Check a whole plan: furniture outside the room or overlapping, doors and windows wider than their wall or
 * on top of each other (a warning: a high window can be above a door), a door that hits something, and the
 * passages with the same thresholds as the "Ci sta?" tool (bed sides and foot, wardrobe front, around a table),
 * plus the space in front of desk, chest, sofa and radiator and a wardrobe that covers a window.
 *
 * @param {Room} room
 * @param {Item[]} items
 * @param {PlanConfig} cfg
 * @param {PlanRules} rules
 * @returns {{ level: Level, checks: Check[], area: { area: number, belowOne: boolean, belowTwo: boolean } }}
 */
export function evaluatePlan(room, items, cfg, rules) {
  /** @type {Check[]} */
  const checks = [];
  const furniture = /** @type {Furniture[]} */ (items.filter((i) => !onWall(i)));
  const doors = /** @type {Door[]} */ (items.filter((i) => i.kind === 'door'));
  const rects = new Map(items.map((i) => [i.id, footprint(i, room)]));
  const rectOf = (/** @type {Item} */ i) => /** @type {Rect} */ (rects.get(i.id));

  for (const f of furniture) {
    const r = rectOf(f);
    if (r.x < -EPS || r.y < -EPS || r.x + r.w > room.w + EPS || r.y + r.h > room.d + EPS) {
      checks.push({ kind: 'outside', level: 'bad', item: f });
    }
  }
  for (let i = 0; i < furniture.length; i++) {
    for (let j = i + 1; j < furniture.length; j++) {
      if (overlapArea(rectOf(furniture[i]), rectOf(furniture[j])) > 0) {
        checks.push({ kind: 'overlap', level: 'bad', item: furniture[i], other: furniture[j] });
      }
    }
  }
  const openings = items.filter(onWall);
  // An opening wider than its wall is an error: what it would hit or what stands in front means nothing yet.
  const fits = (/** @type {Door} */ o) => o.w <= wallLength(o.wall, room);
  openings.forEach((a, i) => {
    if (!fits(a)) checks.push({ kind: 'outside', level: 'bad', item: a });
    for (const b of openings.slice(i + 1)) {
      if (a.wall === b.wall && Math.min(a.pos + a.w, b.pos + b.w) - Math.max(a.pos, b.pos) > EPS) checks.push({ kind: 'openings', level: 'warn', item: a, other: b });
    }
  });
  for (const w of openings.filter((i) => i.kind === 'window' && fits(i))) {
    // Only a wardrobe is tall enough to cover a window; each of the two leaves is half the window wide.
    const area = wallStrip(w, room, w.w / 2);
    const other = furniture.find((f) => f.kind === 'wardrobe' && overlapArea(area, rectOf(f)) > 0);
    checks.push({ kind: 'window', level: other ? 'warn' : 'ok', item: w, other });
  }
  for (const d of doors.filter(fits)) {
    const hit = furniture.find((f) => swingHits(d, room, rectOf(f)));
    checks.push(hit ? { kind: 'door', level: 'bad', item: d, other: hit } : { kind: 'door', level: 'ok', item: d });
    // The leaf swings, but people pass through the clear opening: use it when it is known.
    const way = d.clear || d.w;
    if (way < cfg.bed.side.warn) checks.push({ kind: 'narrow', level: 'warn', item: d, cm: way });
    else if (!d.clear && cfg.door && d.w < cfg.door.small) checks.push({ kind: 'narrow', level: null, item: d });
  }

  for (const f of furniture) {
    const r = rectOf(f);
    const others = furniture.filter((o) => o !== f).map(rectOf);
    if (f.kind === 'bed' || f.kind === 'table') {
      const isBed = f.kind === 'bed';
      // A nightstand beside the head is not in the way of the passage along the bed; anywhere else it is.
      const inWay = isBed ? furniture.filter((o) => o !== f && !(o.kind === 'nightstand' && besideHead(rectOf(o), r, frontDir(f)))).map(rectOf) : others;
      const sides = (isBed ? sideDirs(f) : FRONT).map((dir) => ({ dir, ...gapFrom(r, dir, room, inWay) }));
      const forTwo = isBed && (f.mattress || f.w) >= cfg.legal.twoPeopleMinWidth;
      const free = sides.filter((s) => s.cm > AGAINST);
      if (!free.length) checks.push({ kind: 'blocked', level: 'bad', item: f });
      for (const s of sides) {
        // A bed for two against the wall is a choice; furniture that closes one of its sides is worth a warning.
        if (s.cm <= AGAINST) checks.push({ kind: 'wall', level: forTwo && !s.wall && free.length ? 'warn' : null, item: f, dir: s.dir, cm: s.cm, wall: s.wall });
        else checks.push({ kind: 'side', level: rules.levelFor(s.cm, isBed ? cfg.bed.side : cfg.table), item: f, dir: s.dir, cm: s.cm, zone: s.zone });
      }
      if (!isBed) continue;
      const dir = frontDir(f);
      const foot = gapFrom(r, dir, room, others);
      checks.push({ kind: 'foot', level: rules.levelFor(foot.cm, cfg.bed.foot), item: f, dir, cm: foot.cm, zone: foot.zone });
    } else if (f.kind === 'wardrobe' || cfg.front[f.kind]) {
      const dir = frontDir(f);
      const g = gapFrom(r, dir, room, others);
      if (g.cm <= AGAINST) {
        checks.push({ kind: 'front', level: 'bad', item: f, dir, cm: g.cm, zone: g.zone });
      } else if (f.kind !== 'wardrobe') {
        checks.push({ kind: 'front', level: rules.levelFor(g.cm, cfg.front[f.kind]), item: f, dir, cm: g.cm, zone: g.zone });
      } else {
        const res = rules.checkWardrobe(
          { roomDepth: g.cm + f.d, bedLength: 0, wardrobeDepth: f.d, doors: f.doors || 'battente', doorWidth: f.leaf || cfg.wardrobe.doorWidth.cm },
          cfg.wardrobe,
        );
        checks.push({ kind: 'front', level: res.level, item: f, dir, cm: g.cm, zone: g.zone, doorTouches: res.doorTouches });
      }
    }
  }

  const levels = /** @type {Level[]} */ (checks.map((c) => c.level).filter((l) => l !== null));
  const level = levels.includes('bad') ? 'bad' : levels.includes('warn') ? 'warn' : 'ok';
  const bedWidth = Math.max(0, ...furniture.map((f) => (f.kind === 'bed' ? f.mattress || f.w : 0)));
  return { level, checks, area: rules.bedroomArea(room.w, room.d, bedWidth, cfg.legal) };
}

/** One letter per kind in the plan code. @type {Record<string, Item['kind']>} */
const CODES = { b: 'bed', n: 'nightstand', a: 'wardrobe', s: 'desk', k: 'chest', d: 'sofa', t: 'table', r: 'radiator', p: 'door', f: 'window' };

/**
 * Plan as a short text, for the browser storage and the share link: "350x400_b,89,0,172,199,0,matrimoniale_…".
 * Furniture: letter, x, y, w, d, rot (+ bed size id; + wardrobe doors b/s and leaf). Door, window: letter, wall, pos, w, hinge s/e (+ clear opening of a door).
 *
 * @param {Room} room
 * @param {Item[]} items
 */
export function encodePlan(room, items) {
  const rows = items.map((i) => {
    const code = Object.keys(CODES).find((k) => CODES[k] === i.kind);
    if (onWall(i)) return [code, i.wall, r1(i.pos), i.w, i.hinge[0], ...(i.clear ? [i.clear] : [])].join();
    const row = [code, r1(i.x), r1(i.y), i.w, i.d, i.rot];
    if (i.kind === 'bed') row.push(i.size || '');
    if (i.kind === 'wardrobe') row.push(i.doors === 'scorrevole' ? 's' : 'b', i.leaf || '');
    return row.join();
  });
  return [`${room.w}x${room.d}`, ...rows].join('_');
}

/**
 * Read a plan code. It comes from a link anybody can edit: every value is checked, wrong rows are dropped,
 * pieces are put back inside the room. Items have no label yet.
 *
 * @param {string} text
 * @param {number} max Most items to read.
 * @returns {{ room: Room, items: Item[] } | null} null = not a plan.
 */
export function decodePlan(text, max) {
  const [head, ...rows] = text.split('_');
  const [w, d] = head.split('x').map(Number);
  /** @param {number} n @param {number} lo @param {number} hi */
  const within = (n, lo, hi) => n >= lo && n <= hi;
  if (!within(w, 100, 2000) || !within(d, 100, 2000)) return null;
  const room = { w, d };
  /** @type {Item[]} */
  const items = [];
  for (const row of rows.slice(0, max)) {
    const f = row.split(',');
    const kind = Object.hasOwn(CODES, f[0]) ? CODES[f[0]] : null;
    const n = f.map(Number);
    const id = `i${items.length}`;
    if (kind === 'door' || kind === 'window') {
      const wall = /** @type {Dir} */ (f[1]);
      if (!FRONT.includes(wall) || !within(n[3], 10, 600) || !within(n[2], 0, 2000)) continue;
      items.push({ id, kind, label: '', wall, pos: Math.min(n[2], Math.max(0, wallLength(wall, room) - n[3])), w: n[3], hinge: f[4] === 'e' ? 'end' : 'start', ...(kind === 'door' && within(n[5], 10, n[3]) ? { clear: n[5] } : {}) });
    } else if (kind && n.slice(1, 3).every((v) => within(v, 0, 2000)) && n.slice(3, 5).every((v) => within(v, 10, 600)) && [0, 90, 180, 270].includes(n[5])) {
      /** @type {Furniture} */
      const item = { id, kind, label: '', x: n[1], y: n[2], w: n[3], d: n[4], rot: /** @type {Furniture['rot']} */ (n[5]) };
      if (kind === 'bed') item.size = f[6];
      if (kind === 'wardrobe') {
        item.doors = f[6] === 's' ? 'scorrevole' : 'battente';
        if (within(n[7], 10, 600)) item.leaf = n[7];
      }
      items.push({ ...item, ...clampInto(footprint(item, room), room) });
    }
  }
  return { room, items };
}
