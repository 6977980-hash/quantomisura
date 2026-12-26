// @ts-check
/**
 * Fit rules for washing machines, fridges and dishwashers (EPREL model data). Pure, no DOM. Kept apart from
 * calc.js because tool.js imports it only when an appliance is chosen (import map: "qm-appliances").
 */

/** @typedef {import('./calc.js').Level} Level */

/** Round to one decimal. @param {number} n */
const r1 = (n) => Math.round(n * 10) / 10;

/** A capacity counts for "fino a …" only when at least this many fitting models have it. */
export const CAP_MIN_MODELS = 10;

/**
 * Robust "up to" capacity of the models that fit, so one odd product sheet cannot set it:
 * the largest capacity held by at least CAP_MIN_MODELS models; when no single capacity has that many,
 * the largest capacity that at least CAP_MIN_MODELS models reach. 0 when fewer than CAP_MIN_MODELS
 * models fit (too few to say "fino a …").
 *
 * @param {Map<number, number>} counts capacity -> models
 * @returns {number}
 */
export function robustMax(counts) {
  const caps = [...counts.keys()].sort((a, b) => b - a);
  const held = caps.find((c) => (counts.get(c) ?? 0) >= CAP_MIN_MODELS);
  if (held !== undefined) return held;
  let seen = 0;
  for (const c of caps) {
    seen += counts.get(c) ?? 0;
    if (seen >= CAP_MIN_MODELS) return c;
  }
  return 0;
}

/** @param {Map<number, number>} m @param {number} cap @param {number} n */
const addCount = (m, cap, n) => m.set(cap, (m.get(cap) ?? 0) + n);

/**
 * @typedef {object} WasherConfig
 * @property {{ side: number, back: number, front: number }} clearance Recommended free space (cm) on each side, behind, in front.
 * @property {{ id: string, label: string, short: string }[]} categories
 * @property {{ rows: (number|string)[][] }} models Rows [width, depth, height, kg, category id, number of models].
 */

/**
 * @typedef {object} WasherCategoryFit
 * @property {string} id
 * @property {string} label
 * @property {string} short
 * @property {number} total Models of this category.
 * @property {number} comfy Models that fit with the recommended space around them.
 * @property {number} tight Models that fit only without that space (0 < margin < recommended).
 * @property {number} maxKgComfy Capacity "up to" that fits with the recommended space (robustMax; 0 = none or
 *   fewer than CAP_MIN_MODELS models).
 * @property {number} maxKgTight Same, for models that fit at all.
 * @property {boolean} lidBlocked Top loader under a worktop: the lid cannot open.
 */

/**
 * @typedef {object} WasherResult
 * @property {Level} level ok = the best type fits with the recommended space; warn = only without it; bad = nothing fits.
 * @property {{ id: string, comfy: boolean } | null} best Type to suggest: a front loader (standard, maxi, slim,
 *   built-in) before a top loader, and one that fits with the recommended space before one that fits only without it.
 * @property {WasherCategoryFit[]} categories In the config order.
 * @property {number} maxWidth Widest machine with the recommended space (cm).
 * @property {number} maxDepth Deepest machine with the recommended space (cm).
 * @property {number} total Models in the data.
 * @property {number} comfy Models that fit with the recommended space.
 * @property {number} tight Models that fit only without it.
 * @property {boolean} few The suggested type fits with fewer than CAP_MIN_MODELS models (unusual sheets): level is
 *   at most warn and the UI does not name the type.
 */

/**
 * Which washing machines on sale fit a space. Width needs `side` cm free on both sides, depth `back` cm
 * behind (hoses). Height (optional, e.g. under a worktop) only needs to be at least the machine height;
 * a top loader cannot open its lid under a worktop, so with a height limit it never fits.
 *
 * @param {{ width: number, depth: number, height?: number }} input Space in cm (height undefined = no limit above).
 * @param {WasherConfig} cfg
 * @returns {WasherResult}
 */
