// @ts-check
/**
 * "Ci sta?" tool UI. Reads the item data inlined by inc/tool.php, validates the inputs,
 * calls the pure rules in calc.js and writes the result. No innerHTML with user data.
 * Loaded as an ES module (WordPress import map: "qm-calc" -> calc.js, "qm-appliances" -> appliances.js,
 * the second only when an appliance is chosen).
 */
import {
  parseCm,
  formatCm,
  checkBed,
  largestComfortableBed,
  realBedsFit,
  compareBeds,
  frameSmallerThanMattress,
  frameAllowance,
  bedroomArea,
  matchMattress,
  nearestLarger,
  fitShowerTrays,
  fitDoors,
  checkTable,
  checkChairTable,
  checkWardrobe,
  wardrobeDepthAdvice,
  looksLikeMetres,
  unpackRows,
} from 'qm-calc';

/** @typedef {import('./calc.js').Level} Level */
/** @typedef {import('./calc.js').BedSize} BedSize */
/** @typedef {import('./calc.js').BedConfig} BedConfig */
/** @typedef {import('./calc.js').TableConfig} TableConfig */

/**
 * @typedef {object} ItemData
 * @property {any[]} [sizes] Sizes (shape depends on the item type).
 * @property {string} [default]
 * @property {import('./calc.js').FrameTypes} [frame]
 * @property {BedConfig['thresholds']} [thresholds]
 * @property {BedConfig['legal']} [legal]
 * @property {{ cm: number }} [tolerance]
 * @property {{ extraWidth: number, extraHeight: number }} [opening]
 * @property {{ cm: number }} [accessibleWidth] Clear width of an accessible entrance door (D.M. 236/1989).
 * @property {{ cm: number }} [interiorWidth] Clear width of the other doors (D.M. 236/1989).
 * @property {{ width: number, depth: number }} [minRecommended] Smallest recommended shower tray.
 * @property {TableConfig['people']} [people]
 * @property {TableConfig['shapes']} [shapes]
 * @property {TableConfig['clearance']} [clearance]
 * @property {import('./calc.js').ChairConfig['gap']} [gap] Seat–table top gap thresholds (chair tool).
 * @property {import('./calc.js').ChairConfig['thigh']} [thigh]
 * @property {import('./calc.js').WardrobeConfig['depth']} [depth]
 * @property {import('./calc.js').WardrobeConfig['doorWidth']} [doorWidth]
 * @property {import('./calc.js').WardrobeConfig['passage']} [passage]
 * @property {import('./calc.js').WardrobeConfig['hinged']} [hinged]
 * @property {import('./calc.js').WardrobeConfig['minDepth']} [minDepth]
 * @property {{ fromDepth: number, upTo: number }} [longer] Longer shower trays exist from this length.
 * @property {(import('./appliances.js').WasherConfig['categories'][number] & { group?: string })[]} [categories]
 * @property {import('./appliances.js').ApplianceConfig['margins']} [margins]
 * @property {{ cm: number }} [door] Free space in front of a dishwasher to open the door.
 * @property {{ rows: (number|string)[][], cols?: (number|string)[][], checked?: string }} [models] The page
 *   inlines columns (cols); the constructor turns them into rows.
 */

const NOTE = 'Misure indicative: controlla sempre le misure reali del prodotto e del tuo spazio prima di comprare.';
/** Appliance tools: first note of every result where at least one model fits. */
const ESTIMATE_NOTE = 'Compatibilità stimata sulle misure dichiarate dai produttori: prima di comprare, controlla la scheda e il manuale del modello.';
/** Panels that need appliances.js. */
const APPLIANCES = ['washer', 'fridge', 'dishwasher'];
const LEVEL_TEXT = { ok: 'comodo', warn: 'stretto', bad: 'troppo stretto' };
const SIDE_TEXT = {
  sinistra: 'Lato sinistro',
  destra: 'Lato destro',
  lato: 'Lato libero',
  piedi: 'Ai piedi del letto',
  testata: 'Dietro la testata',
};

/** @param {number} cm */
const cm = (cm) => formatCm(cm);
/** Italian number: thousands dot from 1.000 (toLocaleString leaves 4 digits ungrouped), comma decimal. @param {number} n */
const num = (n) => String(n).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d))/g, '.');
/** Percentage, whole (or "meno dell'1%"). @param {number} part @param {number} total */
const pct = (part, total) => {
  if (!total || !part) return '0%';
  const p = Math.round((part / total) * 100);
  return p === 0 ? 'meno dell\'1%' : `${p}%`;
};
/** "1 modello", "3 modelli". @param {number} n */
const models = (n) => `${num(n)} ${n === 1 ? 'modello' : 'modelli'}`;
/**
 * Models of the suggested type that fit (with the recommended space, or at all).
 * @param {{ comfy: number, tight: number } | undefined} c @param {boolean} comfy
 */
const fewCount = (c, comfy) => (c ? (comfy ? c.comfy : c.comfy + c.tight) : 0);
/** Round to one decimal. @param {number} n */
const r1 = (n) => Math.round(n * 10) / 10;
/** @param {number} w @param {number} l */
const dims = (w, l) => `${formatCm(w, { unit: false })} × ${formatCm(l)}`;

/**
 * Element helper.
 *
 * @param {string} tag
 * @param {string} [className]
 * @param {string} [text]
 * @returns {HTMLElement}
 */
function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

/**
 * Result box: headline, optional list rows, optional notes, always the "indicative" note.
 *
 * @param {Level} level
 * @param {string} headline
 * @param {{ text: string, level?: Level }[]} rows
 * @param {string[]} [notes]
 * @param {HTMLElement | null} [extra] Extra block shown after the rows (e.g. a table).
 * @returns {HTMLElement}
 */
function resultBox(level, headline, rows, notes = [], extra = null) {
  const box = el('div', `qm-result qm-result--${level}`);
  box.setAttribute('data-qm-level', level);
  box.append(el('p', 'qm-result__head', headline));
  if (rows.length) {
    const list = el('ul', 'qm-result__list');
    for (const row of rows) {
      const li = el('li', row.level ? `qm-dot qm-dot--${row.level}` : '', row.text);
      list.append(li);
    }
    box.append(list);
  }
  if (extra) box.append(extra);
  for (const note of [...notes, NOTE]) box.append(el('p', 'qm-result__note', note));
  return box;
}

/**
 * Table with every standard bed in the same room, chosen one marked. Rows use the estimated
 * footprint; the chosen row uses the real one when the user typed it.
 *
 * @param {import('./calc.js').BedComparison[]} list
 * @param {string} chosen Id of the bed picked in the form.
 * @param {boolean} centre Bed in the middle of the room: show the space behind the headboard too.
 * @returns {HTMLElement}
 */
