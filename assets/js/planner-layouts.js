// @ts-check
/**
 * "Proponi disposizioni" of the room planner: arranges the pieces of the plan along the walls and shows up to
 * three different layouts as small plans. Imported only on click (import map: "qm-plan-layouts").
 * No rules of its own: every layout is judged by evaluatePlan() (plan.js + calc.js), passed in as `geo`, so a
 * proposal always gets the colour the plan itself shows. Doors, windows and radiators stay where the user put them.
 */

/** @typedef {import('./plan.js').Item} Item */
/** @typedef {import('./plan.js').Furniture} Furniture */
/** @typedef {import('./plan.js').Door} Door */
/** @typedef {import('./plan.js').Room} Room */
/** @typedef {import('./plan.js').Rect} Rect */
/** @typedef {import('./plan.js').Dir} Dir */
/** @typedef {ReturnType<import('./plan.js').evaluatePlan>} Evaluation */
/** @typedef {Pick<typeof import('./plan.js'), 'footprint' | 'frontDir' | 'onWall' | 'overlapArea' | 'swingHits' | 'doorSwing' | 'evaluatePlan'>} Geo */
/** @typedef {{ x: number, y: number, rot: Furniture['rot'] }} Spot */
/** @typedef {{ placed: Furniture[], score: number, key: string }} State */

/**
 * @typedef {object} Layout
 * @property {Item[]} items The whole plan (fixed pieces first).
 * @property {Evaluation} res
 * @property {string} title "Letto in alto, armadio in basso".
 */

/**
 * @typedef {object} Proposal
 * @property {Layout[]} layouts Best first; empty = nothing works.
 * @property {string} change What had to change to make it work ("con ante scorrevoli"), empty = same pieces.
 * @property {boolean} fixed true = the doors, windows or radiators already clash: fix them first.
 * @property {boolean} [noBed] true = the nightstands were left out because the plan has no bed to stand beside.
 */

/** Layouts shown. */
const SHOW = 3;
/** Partial layouts kept per combination of walls at each step: enough variety, bounded work. */
const KEEP = 4;
const EPS = 0.5;
/** Rotation of a piece with its back against a wall. @type {Record<Dir, Furniture['rot']>} */
const ROT = { n: 0, e: 90, s: 180, w: 270 };
/** The wall behind a piece, from the direction of its front. @type {Record<Dir, Dir>} */
const BACK = { s: 'n', n: 's', e: 'w', w: 'e' };
/** @type {Dir[]} */
const DIRS = ['n', 'e', 's', 'w'];
/** Placing order: what needs most space first; nightstands follow their bed. @type {Record<string, number>} */
const ORDER = { bed: 0, nightstand: 1, wardrobe: 2, sofa: 3, table: 4, desk: 5, chest: 6 };
/** @type {Record<Dir, string>} */
const WHERE = { n: 'in alto', s: 'in basso', w: 'a sinistra', e: 'a destra' };
/** @type {Record<string, string>} */
const NAME = { bed: 'letto', wardrobe: 'armadio', sofa: 'divano', table: 'tavolo', desk: 'scrivania', chest: 'comò', nightstand: 'comodino' };

/** @param {number} n */
const r1 = (n) => Math.round(n * 10) / 10;

/**
 * Can a person (a square as wide as the narrowest accepted passage) walk from the door to every piece: one side of
 * each bed and table, and the front of the others? Exact: the centre of the person moves on the lines where the
 * furniture grown by half a person begins and ends, and halfway between them. Without a door: always true.
 *
 * @param {Room} room
 * @param {Item[]} items
 * @param {Evaluation} res Evaluation of the same items (its zones are the places to reach).
 * @param {number} body Width of the person (cm).
 * @param {Geo} geo
 */