export function fitWashers(input, cfg) {
  const maxWidth = r1(input.width - 2 * cfg.clearance.side);
  const maxDepth = r1(input.depth - cfg.clearance.back);
  const height = input.height ?? Infinity;
  const categories = cfg.categories.map((c) => ({ id: c.id, label: c.label, short: c.short, total: 0, comfy: 0, tight: 0, maxKgComfy: 0, maxKgTight: 0, lidBlocked: false }));
  const byId = new Map(categories.map((c) => [c.id, c]));
  /** @type {Map<string, { comfy: Map<number, number>, any: Map<number, number> }>} */
  const kgs = new Map(categories.map((c) => [c.id, { comfy: new Map(), any: new Map() }]));
  for (const row of cfg.models.rows) {
    const [w, d, h, kg, id, n] = /** @type {[number, number, number, number, string, number]} */ (row);
    const cat = byId.get(id);
    const kgCount = kgs.get(id);
    if (!cat || !kgCount) continue;
    cat.total += n;
    if (w > input.width || d > input.depth || h > height) continue;
    if (id === 'alto' && input.height !== undefined) {
      cat.lidBlocked = true;
      continue;
    }
    if (w <= maxWidth && d <= maxDepth) {
      cat.comfy += n;
      addCount(kgCount.comfy, kg, n);
    } else {
      cat.tight += n;
    }
    addCount(kgCount.any, kg, n);
  }
  for (const cat of categories) {
    const k = kgs.get(cat.id);
    if (!k) continue;
    cat.maxKgComfy = robustMax(k.comfy);
    cat.maxKgTight = robustMax(k.any);
  }
  const sum = (/** @type {'total'|'comfy'|'tight'} */ k) => categories.reduce((a, c) => a + c[k], 0);
  const front = ['standard', 'maxi', 'slim', 'incasso'].map((id) => byId.get(id)).filter((c) => c !== undefined);
  const top = byId.get('alto');
  /** @type {{ id: string, comfy: boolean } | null} */
  let best = null;
  // A type with enough models first, so a handful of odd sheets does not decide the suggestion.
  const pick = (/** @type {WasherCategoryFit[]} */ list, /** @type {'comfy'|'tight'} */ k) => list.find((c) => c[k] >= CAP_MIN_MODELS) || list.find((c) => c[k] > 0);
  const found = pick(front, 'comfy') || pick(front, 'tight') || (top && top.comfy > 0 ? top : undefined) || (top && top.tight > 0 ? top : undefined);
  if (found) best = { id: found.id, comfy: found.comfy > 0 };
  const few = found ? (found.comfy > 0 ? found.comfy : found.tight) < CAP_MIN_MODELS : false;
  /** @type {Level} */
  const level = !best ? 'bad' : best.comfy && !few ? 'ok' : 'warn';
  return { level, best, categories, maxWidth, maxDepth, total: sum('total'), comfy: sum('comfy'), tight: sum('tight'), few };
}

/**
 * @typedef {object} ApplianceCategory
 * @property {string} id
 * @property {string} label
 * @property {string} [group] Only categories of the chosen group are checked (e.g. libero / incasso).
 */

/**
 * @typedef {object} ApplianceConfig
 * @property {Record<string, { side: number, back: number, top: number, minDepth?: number }>} margins Recommended
 *   free space (cm) per group: each side, behind, above. minDepth = the group needs a niche at least this deep
 *   and the models' own depth is not compared (built-in dishwashers: the declared depth includes the door).
 * @property {ApplianceCategory[]} categories Preferred first (the headline suggests the first that fits).
 * @property {{ rows: (number|string)[][] }} models Rows [width, depth, height, capacity, category id, number of models].
 */

/**
 * @typedef {object} ApplianceCategoryFit
 * @property {string} id
 * @property {string} label
 * @property {number} total Models of this category.
 * @property {number} comfy Models that fit with the recommended space around them.
 * @property {number} tight Models that fit only without that space.
 * @property {number} maxCapComfy Capacity "up to" that fits with the recommended space (robustMax, so one odd
 *   product sheet cannot set it); 0 = none or fewer than CAP_MIN_MODELS models.
 * @property {number} maxCapTight Same, for models that fit at all.
 * @property {number} maxHeightComfy Tallest model that fits with the recommended space (cm, 0 = none).
 */