function bedTable(list, chosen, centre) {
  const wrap = el('div', 'qm-table qm-compare');
  const table = el('table');
  const anyReal = list.some((row) => row.real);
  table.append(el('caption', 'qm-compare__cap', anyReal
    ? 'Tutti i letti standard nella tua stanza (ingombro stimato; il tuo letto con l\'ingombro reale)'
    : 'Tutti i letti standard nella tua stanza (ingombro stimato)'));
  const head = el('tr');
  const cols = centre
    ? ['Letto', 'Ai lati (cm)', 'Ai piedi (cm)', 'Dietro la testata (cm)', 'Esito']
    : ['Letto', 'Ai lati (cm)', 'Ai piedi (cm)', 'Esito'];
  for (const h of cols) {
    const th = el('th', '', h);
    th.setAttribute('scope', 'col');
    head.append(th);
  }
  const thead = el('thead');
  thead.append(head);
  const tbody = el('tbody');
  for (const row of list) {
    const tr = el('tr', row.size.id === chosen ? 'qm-compare__on' : '');
    const name = el('th', '', row.size.label || '');
    name.append(el('span', 'qm-compare__dims', dims(row.size.width, row.size.length)));
    if (row.real) name.append(el('span', 'qm-compare__dims', 'ingombro reale'));
    name.setAttribute('scope', 'row');
    const fits = row.result.fits;
    tr.append(
      name,
      el('td', '', fits ? formatCm(row.side, { unit: false }) : '—'),
      el('td', '', fits ? formatCm(row.foot, { unit: false }) : '—'),
    );
    if (centre) tr.append(el('td', '', fits && row.head !== null ? formatCm(row.head, { unit: false }) : '—'));
    tr.append(el('td', `qm-dot qm-dot--${row.result.level}`, fits ? LEVEL_TEXT[row.result.level] : 'non ci sta'));
    tbody.append(tr);
  }
  table.append(thead, tbody);
  wrap.append(table);
  return wrap;
}

/**
 * Turn the inlined or fetched columns of model data back into rows.
 * @param {ItemData} item
 * @returns {ItemData}
 */
function prep(item) {
  if (item.models) item.models = { ...item.models, rows: unpackRows(item.models) };
  return item;
}

/**
 * Add a link that opens this room in the planner. The plan is in the "#" part (format: encodePlan() in
 * plan.js), so the address stays the same page for search engines.
 *
 * @param {HTMLElement} box
 * @param {string} text
 * @param {(string | number)[][]} rows Room [width, depth], then one row per piece.
 * @returns {HTMLElement}
 */
function addPlanLink(box, text, [room, ...rows]) {
  if (Math.min(...room.map(Number)) < 100) return box;
  const link = el('a', 'qm-chip qm-result__copy', text);
  link.setAttribute('href', `/progettare-camera-da-letto/#p=${[room.join('x'), ...rows.map((r) => r.join())].join('_')}`);
  box.append(link);
  return box;
}

class Tool {
  /** @param {HTMLElement} root */
  constructor(root) {
    this.root = root;
    const form = root.querySelector('form');
    const out = root.querySelector('.qm-tool__out');
    const json = root.querySelector('.qm-tool__data');
    if (!(form instanceof HTMLFormElement) || !(out instanceof HTMLElement) || !json) {
      throw new Error('qm-tool: markup incompleto');
    }
    this.form = form;
    this.out = out;
    /** @type {Record<string, ItemData>} */
    this.data = JSON.parse(json.textContent || '{}');
    for (const item of Object.values(this.data)) prep(item);
    /** @type {typeof import('./appliances.js') | null} */
    this.rules = null;
    /** @type {Record<string, Promise<void>>} Rules and data being fetched. */
    this.loads = {};
    this.picker = /** @type {HTMLSelectElement | null} */ (root.querySelector('#qm-tool-type'));
    this.form.addEventListener('submit', (e) => {
      e.preventDefault();
      this.run();
    });
    this.picker?.addEventListener('change', () => this.switchPanel());
    // Appliances: fetch the rules (and the fridge data) as soon as the user starts on that panel.
    this.form.addEventListener('focusin', () => this.load(this.type));
    this.picker?.addEventListener('change', () => this.load(this.type));
    // I-04: an example button fills the panel's fields and runs the check.
    this.form.addEventListener('click', (e) => {
      const btn = e.target instanceof Element ? e.target.closest('[data-qm-ex]') : null;
      const panel = btn?.closest('.qm-tool__panel');
      if (!(btn instanceof HTMLElement) || !panel) return;
      for (const input of panel.querySelectorAll('input')) input.value = '';
      for (const [id, value] of Object.entries(JSON.parse(btn.dataset.qmEx || '{}'))) {
        const field = panel.querySelector(`#${id}`);
        if (field instanceof HTMLInputElement || field instanceof HTMLSelectElement) field.value = String(value);
      }
      this.run();
    });
    // A result stays on screen after the inputs change: mark it out of date (no auto-recalculation).
    const stale = (/** @type {Event} */ e) => {
      if (e.target !== this.picker) this.markStale();
    };
    this.form.addEventListener('input', stale);
    this.form.addEventListener('change', stale);
    for (const id of ['qm-tab-n', 'qm-tab-shape']) {
      this.root.querySelector(`#${id}`)?.addEventListener('change', () => this.syncTable());
    }
    this.syncTable();
  }

  /**
   * Table picker: disable the shape / people combinations we have no standard size for
   * (e.g. a square table for 8), so they cannot be chosen.
   */
  syncTable() {
    const shapes = this.data.table?.shapes;
    const people = /** @type {HTMLSelectElement | null} */ (this.root.querySelector('#qm-tab-n'));
    const shape = /** @type {HTMLSelectElement | null} */ (this.root.querySelector('#qm-tab-shape'));
    if (!shapes || !people || !shape) return;
    for (const opt of shape.options) opt.disabled = !shapes[opt.value]?.sizes[people.value];
    for (const opt of people.options) opt.disabled = !shapes[shape.value]?.sizes[opt.value];
  }

  /** Active panel type. */
  get type() {
    const panel = this.root.querySelector('.qm-tool__panel:not([hidden])');
    return panel instanceof HTMLElement ? panel.dataset.qmPanel || '' : '';
  }

  switchPanel() {
    const wanted = this.picker?.value || '';
    for (const panel of this.root.querySelectorAll('.qm-tool__panel')) {
      if (!(panel instanceof HTMLFieldSetElement)) continue;
      const on = panel.dataset.qmPanel === wanted;
      panel.hidden = !on;
      panel.disabled = !on;
    }
    this.show(el('p', 'qm-tool__hint', 'Il risultato appare qui.'));
  }

  /** @param {HTMLElement} node */
  show(node) {
    this.out.replaceChildren(node);
  }

  /** Grey out the shown result and say it no longer matches the inputs (once). */
  markStale() {
    const box = this.out.querySelector('.qm-result');
    if (!(box instanceof HTMLElement) || box.classList.contains('qm-result--stale')) return;
    box.classList.add('qm-result--stale');
    box.prepend(el('p', 'qm-result__stale', 'Le misure sono cambiate: premi «Verifica» per aggiornare il risultato.'));
  }

  /**
   * Read a cm input; marks the field invalid and returns null when wrong.
   *
   * @param {string} id
   * @param {{ optional?: boolean, min?: number, max?: number, space?: boolean }} [opt] space = room,
   *   niche, opening or frame size: a tiny value is read as metres typed by mistake.
   * @returns {number | null | undefined} undefined = optional and empty.
   */
  num(id, opt = {}) {
    const input = /** @type {HTMLInputElement | null} */ (this.root.querySelector(`#${id}`));
    const err = this.root.querySelector(`#${id}-err`);
    if (!input) return null;
    const raw = input.value.trim();
    let message = '';
    /** @type {number | null | undefined} */
    let value = null;
    if (raw === '' && opt.optional) {
      value = undefined;
    } else if (raw === '') {
      message = 'Inserisci una misura in cm.';
    } else {
      value = parseCm(raw, { max: opt.max ?? 2000 });
      if (value === null) message = `Scrivi un numero in cm (massimo ${formatCm(opt.max ?? 2000, { unit: false })}).`;
      else if (opt.space && looksLikeMetres(value)) {
        // Before the minimum check: "0,6" is 60 cm typed in metres, not a size of zero.
        message = 'Sembra una misura in metri: scrivi i centimetri (es. 350).';
        value = null;
      } else if (value < (opt.min ?? 1)) {
        message = 'La misura deve essere maggiore di zero.';
        value = null;
      }
    }
    if (message) input.setAttribute('aria-invalid', 'true');
    else input.removeAttribute('aria-invalid');
    if (err) err.textContent = message;
    return value;
  }