export function reachable(room, items, res, body, geo) {
  const half = body / 2;
  const doors = /** @type {Door[]} */ (items.filter((i) => i.kind === 'door'));
  if (!doors.length) return true;
  const walls = items.filter((i) => !geo.onWall(i)).map((i) => {
    const r = geo.footprint(i, room);
    return { x1: r.x - half, x2: r.x + r.w + half, y1: r.y - half, y2: r.y + r.h + half };
  });
  /** Places to reach: any one zone of each group. @type {Map<string, Rect[]>} */
  const goals = new Map();
  for (const c of res.checks) {
    if (!c.zone || c.item.kind === 'radiator' || c.kind === 'foot') continue;
    goals.set(c.item.id, [...(goals.get(c.item.id) || []), c.zone]);
  }
  const zones = [...goals.values()].flat();
  /** @param {number} v @param {number} len */
  const inside = (v, len) => Math.min(Math.max(half, v), Math.max(half, len - half));
  const starts = doors.map((d) => {
    const m = d.pos + d.w / 2;
    const p = { n: [m, 0], s: [m, room.d], w: [0, m], e: [room.w, m] }[d.wall];
    return [inside(p[0], room.w), inside(p[1], room.d)];
  });
  /** @param {number[]} list @param {number} len */
  const axis = (list, len) => {
    const on = [...new Set([half, len - half, ...list].map((v) => r1(inside(v, len))))].sort((a, b) => a - b);
    return on.flatMap((v, i) => (i ? [(on[i - 1] + v) / 2, v] : [v]));
  };
  const xs = axis([...walls.flatMap((o) => [o.x1, o.x2]), ...zones.flatMap((z) => [z.x, z.x + z.w]), ...starts.map((s) => s[0])], room.w);
  const ys = axis([...walls.flatMap((o) => [o.y1, o.y2]), ...zones.flatMap((z) => [z.y, z.y + z.h]), ...starts.map((s) => s[1])], room.d);
  /** @param {number} i @param {number} j */
  const free = (i, j) => walls.every((o) => xs[i] <= o.x1 + EPS || xs[i] >= o.x2 - EPS || ys[j] <= o.y1 + EPS || ys[j] >= o.y2 - EPS);
  const seen = new Uint8Array(xs.length * ys.length);
  /** @param {number[]} list @param {number} v */
  const near = (list, v) => list.reduce((best, x, i) => (Math.abs(x - v) < Math.abs(list[best] - v) ? i : best), 0);
  const nodes = starts.map((s) => [near(xs, s[0]), near(ys, s[1])]);
  if (!nodes.every(([i, j]) => free(i, j))) return false;
  const queue = [nodes[0]];
  seen[nodes[0][1] * xs.length + nodes[0][0]] = 1;
  for (const [i, j] of queue) {
    for (const [a, b] of [[i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]]) {
      if (a < 0 || b < 0 || a >= xs.length || b >= ys.length || seen[b * xs.length + a] || !free(a, b)) continue;
      seen[b * xs.length + a] = 1;
      queue.push([a, b]);
    }
  }
  if (!nodes.every(([i, j]) => seen[j * xs.length + i])) return false;
  /** @param {Rect} z */
  const inZone = (z) => queue.some(([i, j]) => xs[i] >= z.x - EPS && xs[i] <= z.x + z.w + EPS && ys[j] >= z.y - EPS && ys[j] <= z.y + z.h + EPS);
  return [...goals.values()].every((list) => list.some(inZone));
}

/**
 * Places to try for a piece: its back on each wall, in the corners, in the middle, a comfortable passage away from
 * the corners, and right next to what is already there. Nightstands: only beside the head of a bed.
 * A table also stands free in the room.
 *
 * @param {Furniture} item
 * @param {Item[]} others Pieces already in the room, with doors and windows.
 * @param {Room} room
 * @param {number} passage Comfortable passage beside a bed (cm).
 * @param {Geo} geo
 * @returns {Spot[]}
 */
