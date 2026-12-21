// @ts-check
/**
 * Bedroom planner UI (/progettare-camera-da-letto/): to-scale SVG plan, drag (mouse and touch) and keyboard
 * moves, rotate, add and remove furniture. Geometry in plan.js, passage rules from calc.js (same as "Ci sta?").
 * Reads the item data inlined by inc/planner.php. No innerHTML with user data.
 * Loaded as an ES module (WordPress import map: "qm-calc" -> calc.js, "qm-plan" -> plan.js).
 */
import { parseCm, formatCm, levelFor, checkWardrobe, bedroomArea, frameAllowance, looksLikeMetres } from 'qm-calc';
import { footprint, frontDir, evaluatePlan, snapRect, clampInto, rotate, doorAt, doorSwing } from 'qm-plan';

/** @typedef {import('./calc.js').Level} Level */
/** @typedef {import('./plan.js').Item} Item */
/** @typedef {import('./plan.js').Furniture} Furniture */
/** @typedef {import('./plan.js').Door} Door */
/** @typedef {import('./plan.js').Room} Room */
/** @typedef {import('./plan.js').Rect} Rect */
/** @typedef {import('./plan.js').Check} Check */
/** @typedef {import('./plan.js').Dir} Dir */

const NS = 'http://www.w3.org/2000/svg';
const LEVEL_TEXT = { ok: 'comodo', warn: 'stretto', bad: 'troppo stretto' };
/** @type {Record<Dir, string>} */
const DIR_TEXT = { n: 'sopra', s: 'sotto', w: 'a sinistra', e: 'a destra' };
/** @type {Record<Dir, string>} */
const WALL_TEXT = { n: 'in alto', s: 'in basso', w: 'a sinistra', e: 'a destra' };
const NOTE = 'Misure indicative: controlla sempre le misure reali dei mobili e della stanza prima di comprare.';
const MAX_ITEMS = 12;
/** Item name with its article, for "urta l'armadio". */
const THE = { bed: 'il letto', nightstand: 'il comodino', wardrobe: "l'armadio", desk: 'la scrivania', door: 'la porta' };
/** Snap distance in screen pixels. */
const SNAP_PX = 10;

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

/**
 * @param {string} tag
 * @param {Record<string, string | number>} attrs
 * @param {SVGElement} [parent]
 */
function svg(tag, attrs, parent) {
  const node = /** @type {SVGElement} */ (document.createElementNS(NS, tag));
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, String(v));
  if (parent) parent.append(node);
  return node;
}

/** @param {number} n */
const cm = (n) => formatCm(n, { decimals: 0 });
/** @param {number} n */
const num = (n) => formatCm(n, { decimals: 0, unit: false });

class Planner {
  /** @param {HTMLElement} root */
  constructor(root) {
    this.root = root;
    const dataNode = root.querySelector('.qm-plan__data');
    this.data = JSON.parse(dataNode?.textContent || '{}');
    this.svg = /** @type {SVGSVGElement} */ (root.querySelector('.qm-plan__svg'));
    this.out = /** @type {HTMLElement} */ (root.querySelector('.qm-plan__out'));
    this.panel = /** @type {HTMLElement} */ (root.querySelector('.qm-plan__sel'));
    this.roomW = /** @type {HTMLInputElement} */ (root.querySelector('#qm-plan-w'));
    this.roomD = /** @type {HTMLInputElement} */ (root.querySelector('#qm-plan-d'));
    this.addSel = /** @type {HTMLSelectElement} */ (root.querySelector('#qm-plan-add'));
    /** @type {Room} */
    this.room = { w: 350, d: 400 };
    /** @type {Item[]} */
    this.items = [];
    /** @type {string | null} */
    this.selected = null;
    this.seq = 0;
    /** @type {{ id: string, dx: number, dy: number, pointer: number, moved: boolean } | null} */
    this.drag = null;
    this.frame = 0;
    this.cfg = {
      bed: this.data.bed.thresholds,
      wardrobe: this.data.wardrobe,
      desk: this.data.desk.chair,
      legal: this.data.bed.legal,
    };
    this.rules = { levelFor, checkWardrobe, bedroomArea };
    /** @type {Map<string, { g: SVGElement, hit: SVGElement }>} */
    this.nodes = new Map();
    /** @type {{ back: SVGElement, items: SVGElement, front: SVGElement } | null} */
    this.layers = null;
  }