  /**
   * Mark a field invalid with a message (for checks across fields).
   *
   * @param {string} id
   * @param {string} message
   */
  flag(id, message) {
    const input = this.root.querySelector(`#${id}`);
    const err = this.root.querySelector(`#${id}-err`);
    input?.setAttribute('aria-invalid', 'true');
    if (err) err.textContent = message;
  }

  /** @param {string} id */
  val(id) {
    const field = /** @type {HTMLSelectElement | null} */ (this.root.querySelector(`#${id}`));
    return field ? field.value : '';
  }

  /**
   * Load what an appliance panel needs: the fit rules (appliances.js) and, for a panel without inlined
   * data (data-qm-src: the fridge, inc/tool.php), its data.
   * @param {string} type
   * @returns {Promise<void>}
   */
  load(type) {
    const panel = this.root.querySelector(`[data-qm-panel="${type}"]`);
    const src = panel instanceof HTMLElement ? panel.dataset.qmSrc : '';
    if (this.ready(type) || !APPLIANCES.includes(type)) return Promise.resolve();
    this.loads[type] ||= Promise.all([
      import('qm-appliances'),
      src && fetch(src).then((res) => (res.ok ? res.json() : Promise.reject(new Error(String(res.status))))),
    ])
      .then(([rules, item]) => {
        this.rules = rules;
        if (item) this.data[type] = prep(item);
      })
      .catch(() => {
        delete this.loads[type];
      });
    return this.loads[type];
  }

  /** Data (and rules, for an appliance) are here. @param {string} type */
  ready(type) {
    return Boolean(this.data[type] && (this.rules || !APPLIANCES.includes(type)));
  }

  run() {
    const type = this.type;
    const data = this.data[type];
    if (!this.ready(type)) {
      if (!APPLIANCES.includes(type)) return;
      this.show(el('p', 'qm-tool__hint', 'Carico i dati…'));
      this.load(type).then(() => {
        if (this.type !== type) return;
        if (this.ready(type)) this.run();
        else this.show(el('p', 'qm-tool__hint qm-tool__hint--err', 'Non riesco a caricare i dati: controlla la connessione e riprova.'));
      });
      return;
    }
    /** @type {HTMLElement | null} */
    let node = null;
    if (type === 'bed') node = this.bed(data);
    else if (type === 'mattress') node = this.mattress(data);
    else if (type === 'shower') node = this.shower(data);
    else if (type === 'door') node = this.door(data);
    else if (type === 'table') node = this.table(data);
    else if (type === 'chair') node = this.chair(data);
    else if (type === 'wardrobe') node = this.wardrobe(data);
    else if (type === 'washer') node = this.washer(data);
    else if (type === 'fridge') node = this.fridge(data);
    else if (type === 'dishwasher') node = this.dishwasher(data);
    if (!node) {
      node = el('p', 'qm-tool__hint qm-tool__hint--err', 'Controlla i valori segnati in rosso.');
      const first = this.root.querySelector('[aria-invalid="true"]');
      if (first instanceof HTMLElement) first.focus();
    } else if (navigator.clipboard) {
      node.append(this.copyButton(node));
    }
    this.show(node);
  }

  /**
   * I-05: "Copia risultato" copies the inputs and the result as plain text with the page address
   * (no result in the URL, so nothing new to index).
   * @param {HTMLElement} box
   * @returns {HTMLElement}
   */
  copyButton(box) {
    const panel = this.root.querySelector('.qm-tool__panel:not([hidden])');
    const lines = [`Ci sta? ${panel?.querySelector('legend')?.textContent || ''}`];
    for (const field of panel?.querySelectorAll('input, select') || []) {
      const label = this.root.querySelector(`label[for="${field.id}"]`)?.textContent;
      const value = field instanceof HTMLSelectElement
        ? field.selectedOptions[0]?.textContent
        : /** @type {HTMLInputElement} */ (field).value.trim();
      if (label && value) lines.push(`${label}: ${value}`);
    }
    lines.push('');
    for (const node of box.querySelectorAll('.qm-result__head, .qm-result__list li, .qm-result__note')) {
      lines.push(`${node.tagName === 'LI' ? '- ' : ''}${node.textContent}`);
    }
    lines.push('', location.origin + location.pathname);
    const btn = el('button', 'qm-chip qm-result__copy', 'Copia risultato');
    btn.setAttribute('type', 'button');
    btn.addEventListener('click', () => {
      navigator.clipboard.writeText(lines.join('\n')).then(
        () => { btn.textContent = 'Copiato'; },
        () => { btn.textContent = 'Copia non riuscita'; },
      );
    });
    return btn;
  }