/**
 * @typedef {object} ApplianceResult
 * @property {Level} level ok = the best category fits with the recommended space; warn = only without it; bad = nothing.
 * @property {{ id: string, comfy: boolean } | null} best Category to suggest, in config order: the first
 *   where at least TYPICAL_SHARE of the models fit with the recommended space; else the first where that
 *   share fits at all (without the space); else the first with any model that fits. A group with a single
 *   category (built-in fridges) has no type to choose: comfy = any model fits with the recommended space.
 * @property {ApplianceCategoryFit[]} categories Categories of the chosen group, config order.
 * @property {number} maxWidth Widest appliance with the recommended space (cm).
 * @property {number} maxDepth
 * @property {number} maxHeight
 * @property {number} total
 * @property {number} comfy
 * @property {number} tight
 * @property {boolean} few The suggested category fits with fewer than CAP_MIN_MODELS models (unusual sheets): level
 *   is at most warn and the UI does not name the category.
 * @property {boolean} limited Single-category group, level ok: less than TYPICAL_SHARE of the models that go in have
 *   the recommended space. Only the wording changes: a share can fall when the space grows, the level must not.
 */

/**
 * Share of a category's models that must fit before the headline suggests that category: a handful of
 * unusual models (e.g. 8 of 6.720 standard fridges are only 52 cm wide) does not make it a fit.
 */
export const TYPICAL_SHARE = 0.2;

/**
 * Which appliances on sale (EPREL study) fit a space: the width needs `side` cm free on both sides,
 * the depth `back` cm behind, the height `top` cm above.
 *
 * @param {{ width: number, depth: number, height: number, group: string }} input Space in cm.
 * @param {ApplianceConfig} cfg
 * @returns {ApplianceResult}
 */
export function fitAppliances(input, cfg) {
  const m = cfg.margins[input.group] ?? { side: 0, back: 0, top: 0 };
  const maxWidth = r1(input.width - 2 * m.side);
  const maxDepth = r1(input.depth - m.back);
  const maxHeight = r1(input.height - m.top);
  const categories = cfg.categories
    .filter((c) => (c.group ?? '') === (cfg.categories.some((x) => x.group) ? input.group : ''))
    .map((c) => ({ id: c.id, label: c.label, total: 0, comfy: 0, tight: 0, maxCapComfy: 0, maxCapTight: 0, maxHeightComfy: 0 }));
  const byId = new Map(categories.map((c) => [c.id, c]));
  /** @type {Map<string, { comfy: Map<number, number>, any: Map<number, number> }>} */
  const caps = new Map(categories.map((c) => [c.id, { comfy: new Map(), any: new Map() }]));
  for (const row of cfg.models.rows) {
    const [w, d, h, cap, id, n] = /** @type {[number, number, number, number, string, number]} */ (row);
    const cat = byId.get(id);
    const capCount = caps.get(id);
    if (!cat || !capCount) continue;
    cat.total += n;
    const deep = m.minDepth !== undefined ? input.depth >= m.minDepth : d <= input.depth;
    const deepComfy = m.minDepth !== undefined ? deep : d <= maxDepth;
    if (w > input.width || !deep || h > input.height) continue;
    if (w <= maxWidth && deepComfy && h <= maxHeight) {
      cat.comfy += n;
      addCount(capCount.comfy, cap, n);
      cat.maxHeightComfy = Math.max(cat.maxHeightComfy, h);
    } else {
      cat.tight += n;
    }
    addCount(capCount.any, cap, n);
  }
  for (const cat of categories) {
    const c = caps.get(cat.id);
    if (!c) continue;
    cat.maxCapComfy = robustMax(c.comfy);
    cat.maxCapTight = robustMax(c.any);
  }
  const typical = (/** @type {number} */ n, /** @type {number} */ total) => n > 0 && n >= TYPICAL_SHARE * total;
  /** @type {[(c: ApplianceCategoryFit) => boolean, boolean][]} */
  const steps = [
    [(c) => typical(c.comfy, c.total), true],
    [(c) => typical(c.comfy + c.tight, c.total), false],
    [(c) => c.comfy > 0, true],
    [(c) => c.tight > 0, false],
  ];
  /** @type {{ id: string, comfy: boolean } | null} */
  let best = null;
  let few = false;
  let limited = false;
  const sole = categories.length === 1 ? categories[0] : undefined;
  if (sole && sole.comfy + sole.tight > 0) {
    // The level follows the number of models with the recommended space (none/few = warn): that number never
    // falls when the space grows, so a larger niche never gets a worse level.
    // CAP_MIN_MODELS is our own criterion, not an installation standard.
    best = { id: sole.id, comfy: sole.comfy > 0 };
    few = (sole.comfy || sole.tight) < CAP_MIN_MODELS;
    limited = sole.comfy >= CAP_MIN_MODELS && !typical(sole.comfy, sole.comfy + sole.tight);
  }
  for (const [test, comfy] of sole ? [] : steps) {
    const c = categories.find(test);
    if (c) {
      best = { id: c.id, comfy };
      few = (comfy ? c.comfy : c.comfy + c.tight) < CAP_MIN_MODELS;
      break;
    }
  }
  /** @type {Level} */
  const level = !best ? 'bad' : best.comfy && !few ? 'ok' : 'warn';
  const sum = (/** @type {'total'|'comfy'|'tight'} */ k) => categories.reduce((a, c) => a + c[k], 0);
  return { level, best, categories, maxWidth, maxDepth, maxHeight, total: sum('total'), comfy: sum('comfy'), tight: sum('tight'), few, limited };
}