  start() {
    this.roomW.value = String(this.room.w);
    this.roomD.value = String(this.room.d);
    this.example();
    for (const input of [this.roomW, this.roomD]) input.addEventListener('change', () => this.readRoom());
    this.root.querySelector('.qm-plan__add')?.addEventListener('click', () => this.add(this.addSel.value));
    this.root.querySelector('.qm-plan__reset')?.addEventListener('click', () => {
      this.items = [];
      this.example();
    });
    // SVG shapes ignore CSS touch-action: stop the page from scrolling only when a finger starts on a piece,
    // so the plan can still be scrolled past with a swipe on the empty floor.
    this.svg.addEventListener(
      'touchstart',
      (e) => {
        if (e.target instanceof Element && e.target.closest('[data-id]')) e.preventDefault();
      },
      { passive: false },
    );
    this.svg.addEventListener('pointerdown', (e) => this.down(e));
    this.svg.addEventListener('pointermove', (e) => this.move(e));
    this.svg.addEventListener('pointerup', (e) => this.up(e));
    this.svg.addEventListener('pointercancel', (e) => this.up(e));
    this.svg.addEventListener('keydown', (e) => this.key(e));
    this.svg.addEventListener('focusin', (e) => {
      const id = e.target instanceof Element ? e.target.getAttribute('data-id') : null;
      if (!id || id === this.selected || this.drag) return;
      this.selected = id;
      this.update(false);
      this.focusItem(id);
    });
    this.root.classList.add('qm-plan--ready');
  }

  /** Example: double bed with storage frame, two nightstands, wardrobe in front, door. */
  example() {
    const bed = this.newItem('bed-matrimoniale');
    const stand1 = this.newItem('nightstand');
    const stand2 = this.newItem('nightstand');
    const wardrobe = this.newItem('wardrobe');
    const door = this.newItem('door');
    if (!bed || !stand1 || !stand2 || !wardrobe || !door || bed.kind === 'door' || stand1.kind === 'door' || stand2.kind === 'door' || wardrobe.kind === 'door' || door.kind !== 'door') return;
    bed.x = Math.round((this.room.w - bed.w) / 2);
    bed.y = 0;
    stand1.x = bed.x - stand1.w;
    stand2.x = bed.x + bed.w;
    stand1.y = stand2.y = 0;
    wardrobe.rot = 180;
    wardrobe.x = Math.round((this.room.w - wardrobe.w) / 2);
    wardrobe.y = this.room.d - wardrobe.d;
    door.wall = 'w';
    door.pos = Math.round(bed.d + (this.room.d - bed.d - wardrobe.d - door.w) / 2);
    door.hinge = 'end';
    this.items = [bed, stand1, stand2, wardrobe, door];
    this.selected = null;
    this.update(true);
  }

  /**
   * New item from a picker value: "bed-<size id>", "nightstand", "wardrobe", "desk", "door".
   * @param {string} value
   * @returns {Item | null}
   */
  newItem(value) {
    const id = `i${++this.seq}`;
    const d = this.data;
    if (value.startsWith('bed-')) {
      const size = d.bed.sizes.find((/** @type {{id: string}} */ s) => `bed-${s.id}` === value) || d.bed.sizes[0];
      const extra = frameAllowance(d.bed.frame, d.bed.frame.default);
      return { id, kind: 'bed', label: `Letto ${size.label.toLowerCase()}`, x: 0, y: 0, rot: 0, w: size.width + extra.extraWidth, d: size.length + extra.extraLength, mattress: size.width };
    }
    if (value === 'nightstand') return { id, kind: 'nightstand', label: 'Comodino', x: 0, y: 0, rot: 0, w: d.nightstand.width.cm, d: d.nightstand.depth.cm };
    if (value === 'desk') return { id, kind: 'desk', label: 'Scrivania', x: 0, y: 0, rot: 0, w: d.desk.width.cm, d: d.desk.depth.cm };
    if (value === 'wardrobe') {
      // Four hinged doors of the standard leaf width (wardrobe.json); the user can change the width.
      return { id, kind: 'wardrobe', label: 'Armadio', x: 0, y: 0, rot: 0, w: 4 * d.wardrobe.doorWidth.cm, d: d.wardrobe.depth.cm, doors: 'battente', leaf: d.wardrobe.doorWidth.cm };
    }
    if (value === 'door') return { id, kind: 'door', label: 'Porta', wall: 's', pos: 0, w: d.door.accessibleWidth.cm, hinge: 'start' };
    return null;
  }