  /** @param {ItemData} data */
  bed(data) {
    const w = this.num('qm-bed-w', { space: true });
    const d = this.num('qm-bed-d', { space: true });
    const rw = this.num('qm-bed-rw', { optional: true, max: 400, space: true });
    const rl = this.num('qm-bed-rl', { optional: true, max: 400, space: true });
    const sizes = /** @type {BedSize[]} */ (data.sizes || []);
    const bed = sizes.find((s) => s.id === this.val('qm-bed-size'));
    if (!w || !d || rw === null || rl === null || !bed || !data.frame || !data.thresholds || !data.legal) return null;
    const type = data.frame.types.find((t) => t.id === this.val('qm-bed-type')) || data.frame.types[0];
    const frame = data.frame;
    const cfg = { frame: (/** @type {BedSize} */ b) => frameAllowance(frame, type.id, b), thresholds: data.thresholds, legal: data.legal };
    const placement = /** @type {import('./calc.js').BedPlacement} */ (this.val('qm-bed-pos'));
    if ((rw && !rl) || (!rw && rl)) {
      this.flag(rw ? 'qm-bed-rl' : 'qm-bed-rw', 'Inserisci sia la larghezza sia la lunghezza totale del letto, oppure lascia vuoti entrambi i campi.');
      return null;
    }
    const real = rw && rl ? { width: rw, length: rl } : null;
    if (real) {
      const small = frameSmallerThanMattress(bed, real);
      const msg = `Le misure esterne del letto non possono essere più piccole del materasso (${dims(bed.width, bed.length)}). Controlla le misure inserite.`;
      if (small.width) this.flag('qm-bed-rw', msg);
      if (small.length) this.flag('qm-bed-rl', msg);
      if (small.width || small.length) return null;
    }
    const res = checkBed({ roomWidth: w, roomDepth: d, placement, bed, real }, cfg);

    let head = '';
    if (!res.fits) head = `Non ci sta: il letto ${(bed.label || "").toLowerCase()} occupa circa ${dims(res.footprint.width, res.footprint.length)}.`;
    else if (res.level === 'ok') head = `Ci sta, con spazio comodo intorno al letto ${(bed.label || "").toLowerCase()}.`;
    else if (res.level === 'warn') head = `Ci sta, ma il passaggio è stretto.`;
    else head = 'Ci entra a fatica: il passaggio è troppo stretto.';

    const rows = res.fits
      ? res.clearances.map((c) => ({ text: `${SIDE_TEXT[c.side]}: ${cm(c.cm)} (${LEVEL_TEXT[c.level]})`, level: c.level }))
      : [];
    const notes = [];
    const extra = cfg.frame(bed);
    if (!real && !extra.beds && type.id === 'imbottito' && bed.length === 190) {
      // K-02: padded beds for 190 cm mattresses in the study are larger than the all-sizes median.
      const study = (data.frame.bySize?.rows || []).find((r) => r[0] === bed.width && r[1] === bed.length && r[2] === 'imbottito');
      notes.push(study
        ? `Attenzione: nel nostro studio i letti imbottiti ${dims(bed.width, bed.length)} sono più grandi della stima, in mediana ${dims(Number(study[4]), Number(study[5]))}. Se puoi, inserisci l'ingombro reale del tuo letto.`
        : `Attenzione: nel nostro studio i letti imbottiti con materasso da 190 cm sono spesso più grandi della stima. Se puoi, inserisci l'ingombro reale del tuo letto.`);
    }
    if (!real) notes.push(`Ingombro stimato del letto: ${dims(res.footprint.width, res.footprint.length)}, cioè il materasso più ${cm(extra.extraWidth)} in larghezza e ${cm(extra.extraLength)} in lunghezza: è la mediana ${extra.beds ? `di ${extra.beds}` : 'dei'} letti «${type.label.toLowerCase()}» ${extra.beds ? 'di questa misura ' : ''}del nostro studio. Ogni modello è diverso: se conosci l'ingombro reale, inseriscilo.`);
    if (res.fits) notes.push(`Se davanti ai piedi del letto c'è un armadio, togli la sua profondità (di solito circa 60 cm) dallo spazio ai piedi: tra letto e armadio è ideale un passaggio di circa ${cm(cfg.thresholds.foot.ok)}.`);
    const best = largestComfortableBed({ roomWidth: w, roomDepth: d, placement }, sizes, cfg);
    notes.push(best ? `Il letto standard più grande che ci sta comodo: ${best.label} (${dims(best.width, best.length)}).` : 'Nessun letto standard ci sta con spazio comodo in questa posizione.');
    const study = data.frame.real?.rows || [];
    const fit = realBedsFit({ roomWidth: w, roomDepth: d, placement }, bed, study, cfg);
    if (fit.total) {
      // I-06: each real bed of the study for this mattress, checked with its own outer size.
      const parts = /** @type {[number, string, string][]} */ ([
        [fit.ok, 'ci sta comodo', 'ci stanno comodi'],
        [fit.warn, 'ci sta ma stretto', 'ci stanno ma stretti'],
        [fit.bad, 'non ci sta o lascia un passaggio troppo stretto', 'non ci stanno o lasciano un passaggio troppo stretto'],
      ]).filter((p) => p[0]).map((p) => `${p[0]} ${p[0] === 1 ? p[1] : p[2]}`);
      const list = parts.length > 1 ? `${parts.slice(0, -1).join(', ')} e ${parts[parts.length - 1]}` : parts[0];
      notes.push(`Letti veri: dei ${study.length} letti in vendita in Italia del nostro studio, ${fit.total} sono per materasso ${dims(bed.width, bed.length)}. Con il loro ingombro reale, in questa stanza ${list}.`);
    }
    const area = bedroomArea(w, d, bed.width, cfg.legal);
    const m2 = area.area.toLocaleString('it-IT');
    if (area.belowOne) notes.push(`Nota sulla superficie: la stanza misura circa ${m2} m². In linea generale una camera da letto deve avere almeno ${cfg.legal.minAreaOne} m² (D.M. 5 luglio 1975), salvo deroghe e regole locali.`);
    else if (area.belowTwo) notes.push(`Nota sulla superficie: la stanza misura circa ${m2} m². Se in camera dormono due persone, la regola generale chiede almeno ${cfg.legal.minAreaTwo} m² (D.M. 5 luglio 1975); per una persona bastano ${cfg.legal.minAreaOne} m².`);
    const compare = bedTable(compareBeds({ roomWidth: w, roomDepth: d, placement }, sizes, cfg, { id: bed.id, real }), bed.id, placement === 'centro');
    const box = resultBox(res.level, head, rows, notes, compare);
    const { width, length } = res.footprint;
    const x = placement === 'lato' ? 0 : r1((w - width) / 2);
    const y = placement === 'centro' ? r1((d - length) / 2) : 0;
    return res.fits ? addPlanLink(box, 'Apri nella pianta', [[w, d], ['b', x, y, width, length, 0, bed.id]]) : box;
  }

  /** @param {ItemData} data */
  mattress(data) {
    const w = this.num('qm-mat-w', { max: 400, space: true });
    const l = this.num('qm-mat-l', { max: 400, space: true });
    if (!w || !l || !data.tolerance) return null;
    const frame = { frameWidth: w, frameLength: l };
    const sizes = /** @type {BedSize[]} */ (data.sizes || []);
    const matches = matchMattress(frame, sizes, data.tolerance.cm);
    const best = matches[0];
    // T-27: a standard size a few cm too big can be nearer than the largest one that goes in.
    const big = best?.level === 'ok' ? null : nearestLarger(frame, sizes, data.tolerance.cm);
    const near = big
      ? `Il più vicino è ${dims(big.size.width, big.size.length)}, ma è più grande della rete di ${[big.overWidth && `${cm(big.overWidth)} in larghezza`, big.overLength && `${cm(big.overLength)} in lunghezza`].filter(Boolean).join(' e ')}. Misura di nuovo: se è giusto, serve un materasso su misura.`
      : '';
    if (!best) return resultBox('bad', near || 'Nessun materasso standard ci sta: serve un materasso su misura.', []);
    const head = best.level === 'ok'
      ? `Ci sta: materasso ${dims(best.size.width, best.size.length)} (${best.size.label}).`
      : near || `Il più vicino è ${dims(best.size.width, best.size.length)}, ma resta gioco: valuta un materasso su misura.`;
    const rows = matches.slice(0, 3).map((m) => ({
      text: `${dims(m.size.width, m.size.length)}: avanzano ${cm(m.gapWidth)} in larghezza e ${cm(m.gapLength)} in lunghezza`,
      level: m.level,
    }));
    return resultBox(best.level, head, rows, ['Misura la rete all\'interno del giroletto, non fuori.']);
  }

  /** @param {ItemData} data */
  shower(data) {
    const w = this.num('qm-sho-w', { max: 500, space: true });
    const d = this.num('qm-sho-d', { max: 500, space: true });
    if (!w || !d) return null;
    const sizes = /** @type {{ id: string, width: number, depth: number }[]} */ (data.sizes || []);
    const fits = fitShowerTrays({ nicheWidth: w, nicheDepth: d }, sizes);
    if (!fits.length) return resultBox('bad', 'Nessun piatto doccia standard ci sta: serve un piatto su misura.', []);
    const best = fits[0];
    const rows = fits.slice(0, 5).map((f) => ({
      text: `${dims(f.size.width, f.size.depth)}${f.rotated ? ' (girato)' : ''}: avanzano ${cm(f.gapWidth)} in larghezza e ${cm(f.gapDepth)} in profondità`,
    }));
    const notes = ['Controlla nella scheda del produttore il gioco necessario per la posa e il profilo della doccia.'];
    const min = data.minRecommended;
    const small = min && (Math.min(best.size.width, best.size.depth) < Math.min(min.width, min.depth) || Math.max(best.size.width, best.size.depth) < Math.max(min.width, min.depth));
    if (min && small) notes.unshift(`La misura minima consigliata per una doccia è ${dims(min.width, min.depth)}: un piatto più piccolo si usa, ma è scomodo.`);
    if (data.longer && Math.max(w, d) > data.longer.fromDepth) {
      notes.push(`Alcuni produttori fanno piatti rettangolari più lunghi, fino a circa ${cm(data.longer.upTo)}, di serie o su misura: per sfruttare tutta la nicchia controlla i loro cataloghi.`);
    }
    return resultBox(small ? 'warn' : 'ok', `Ci sta: il piatto standard più grande è ${dims(best.size.width, best.size.depth)}${small ? ', sotto la misura minima consigliata' : ''}.`, rows, notes);
  }