function spots(item, others, room, passage, geo) {
  /** @type {Spot[]} */
  const out = [];
  if (item.kind === 'nightstand') {
    for (const bed of others) {
      if (bed.kind !== 'bed') continue;
      const b = geo.footprint(bed, room);
      const rot = bed.rot;
      const f = geo.footprint({ ...item, rot }, room);
      const wall = BACK[geo.frontDir(bed)];
      if (wall === 'n' || wall === 's') {
        const y = wall === 'n' ? b.y : b.y + b.h - f.h;
        out.push({ x: b.x - f.w, y, rot }, { x: b.x + b.w, y, rot });
      } else {
        const x = wall === 'w' ? b.x : b.x + b.w - f.w;
        out.push({ x, y: b.y - f.h, rot }, { x, y: b.y + b.h, rot });
      }
    }
    return out;
  }
  for (const wall of DIRS) {
    const rot = ROT[wall];
    const f = geo.footprint({ ...item, rot }, room);
    const flat = wall === 'n' || wall === 's';
    const size = flat ? f.w : f.h;
    const max = (flat ? room.w : room.d) - size;
    if (max < 0) continue;
    const at = [0, max, Math.round(max / 2), passage, max - passage];
    for (const o of others) {
      const r = geo.footprint(o, room);
      const [a, b] = flat ? [r.x, r.x + r.w] : [r.y, r.y + r.h];
      at.push(a - size, b);
    }
    for (const t of new Set(at.map(r1))) {
      if (t < 0 || t > max) continue;
      out.push({ x: flat ? t : wall === 'w' ? 0 : room.w - f.w, y: flat ? (wall === 'n' ? 0 : room.d - f.h) : t, rot });
    }
  }
  if (item.kind === 'table') {
    for (const rot of /** @type {Furniture['rot'][]} */ ([0, 90])) {
      const f = geo.footprint({ ...item, rot }, room);
      for (const i of [1, 2, 3, 4, 5]) for (const j of [1, 2, 3, 4, 5]) out.push({ x: Math.round(((room.w - f.w) * i) / 6), y: Math.round(((room.d - f.h) * j) / 6), rot });
    }
  }
  return out.filter((s) => s.x >= 0 && s.y >= 0);
}

/**
 * Wall behind a piece, null when it stands free in the room.
 * @param {Furniture} item
 * @param {Room} room
 * @param {Geo} geo
 * @returns {Dir | null}
 */
function wallOf(item, room, geo) {
  const r = geo.footprint(item, room);
  /** @type {Record<Dir, number>} */
  const gap = { n: r.y, s: room.d - r.y - r.h, w: r.x, e: room.w - r.x - r.w };
  const back = BACK[geo.frontDir(item)];
  if (gap[back] <= EPS) return back;
  return item.kind === 'table' ? DIRS.find((d) => gap[d] <= EPS) || null : null;
}

/**
 * Walls of the two main pieces: two layouts with the same key look alike, only the best one is shown.
 * @param {Furniture[]} placed In placing order.
 * @param {Room} room
 * @param {Geo} geo
 */
const keyOf = (placed, room, geo) => placed.filter((f) => f.kind !== 'nightstand').slice(0, 2).map((f) => wallOf(f, room, geo) || '-').join('');

/**
 * Order of preference among layouts without red points (lower = better): first the yellow points, then a bed for two
 * with both sides free, then taste: no bed under a window, no beds pushed together, nothing with its front in the door swing, wide passages.
 *
 * @param {Evaluation} res
 * @param {Item[]} items
 * @param {Room} room
 * @param {any} cfg Planner thresholds (PlanConfig).
 * @param {Geo} geo
 */
function scoreOf(res, items, room, cfg, geo) {
  let score = 0;
  let least = 100;
  for (const c of res.checks) {
    if (c.level === 'warn') score += 100;
    if (c.kind === 'wall' && c.item.kind === 'bed' && (c.item.mattress || c.item.w) >= cfg.legal.twoPeopleMinWidth) score += 60;
    if (c.cm !== undefined && c.level && c.item.kind !== 'radiator') least = Math.min(least, c.cm);
    if (c.zone && c.kind === 'front' && items.some((d) => d.kind === 'door' && geo.overlapArea(geo.footprint(d, room), /** @type {Rect} */ (c.zone)) > 0)) score += 6;
  }
  const windows = items.filter((i) => i.kind === 'window');
  for (const f of items) {
    if (f.kind !== 'bed') continue;
    if (windows.some((w) => geo.overlapArea(geo.footprint(w, room), geo.footprint(f, room)) > 0)) score += 15;
    // Two beds pushed together: possible, but a last choice.
    const r = geo.footprint(f, room);
    if (items.some((o) => o !== f && o.kind === 'bed' && geo.overlapArea(geo.footprint(o, room), { x: r.x - 5, y: r.y - 5, w: r.w + 10, h: r.h + 10 }) > 0)) score += 30;
    const sides = res.checks.filter((c) => c.item === f && c.kind === 'side');
    if (sides.length === 2) score += Math.abs((sides[0].cm ?? 0) - (sides[1].cm ?? 0)) * 0.05;
  }
  return score + (100 - least) * 0.3;
}