  /** @param {string} value */
  add(value) {
    if (this.items.length >= MAX_ITEMS) {
      this.status(`Puoi mettere al massimo ${MAX_ITEMS} elementi.`);
      return;
    }
    const item = this.newItem(value);
    if (!item) return;
    if (item.kind !== 'door') {
      // First free spot on a coarse grid, else the top-left corner (the check then shows the overlap).
      Object.assign(item, this.freeSpot(item));
    } else {
      const p = doorAt({ x: this.room.w / 2, y: this.room.d }, item.w, this.room);
      item.wall = p.wall;
      item.pos = p.pos;
    }
    this.items.push(item);
    this.selected = item.id;
    this.update(true);
    this.focusItem(item.id);
  }

  /**
   * Free spot for a new piece: against a wall with its front facing the room, outside the furniture and,
   * if possible, outside the passages; else anywhere free; else the top-left corner.
   * @param {Furniture} item
   * @returns {{ x: number, y: number, rot: Furniture['rot'] }}
   */
  freeSpot(item) {
    const { room } = this;
    const pieces = this.items.map((i) => footprint(i, room));
    const zones = /** @type {Rect[]} */ (evaluatePlan(room, this.items, this.cfg, this.rules).checks.map((c) => c.zone).filter((z) => z && z.w > 0 && z.h > 0));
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

  readRoom() {
    let ok = true;
    for (const [input, key] of /** @type {[HTMLInputElement, 'w' | 'd'][]} */ ([[this.roomW, 'w'], [this.roomD, 'd']])) {
      const v = parseCm(input.value, { max: 2000 });
      const err = this.root.querySelector(`#${input.id}-err`);
      let msg = '';
      if (v === null || v < 100) msg = 'Scrivi una misura in cm, da 100 a 2.000.';
      if (v !== null && looksLikeMetres(v)) msg = 'Sembra una misura in metri: scrivi i centimetri (es. 350).';
      if (err) err.textContent = msg;
      input.setAttribute('aria-invalid', msg ? 'true' : 'false');
      if (msg || v === null) ok = false;
      else this.room[key] = v;
    }
    if (!ok) return;
    for (const item of this.items) {
      if (item.kind === 'door') {
        const len = item.wall === 'n' || item.wall === 's' ? this.room.w : this.room.d;
        item.pos = Math.min(item.pos, Math.max(0, len - item.w));
      } else {
        Object.assign(item, clampInto(footprint(item, this.room), this.room));
      }
    }
    this.update(true);
  }

  /** @param {string | null} id */
  find(id) {
    return this.items.find((i) => i.id === id) || null;
  }

  /**
   * Pointer position in room cm.
   * @param {PointerEvent} e
   */
  point(e) {
    const m = this.svg.getScreenCTM();
    if (!m) return { x: 0, y: 0 };
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse());
    return { x: p.x, y: p.y };
  }

  /** @param {PointerEvent} e */
  down(e) {
    const target = e.target instanceof Element ? e.target.closest('[data-id]') : null;
    const id = target?.getAttribute('data-id') || null;
    const item = this.find(id);
    if (!item) {
      if (this.selected) {
        this.selected = null;
        this.update(false);
      }
      return;
    }
    e.preventDefault();
    const p = this.point(e);
    const fp = footprint(item, this.room);
    this.drag = { id: item.id, dx: p.x - fp.x, dy: p.y - fp.y, pointer: e.pointerId, moved: false };
    this.svg.setPointerCapture(e.pointerId);
    this.selected = item.id;
    this.update(false);
    this.focusItem(item.id);
  }