  /** @param {ItemData} data */
  door(data) {
    const w = this.num('qm-door-w', { max: 500, space: true });
    const h = this.num('qm-door-h', { max: 500, space: true });
    if (!w || !h || !data.opening || !data.accessibleWidth || !data.interiorWidth) return null;
    const sizes = /** @type {{ id: string, width: number, height: number }[]} */ (data.sizes || []);
    const fits = fitDoors({ openingWidth: w, openingHeight: h }, sizes, data.opening);
    if (!fits.length) {
      const isLeaf = sizes.some((s) => s.width === w && s.height === h);
      const notes = isLeaf
        ? [`${dims(w, h)} è la misura di una porta standard: hai misurato la porta invece del foro nel muro? Il foro è più grande dell'anta di circa ${cm(data.opening.extraWidth)} in larghezza e ${cm(data.opening.extraHeight)} in altezza.`]
        : [];
      return resultBox('bad', 'Nessuna porta standard ci sta in questo foro: serve una porta su misura.', [], notes);
    }
    const best = fits[0];
    // One row per width: the tallest standard door that fits (210 before 200).
    const rows = fits.filter((f, i) => fits.findIndex((g) => g.size.width === f.size.width) === i).map((f) => ({ text: `Porta ${dims(f.size.width, f.size.height)}: foro di circa ${dims(f.needWidth, f.needHeight)}` }));
    const leaf = best.size.width;
    const entrance = data.accessibleWidth.cm;
    const interior = data.interiorWidth.cm;
    const notes = [`La luce netta (lo spazio reale di passaggio) è di qualche centimetro più stretta dell'anta da ${cm(leaf)}: dipende dal telaio, controlla la scheda tecnica del modello.`];
    // T-21: an opening bigger than the one the largest standard door needs (100 × 215 with the current data)
    // by more than the usual frame allowance (10 / 5 cm), e.g. 160 × 270.
    const maxW = Math.max(...sizes.map((s) => s.width)) + data.opening.extraWidth;
    const maxH = Math.max(...sizes.map((s) => s.height)) + data.opening.extraHeight;
    const big = w - maxW > data.opening.extraWidth || h - maxH > data.opening.extraHeight;
    if (big) {
      const extra = [w > maxW ? `${cm(r1(w - maxW))} in larghezza` : '', h > maxH ? `${cm(r1(h - maxH))} in altezza` : ''].filter(Boolean).join(' e ');
      notes.unshift(`Il foro è più grande di quello della porta standard più grande (circa ${dims(maxW, maxH)}): avanzano ${extra}. Serve adattare il foro, una porta su misura o una porta a due ante.`);
    }
    // T-14: D.M. 236/1989 clear widths (new or renovated buildings); the clear width is less than the leaf.
    const legal = `Negli edifici nuovi o ristrutturati (D.M. 236/1989) la porta d'ingresso deve avere almeno ${cm(entrance)} di luce netta e le altre porte almeno ${cm(interior)}`;
    if (leaf <= entrance && leaf > interior) notes.push(`${legal}: con un'anta da ${cm(leaf)} la luce netta resta sotto ${cm(entrance)}, quindi non basta per l'ingresso.`);
    else if (leaf <= interior) notes.push(`${legal}: con un'anta da ${cm(leaf)} la luce netta resta sotto ${cm(interior)}.`);
    else notes.push(`${legal}: controlla la luce netta del modello.`);
    const level = big || leaf < entrance ? 'warn' : 'ok';
    return resultBox(level, big ? 'Il foro è troppo grande per una porta standard, se non lo adatti.' : `Ci sta una porta ${dims(best.size.width, best.size.height)}.`, rows, notes);
  }

  /** @param {ItemData} data */
  table(data) {
    const w = this.num('qm-tab-w', { space: true });
    const l = this.num('qm-tab-l', { space: true });
    if (!w || !l || !data.shapes || !data.clearance || !data.people) return null;
    const cfg = { people: data.people, shapes: data.shapes, clearance: data.clearance };
    const people = Number(this.val('qm-tab-n'));
    const shape = this.val('qm-tab-shape');
    const res = checkTable({ people, shape, roomWidth: w, roomLength: l }, cfg);
    const label = data.shapes[shape]?.label.toLowerCase() || '';
    if (!res.supported) {
      return resultBox('warn', `Non abbiamo una misura ${label} per ${people} persone: prova un tavolo rettangolare.`, []);
    }
    const size = shape === 'rotondo' ? `diametro ${cm(res.table[0])}` : dims(res.table[0], res.table[1]);
    let head = '';
    if (!res.fits) head = `Non ci sta: un tavolo ${label} per ${people} persone misura circa ${size}.`;
    else if (res.level === 'ok') head = `Ci sta: tavolo ${label} ${size}, con spazio comodo per le sedie.`;
    else if (res.level === 'warn') head = `Ci sta un tavolo ${label} ${size}, con lo spazio minimo per le sedie.`;
    else head = `Il tavolo ${size} entra, ma non resta spazio per sedersi comodi.`;
    const tableLevel = { ok: 'comodo', warn: 'sufficiente', bad: 'troppo stretto' };
    const rows = res.fits ? [{ text: `Spazio minimo intorno al tavolo: ${cm(res.clearance)} (${tableLevel[res.level]})`, level: res.level }] : [];
    const warn = formatCm(cfg.clearance.warn, { unit: false });
    return resultBox(res.level, head, rows, [
      `Tra il bordo del tavolo e il muro conviene lasciare circa ${warn}–${cm(cfg.clearance.ok)}: ${cm(cfg.clearance.warn)} è il minimo, ${cm(cfg.clearance.ok)} è più comodo.`,
    ]);
  }