/**
 * Layouts of these exact pieces, best first, each with a different combination of walls.
 * A generator: it stops after every step so that the page can stay responsive.
 *
 * @param {Room} room
 * @param {Item[]} items
 * @param {any} cfg
 * @param {import('./plan.js').PlanRules} rules
 * @param {Geo} geo
 * @returns {Generator<void, Layout[]>}
 */
function* arrange(room, items, cfg, rules, geo) {
  const fixed = items.filter((i) => geo.onWall(i) || i.kind === 'radiator');
  const doors = /** @type {Door[]} */ (fixed.filter((i) => i.kind === 'door'));
  const move = /** @type {Furniture[]} */ (items.filter((i) => !fixed.includes(i))).sort((a, b) => ORDER[a.kind] - ORDER[b.kind] || b.w * b.d - a.w * a.d);
  /** @type {State[]} */
  let states = [{ placed: [], score: 0, key: '' }];
  for (const item of move) {
    /** @type {State[]} */
    const next = [];
    for (const s of states) {
      const others = [...fixed, ...s.placed];
      const solid = others.filter((o) => !geo.onWall(o)).map((o) => geo.footprint(o, room));
      for (const spot of spots(item, others, room, cfg.bed.side.ok, geo)) {
        const f = { ...item, ...spot };
        const r = geo.footprint(f, room);
        if (r.x + r.w > room.w + EPS || r.y + r.h > room.d + EPS || solid.some((o) => geo.overlapArea(o, r) > 0) || doors.some((d) => geo.swingHits(d, room, r))) continue;
        const placed = [...s.placed, f];
        const all = [...fixed, ...placed];
        // Another piece can only narrow the passages: a red point now stays red.
        const res = geo.evaluatePlan(room, all, cfg, rules);
        if (res.level === 'bad') continue;
        next.push({ placed, score: scoreOf(res, all, room, cfg, geo), key: keyOf(placed, room, geo) });
      }
      yield;
    }
    next.sort((a, b) => a.score - b.score);
    /** @type {Map<string, number>} */
    const count = new Map();
    states = [];
    for (const s of next) {
      const n = count.get(s.key) || 0;
      const all = [...fixed, ...s.placed];
      if (n >= KEEP || !reachable(room, all, geo.evaluatePlan(room, all, cfg, rules), cfg.bed.side.warn, geo)) continue;
      count.set(s.key, n + 1);
      states.push(s);
      yield;
    }
    if (!states.length) return [];
  }
  /** @type {Set<string>} */
  const seen = new Set();
  // The user's own arrangement, when it already works, is not a proposal (unless it is the only one).
  const now = geo.evaluatePlan(room, items, cfg, rules).level === 'bad' ? null : keyOf(move, room, geo);
  if (states.some((s) => s.key !== now)) states = states.filter((s) => s.key !== now);
  return states.filter((s) => !seen.has(s.key) && seen.add(s.key)).map(({ placed }) => {
    const main = placed.filter((f) => f.kind !== 'nightstand').slice(0, 2);
    const [a, b] = main.map((f) => {
      const wall = wallOf(f, room, geo);
      return `${NAME[f.kind]} ${wall ? WHERE[wall] : 'al centro'}`;
    });
    const title = a === b && main[0].kind === 'bed' ? a.replace('letto', 'due letti') : [a, b].filter(Boolean).join(', ');
    const all = [...fixed, ...placed];
    return { items: all, res: geo.evaluatePlan(room, all, cfg, rules), title: title[0].toUpperCase() + title.slice(1) };
  });
}