  /** @param {PointerEvent} e */
  move(e) {
    if (!this.drag || e.pointerId !== this.drag.pointer) return;
    const item = this.find(this.drag.id);
    if (!item) return;
    const p = this.point(e);
    if (item.kind === 'door') {
      Object.assign(item, doorAt(p, item.w, this.room));
    } else {
      const fp = footprint(item, this.room);
      const m = this.svg.getScreenCTM();
      const tol = m ? SNAP_PX / m.a : 5;
      const others = this.items.filter((i) => i !== item && i.kind !== 'door').map((i) => footprint(i, this.room));
      const raw = { ...fp, x: p.x - this.drag.dx, y: p.y - this.drag.dy };
      Object.assign(item, clampInto({ ...fp, ...snapRect(raw, this.room, others, tol) }, this.room));
    }
    this.drag.moved = true;
    if (!this.frame) {
      this.frame = requestAnimationFrame(() => {
        this.frame = 0;
        this.draw();
      });
    }
  }

  /** @param {PointerEvent} e */
  up(e) {
    if (!this.drag || e.pointerId !== this.drag.pointer) return;
    const moved = this.drag.moved;
    this.drag = null;
    if (this.svg.hasPointerCapture(e.pointerId)) this.svg.releasePointerCapture(e.pointerId);
    if (moved) this.update(true);
  }

  /** @param {KeyboardEvent} e */
  key(e) {
    const item = this.find(this.selected);
    if (!item) return;
    const step = e.shiftKey ? 10 : 1;
    /** @type {Record<string, [number, number]>} */
    const moves = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
    if (moves[e.key]) {
      e.preventDefault();
      const [dx, dy] = moves[e.key];
      if (item.kind === 'door') {
        const len = item.wall === 'n' || item.wall === 's' ? this.room.w : this.room.d;
        const along = item.wall === 'n' || item.wall === 's' ? dx : dy;
        item.pos = Math.min(Math.max(0, item.pos + along), Math.max(0, len - item.w));
      } else {
        const fp = footprint(item, this.room);
        Object.assign(item, clampInto({ ...fp, x: fp.x + dx, y: fp.y + dy }, this.room));
      }
      this.update(true);
      this.focusItem(item.id);
    } else if (e.key === 'r' || e.key === 'R') {
      e.preventDefault();
      this.turn(item);
    } else if (e.key === 'Delete' || e.key === 'Backspace') {
      e.preventDefault();
      this.remove(item);
    }
  }

  /** @param {Item} item */
  turn(item) {
    if (item.kind === 'door') {
      item.hinge = item.hinge === 'start' ? 'end' : 'start';
    } else {
      Object.assign(item, rotate(item, this.room));
    }
    this.update(true);
    this.focusItem(item.id);
  }

  /** @param {Item} item */
  remove(item) {
    this.items = this.items.filter((i) => i !== item);
    this.selected = null;
    this.update(true);
    this.status(`${item.label} tolto dalla pianta.`);
  }

  /** @param {string} id */
  focusItem(id) {
    const node = this.svg.querySelector(`[data-id="${id}"]`);
    if (node instanceof SVGElement) node.focus({ preventScroll: true });
  }

  /** @param {string} text */
  status(text) {
    const node = this.root.querySelector('.qm-plan__status');
    if (node) node.textContent = text;
  }

  /** @param {boolean} results Also rewrite the result list (not on every drag frame). */
  update(results) {
    const res = this.draw();
    this.drawPanel();
    if (results) this.writeResult(res);
  }