  /** @param {ItemData} data */
  chair(data) {
    const table = this.num('qm-cha-table', { max: 200 });
    const seat = this.num('qm-cha-seat', { max: 200 });
    const under = this.num('qm-cha-under', { optional: true, max: 200 });
    const arms = this.num('qm-cha-arms', { optional: true, max: 200 });
    if (!table || !seat || under === null || arms === null || !data.gap || !data.thigh) return null;
    /** @type {[string, string][]} */
    const wrong = [];
    if (seat >= table) wrong.push(['qm-cha-seat', 'La seduta deve essere più bassa del tavolo.']);
    if (under !== undefined && under >= table) wrong.push(['qm-cha-under', 'Lo spazio sotto deve essere più basso del piano del tavolo.']);
    if (arms !== undefined && arms <= seat) wrong.push(['qm-cha-arms', 'I braccioli devono essere più alti della seduta.']);
    for (const [id, message] of wrong) this.flag(id, message);
    if (wrong.length) return null;
    const g = data.gap;
    const res = checkChairTable({ table, seat, under, arms }, { gap: g, thigh: data.thigh });
    const span = (/** @type {number} */ a, /** @type {number} */ b) => `${formatCm(a, { unit: false })}–${cm(b)}`;
    const range = span(g.ok, g.high);
    const seatRange = span(table - g.high, table - g.ok);
    const heads = {
      low: `Il tavolo è troppo basso per questa sedia: tra seduta e piano restano ${cm(res.gap)}.`,
      tight: `Ci sta, ma al limite: tra seduta e piano restano ${cm(res.gap)}.`,
      ok: `Ci sta: tra seduta e piano restano ${cm(res.gap)}, spazio comodo per le gambe.`,
      high: `Il tavolo è alto per questa sedia: tra seduta e piano ci sono ${cm(res.gap)}.`,
    };
    /** @type {Level} */
    const gapLevel = res.gapKind === 'low' ? 'bad' : res.gapKind === 'ok' ? 'ok' : 'warn';
    /** @type {{ text: string, level?: Level }[]} */
    const rows = [{ text: `Tra seduta e piano del tavolo: ${cm(res.gap)} (consigliati ${range})`, level: gapLevel }];
    const notes = [];
    if (res.gapKind === 'low' || res.gapKind === 'tight') {
      notes.push(`Per una seduta di ${cm(seat)} il tavolo ideale è alto circa ${cm(seat + g.ok)}; per questo tavolo la seduta ideale è alta ${seatRange}.`);
    } else if (res.gapKind === 'high') {
      notes.push(`Con un tavolo da 75–80 cm e una sedia da 45 cm restano ${range}: qui il piano arriva più in alto. Se ti sembra alto, scegli una seduta di ${seatRange} o aggiungi un cuscino.`);
    }
    if (res.thigh !== null) {
      if (res.thigh <= 0) rows.push({ text: 'Le gambe non entrano sotto: la seduta è più alta della fascia del tavolo.', level: 'bad' });
      else {
        rows.push({ text: `Spazio per le cosce sotto la fascia: ${cm(res.thigh)} (consigliati almeno ${cm(data.thigh.ok)})`, level: res.thigh < data.thigh.ok ? 'warn' : 'ok' });
        notes.push(`Da seduto, misura dalla seduta alla parte più alta delle cosce: deve essere meno di ${cm(res.thigh)}.`);
      }
    } else if (res.arms === null) {
      notes.push('Se il tavolo ha una fascia sotto il piano, misura lo spazio sotto il tavolo: le gambe devono entrare sotto la fascia, non solo sotto il piano.');
    }
    if (res.arms !== null) {
      const edge = res.armsKnownEdge ? 'la fascia' : 'il piano';
      if (res.arms > 0) rows.push({ text: `I braccioli passano sotto ${edge} (margine ${cm(res.arms)})`, level: 'ok' });
      else rows.push({ text: `I braccioli non passano sotto ${edge}: la sedia resta lontana dal tavolo`, level: 'warn' });
      if (!res.armsKnownEdge && res.arms > 0) notes.push('Con i braccioli conta il bordo più basso sotto il tavolo: misura lo spazio sotto il tavolo per esserne sicuro.');
    }
    let head = heads[res.gapKind];
    if (res.thigh !== null && res.thigh <= 0 && res.gapKind !== 'low') head = 'Non ci sta: le gambe non entrano sotto il tavolo.';
    else if (res.thigh !== null && res.thigh < data.thigh.ok && res.gapKind !== 'low') head = `Poco spazio per le gambe: tra la seduta e il bordo sotto il tavolo ${res.thigh === 1 ? 'resta' : 'restano'} solo ${cm(res.thigh)}.`;
    else if (res.gapKind === 'ok' && res.arms !== null && res.arms <= 0) head = `Le gambe ci stanno (${cm(res.gap)} tra seduta e piano), ma i braccioli non passano sotto il tavolo.`;
    return resultBox(res.level, head, rows, notes);
  }

  /** @param {ItemData} data */
  wardrobe(data) {
    const room = this.num('qm-war-room', { space: true });
    const bedLength = this.num('qm-war-bed', { max: 400, space: true });
    const depth = this.num('qm-war-depth', { optional: true, max: 200 });
    const doors = this.val('qm-war-doors') === 'scorrevole' ? 'scorrevole' : 'battente';
    const door = this.num('qm-war-door', { optional: true, max: 200 });
    if (!room || !bedLength || depth === null || door === null || !data.depth || !data.doorWidth || !data.passage || !data.hinged) return null;
    const cfg = { depth: data.depth, doorWidth: data.doorWidth, passage: data.passage, hinged: data.hinged, minDepth: data.minDepth };
    const wardrobeDepth = depth ?? cfg.depth.cm;
    const doorWidth = door ?? cfg.doorWidth.cm;
    const res = checkWardrobe({ roomDepth: room, bedLength, wardrobeDepth, doors, doorWidth }, cfg);
    const hinged = doors === 'battente';

    let head = '';
    if (!res.fits) head = `Non ci sta: letto e armadio insieme occupano ${cm(bedLength + wardrobeDepth)}, la stanza ne misura ${cm(room)}.`;
    else if (res.level === 'ok') head = `Ci sta: tra letto e armadio restano ${cm(res.passage)}, un passaggio comodo.`;
    else if (hinged && !res.doorsOpen) head = `Le ante da ${cm(doorWidth)} urtano il letto: tra letto e armadio restano solo ${cm(res.passage)}.`;
    else if (res.doorTouches) head = `Con le ante chiuse restano ${cm(res.passage)}, ma l'anta aperta tocca il letto: davanti restano ${cm(res.openGap)} e non si passa.`;
    else if (hinged && res.level === 'warn' && res.openGap < cfg.hinged.open) head = `Le ante si aprono, ma il passaggio è di ${cm(res.passage)}: davanti all'anta aperta lo spazio è solo di ${cm(res.openGap)}.`;
    else if (res.level === 'warn') head = hinged ? `Le ante si aprono, ma restano solo ${cm(res.passage)}: il passaggio è stretto.` : `Ci sta, ma il passaggio di ${cm(res.passage)} è stretto.`;
    else head = `Restano solo ${cm(res.passage)}: il passaggio è troppo stretto.`;

    /** @type {{ text: string, level?: Level }[]} */
    const rows = res.fits
      ? [{ text: `Passaggio tra letto e armadio${hinged ? ' con le ante chiuse' : ''}: ${cm(res.passage)} (${LEVEL_TEXT[res.slidingLevel]})`, level: res.slidingLevel }]
      : [];
    if (res.fits && hinged) rows.push({ text: res.doorsOpen ? `Davanti all'anta aperta (${cm(doorWidth)}): ${cm(res.openGap)}` : `L'anta da ${cm(doorWidth)} non si apre del tutto: mancano ${cm(-res.openGap)}`, level: res.level });
    if (res.fits) rows.push({ text: `Per stare comodi con ${hinged ? 'ante a battente' : 'ante scorrevoli'}: almeno ${cm(res.need)}` });
    if (res.fits && res.missing > 0) rows.push({ text: `Ti mancano ${cm(res.missing)} per un passaggio comodo.` });

    const notes = [];
    if (depth === undefined) notes.push(`Profondità dell'armadio non inserita: usiamo ${cm(cfg.depth.cm)}, la misura standard.`);
    if (hinged && door === undefined) notes.push(`Larghezza dell'anta non inserita: usiamo ${cm(cfg.doorWidth.cm)}.`);
    if (res.level !== 'ok') {
      const advice = wardrobeDepthAdvice(res.maxDepth, cfg);
      if (advice === 'none') notes.push(`Con questo letto non c'è posto per un armadio di fronte con passaggio comodo: valuta un'altra parete.`);
      else if (advice === 'shallow') notes.push(`Con questo letto, per un passaggio comodo l'armadio può essere profondo al massimo ${cm(res.maxDepth)}: solo armadi poco profondi (alcuni modelli scorrevoli sono profondi circa ${cm(cfg.minDepth?.cm ?? cfg.depth.cm)}).`);
      else notes.push(`Con questo letto, per un passaggio comodo l'armadio può essere profondo al massimo ${cm(res.maxDepth)}.`);
    }
    if (hinged && res.level !== 'ok' && res.slidingLevel !== 'bad') {
      notes.push(`Con ante scorrevoli bastano circa ${cm(cfg.passage.ok)}: con questo passaggio il risultato sarebbe «${LEVEL_TEXT[res.slidingLevel]}».`);
    }
    if (!hinged) notes.push('Le ante scorrevoli si aprono una alla volta e alcuni modelli sono più profondi di 60 cm: controlla la scheda del prodotto.');
    const box = resultBox(res.level, head, rows, notes);
    // The tool does not ask the room width nor the bed width: the planner's example values (350, 176).
    return res.fits ? addPlanLink(box, 'Apri nella pianta (stanza larga 350 cm, da cambiare)', [
      [350, room],
      ['b', 87, 0, 176, bedLength, 0, 'matrimoniale'],
      ['a', 75, r1(room - wardrobeDepth), 200, wardrobeDepth, 180, hinged ? 'b' : 's', doorWidth],
    ]) : box;
  }