/**
 * Layouts for the pieces of the plan. When nothing works with all of them, the smallest change that works:
 * sliding wardrobe doors, then one kind of small piece less. Nightstands stand beside a bed: without one they
 * are left out, and that is not a lack of space.
 *
 * @param {Room} room
 * @param {Item[]} items At least one movable piece.
 * @param {any} cfg PlanConfig
 * @param {import('./plan.js').PlanRules} rules
 * @param {Geo} geo
 * @returns {Generator<void, Proposal>}
 */
export function* findLayouts(room, items, cfg, rules, geo) {
  const fixed = items.filter((i) => geo.onWall(i) || i.kind === 'radiator');
  if (geo.evaluatePlan(room, fixed, cfg, rules).level === 'bad') return { layouts: [], change: '', fixed: true };
  if (items.some((i) => i.kind === 'nightstand') && !items.some((i) => i.kind === 'bed')) {
    const rest = items.filter((i) => i.kind !== 'nightstand');
    if (rest.length === fixed.length) return { layouts: [], change: '', fixed: false, noBed: true };
    const found = yield* findLayouts(room, rest, cfg, rules, geo);
    return { ...found, noBed: found.layouts.length > 0 };
  }
  const hinged = items.some((i) => i.kind === 'wardrobe' && i.doors !== 'scorrevole');
  const sliding = items.map((i) => (i.kind === 'wardrobe' ? { ...i, doors: /** @type {const} */ ('scorrevole') } : i));
  /** @type {[string, Item[]][]} */
  const tries = [['', items]];
  if (hinged) tries.push(["con ante scorrevoli per l'armadio", sliding]);
  for (const [kind, text] of [['nightstand', 'senza comodini'], ['chest', 'senza il comò'], ['desk', 'senza la scrivania']]) {
    const less = items.filter((i) => i.kind !== kind);
    if (less.length === items.length || less.length === fixed.length) continue;
    tries.push([text, less]);
    if (hinged) tries.push([`${text} e con ante scorrevoli per l'armadio`, sliding.filter((i) => i.kind !== kind)]);
  }
  for (const [change, list] of tries) {
    const found = yield* arrange(room, list, cfg, rules, geo);
    if (found.length) {
      // Do not offer a layout that needs care when a comfortable one exists.
      const ok = found.filter((l) => l.res.level === 'ok');
      return { layouts: (ok.length ? ok : found).slice(0, SHOW), change, fixed: false };
    }
  }
  return { layouts: [], change: '', fixed: false };
}

/**
 * Run the search in short slices, so that taps and scrolling keep working.
 * @param {Generator<void, Proposal>} search
 * @param {() => boolean} stop true = no longer needed.
 * @returns {Promise<Proposal | null>} null = stopped.
 */
export async function run(search, stop) {
  for (;;) {
    const end = performance.now() + 30;
    while (performance.now() < end) {
      const step = search.next();
      if (step.done) return step.value;
    }
    await new Promise((ok) => {
      setTimeout(ok, 0);
    });
    if (stop()) return null;
  }
}

/**
 * Small drawing of a layout (decorative: the button text says the same). Same classes as the plan.
 * @param {Room} room
 * @param {Layout} layout
 * @param {Geo} geo
 */