  /** Draw the plan. Returns the evaluation it coloured. */
  draw() {
    const { room } = this;
    const res = evaluatePlan(room, this.items, this.cfg, this.rules);
    const pad = Math.max(room.w, room.d) * 0.06;
    const fs = Math.max(room.w, room.d) / 24;
    const s = this.svg;
    s.setAttribute('viewBox', `${-pad} ${-pad} ${room.w + 2 * pad} ${room.d + 2 * pad}`);
    s.style.setProperty('--fs', `${fs}px`);
    // Three layers. Item nodes stay in the DOM while they exist: replacing the node under a finger
    // makes the browser cancel the touch drag.
    if (!this.layers) {
      s.replaceChildren();
      this.layers = { back: svg('g', {}, s), items: svg('g', {}, s), front: svg('g', {}, s) };
    }
    const { back, items, front } = this.layers;
    back.replaceChildren();
    svg('rect', { class: 'qm-plan__floor', x: 0, y: 0, width: room.w, height: room.d }, back);
    for (const c of res.checks) {
      if (!c.zone || !c.level || c.zone.w <= 0 || c.zone.h <= 0) continue;
      svg('rect', { class: `qm-plan__zone qm-plan__zone--${c.level}`, x: c.zone.x, y: c.zone.y, width: c.zone.w, height: c.zone.h }, back);
    }

    const bad = new Set(res.checks.filter((c) => c.level === 'bad' && c.kind !== 'door').flatMap((c) => [c.item.id, c.other?.id]));
    const ids = new Set(this.items.map((i) => i.id));
    for (const [id, node] of this.nodes) {
      if (!ids.has(id)) {
        node.g.remove();
        this.nodes.delete(id);
      }
    }
    for (const item of this.items) {
      let node = this.nodes.get(item.id);
      if (!node) {
        const g = svg('g', { 'data-id': item.id, tabindex: 0, role: 'button' }, items);
        node = { g, hit: svg('rect', {}, g) };
        this.nodes.set(item.id, node);
      }
      const { g, hit } = node;
      while (g.lastChild && g.lastChild !== hit) g.lastChild.remove();
      g.setAttribute('aria-pressed', String(item.id === this.selected));
      g.setAttribute('class', `qm-plan__item qm-plan__item--${item.kind}${bad.has(item.id) ? ' qm-plan__item--bad' : ''}`);
      if (item.kind === 'door') {
        this.drawDoor(g, hit, item, res.checks.some((c) => c.kind === 'door' && c.item === item && c.level === 'bad'));
        g.setAttribute('aria-label', `${item.label} ${num(item.w)} cm, parete ${WALL_TEXT[item.wall]}. Trascina lungo le pareti o usa le frecce; R inverte l'apertura.`);
        continue;
      }
      const r = footprint(item, room);
      g.setAttribute('aria-label', `${item.label} ${num(item.w)} × ${num(item.d)} cm. Trascina o usa le frecce per spostarlo; R per ruotarlo, Canc per toglierlo.`);
      for (const [k, v] of Object.entries({ class: 'qm-plan__body', x: r.x, y: r.y, width: r.w, height: r.h, rx: Math.min(4, r.w / 8) })) hit.setAttribute(k, String(v));
      this.drawMark(g, item, r);
      const label = svg('text', { class: 'qm-plan__label', x: r.x + r.w / 2, y: r.y + r.h / 2, 'text-anchor': 'middle', 'dominant-baseline': 'central' }, g);
      label.textContent = r.w > fs * 4 && r.h > fs * 1.5 ? `${num(item.w)}×${num(item.d)}` : '';
    }

    front.replaceChildren();
    for (const c of res.checks) {
      if (!c.zone || !c.level || c.cm === undefined || c.zone.w <= 0 || c.zone.h <= 0) continue;
      const t = svg('text', { class: `qm-plan__cm qm-plan__cm--${c.level}`, x: c.zone.x + c.zone.w / 2, y: c.zone.y + c.zone.h / 2, 'text-anchor': 'middle', 'dominant-baseline': 'central' }, front);
      t.textContent = num(c.cm);
    }
    svg('rect', { class: 'qm-plan__walls', x: 0, y: 0, width: room.w, height: room.d }, front);
    for (const item of this.items) {
      if (item.kind !== 'door') continue;
      const sw = doorSwing(item, room);
      svg('line', { class: 'qm-plan__gap', x1: sw.hinge.x, y1: sw.hinge.y, x2: sw.free.x, y2: sw.free.y }, front);
    }
    return res;
  }

  /**
   * Head of the bed, doors of the wardrobe, chair side of the desk.
   * @param {SVGElement} g
   * @param {Furniture} item
   * @param {Rect} r
   */
  drawMark(g, item, r) {
    const f = frontDir(item);
    const t = Math.min(r.w, r.h) * 0.12;
    if (item.kind === 'bed') {
      // Pillow band at the head (opposite the front).
      const band = { n: { x: r.x, y: r.y + r.h - t * 2, w: r.w, h: t * 2 }, s: { x: r.x, y: r.y, w: r.w, h: t * 2 }, w: { x: r.x + r.w - t * 2, y: r.y, w: t * 2, h: r.h }, e: { x: r.x, y: r.y, w: t * 2, h: r.h } }[f];
      svg('rect', { class: 'qm-plan__mark', x: band.x, y: band.y, width: band.w, height: band.h }, g);
    } else if (item.kind === 'wardrobe' || item.kind === 'desk') {
      const line = { s: [r.x, r.y + r.h, r.x + r.w, r.y + r.h], n: [r.x, r.y, r.x + r.w, r.y], w: [r.x, r.y, r.x, r.y + r.h], e: [r.x + r.w, r.y, r.x + r.w, r.y + r.h] }[f];
      svg('line', { class: 'qm-plan__front', x1: line[0], y1: line[1], x2: line[2], y2: line[3] }, g);
    }
  }