  /** @param {ItemData} data */
  washer(data) {
    const w = this.num('qm-was-w', { max: 500, space: true });
    const d = this.num('qm-was-d', { max: 300, space: true });
    const h = this.num('qm-was-h', { optional: true, max: 300, space: true });
    if (!w || !d || h === null || !data.clearance || !data.categories || !data.models) return null;
    // "clearance" is shared with the table data (a Threshold there): washer.json has side/back/front.
    const clearance = /** @type {import('./appliances.js').WasherConfig['clearance']} */ (/** @type {unknown} */ (data.clearance));
    const cfg = { clearance, categories: data.categories, models: data.models };
    if (!this.rules) return null;
    const res = this.rules.fitWashers({ width: w, depth: d, height: h }, cfg);
    const side = cfg.clearance.side;
    const back = cfg.clearance.back;
    const best = res.best;
    const maxKg = Math.max(0, ...res.categories.map((c) => c.maxKgComfy));
    const tightKg = Math.max(0, ...res.categories.filter((c) => c.id !== 'alto').map((c) => c.maxKgTight));

    let head = '';
    if (!best && res.categories.some((c) => c.lidBlocked)) head = 'Sotto il piano entrerebbe solo una lavatrice a carica dall\'alto, ma il coperchio non si aprirebbe: non ci sta.';
    else if (!best) head = 'Tra i modelli analizzati, nessuna lavatrice risulta compatibile: lo spazio è troppo piccolo.';
    else if (res.few) head = `Ci entrano solo pochi modelli particolari (${models(fewCount(res.categories.find((c) => c.id === best.id), best.comfy))}): controlla bene la scheda del modello prima di comprare.`;
    else if (!best.comfy && best.id !== 'alto') head = `Una lavatrice da 60 cm ci entra${tightKg ? ` (fino a ${num(tightKg)} kg)` : ''}, ma senza lo spazio consigliato: ${cm(side)} per lato e ${cm(back)} dietro.`;
    else if (!best.comfy) head = `Ci entra solo una lavatrice a carica dall'alto, ma senza lo spazio consigliato: ${cm(side)} per lato e ${cm(back)} dietro.`;
    else if (best.id === 'standard' || best.id === 'maxi') head = `Ci sta: entra una lavatrice standard da 60 cm${maxKg ? `, fino a ${num(maxKg)} kg` : ''}.`;
    else if (best.id === 'slim') head = `Ci sta una lavatrice slim, profonda al massimo ${cm(Math.floor(res.maxDepth))}.`;
    else if (best.id === 'incasso') head = 'Ci sta una lavatrice da incasso.';
    else head = 'Ci sta solo una lavatrice a carica dall\'alto, larga circa 40 cm.';

    const rows = res.categories.filter((c) => c.total > 0).map((c) => {
      /** @type {Level} */
      const level = c.comfy > 0 ? 'ok' : c.tight > 0 ? 'warn' : 'bad';
      let text = `${c.label}: ${models(c.comfy)} su ${num(c.total)} (${pct(c.comfy, c.total)})`;
      if (c.comfy > 0 && c.maxKgComfy > 0) text += `, fino a ${num(c.maxKgComfy)} kg`;
      else if (c.tight > 0) text += `; altri ${num(c.tight)} solo senza margine`;
      else if (c.lidBlocked) text = `${c.label}: sotto un piano il coperchio non si apre`;
      return { text, level };
    });

    const notes = best ? [ESTIMATE_NOTE] : [];
    if (res.maxWidth > 0 && res.maxDepth > 0) notes.push(`Con ${cm(side)} liberi per lato e ${cm(back)} dietro per i tubi, la lavatrice può essere larga al massimo ${cm(res.maxWidth)} e profonda al massimo ${cm(res.maxDepth)}.`);
    if (res.comfy > 0) notes.push(`In totale ci stanno ${num(res.comfy)} delle ${num(res.total)} lavatrici analizzate dei cinque tipi qui sopra (${pct(res.comfy, res.total)}).`);
    // The door ("oblò") note only when a front loader fits; a top loader opens from above.
    if (res.categories.some((c) => c.id !== 'alto' && c.comfy + c.tight > 0)) notes.push(`Davanti lascia almeno ${cm(cfg.clearance.front)} liberi per aprire l'oblò e caricare il bucato.`);
    if (h === undefined) notes.push('Altezza non inserita: se sopra la lavatrice c\'è un piano o un mobile, inserisci l\'altezza fino al piano.');
    notes.push('Dati: le lavatrici in vendita in Italia registrate nella banca dati europea delle etichette energetiche (EPREL). Le misure sono quelle dichiarate dal produttore: oblò, manopole e tubi possono sporgere di qualche centimetro.');
    return resultBox(res.level, head, rows, notes);
  }

