// @ts-check
/**
 * Room planner: panel of the selected piece (sizes, wardrobe doors, clear opening of a door, turn, remove) and the
 * free place for a new piece. Imported on the first selection or new piece (import map: "qm-plan-panel"), so it does not weigh on the page load.
 */
import { parseCm, formatCm, frameSmallerThanMattress } from 'qm-calc';
import { clampInto, footprint, onWall, overlapArea, wallLength } from 'qm-plan';

/** @typedef {import('./plan.js').Item} Item */
/** @typedef {import('./plan.js').Rect} Rect */
/** @typedef {import('./plan.js').Furniture} Furniture */

/**
 * The parts of the planner the panel uses.
 * @typedef {object} Host
 * @property {HTMLElement} panel
 * @property {import('./plan.js').Room} room
 * @property {any} data
 * @property {(results: boolean) => void} update
 * @property {(item: Item) => void} turn
 * @property {(item: Item) => void} remove
 * @property {(item: Item) => string} nameOf
 * @property {(item: Item) => import('./calc.js').BedSize | undefined} mattress
 */

/**
 * @param {string} tag
 * @param {string} [className]
 * @param {string} [text]
 */
function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

/** @param {number} n */
const cm = (n) => formatCm(n);

/**
 * @param {Host} host
 * @param {Item | null} item null = nothing selected.
 */
export function drawPanel(host, item) {
  const p = host.panel;
  if (!item) {
    p.hidden = true;
    p.replaceChildren();
    return;
  }
  if (p.getAttribute('data-for') === item.id && !p.hidden) return;
  p.hidden = false;
  p.setAttribute('data-for', item.id);
  p.replaceChildren(el('p', 'qm-plan__selname', `Selezionato: ${host.nameOf(item)}`));
  const fields = el('div', 'qm-plan__fields');
  /**
   * @param {string} label
   * @param {number | undefined} value
   * @param {(v: number) => void} set
   * @param {(v: number) => string} [refuse] Message when the value is impossible.
   * @param {() => void} [clear] The field may be left empty: what to do then.
   * @returns {HTMLInputElement}
   */
  const field = (label, value, set, refuse, clear) => {
    const id = `qm-plan-f${fields.children.length}`;
    const wrap = el('div', 'qm-field');
    const lab = /** @type {HTMLLabelElement} */ (el('label', '', label));
    lab.htmlFor = id;
    const input = /** @type {HTMLInputElement} */ (el('input', 'qm-input'));
    input.id = id;
    input.type = 'text';
    input.inputMode = 'decimal';
    input.autocomplete = 'off';
    input.value = value === undefined ? '' : String(value).replace('.', ',');
    const err = el('p', 'qm-field__err');
    err.id = `${id}-err`;
    input.setAttribute('aria-describedby', err.id);
    input.addEventListener('change', () => {
      const empty = clear && !input.value.trim();
      const typed = parseCm(input.value, { max: 600 });
      const v = typed === null ? 0 : Math.round(typed * 10) / 10;
      const msg = empty ? '' : v < 10 ? 'Scrivi una misura in cm, da 10 a 600.' : refuse?.(v) || '';
      input.setAttribute('aria-invalid', String(!!msg));
      err.textContent = msg;
      if (msg) return;
      if (empty) clear();
      else set(v);
      if (!onWall(item)) Object.assign(item, clampInto(footprint(item, host.room), host.room));
      host.update(true);
    });
    wrap.append(lab, input, err);
    fields.append(wrap);
    return input;
  };
  if (onWall(item)) {
    /** @type {HTMLInputElement | undefined} */
    let way;
    field(item.kind === 'door' ? 'Larghezza dell\'anta (cm)' : 'Larghezza (cm)', item.w, (v) => {
      item.w = v;
      item.pos = Math.min(item.pos, Math.max(0, wallLength(item.wall, host.room) - v));
      if (way && item.clear && item.clear > v) {
        delete item.clear;
        way.value = '';
      }
    }, (v) => {
      const len = wallLength(item.wall, host.room);
      return v > len ? `Troppo larga: la parete misura ${cm(len)}.` : '';
    });
    if (item.kind === 'door') {
      way = field('Luce netta (cm), se la conosci', item.clear, (v) => (item.clear = v), (v) => (v > item.w ? `La luce netta non può superare l'anta (${cm(item.w)}).` : ''), () => delete item.clear);
    }
  } else {
    const m = host.mattress(item);
    const small = (/** @type {number} */ w, /** @type {number} */ d) => {
      const s = m && frameSmallerThanMattress(m, { width: w, length: d });
      return m && s && (s.width || s.length) ? `Il letto non può essere più piccolo del materasso (${formatCm(m.width, { unit: false })} × ${cm(m.length)}). Per un altro letto, aggiungilo dal menu.` : '';
    };
    field(item.kind === 'bed' ? 'Larghezza esterna (cm)' : 'Larghezza (cm)', item.w, (v) => (item.w = v), (v) => small(v, item.d));
    field(item.kind === 'bed' ? 'Lunghezza esterna (cm)' : 'Profondità (cm)', item.d, (v) => (item.d = v), (v) => small(item.w, v));
  }
  if (item.kind === 'wardrobe') {
    const wrap = el('div', 'qm-field');
    const lab = /** @type {HTMLLabelElement} */ (el('label', '', 'Ante'));
    lab.htmlFor = 'qm-plan-doors';
    const sel = /** @type {HTMLSelectElement} */ (el('select', 'qm-input'));
    sel.id = 'qm-plan-doors';
    for (const [v, t] of [['battente', 'A battente'], ['scorrevole', 'Scorrevoli']]) {
      const o = /** @type {HTMLOptionElement} */ (el('option', '', t));
      o.value = v;
      o.selected = item.doors === v;
      sel.append(o);
    }
    sel.addEventListener('change', () => {
      item.doors = sel.value === 'scorrevole' ? 'scorrevole' : 'battente';
      host.update(true);
    });
    wrap.append(lab, sel);
    fields.append(wrap);
    if (item.doors !== 'scorrevole') field('Larghezza di un\'anta (cm)', item.leaf || host.data.wardrobe.doorWidth.cm, (v) => (item.leaf = v));
  }
  p.append(fields);
  const bar = el('div', 'qm-plan__btns');
  const turn = el('button', 'qm-btn qm-btn--ghost', item.kind === 'door' ? 'Inverti apertura' : 'Ruota 90°');
  turn.setAttribute('type', 'button');
  turn.addEventListener('click', () => host.turn(item));
  const del = el('button', 'qm-btn qm-btn--ghost', 'Togli');
  del.setAttribute('type', 'button');
  del.addEventListener('click', () => host.remove(item));
  if (item.kind !== 'window') bar.append(turn);
  bar.append(del);
  p.append(bar);
}