  /**
   * Door: opening on the wall, leaf and swing arc.
   * @param {SVGElement} g
   * @param {SVGElement} area Touch/click area (the swing square), kept between redraws.
   * @param {Door} door
   * @param {boolean} hit
   */
  drawDoor(g, area, door, hit) {
    const sw = doorSwing(door, this.room);
    const { hinge, free, r, box } = sw;
    // Open leaf: perpendicular to the wall, from the hinge into the room.
    const into = { n: [0, 1], s: [0, -1], w: [1, 0], e: [-1, 0] }[door.wall];
    const leaf = { x: hinge.x + into[0] * r, y: hinge.y + into[1] * r };
    for (const [k, v] of Object.entries({ class: 'qm-plan__hit', x: box.x, y: box.y, width: box.w, height: box.h })) area.setAttribute(k, String(v));
    const sweep = (free.x - hinge.x) * (leaf.y - hinge.y) - (free.y - hinge.y) * (leaf.x - hinge.x) > 0 ? 1 : 0;
    svg('path', { class: `qm-plan__swing${hit ? ' qm-plan__swing--bad' : ''}`, d: `M${hinge.x} ${hinge.y}L${leaf.x} ${leaf.y}A${r} ${r} 0 0 ${sweep} ${free.x} ${free.y}Z` }, g);
    svg('line', { class: 'qm-plan__leaf', x1: hinge.x, y1: hinge.y, x2: leaf.x, y2: leaf.y }, g);
  }

