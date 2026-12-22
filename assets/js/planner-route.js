// @ts-check
/**
 * Room planner: can you walk from the door to every piece? Kept apart from plan.js so that the first load of the page
 * stays inside the JS budget: imported when the plan is no longer the example (import map: "qm-plan-route").
 * Pure, no DOM; the plan.js functions are passed in as `geo`.
 */

/** @typedef {import('./plan.js').Item} Item */
/** @typedef {import('./plan.js').Door} Door */
/** @typedef {import('./plan.js').Room} Room */
/** @typedef {import('./plan.js').Rect} Rect */
/** @typedef {Pick<typeof import('./plan.js'), 'footprint' | 'onWall'>} Geo */

/** Tolerance for rounding (cm). */
const EPS = 0.5;

/** Round to one decimal. @param {number} n */
const r1 = (n) => Math.round(n * 10) / 10;

/**
 * Pieces nobody can walk to from a door, and doors cut off from the rest of the room. A person as wide as the
 * narrowest accepted passage must reach one side of each bed and table and the front of the others.
 * The centre of the person moves on the lines where the furniture grown by half a person begins and ends, and
 * halfway between them. Without a door: nothing to check.
 *
 * @param {Room} room
 * @param {Item[]} items
 * @param {ReturnType<import('./plan.js').evaluatePlan>} res Evaluation of the same items (its zones are the places to reach).
 * @param {number} body Width of the person (cm).
 * @param {Geo} geo
 * @param {boolean} [round] false = a square person: strict and fast, for the proposals. true = a round one, that also
 *   passes diagonally between two corners: finer lines, so a plan is never blamed for a passage that exists.
 * @returns {Item[]}
 */
export function cutOff(room, items, res, body, geo, round = false) {
  const half = body / 2;
  const doors = /** @type {Door[]} */ (items.filter((i) => i.kind === 'door'));
  if (!doors.length) return [];
  const solid = items.filter((i) => !geo.onWall(i)).map((i) => geo.footprint(i, room));
  /** Places to reach: any one zone of each piece. @type {Map<Item, Rect[]>} */
  const goals = new Map();
  for (const c of res.checks) if (c.zone && c.item.kind !== 'radiator' && c.kind !== 'foot') goals.set(c.item, [...(goals.get(c.item) || []), c.zone]);
  const zones = [...goals.values()].flat();
  /** @param {number} v @param {number} len */
  const inside = (v, len) => Math.min(Math.max(half, v), Math.max(half, len - half));
  const starts = doors.map((d) => {
    const m = d.pos + d.w / 2;
    return { n: [m, 0], s: [m, room.d], w: [0, m], e: [room.w, m] }[d.wall];
  });
  const step = Math.max(2, room.w / 200, room.d / 200);
  /** @param {number[]} list @param {number} len */
  const axis = (list, len) => {
    if (round) for (let v = half; v < len; v += step) list.push(v);
    const on = [...new Set([0, len, ...list].map((v) => r1(inside(v, len))))].sort((a, b) => a - b);
    return on.flatMap((v, i) => (i ? [(on[i - 1] + v) / 2, v] : [v]));
  };
  const xs = axis([...solid, ...zones].flatMap((r) => [r.x - half, r.x, r.x + r.w, r.x + r.w + half]).concat(starts.map((s) => s[0])), room.w);
  const ys = axis([...solid, ...zones].flatMap((r) => [r.y - half, r.y, r.y + r.h, r.y + r.h + half]).concat(starts.map((s) => s[1])), room.d);
  /** @param {number} i @param {number} j */
  const free = (i, j) => solid.every((r) => {
    const dx = Math.max(r.x - xs[i], xs[i] - r.x - r.w, 0);
    const dy = Math.max(r.y - ys[j], ys[j] - r.y - r.h, 0);
    // Past a corner: the lines are not exactly on the diagonal, hence the wider tolerance.
    return round && dx && dy ? Math.hypot(dx, dy) > half - 1.5 : Math.max(dx, dy) > half - 0.2;
  });
  /** @param {number[]} list @param {number} v */
  const near = (list, v) => list.reduce((best, x, i) => (Math.abs(x - v) < Math.abs(list[best] - v) ? i : best), 0);
  const seen = new Set();
  /** @type {number[][]} */
  const queue = [];
  /** @param {number} i @param {number} j */
  const visit = (i, j) => {
    const id = j * xs.length + i;
    if (i < 0 || j < 0 || i >= xs.length || j >= ys.length || seen.has(id) || !free(i, j)) return;
    seen.add(id);
    queue.push([i, j]);
  };
  let done = 0;
  /** @type {Item[]} */
  const out = doors.filter((_, k) => {
    const i = near(xs, inside(starts[k][0], room.w));
    const j = near(ys, inside(starts[k][1], room.d));
    if (seen.has(j * xs.length + i)) return false;
    const first = !queue.length;
    visit(i, j);
    const blocked = !first || !queue.length;
    for (; done < queue.length; done++) {
      const [a, b] = queue[done];
      visit(a + 1, b);
      visit(a - 1, b);
      visit(a, b + 1);
      visit(a, b - 1);
    }
    return blocked;
  });
  for (const [item, list] of goals) {
    if (!list.some((z) => queue.some(([i, j]) => xs[i] >= z.x - EPS && xs[i] <= z.x + z.w + EPS && ys[j] >= z.y - EPS && ys[j] <= z.y + z.h + EPS))) out.push(item);
  }
  return out;
}
