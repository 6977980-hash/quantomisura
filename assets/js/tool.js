// @ts-check
/**
 * "Ci sta?" tool UI. Reads the item data inlined by inc/tool.php, validates the inputs,
 * calls the pure rules in calc.js and writes the result. No innerHTML with user data.
 * Loaded as an ES module (WordPress import map: "qm-calc" -> assets/js/calc.js).
 */
import {
  parseCm,
  formatCm,
  checkBed,
  largestComfortableBed,
  compareBeds,
  frameSmallerThanMattress,
  bedroomArea,
  matchMattress,
  fitShowerTrays,
  fitDoors,
  checkTable,
} from 'qm-calc';

/** @typedef {import('./calc.js').Level} Level */
/** @typedef {import('./calc.js').BedSize} BedSize */
/** @typedef {import('./calc.js').BedConfig} BedConfig */
/** @typedef {import('./calc.js').TableConfig} TableConfig */

/**
 * @typedef {object} ItemData
 * @property {any[]} [sizes] Sizes (shape depends on the item type).
 * @property {string} [default]
 * @property {BedConfig['frame']} [frame]
 * @property {BedConfig['thresholds']} [thresholds]
 * @property {BedConfig['legal']} [legal]
 * @property {{ cm: number }} [tolerance]
 * @property {{ extraWidth: number, extraHeight: number }} [opening]
 * @property {{ cm: number }} [accessibleWidth]
 * @property {TableConfig['people']} [people]
 * @property {TableConfig['shapes']} [shapes]
 * @property {TableConfig['clearance']} [clearance]
 */

const NOTE = 'Misure indicative: controlla sempre le misure reali del prodotto e del tuo spazio prima di comprare.';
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
 * Table with every standard bed in the same room (estimated footprint), chosen one marked.
 *
 * @param {import('./calc.js').BedComparison[]} list
 * @param {string} chosen Id of the bed picked in the form.
 * @returns {HTMLElement}
 */