  /** Panel for the selected item: size fields, rotate, remove. */
  drawPanel() {
    const item = this.find(this.selected);
    const p = this.panel;
    if (!item) {
      p.hidden = true;
      p.replaceChildren();
      return;
    }
    if (p.getAttribute('data-for') === item.id && !p.hidden) return;
    p.hidden = false;
    p.setAttribute('data-for', item.id);
    p.replaceChildren();
    p.append(el('p', 'qm-plan__selname', `Selezionato: ${item.label}`));
    const fields = el('div', 'qm-plan__fields');
    /**
     * @param {string} label
     * @param {number} value
     * @param {(v: number) => void} set
     */
    const field = (label, value, set) => {
      const id = `qm-plan-f${fields.children.length}`;
      const wrap = el('div', 'qm-field');
      const lab = /** @type {HTMLLabelElement} */ (el('label', '', label));
      lab.htmlFor = id;
      const input = /** @type {HTMLInputElement} */ (el('input', 'qm-input'));
      input.id = id;
      input.type = 'text';
      input.inputMode = 'decimal';
      input.autocomplete = 'off';
      input.value = String(value);
      input.addEventListener('change', () => {
        const v = parseCm(input.value, { max: 600 });
        const okv = v !== null && v >= 10;
        input.setAttribute('aria-invalid', okv ? 'false' : 'true');
        if (!okv || v === null) return;
        set(Math.round(v));
        if (item.kind !== 'door') Object.assign(item, clampInto(footprint(item, this.room), this.room));
        this.update(true);
      });
      wrap.append(lab, input);
      fields.append(wrap);
    };
    if (item.kind === 'door') {
      field('Larghezza porta (cm)', item.w, (v) => {
        item.w = v;
        const len = item.wall === 'n' || item.wall === 's' ? this.room.w : this.room.d;
        item.pos = Math.min(item.pos, Math.max(0, len - v));
      });
    } else {
      field(item.kind === 'bed' ? 'Larghezza esterna (cm)' : 'Larghezza (cm)', item.w, (v) => (item.w = v));
      field(item.kind === 'bed' ? 'Lunghezza esterna (cm)' : 'Profondità (cm)', item.d, (v) => (item.d = v));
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
        this.update(true);
      });
      wrap.append(lab, sel);
      fields.append(wrap);
      if (item.doors !== 'scorrevole') field('Larghezza di un\'anta (cm)', item.leaf || this.data.wardrobe.doorWidth.cm, (v) => (item.leaf = v));
    }
    p.append(fields);
    const bar = el('div', 'qm-plan__btns');
    const turn = el('button', 'qm-btn qm-btn--ghost', item.kind === 'door' ? 'Inverti apertura' : 'Ruota 90°');
    turn.setAttribute('type', 'button');
    turn.addEventListener('click', () => this.turn(item));
    const del = el('button', 'qm-btn qm-btn--ghost', 'Togli');
    del.setAttribute('type', 'button');
    del.addEventListener('click', () => this.remove(item));
    bar.append(turn, del);
    p.append(bar);
  }

  /**
   * Text of one check.
   * @param {Check} c
   * @returns {string}
   */
  checkText(c) {
    const name = c.item.label;
    const lv = c.level ? LEVEL_TEXT[c.level] : '';
    switch (c.kind) {
      case 'outside':
        return `${name}: esce dalla stanza.`;
      case 'overlap':
        return `${name} e ${c.other ? THE[c.other.kind] : ''}: si sovrappongono.`;
      case 'door':
        return c.level === 'bad' && c.other ? `${name}: aprendosi urta ${THE[c.other.kind]}.` : `${name}: si apre senza urtare i mobili.`;
      case 'blocked':
        return `${name}: nessun lato libero per salire e scendere.`;
      case 'wall':
        return `${name}: lato ${DIR_TEXT[/** @type {Dir} */ (c.dir)]} contro il muro o un mobile.`;
      case 'side':
        return `${name}, passaggio ${DIR_TEXT[/** @type {Dir} */ (c.dir)]}: ${cm(c.cm ?? 0)} (${lv}).`;
      case 'foot':
        return `${name}, passaggio ai piedi: ${cm(c.cm ?? 0)} (${lv}).`;
      case 'front':
        if ((c.cm ?? 0) <= 5) return `${name}: davanti non c'è spazio${c.item.kind === 'wardrobe' ? ' per aprire le ante' : ' per la sedia'}.`;
        if (c.item.kind === 'desk') return `${name}, spazio per la sedia: ${cm(c.cm ?? 0)} (${lv}).`;
        return `${name}, passaggio davanti: ${cm(c.cm ?? 0)} (${lv})${c.doorTouches ? ': l\'anta aperta tocca il mobile di fronte' : ''}.`;
      default:
        return name;
    }
  }

  /** @param {ReturnType<Planner['draw']>} res */
  writeResult(res) {
    const head = {
      ok: 'Ci sta: i passaggi sono comodi.',
      warn: 'Ci sta, ma alcuni passaggi sono stretti.',
      bad: 'Così non va: guarda i punti in rosso.',
    }[res.level];
    const box = el('div', `qm-result qm-result--${res.level}`);
    box.setAttribute('data-qm-level', res.level);
    box.append(el('p', 'qm-result__head', this.items.length ? head : 'Aggiungi un mobile per iniziare.'));
    const list = el('ul', 'qm-result__list');
    const order = { bad: 0, warn: 1, ok: 2 };
    const rows = [...res.checks].sort((a, b) => (a.level ? order[a.level] : 3) - (b.level ? order[b.level] : 3));
    for (const c of rows) list.append(el('li', c.level ? `qm-dot qm-dot--${c.level}` : '', this.checkText(c)));
    if (rows.length) box.append(list);
    const area = res.area;
    box.append(el('p', 'qm-result__note', `Stanza ${num(this.room.w)} × ${num(this.room.d)} cm = ${formatCm(area.area, { decimals: 2, unit: false })} m².`));
    if (area.belowOne) box.append(el('p', 'qm-result__note', `Per legge una camera da letto per una persona deve avere almeno ${num(this.cfg.legal.minAreaOne)} m² (D.M. 5 luglio 1975, salvo deroghe).`));
    else if (area.belowTwo) box.append(el('p', 'qm-result__note', `Con un letto per due persone la camera deve avere almeno ${num(this.cfg.legal.minAreaTwo)} m² (D.M. 5 luglio 1975, salvo deroghe).`));
    box.append(el('p', 'qm-result__note', NOTE));
    this.out.replaceChildren(box);
  }
}

for (const root of document.querySelectorAll('.qm-plan')) {
  if (root instanceof HTMLElement) new Planner(root).start();
}
