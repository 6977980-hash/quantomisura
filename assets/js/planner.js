// @ts-check
/**
 * Room planner UI (/progettare-camera-da-letto/): to-scale SVG plan, drag (mouse and touch) and keyboard
 * moves, rotate, add and remove furniture, save in the browser, share link (#p=…), PNG (planner-png.js)
 * route from the door (planner-route.js) and ready layouts (planner-layouts.js). Geometry in plan.js, passage rules from calc.js (same as "Ci sta?").
 * Reads the item data inlined by inc/planner.php. No innerHTML with user data.
 * Loaded as an ES module (WordPress import map: "qm-calc" -> calc.js, "qm-plan" -> plan.js).
 */
import { parseCm, formatCm, levelFor, checkWardrobe, bedroomArea, frameAllowance, frameSmallerThanMattress, looksLikeMetres } from 'qm-calc';
import { footprint, frontDir, evaluatePlan, overlapArea, swingHits, snapRect, clampInto, resizeRoom, rotate, doorAt, doorSwing, onWall, wallLength, encodePlan, decodePlan } from 'qm-plan';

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
const THE = { bed: 'il letto', nightstand: 'il comodino', wardrobe: "l'armadio", desk: 'la scrivania', chest: 'il comò', sofa: 'il divano', table: 'il tavolo', radiator: 'il termosifone', door: 'la porta', window: 'la finestra' };
/** Space in front of a piece: what it is for. @type {Record<string, string>} */
const FRONT_TEXT = { desk: 'spazio per la sedia', chest: 'spazio per aprire i cassetti', radiator: 'spazio libero davanti' };
/** Browser storage key; the plan code in the address starts with HASH. */
const KEY = 'qm-plan';
const HASH = '#p=';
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
const cm = (n) => formatCm(n);
/** @param {number} n */
const num = (n) => formatCm(n, { unit: false });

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
      front: { desk: this.data.desk.chair, chest: this.data.chest.front, sofa: this.data.sofa.front, radiator: this.data.radiator.front },
      table: this.data.table.clearance,
      legal: this.data.bed.legal,
    };
    this.rules = { levelFor, checkWardrobe, bedroomArea };
    /** @type {Map<string, { g: SVGElement, hit: SVGElement }>} */
    this.nodes = new Map();
    /** @type {{ back: SVGElement, items: SVGElement, front: SVGElement } | null} */
    this.layers = null;
    /** Save the user's changes (off while a plan is being opened). */
    this.live = false;
    /** The plan came from a link: keep the address up to date. */
    this.shared = false;
    /** Buttons that show an outcome ("Link copiato") and their normal text. @type {Map<HTMLElement, string>} */
    this.labels = new Map();
    /** The user's own saved plan, when a link opened another one: do not overwrite it. */
    this.own = '';
    /** Room and pieces the shown layouts are for (see sameSet()). @type {string[]} */
    this.sets = [];
    /** Route check, once loaded. @type {typeof import('./planner-route.js').cutOff | null} */
    this.cutOff = null;
    /** Code of the example as laid out by example(). */
    this.sample = '';
  }

  start() {
    this.open();
    // A plan link pasted in the address bar of the open page.
    addEventListener('hashchange', () => {
      if (location.hash.startsWith(HASH)) this.open();
    });
    for (const input of [this.roomW, this.roomD]) input.addEventListener('change', () => this.readRoom());
    this.root.querySelector('.qm-plan__add')?.addEventListener('click', () => this.add(this.addSel.value));
    this.root.querySelector('.qm-plan__reset')?.addEventListener('click', () => {
      this.example();
    });
    const button = (/** @type {string} */ name, /** @type {(b: HTMLElement) => void} */ run) => {
      const b = this.root.querySelector(`.qm-plan__${name}`);
      if (b instanceof HTMLElement) b.addEventListener('click', () => run(b));
    };
    button('living', (b) => this.load(b.dataset.plan || ''));
    button('mine', () => {
      this.live = false;
      this.load(this.own);
      this.leaveLink();
      this.live = true;
    });
    for (const b of this.root.querySelectorAll('.qm-plan__link, .qm-plan__png')) if (b instanceof HTMLElement) this.labels.set(b, b.textContent || '');
    button('link', (b) => {
      const url = `${location.origin}${location.pathname}${HASH}${encodePlan(this.room, this.items)}`;
      const manual = () => {
        history.replaceState(null, '', url);
        b.textContent = 'Copia l\'indirizzo del browser';
      };
      if (!navigator.clipboard) return manual();
      navigator.clipboard.writeText(url).then(() => { b.textContent = 'Link copiato'; }, manual);
    });
    button('autobtn', () => this.propose());
    button('png', (b) => {
      this.selected = null;
      this.update(false);
      import('qm-plan-png')
        .then((m) => m.savePng(this.svg, `Stanza ${num(this.room.w)} × ${num(this.room.d)} cm · ${location.host}`))
        .then(() => { b.textContent = 'Immagine scaricata'; }, () => { b.textContent = 'Immagine non riuscita: riprova'; });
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

  /** First plan: from the link, else the one saved in this browser, else the example. */
  open() {
    this.live = false;
    let saved = '';
    try {
      saved = localStorage.getItem(KEY) || '';
    } catch { /* Storage blocked: nothing saved. */ }
    const code = location.hash.startsWith(HASH) ? location.hash.slice(HASH.length) : '';
    this.shared = this.load(code);
    this.own = this.shared && saved !== code ? saved : '';
    if (this.shared) this.root.scrollIntoView();
    else if (!this.load(saved)) this.example();
    this.showRoom();
    this.showMine();
    this.live = true;
  }

  /** Room size in the two fields. */
  showRoom() {
    this.roomW.value = String(this.room.w).replace('.', ',');
    this.roomD.value = String(this.room.d).replace('.', ',');
  }

  /**
   * The room, the pieces with their sizes and the place of doors, windows and radiators: what a layout depends on.
   * @param {Item[]} items
   */
  setCode(items) {
    const rows = items.map((i) => encodePlan(this.room, [onWall(i) || i.kind === 'radiator' ? i : { ...i, x: 0, y: 0, rot: 0 }]));
    return rows.sort().join();
  }

  /** "Proponi disposizioni": search and show the layouts (module loaded on click). */
  propose() {
    const box = this.root.querySelector('.qm-plan__auto');
    if (!(box instanceof HTMLElement)) return;
    const say = (/** @type {string} */ text, wait = '') => box.replaceChildren(el('p', `qm-plan__autohead${wait}`, text));
    box.hidden = false;
    const { room, items } = this;
    if (items.every((i) => onWall(i) || i.kind === 'radiator')) {
      this.sets = [];
      return say('Aggiungi prima un letto o un altro mobile.');
    }
    // Keeps the height of the coming cards, so the page does not jump.
    say('Cerco le disposizioni…', ' qm-plan__autohead--wait');
    const before = encodePlan(room, items);
    const sets = [this.setCode(items)];
    this.sets = sets;
    const base = { footprint, frontDir, onWall, overlapArea, swingHits, doorSwing, evaluatePlan };
    const show = (/** @type {string} */ code) => {
      this.load(code);
      this.svg.scrollIntoView({ block: 'nearest' });
    };
    Promise.all([import('qm-plan-layouts'), import('qm-plan-route')])
      .then(async ([m, { cutOff }]) => {
        const geo = { ...base, cutOff };
        const found = await m.run(m.findLayouts(room, items.map((i) => ({ ...i })), this.cfg, this.rules, geo), () => this.sets !== sets);
        if (!found || this.sets !== sets) return;
        m.showLayouts(box, room, found, geo, this.cfg.bed.side.warn, (list) => {
          sets.push(this.setCode(list));
          show(encodePlan(room, list));
        }, () => show(before));
      })
      .catch(() => say('Ricerca non riuscita: riprova.'));
  }

  /** The proposals are for another room or other pieces: hide them. */
  dropLayouts() {
    if (!this.sets.length || this.sets.includes(this.setCode(this.items))) return;
    this.sets = [];
    const box = this.root.querySelector('.qm-plan__auto');
    if (box instanceof HTMLElement) box.hidden = true;
  }

  /** Button back to the user's own plan. */
  showMine() {
    const b = this.root.querySelector('.qm-plan__mine');
    if (b instanceof HTMLElement) b.hidden = !this.own;
  }

  /** The plan is no longer the one of the link. */
  leaveLink() {
    this.shared = false;
    this.own = '';
    history.replaceState(null, '', location.pathname + location.search);
    this.showMine();
  }

  /** Keep the plan after a change: in this browser, and in the address when it came from a link. */
  save() {
    for (const [b, text] of this.labels) b.textContent = text;
    if (!this.live) return;
    const code = encodePlan(this.room, this.items);
    if (this.shared) history.replaceState(null, '', HASH + code);
    if (this.own) return;
    try {
      localStorage.setItem(KEY, code);
    } catch { /* Storage blocked or full: the plan still works. */ }
  }

  /**
   * Show the plan of a code.
   * @param {string} code
   * @returns {boolean} false = not a plan (nothing changed).
   */
  load(code) {
    let text = code;
    try {
      text = decodeURIComponent(code);
    } catch { /* Not encoded. */ }
    const plan = decodePlan(text, MAX_ITEMS);
    if (!plan) return false;
    this.room = plan.room;
    this.items = plan.items;
    for (const item of this.items) {
      item.id = `i${++this.seq}`;
      const size = this.mattress(item);
      item.label = size ? `Letto ${(size.label || '').toLowerCase()}` : item.kind === 'bed' ? 'Letto' : this.data[item.kind].label;
      if (item.kind === 'bed' && size) {
        // A link can be edited by hand: the bed is never smaller than its mattress.
        item.mattress = size.width;
        item.w = Math.max(item.w, size.width);
        item.d = Math.max(item.d, size.length);
        Object.assign(item, clampInto(footprint(item, this.room), this.room));
      }
    }
    this.selected = null;
    this.showRoom();
    this.update(true);
    return true;
  }

  /**
   * Mattress size of a bed (undefined for anything else, or a bed of unknown size).
   * @param {Item} item
   * @returns {import('./calc.js').BedSize | undefined}
   */
  mattress(item) {
    return item.kind === 'bed' ? this.data.bed.sizes.find((/** @type {{id: string}} */ s) => s.id === item.size) : undefined;
  }

  /** Example: double bed with storage frame, two nightstands, wardrobe in front, door. */
  example() {
    const [bed, stand1, stand2, wardrobe] = /** @type {Furniture[]} */ (['bed-matrimoniale', 'nightstand', 'nightstand', 'wardrobe'].map((v) => this.newItem(v)));
    const door = /** @type {Door} */ (this.newItem('door'));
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
    this.items = [bed, ...(bed.x >= stand1.w ? [stand1, stand2] : []), wardrobe, door];
    this.sample = encodePlan(this.room, this.items);
    this.selected = null;
    this.update(true);
  }

  /**
   * New item from a picker value: the kind, plus the size id for beds, sofas and tables ("bed-<size id>").
   * @param {string} value
   * @returns {Item | null}
   */
  newItem(value) {
    const id = `i${++this.seq}`;
    const [, kind, size] = /** @type {string[]} */ (value.match(/^([a-z]+)-?(.*)$/) || []);
    const d = this.data[kind];
    if (!d) return null;
    if (kind === 'door' || kind === 'window') return { id, kind, label: d.label, wall: 's', pos: 0, w: d.width.cm, hinge: 'start' };
    /** @type {Furniture} */
    const item = { id, kind: /** @type {Furniture['kind']} */ (kind), label: d.label, x: 0, y: 0, rot: 0, w: d.width?.cm, d: d.depth?.cm };
    const s = d.sizes?.find((/** @type {{id: string}} */ x) => x.id === size);
    if (kind === 'bed') {
      const extra = frameAllowance(d.frame, d.frame.default, s);
      return { ...item, label: `Letto ${s.label.toLowerCase()}`, w: s.width + extra.extraWidth, d: s.length + extra.extraLength, size, mattress: s.width };
    }
    if (s) return { ...item, w: s.width, d: s.depth };
    // Four hinged doors of the standard leaf width (wardrobe.json); the user can change the width.
    if (kind === 'wardrobe') return { ...item, w: 4 * d.doorWidth.cm, doors: 'battente', leaf: d.doorWidth.cm };
    return item;
  }

  /** @param {string} value */
  add(value) {
    if (this.items.length >= MAX_ITEMS) {
      this.status(`Puoi mettere al massimo ${MAX_ITEMS} elementi.`);
      return;
    }
    const item = this.newItem(value);
    if (!item) return;
    if (!onWall(item)) {
      // First free spot on a coarse grid, else the top-left corner (the check then shows the overlap).
      Object.assign(item, this.freeSpot(item));
    } else {
      // First wall with a free stretch (its middle, else from the start), else the middle of the bottom wall.
      const spots = /** @type {Dir[]} */ (['s', 'e', 'n', 'w']).flatMap((wall) => {
        const max = Math.max(0, wallLength(wall, this.room) - item.w);
        return [Math.round(max / 2), ...Array.from({ length: Math.floor(max / 10) + 1 }, (_, i) => i * 10)].map((pos) => ({ wall, pos }));
      });
      const taken = this.items.map((i) => footprint(i, this.room));
      Object.assign(item, spots.find((s) => item.w <= wallLength(s.wall, this.room) && taken.every((r) => !overlapArea(r, footprint({ ...item, ...s }, this.room)))) || spots[0]);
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
    const next = { ...this.room };
    for (const [input, key] of /** @type {[HTMLInputElement, 'w' | 'd'][]} */ ([[this.roomW, 'w'], [this.roomD, 'd']])) {
      const v = parseCm(input.value, { max: 2000 });
      const err = this.root.querySelector(`#${input.id}-err`);
      let msg = '';
      if (v === null || v < 100) msg = 'Scrivi una misura in cm, da 100 a 2.000.';
      if (v !== null && looksLikeMetres(v)) msg = 'Sembra una misura in metri: scrivi i centimetri (es. 350).';
      if (err) err.textContent = msg;
      input.setAttribute('aria-invalid', msg ? 'true' : 'false');
      if (msg || v === null) ok = false;
      else next[key] = v;
    }
    if (!ok) return;
    // The example nobody has touched yet is laid out again for the new room.
    const untouched = encodePlan(this.room, this.items) === this.sample;
    if (!untouched) resizeRoom(this.items, this.room, next);
    this.room = next;
    if (untouched) this.example();
    else this.update(true);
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
    if (onWall(item)) {
      Object.assign(item, doorAt(p, item.w, this.room));
    } else {
      const fp = footprint(item, this.room);
      const m = this.svg.getScreenCTM();
      const tol = m ? SNAP_PX / m.a : 5;
      const others = this.items.filter((i) => i !== item && !onWall(i)).map((i) => footprint(i, this.room));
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
      if (onWall(item)) {
        const len = wallLength(item.wall, this.room);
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
    if (onWall(item)) {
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
    if (results) {
      this.addRoute(res);
      this.writeResult(res);
      this.dropLayouts();
      this.save();
    }
  }

  /**
   * Add a warning for each piece that cannot be reached from a door (planner-route.js, loaded when the plan is no
   * longer the first example, whose route a unit test checks). Only when nothing is red: that comes first.
   * @param {ReturnType<Planner['draw']>} res
   */
  addRoute(res) {
    const { room, items, cutOff } = this;
    const code = encodePlan(room, items);
    if (res.level === 'bad' || !items.some((i) => i.kind === 'door') || (code === this.sample && code.startsWith('350x400_'))) return;
    if (!cutOff) {
      import('qm-plan-route').then((m) => {
        this.cutOff = m.cutOff;
        this.update(true);
      }, () => {});
      return;
    }
    const body = this.cfg.bed.side.warn;
    const geo = { footprint, onWall };
    // The slower check with a round person only when the strict one finds something.
    if (!cutOff(room, items, res, body, geo).length) return;
    for (const item of cutOff(room, items, res, body, geo, true)) {
      res.checks.push({ kind: 'route', level: 'warn', item });
      res.level = 'warn';
    }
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
      if (onWall(item)) {
        const r = footprint(item, room);
        for (const [k, v] of Object.entries({ class: 'qm-plan__hit', x: r.x, y: r.y, width: r.w, height: r.h })) hit.setAttribute(k, String(v));
        g.setAttribute('aria-label', `${item.label} ${num(item.w)} cm, parete ${WALL_TEXT[item.wall]}. Trascina lungo le pareti o usa le frecce.`);
        continue;
      }
      const r = footprint(item, room);
      const name = this.data[item.kind].label;
      const size = `${num(item.w)} × ${num(item.d)}`;
      const variant = item.label.replace(name, '').trim();
      // Starts with the words drawn on the piece, so voice control finds it by what is seen (WCAG 2.5.3).
      g.setAttribute('aria-label', `${name} ${size} cm${variant ? `, ${variant}` : ''}. Trascina o usa le frecce per spostarlo; R per ruotarlo, Canc per toglierlo.`);
      for (const [k, v] of Object.entries({ class: 'qm-plan__body', x: r.x, y: r.y, width: r.w, height: r.h, rx: Math.min(4, r.w / 8) })) hit.setAttribute(k, String(v));
      this.drawMark(g, item, r);
      const lines = [r.w > fs * (name.length * 0.65 + 1) && r.h > fs * 2.6 ? name : '', r.w > fs * size.length * 0.56 && r.h > fs * 1.5 ? size : ''].filter(Boolean);
      lines.forEach((text, i) => {
        svg('text', { class: 'qm-plan__label', x: r.x + r.w / 2, y: r.y + r.h / 2 + (i - (lines.length - 1) / 2) * fs * 1.15, 'text-anchor': 'middle', 'dominant-baseline': 'central' }, g).textContent = text;
        g.append(' '); // The two lines are two words, not one, for assistive tools.
      });
    }

    front.replaceChildren();
    // Where two passages overlap only the smaller number is written (the list has them all).
    /** @type {Rect[]} */
    const labels = [];
    for (const c of [...res.checks].sort((a, b) => (a.cm ?? 0) - (b.cm ?? 0))) {
      if (!c.zone || !c.level || c.cm === undefined || c.zone.w <= 0 || c.zone.h <= 0) continue;
      const x = c.zone.x + c.zone.w / 2;
      const y = c.zone.y + c.zone.h / 2;
      const w = num(c.cm).length * fs * 0.65;
      const box = { x: x - w / 2, y: y - fs / 2, w, h: fs };
      if (labels.some((l) => overlapArea(l, box))) continue;
      labels.push(box);
      const t = svg('text', { class: `qm-plan__cm qm-plan__cm--${c.level}`, x, y, 'text-anchor': 'middle', 'dominant-baseline': 'central' }, front);
      t.textContent = num(c.cm);
    }
    svg('rect', { class: 'qm-plan__walls', x: 0, y: 0, width: room.w, height: room.d }, front);
    for (const item of this.items) {
      if (!onWall(item)) continue;
      const sw = doorSwing(item, room);
      svg('line', { class: `qm-plan__gap qm-plan__gap--${item.kind}`, x1: sw.hinge.x, y1: sw.hinge.y, x2: sw.free.x, y2: sw.free.y }, front);
    }
    return res;
  }

  /**
   * Head of the bed, back of the sofa, doors of the wardrobe, chair side of the desk, drawers of the chest.
   * @param {SVGElement} g
   * @param {Furniture} item
   * @param {Rect} r
   */
  drawMark(g, item, r) {
    const f = frontDir(item);
    const t = Math.min(r.w, r.h) * 0.12;
    if (item.kind === 'bed' || item.kind === 'sofa') {
      // Pillow band at the head, sofa back (opposite the front).
      const band = { n: { x: r.x, y: r.y + r.h - t * 2, w: r.w, h: t * 2 }, s: { x: r.x, y: r.y, w: r.w, h: t * 2 }, w: { x: r.x + r.w - t * 2, y: r.y, w: t * 2, h: r.h }, e: { x: r.x, y: r.y, w: t * 2, h: r.h } }[f];
      svg('rect', { class: 'qm-plan__mark', x: band.x, y: band.y, width: band.w, height: band.h }, g);
    } else if (item.kind === 'wardrobe' || item.kind === 'desk' || item.kind === 'chest') {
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
     * @param {(v: number) => string} [refuse] Message when the value is impossible.
     */
    const field = (label, value, set, refuse) => {
      const id = `qm-plan-f${fields.children.length}`;
      const wrap = el('div', 'qm-field');
      const lab = /** @type {HTMLLabelElement} */ (el('label', '', label));
      lab.htmlFor = id;
      const input = /** @type {HTMLInputElement} */ (el('input', 'qm-input'));
      input.id = id;
      input.type = 'text';
      input.inputMode = 'decimal';
      input.autocomplete = 'off';
      input.value = String(value).replace('.', ',');
      const err = el('p', 'qm-field__err');
      err.id = `${id}-err`;
      input.setAttribute('aria-describedby', err.id);
      input.addEventListener('change', () => {
        const typed = parseCm(input.value, { max: 600 });
        const v = typed === null ? 0 : Math.round(typed * 10) / 10;
        const msg = v < 10 ? 'Scrivi una misura in cm, da 10 a 600.' : refuse?.(v) || '';
        input.setAttribute('aria-invalid', String(!!msg));
        err.textContent = msg;
        if (msg) return;
        set(v);
        if (!onWall(item)) Object.assign(item, clampInto(footprint(item, this.room), this.room));
        this.update(true);
      });
      wrap.append(lab, input, err);
      fields.append(wrap);
    };
    if (onWall(item)) {
      field('Larghezza (cm)', item.w, (v) => {
        item.w = v;
        item.pos = Math.min(item.pos, Math.max(0, wallLength(item.wall, this.room) - v));
      }, (v) => {
        const len = wallLength(item.wall, this.room);
        return v > len ? `Troppo larga: la parete misura ${cm(len)}.` : '';
      });
    } else {
      const m = this.mattress(item);
      const small = (/** @type {number} */ w, /** @type {number} */ d) => {
        const s = m && frameSmallerThanMattress(m, { width: w, length: d });
        return m && s && (s.width || s.length) ? `Il letto non può essere più piccolo del materasso (${num(m.width)} × ${cm(m.length)}). Per un altro letto, aggiungilo dal menu.` : '';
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
    if (item.kind !== 'window') bar.append(turn);
    bar.append(del);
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
        return onWall(c.item) ? `${name}: è più larga della parete.` : `${name}: esce dalla stanza.`;
      case 'overlap':
        return `${name} e ${c.other ? THE[c.other.kind] : ''}: si sovrappongono.`;
      case 'openings':
        return `${name} e ${c.other ? THE[c.other.kind] : ''}: si sovrappongono sulla stessa parete.`;
      case 'door':
        return c.level === 'bad' && c.other ? `${name}: aprendosi urta ${THE[c.other.kind]}.` : `${name}: si apre senza urtare i mobili.`;
      case 'window':
        return c.other ? `${name}: ${THE[c.other.kind]} davanti la copre e ne ostacola l'apertura.` : `${name}: nessun armadio davanti.`;
      case 'route':
        return `${name}: ${onWall(c.item) ? 'da qui non si arriva al resto della stanza' : 'dalla porta non ci si arriva'} con almeno ${cm(this.cfg.bed.side.warn)} di passaggio.`;
      case 'blocked':
        return `${name}: nessun lato libero${c.item.kind === 'bed' ? ' per salire e scendere' : ' per sedersi'}.`;
      case 'wall':
        return `${name}: lato ${WALL_TEXT[/** @type {Dir} */ (c.dir)]} contro ${c.wall ? 'il muro' : 'un mobile'}${c.level ? ': si scende solo dall\'altro lato' : ''}.`;
      case 'side':
        if (c.item.kind === 'table') return `${name}, spazio per le sedie ${WALL_TEXT[/** @type {Dir} */ (c.dir)]}: ${cm(c.cm ?? 0)} (${lv}).`;
        return `${name}, passaggio ${DIR_TEXT[/** @type {Dir} */ (c.dir)]}: ${cm(c.cm ?? 0)} (${lv}).`;
      case 'foot':
        return `${name}, passaggio ai piedi: ${cm(c.cm ?? 0)} (${lv}).`;
      case 'front':
        if ((c.cm ?? 0) <= 5) return `${name}: davanti non c'è spazio.`;
        return `${name}, ${FRONT_TEXT[c.item.kind] || 'passaggio davanti'}: ${cm(c.cm ?? 0)} (${lv})${c.doorTouches ? ': l\'anta aperta tocca il mobile di fronte' : ''}.`;
      default:
        return name;
    }
  }

  /** @param {ReturnType<Planner['draw']>} res */
  writeResult(res) {
    const head = {
      ok: 'Ci sta: i passaggi sono comodi.',
      warn: 'Ci sta, ma controlla i punti in giallo.',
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
    const bed = this.items.some((i) => i.kind === 'bed');
    box.append(el('p', 'qm-result__note', `Stanza ${num(this.room.w)} × ${num(this.room.d)} cm = ${formatCm(area.area, { decimals: 2, unit: false })} m².`));
    if (bed && area.belowOne) box.append(el('p', 'qm-result__note', `Per legge una camera da letto per una persona deve avere almeno ${num(this.cfg.legal.minAreaOne)} m² (D.M. 5 luglio 1975, salvo deroghe).`));
    else if (bed && area.belowTwo) box.append(el('p', 'qm-result__note', `Con un letto per due persone la camera deve avere almeno ${num(this.cfg.legal.minAreaTwo)} m² (D.M. 5 luglio 1975, salvo deroghe).`));
    box.append(el('p', 'qm-result__note', NOTE));
    this.out.replaceChildren(box);
  }
}

for (const root of document.querySelectorAll('.qm-plan')) {
  if (root instanceof HTMLElement) new Planner(root).start();
}