/**
 * Headline for a built-in fridge niche where at least one model goes in. It says "senza lo spazio
 * consigliato" only when no model has that space.
 *
 * @param {ApplianceResult} res
 * @param {(n: number) => string} num Italian number.
 * @param {(n: number) => string} cm Number with unit.
 * @returns {string}
 */
export function builtInFridgeHead(res, num, cm) {
  const { comfy, tight, maxCapComfy, maxCapTight, maxHeightComfy } = res.categories[0];
  const others = tight ? ` ${tight === 1 ? 'Un altro entra' : `Altri ${num(tight)} entrano`} solo senza margine.` : '';
  if (!comfy) return `${tight === 1 ? 'Ci entra un solo modello' : `Ci entra un frigorifero da incasso${maxCapTight ? ` (fino a ${num(maxCapTight)} litri)` : ''}`}, ma senza lo spazio consigliato intorno.`;
  if (res.few) return `Con lo spazio consigliato ${comfy === 1 ? 'ci sta un solo modello' : `ci stanno solo pochi modelli (${num(comfy)})`}: controlla bene la scheda prima di comprare.${others}`;
  const litres = maxCapComfy ? `, fino a ${num(maxCapComfy)} litri` : '';
  if (res.limited) return `Ci sta un frigorifero da incasso. La scelta è limitata: ${num(comfy)} modelli con lo spazio consigliato${litres}.${others}`;
  return `Ci sta un frigorifero da incasso alto fino a ${cm(maxHeightComfy)}${litres}.`;
}

/** Width (cm) that 9 built-in fridges out of 10 of our study do not exceed (checked by a unit test). */
export const BUILT_IN_USUAL_WIDTH = 60;

/**
 * Notes for a built-in fridge niche: what our width margin means, air, and a niche much wider than
 * most built-in fridges.
 *
 * @param {number} width Niche width (cm).
 * @param {number} side Margin per side (cm).
 * @param {(n: number) => string} cm Number with unit.
 * @returns {string[]}
 */
export function builtInFridgeNotes(width, side, cm) {
  const notes = [
    `Per prudenza calcoliamo ${cm(2 * side)} di margine in larghezza, ma alcuni modelli sono fatti per una nicchia con meno margine. Fanno fede le misure di nicchia del manuale del modello.`,
    'Per la ventilazione Bosch consiglia almeno 200 cm² liberi dietro il frigorifero e alla base: controlla il manuale.',
  ];
  if (width > BUILT_IN_USUAL_WIDTH + 10) notes.push(`La nicchia è larga ${cm(width)}, ma 9 frigoriferi da incasso su 10 sono larghi al massimo ${cm(BUILT_IN_USUAL_WIDTH)}: controlla nel manuale per quale larghezza di nicchia è fatto il modello.`);
  return notes;
}