function thumb(room, { items, res }, geo) {
  /** @param {string} tag @param {Record<string, string | number>} attrs @param {Element} parent */
  const add = (tag, attrs, parent) => {
    const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, String(v));
    parent.append(node);
    return node;
  };
  /** @param {string} cls @param {Rect} r @param {Element} parent */
  const rect = (cls, r, parent) => add('rect', { class: cls, x: r.x, y: r.y, width: r.w, height: r.h }, parent);
  const pad = Math.max(room.w, room.d) * 0.03;
  const svg = add('svg', { class: 'qm-plan__thumb', viewBox: `${-pad} ${-pad} ${room.w + 2 * pad} ${room.d + 2 * pad}`, 'aria-hidden': 'true' }, document.createDocumentFragment().appendChild(document.createElement('span')));
  const floor = { x: 0, y: 0, w: room.w, h: room.d };
  rect('qm-plan__floor', floor, svg);
  for (const c of res.checks) if (c.zone && c.level) rect(`qm-plan__zone qm-plan__zone--${c.level}`, c.zone, svg);
  for (const i of items) {
    if (geo.onWall(i)) continue;
    const g = add('g', { class: `qm-plan__item--${i.kind}` }, svg);
    const r = geo.footprint(i, room);
    rect('qm-plan__body', r, g);
    if (i.kind !== 'bed' && i.kind !== 'sofa') continue;
    // Pillow band or sofa back, on the side opposite the front.
    const t = Math.min(r.w, r.h) * 0.2;
    const back = BACK[geo.frontDir(i)];
    rect('qm-plan__mark', { n: { ...r, h: t }, s: { ...r, y: r.y + r.h - t, h: t }, w: { ...r, w: t }, e: { ...r, x: r.x + r.w - t, w: t } }[back], g);
  }
  rect('qm-plan__walls', floor, svg);
  for (const i of items) {
    if (!geo.onWall(i)) continue;
    const s = geo.doorSwing(i, room);
    add('line', { class: `qm-plan__gap qm-plan__gap--${i.kind}`, x1: s.hinge.x, y1: s.hinge.y, x2: s.free.x, y2: s.free.y }, svg);
  }
  return svg;
}

/**
 * Show the proposals as buttons.
 * @param {HTMLElement} box
 * @param {Room} room
 * @param {Proposal} found
 * @param {Geo} geo
 * @param {(items: Item[]) => void} use A layout was chosen.
 * @param {() => void} back Back to the plan as it was.
 */
export function showLayouts(box, room, found, geo, use, back) {
  /** @param {string} tag @param {string} cls @param {string} text */
  const el = (tag, cls, text) => {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    node.textContent = text;
    if (node instanceof HTMLButtonElement) node.type = 'button';
    return node;
  };
  const { layouts, change, noBed } = found;
  if (!layouts.length) {
    box.replaceChildren(el('p', 'qm-plan__autohead', found.fixed
      ? 'Prima sistema porta, finestra o termosifone: guarda i punti in rosso nel risultato.'
      : noBed ? 'Per posizionare automaticamente il comodino, aggiungi prima un letto.'
      : 'Con questi mobili non ho trovato una disposizione con passaggi sufficienti. Prova a togliere un mobile o a scegliere misure più piccole.'));
    return;
  }
  const n = layouts.length;
  const count = n === 1 ? 'una disposizione possibile' : `${n} disposizioni possibili`;
  const head = el('p', 'qm-plan__autohead', noBed ? `Ecco ${count} senza comodini${change ? ` e ${change}` : ''}: per posizionare i comodini, aggiungi prima un letto.` : change ? `I mobili, così come sono, non ci stanno tutti. Ecco ${count} ${change}.` : `Ecco ${count}. Toccane una per usarla.`);
  const undo = el('button', 'qm-btn qm-btn--ghost', 'Torna alla mia disposizione');
  const list = el('div', 'qm-plan__cards', '');
  /** @param {HTMLElement | null} on */
  const mark = (on) => {
    for (const b of list.children) b.setAttribute('aria-pressed', String(b === on));
    undo.hidden = !on;
  };
  for (const layout of layouts) {
    const card = el('button', 'qm-plan__card', '');
    const warns = layout.res.checks.filter((c) => c.level === 'warn').length;
    const text = el('span', '', '');
    text.append(el('strong', '', layout.title), el('span', `qm-dot qm-dot--${warns ? 'warn' : 'ok'}`, warns ? `${warns} ${warns === 1 ? 'punto' : 'punti'} da controllare` : 'passaggi comodi'));
    card.append(thumb(room, layout, geo), text);
    card.addEventListener('click', () => {
      use(layout.items);
      mark(card);
    });
    list.append(card);
  }
  undo.addEventListener('click', () => {
    back();
    mark(null);
  });
  mark(null);
  box.replaceChildren(head, list, undo);
}