/**
 * Free place for a new piece. Door or window: first wall with a free stretch (its middle, else from the start), else
 * the middle of the bottom wall. Furniture: against a wall with its front facing the room, outside the other pieces and,
 * if possible, outside the passages; else anywhere free; else the top-left corner (the check then shows the overlap).
 * @param {Item} item
 * @param {Item[]} items Pieces already in the room.
 * @param {import('./plan.js').Room} room
 * @param {Rect[]} zones Passages.
 * @returns {{ x: number, y: number, rot: Furniture['rot'] } | { wall: import('./plan.js').Dir, pos: number }}
 */
export function freePlace(item, items, room, zones) {
  const pieces = items.map((i) => footprint(i, room));
  if (onWall(item)) {
    const spots = /** @type {import('./plan.js').Dir[]} */ (['s', 'e', 'n', 'w']).flatMap((wall) => {
      const max = Math.max(0, wallLength(wall, room) - item.w);
      return [Math.round(max / 2), ...Array.from({ length: Math.floor(max / 10) + 1 }, (_, i) => i * 10)].map((pos) => ({ wall, pos }));
    });
    return spots.find((s) => item.w <= wallLength(s.wall, room) && pieces.every((r) => !overlapArea(r, footprint({ ...item, ...s }, room)))) || spots[0];
  }
  /** @param {Rect} r @param {Rect[]} list */
  const free = (r, list) => list.every((o) => r.x + r.w <= o.x || o.x + o.w <= r.x || r.y + r.h <= o.y || o.y + o.h <= r.y);
  /** @type {[Furniture['rot'], (fp: Rect, t: number) => { x: number, y: number }, 'w' | 'h'][]} */
  const walls = [
    [0, (_fp, t) => ({ x: t, y: 0 }), 'w'],
    [180, (fp, t) => ({ x: t, y: room.d - fp.h }), 'w'],
    [270, (_fp, t) => ({ x: 0, y: t }), 'h'],
    [90, (fp, t) => ({ x: room.w - fp.w, y: t }), 'h'],
  ];
  for (const avoid of [[...pieces, ...zones], pieces]) {
    for (const [rot, at, axis] of walls) {
      const fp = footprint({ ...item, rot }, room);
      const len = axis === 'w' ? room.w - fp.w : room.d - fp.h;
      for (let t = 0; t <= len; t += 5) {
        const r = { ...fp, ...at(fp, t) };
        if (r.x >= 0 && r.y >= 0 && free(r, avoid)) return { x: r.x, y: r.y, rot };
      }
    }
  }
  const fp = footprint(item, room);
  for (let y = 0; y + fp.h <= room.d; y += 10) {
    for (let x = 0; x + fp.w <= room.w; x += 10) {
      if (free({ ...fp, x, y }, pieces)) return { x, y, rot: item.rot };
    }
  }
  return { x: 0, y: 0, rot: item.rot };
}