  /** @param {ItemData} data */
  fridge(data) {
    const w = this.num('qm-fri-w', { max: 500, space: true });
    const h = this.num('qm-fri-h', { max: 400, space: true });
    const d = this.num('qm-fri-d', { max: 300, space: true });
    if (!w || !h || !d || !data.margins || !data.categories || !data.models) return null;
    const group = this.val('qm-fri-type') === 'incasso' ? 'incasso' : 'libero';
    const cfg = { margins: data.margins, categories: data.categories.map((c) => ({ id: c.id, label: c.label, group: c.group })), models: data.models };
    if (!this.rules) return null;
    const res = this.rules.fitAppliances({ width: w, depth: d, height: h, group }, cfg);
    const m = cfg.margins[group];
    const best = res.best;
    const cat = (/** @type {string} */ id) => res.categories.find((c) => c.id === id);
    const bestCat = best ? cat(best.id) : undefined;
    const maxL = bestCat ? (best?.comfy ? bestCat.maxCapComfy : bestCat.maxCapTight) : 0;
    /** @type {Record<string, string>} */
    const WHAT = {
      americano: 'un frigorifero americano (side by side o multiporta)',
      largo: 'un frigorifero largo circa 70 cm',
      standard: 'un frigorifero standard da 60 cm',
      stretto: 'solo un frigorifero stretto, largo circa 50 cm',
      sottotavolo: 'solo un frigorifero sottotavolo, alto fino a 90 cm',
    };

    const upTo = maxL ? `, fino a ${num(maxL)} litri` : '';
    // T-18: without the recommended space the capacity is bigger than with it: give both.
    const comfyL = bestCat && !best?.comfy && bestCat.maxCapComfy > 0 && bestCat.maxCapComfy < maxL ? bestCat.maxCapComfy : 0;
    let head = '';
    if (!best) head = group === 'incasso' ? 'Tra i modelli analizzati, nessun frigorifero da incasso risulta compatibile con questa nicchia.' : 'Tra i modelli analizzati, nessun frigorifero risulta compatibile: lo spazio è troppo piccolo.';
    else if (group === 'incasso') head = this.rules.builtInFridgeHead(res, num, cm);
    else if (res.few) head = `Ci entrano solo pochi modelli particolari (${models(fewCount(bestCat, best.comfy))}): controlla bene la scheda del modello prima di comprare.`;
    else if (!best.comfy && comfyL) head = `Ci entra ${WHAT[best.id].replace('solo ', '')}, ma senza lo spazio consigliato intorno: fino a ${num(maxL)} litri senza margine, fino a ${num(comfyL)} litri con lo spazio consigliato.`;
    else if (!best.comfy) head = `Ci entra ${WHAT[best.id].replace('solo ', '')}${maxL ? ` (fino a ${num(maxL)} litri)` : ''}, ma senza lo spazio consigliato intorno.`;
    else head = `Ci sta ${WHAT[best.id]}${upTo}.`;
    // A bigger type that fits, but only without the recommended space: say so (e.g. a 60 cm fridge in 62 cm).
    const bestIndex = res.categories.findIndex((c) => c.id === best?.id);
    const typicalShare = this.rules.TYPICAL_SHARE;
    const bigger = best?.comfy ? res.categories.slice(0, Math.max(0, bestIndex)).find((c) => c.tight > 0 && c.comfy + c.tight >= typicalShare * c.total) : undefined;
    if (bigger && !res.few) head = `${head.replace('Ci sta solo ', 'Ci sta comodo ')} Anche ${WHAT[bigger.id].replace('solo ', '')} ci entra, ma senza lo spazio consigliato.`;

    const rows = res.categories.filter((c) => c.total > 0).flatMap((c) => {
      const sole = group === 'incasso';
      /** @type {Level} */
      const level = sole ? res.level : c.comfy > 0 ? 'ok' : c.tight > 0 ? 'warn' : 'bad';
      let text = `${sole ? 'Con lo spazio consigliato' : c.label}: ${models(c.comfy)} su ${num(c.total)} (${pct(c.comfy, c.total)})`;
      if (c.comfy > 0 && c.maxCapComfy > 0) text += `, fino a ${num(c.maxCapComfy)} litri`;
      if (c.tight > 0 && !sole) text += `; altri ${num(c.tight)} solo senza margine`;
      /** @type {{ text: string, level: Level }[]} */
      const list = [{ text, level }];
      if (c.tight > 0 && sole) list.push({ text: `Solo senza margine: ${models(c.tight)}`, level: 'warn' });
      return list;
    });

    const notes = best ? [ESTIMATE_NOTE] : [];
    if (group === 'libero') {
      notes.push(`Spazio consigliato: ${cm(m.side)} per lato, ${cm(m.back)} dietro e ${cm(m.top)} sopra per l'aria. Il frigorifero può quindi essere largo al massimo ${cm(Math.max(0, res.maxWidth))}, profondo ${cm(Math.max(0, res.maxDepth))} e alto ${cm(Math.max(0, res.maxHeight))}.`);
      notes.push('La porta deve potersi aprire del tutto: se un lato tocca il muro, controlla nel manuale quanto spazio serve dal lato delle cerniere.');
    } else {
      notes.push(`Per l'incasso il frigorifero deve essere almeno ${cm(2 * m.side)} più stretto della nicchia; l'altezza e la profondità devono rientrare nella nicchia. Fanno fede le misure di nicchia del manuale del modello.`);
    }
    if (res.comfy > 0 && group === 'libero') notes.push(`In totale ci stanno ${num(res.comfy)} dei ${num(res.total)} frigoriferi di questo tipo analizzati (${pct(res.comfy, res.total)}).`);
    notes.push('Dati: i frigoriferi in vendita in Italia registrati nella banca dati europea delle etichette energetiche (EPREL), con le misure dichiarate dal produttore. Maniglie e cerniere possono sporgere di qualche centimetro.');
    return resultBox(res.level, head, rows, notes);
  }

  /** @param {ItemData} data */
  dishwasher(data) {
    const w = this.num('qm-dish-w', { max: 500, space: true });
    const h = this.num('qm-dish-h', { max: 300, space: true });
    const d = this.num('qm-dish-d', { max: 300, space: true });
    if (!w || !h || !d || !data.margins || !data.categories || !data.models) return null;
    const group = this.val('qm-dish-type') === 'libero' ? 'libero' : 'incasso';
    const cfg = { margins: data.margins, categories: data.categories.map((c) => ({ id: c.id, label: c.label, group: c.group })), models: data.models };
    if (!this.rules) return null;
    const res = this.rules.fitAppliances({ width: w, depth: d, height: h, group }, cfg);
    const best = res.best;
    const bestCat = best ? res.categories.find((c) => c.id === best.id) : undefined;
    const minDepth = cfg.margins.incasso?.minDepth ?? 55;
    /** @type {Record<string, string>} */
    const WHAT = {
      'incasso-60': 'una lavastoviglie da incasso da 60 cm',
      'incasso-45': 'solo una lavastoviglie da incasso slim da 45 cm',
      'libera-60': 'una lavastoviglie a libera installazione da 60 cm',
      'libera-45': 'solo una lavastoviglie slim da 45 cm',
      compatta: 'solo una lavastoviglie compatta da appoggio',
    };

    let head = '';
    if (!best && group === 'incasso' && d < minDepth) head = `Il vano è profondo ${cm(d)}: per una lavastoviglie da incasso servono almeno ${cm(minDepth)}.`;
    else if (!best) head = group === 'incasso' ? 'Tra i modelli analizzati, nessuna lavastoviglie da incasso risulta compatibile con questo vano.' : 'Tra i modelli analizzati, nessuna lavastoviglie risulta compatibile: lo spazio è troppo piccolo.';
    // T-12: a handful of odd sheets (e.g. 55 cm models filed as 60 cm) does not make a 60 cm built-in fit.
    else if (res.few) head = `Ci entrano solo pochi modelli particolari (${models(fewCount(bestCat, best.comfy))}): controlla bene la scheda del modello prima di comprare.`;
    else head = `Ci sta ${WHAT[best.id]}${bestCat?.maxCapComfy ? `, fino a ${num(bestCat.maxCapComfy)} coperti` : ''}.`;
    const bestIndex = res.categories.findIndex((c) => c.id === best?.id);
    const bigger = res.categories.slice(0, Math.max(0, bestIndex)).find((c) => c.comfy > 0);
    if (bigger && best && !res.few) head += ` Entrano anche ${models(bigger.comfy)} «${bigger.label.toLowerCase()}», ma sono pochi: controlla bene la scheda.`;

    const rows = res.categories.filter((c) => c.total > 0).map((c) => ({
      text: `${c.label}: ${models(c.comfy)} su ${num(c.total)} (${pct(c.comfy, c.total)})${c.comfy > 0 && c.maxCapComfy > 0 ? `, fino a ${num(c.maxCapComfy)} coperti` : ''}`,
      /** @type {Level} */
      level: c.comfy > 0 ? 'ok' : 'bad',
    }));

    const notes = best ? [ESTIMATE_NOTE] : [];
    if (group === 'incasso') notes.push(`Il vano standard è largo 60 cm (45 cm per le slim) e profondo almeno ${cm(minDepth)}; l'altezza si regola di qualche centimetro con i piedini. Fanno fede le misure del vano nella scheda del modello.`);
    if (data.door) notes.push(`Davanti servono circa ${cm(data.door.cm)} liberi per aprire la porta e tirare fuori i cestelli.`);
    notes.push('Dati: le lavastoviglie in vendita in Italia registrate nella banca dati europea delle etichette energetiche (EPREL), con le misure dichiarate dal produttore.');
    return resultBox(res.level, head, rows, notes);
  }
}

for (const root of document.querySelectorAll('.qm-tool')) {
  if (root instanceof HTMLElement) new Tool(root);
}