function bedTable(list, chosen) {
  const wrap = el('div', 'qm-table qm-compare');
  const table = el('table');
  table.append(el('caption', 'qm-compare__cap', 'Tutti i letti standard nella tua stanza (ingombro stimato)'));
  const head = el('tr');
  for (const h of ['Letto', 'Ai lati (cm)', 'Ai piedi (cm)', 'Esito']) {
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
    name.setAttribute('scope', 'row');
    const fits = row.result.fits;
    tr.append(
      name,
      el('td', '', fits ? formatCm(row.side, { unit: false }) : '—'),
      el('td', '', fits ? formatCm(row.foot, { unit: false }) : '—'),
      el('td', `qm-dot qm-dot--${row.result.level}`, fits ? LEVEL_TEXT[row.result.level] : 'non ci sta'),
    );
    tbody.append(tr);
  }
  table.append(thead, tbody);
  wrap.append(table);
  return wrap;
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
    this.picker = /** @type {HTMLSelectElement | null} */ (root.querySelector('#qm-tool-type'));
    this.form.addEventListener('submit', (e) => {
      e.preventDefault();
      this.run();
    });
    this.picker?.addEventListener('change', () => this.switchPanel());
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

  /**
   * Read a cm input; marks the field invalid and returns null when wrong.
   *
   * @param {string} id
   * @param {{ optional?: boolean, min?: number, max?: number }} [opt]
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
      else if (value < (opt.min ?? 1)) {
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

  run() {
    const type = this.type;
    const data = this.data[type];
    if (!data) return;
    /** @type {HTMLElement | null} */
    let node = null;
    if (type === 'bed') node = this.bed(data);
    else if (type === 'mattress') node = this.mattress(data);
    else if (type === 'shower') node = this.shower(data);
    else if (type === 'door') node = this.door(data);
    else if (type === 'table') node = this.table(data);
    if (!node) {
      node = el('p', 'qm-tool__hint qm-tool__hint--err', 'Controlla i valori segnati in rosso.');
      const first = this.root.querySelector('[aria-invalid="true"]');
      if (first instanceof HTMLElement) first.focus();
    }
    this.show(node);
  }

  /** @param {ItemData} data */
  bed(data) {
    const w = this.num('qm-bed-w');
    const d = this.num('qm-bed-d');
    const rw = this.num('qm-bed-rw', { optional: true, max: 400 });
    const rl = this.num('qm-bed-rl', { optional: true, max: 400 });
    const sizes = /** @type {BedSize[]} */ (data.sizes || []);
    const bed = sizes.find((s) => s.id === this.val('qm-bed-size'));
    if (!w || !d || rw === null || rl === null || !bed || !data.frame || !data.thresholds || !data.legal) return null;
    const cfg = { frame: data.frame, thresholds: data.thresholds, legal: data.legal };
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
    if (!real) notes.push(`Ingombro stimato del letto: ${dims(res.footprint.width, res.footprint.length)}, cioè il materasso più ${cm(cfg.frame.extraWidth)} in larghezza e ${cm(cfg.frame.extraLength)} in lunghezza per la struttura. È una stima: un letto imbottito o contenitore può essere molto più grande. Se conosci l'ingombro reale, inseriscilo.`);
    if (res.fits) notes.push(`Se davanti ai piedi del letto c'è un armadio, togli la sua profondità (di solito circa 60 cm) dallo spazio ai piedi: tra letto e armadio è ideale un passaggio di circa ${cm(cfg.thresholds.foot.ok)}.`);
    const best = largestComfortableBed({ roomWidth: w, roomDepth: d, placement }, sizes, cfg);
    notes.push(best ? `Il letto standard più grande che ci sta comodo: ${best.label} (${dims(best.width, best.length)}).` : 'Nessun letto standard ci sta con spazio comodo in questa posizione.');
    const area = bedroomArea(w, d, bed.width, cfg.legal);
    const m2 = area.area.toLocaleString('it-IT');
    if (area.belowOne) notes.push(`Nota sulla superficie: la stanza misura circa ${m2} m². In linea generale una camera da letto deve avere almeno ${cfg.legal.minAreaOne} m² (D.M. 5 luglio 1975), salvo deroghe e regole locali.`);
    else if (area.belowTwo) notes.push(`Nota sulla superficie: la stanza misura circa ${m2} m². Se in camera dormono due persone, la regola generale chiede almeno ${cfg.legal.minAreaTwo} m² (D.M. 5 luglio 1975); per una persona bastano ${cfg.legal.minAreaOne} m².`);
    const compare = bedTable(compareBeds({ roomWidth: w, roomDepth: d, placement }, sizes, cfg), bed.id);
    return resultBox(res.level, head, rows, notes, compare);
  }

  /** @param {ItemData} data */
  mattress(data) {
    const w = this.num('qm-mat-w', { max: 400 });
    const l = this.num('qm-mat-l', { max: 400 });
    if (!w || !l || !data.tolerance) return null;
    const matches = matchMattress({ frameWidth: w, frameLength: l }, /** @type {BedSize[]} */ (data.sizes || []), data.tolerance.cm);
    if (!matches.length) return resultBox('bad', 'Nessun materasso standard ci sta: serve un materasso su misura.', []);
    const best = matches[0];
    const head = best.level === 'ok'
      ? `Ci sta: materasso ${dims(best.size.width, best.size.length)} (${best.size.label}).`
      : `Il più vicino è ${dims(best.size.width, best.size.length)}, ma resta gioco: valuta un materasso su misura.`;
    const rows = matches.slice(0, 3).map((m) => ({
      text: `${dims(m.size.width, m.size.length)}: avanzano ${cm(m.gapWidth)} in larghezza e ${cm(m.gapLength)} in lunghezza`,
      level: m.level,
    }));
    return resultBox(best.level, head, rows, ['Misura la rete all\'interno del giroletto, non fuori.']);
  }

  /** @param {ItemData} data */
  shower(data) {
    const w = this.num('qm-sho-w', { max: 500 });
    const d = this.num('qm-sho-d', { max: 500 });
    if (!w || !d) return null;
    const sizes = /** @type {{ id: string, width: number, depth: number }[]} */ (data.sizes || []);
    const fits = fitShowerTrays({ nicheWidth: w, nicheDepth: d }, sizes);
    if (!fits.length) return resultBox('bad', 'Nessun piatto doccia standard ci sta: serve un piatto su misura.', []);
    const best = fits[0];
    const rows = fits.slice(0, 5).map((f) => ({
      text: `${dims(f.size.width, f.size.depth)}${f.rotated ? ' (girato)' : ''}: avanzano ${cm(f.gapWidth)} in larghezza e ${cm(f.gapDepth)} in profondità`,
    }));
    return resultBox('ok', `Ci sta: il piatto standard più grande è ${dims(best.size.width, best.size.depth)}.`, rows, [
      'Controlla nella scheda del produttore il gioco necessario per la posa e il profilo della doccia.',
    ]);
  }

  /** @param {ItemData} data */
  door(data) {
    const w = this.num('qm-door-w', { max: 500 });
    const h = this.num('qm-door-h', { max: 500 });
    if (!w || !h || !data.opening || !data.accessibleWidth) return null;
    const sizes = /** @type {{ id: string, width: number, height: number }[]} */ (data.sizes || []);
    const fits = fitDoors({ openingWidth: w, openingHeight: h }, sizes, data.opening);
    if (!fits.length) return resultBox('bad', 'Nessuna porta standard ci sta in questo foro: serve una porta su misura.', []);
    const best = fits[0];
    const rows = fits.map((f) => ({ text: `Porta ${dims(f.size.width, f.size.height)}: foro di circa ${dims(f.needWidth, f.needHeight)}` }));
    const notes = ['La luce di passaggio reale dipende dal telaio: controlla la scheda tecnica del modello.'];
    if (best.size.width < data.accessibleWidth.cm) {
      notes.push(`Sotto ${cm(data.accessibleWidth.cm)} di luce netta la porta non va bene come porta d'ingresso accessibile.`);
    }
    return resultBox(best.size.width < data.accessibleWidth.cm ? 'warn' : 'ok', `Ci sta una porta ${dims(best.size.width, best.size.height)}.`, rows, notes);
  }

  /** @param {ItemData} data */
  table(data) {
    const w = this.num('qm-tab-w');
    const l = this.num('qm-tab-l');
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
    else if (res.level === 'warn') head = `Ci sta un tavolo ${label} ${size}, ma lo spazio per le sedie è stretto.`;
    else head = `Il tavolo ${size} entra, ma non resta spazio per sedersi comodi.`;
    const rows = res.fits ? [{ text: `Spazio minimo intorno al tavolo: ${cm(res.clearance)} (${LEVEL_TEXT[res.level]})`, level: res.level }] : [];
    return resultBox(res.level, head, rows, [`Consigliati circa ${cm(cfg.clearance.ok)} tra il bordo del tavolo e il muro.`]);
  }
}

for (const root of document.querySelectorAll('.qm-tool')) {
  if (root instanceof HTMLElement) new Tool(root);
}
