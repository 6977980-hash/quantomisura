// @ts-check
/**
 * Pure measurement helpers for the "Ci sta?" tool. No DOM access here (unit-tested in Node).
 * Number helpers plus the fit rules for bed, mattress, shower tray, door and table.
 */

/**
 * Parse a user-typed length in cm. Accepts Italian ("80,5") and dot ("80.5") decimals,
 * spaces and a trailing "cm". Returns null for empty, non-numeric, negative or absurd values.
 *
 * @param {unknown} input Raw value from an input field.
 * @param {{ max?: number }} [options] Upper bound in cm (default 10000).
 * @returns {number | null}
 */
export function parseCm(input, options = {}) {
  const max = options.max ?? 10000;
  if (typeof input === 'number') {
    return Number.isFinite(input) && input >= 0 && input <= max ? input : null;
  }
  if (typeof input !== 'string') {
    return null;
  }
  let cleaned = input.trim().toLowerCase().replace(/\s*cm$/, '').replace(/\s+/g, '');
  // Italian thousands separator: "1.600" = 1600, "1.600,5" = 1600.5 (never 1,6).
  if (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(cleaned)) {
    cleaned = cleaned.replace(/\./g, '');
  }
  if (!/^\d+([.,]\d+)?$/.test(cleaned)) {
    return null;
  }
  const value = Number(cleaned.replace(',', '.'));
  return Number.isFinite(value) && value <= max ? value : null;
}

/**
 * Smallest plausible size in cm for a room, niche, wall opening or bed frame. Below this the
 * user has almost certainly typed metres ("3,50") instead of centimetres (350).
 */
export const MIN_SPACE_CM = 30;

/**
 * True when a typed room/niche/opening size looks like metres instead of centimetres.
 *
 * @param {number} cm Parsed value.
 * @returns {boolean}
 */
export function looksLikeMetres(cm) {
  return cm > 0 && cm < MIN_SPACE_CM;
}

/**
 * Format a length in cm the Italian way: "80 cm", "80,5 cm", "1.600 cm".
 *
 * @param {number} cm Length in centimetres.
 * @param {{ decimals?: number, unit?: boolean }} [options]
 * @returns {string}
 */
export function formatCm(cm, options = {}) {
  const decimals = options.decimals ?? 1;
  const text = new Intl.NumberFormat('it-IT', {
    maximumFractionDigits: decimals,
    minimumFractionDigits: 0,
    useGrouping: true,
  }).format(cm);
  return options.unit === false ? text : `${text} cm`;
}

/* ---------------------------------------------------------------------------
 * Fit rules (Phase 2). Every number comes from data/items/*.json (sources in
 * content/sources.json); these functions only do the maths.
 * ------------------------------------------------------------------------ */

/** @typedef {'ok' | 'warn' | 'bad'} Level */
/** @typedef {{ ok: number, warn: number }} Threshold */
/** @typedef {{ id: string, label?: string, width: number, length: number }} BedSize */

/**
 * Level of a clearance against a threshold. Negative = does not fit at all (still 'bad').
 *
 * @param {number} cm Free space in cm.
 * @param {Threshold} t Threshold (green from t.ok, yellow from t.warn).
 * @returns {Level}
 */
export function levelFor(cm, t) {
  if (cm >= t.ok) return 'ok';
  if (cm >= t.warn) return 'warn';
  return 'bad';
}

/**
 * Worst of several levels.
 *
 * @param {Level[]} levels
 * @returns {Level}
 */
export function worstLevel(levels) {
  if (levels.includes('bad')) return 'bad';
  if (levels.includes('warn')) return 'warn';
  return 'ok';
}

/** Round to one decimal (avoids 59.99999 from float maths). @param {number} n */
const r1 = (n) => Math.round(n * 10) / 10;

/**
 * @typedef {object} FrameType
 * @property {string} id
 * @property {string} label
 * @property {number} extraWidth Median outer width minus mattress width (cm), from the bed-frame study.
 * @property {number} extraLength Median outer length minus mattress length (cm).
 */

/**
 * @typedef {object} FrameTypes
 * @property {string} default
 * @property {FrameType[]} types
 * @property {{ rows: (number|string)[][] }} [bySize] Study medians per mattress size and type:
 *   [width, length, type, beds, outer width, outer length] (data/items/bed.json, from the bed-frame study).
 * @property {{ rows: number[][] }} [real] Every bed of the study: [width, length, outer width, outer length].
 */

/**
 * @typedef {object} Allowance
 * @property {number} extraWidth
 * @property {number} extraLength
 * @property {number} beds Study beds of this mattress size behind the numbers (0 = median of all sizes).
 */

/** The study median of one mattress size is used only from this many beds. */
const SIZE_MIN_BEDS = 8;

/**
 * Frame allowance of a bed type (falls back to the default type): the study median of that mattress size
 * when it has enough beds, else the median of all sizes.
 *
 * @param {FrameTypes} frame
 * @param {string} [id]
 * @param {{ width: number, length: number }} [bed] Mattress size.
 * @returns {Allowance}
 */
export function frameAllowance(frame, id, bed) {
  const t = frame.types.find((x) => x.id === id) || frame.types.find((x) => x.id === frame.default) || frame.types[0];
  const row = bed && frame.bySize?.rows.find((r) => r[0] === bed.width && r[1] === bed.length && r[2] === t.id);
  if (bed && row && Number(row[3]) >= SIZE_MIN_BEDS) {
    return { extraWidth: Number(row[4]) - bed.width, extraLength: Number(row[5]) - bed.length, beds: Number(row[3]) };
  }
  return { extraWidth: t.extraWidth, extraLength: t.extraLength, beds: 0 };
}

/**
 * @typedef {object} BedConfig
 * @property {(bed: BedSize) => { extraWidth: number, extraLength: number }} frame Frame allowance for a mattress size.
 * @property {{ side: Threshold, foot: Threshold }} thresholds
 * @property {{ minAreaOne: number, minAreaTwo: number, twoPeopleMinWidth: number }} legal
 */

/**
 * @typedef {'testata' | 'lato' | 'centro'} BedPlacement
 * testata = headboard against the wall, both long sides free;
 * lato = headboard and one long side against walls;
 * centro = no wall: free space split evenly on all four sides.
 */

/**
 * @typedef {object} Clearance
 * @property {'sinistra' | 'destra' | 'lato' | 'piedi' | 'testata'} side
 * @property {number} cm
 * @property {Level} level
 */

/**
 * @typedef {object} BedResult
 * @property {boolean} fits Footprint physically fits in the room.
 * @property {Level} level Overall level (bad when it does not fit).
 * @property {{ width: number, length: number }} footprint Bed footprint used (cm).
 * @property {Clearance[]} clearances Free space on each side that must stay free.
 */

/**
 * Does a bed fit a room, and how much space is left around it?
 * The room is measured as wall width (headboard wall) × depth (headboard wall to the opposite wall).
 *
 * @param {object} input
 * @param {number} input.roomWidth Width of the headboard wall (cm).
 * @param {number} input.roomDepth Room depth from the headboard wall (cm).
 * @param {BedPlacement} input.placement
 * @param {BedSize} input.bed Mattress size of the bed.
 * @param {{ width: number, length: number } | null} [input.real] Real footprint, if the user knows it.
 * @param {BedConfig} cfg
 * @returns {BedResult}
 */
export function checkBed(input, cfg) {
  const extra = cfg.frame(input.bed);
  const footprint = input.real
    ? { width: input.real.width, length: input.real.length }
    : { width: input.bed.width + extra.extraWidth, length: input.bed.length + extra.extraLength };
  const freeWidth = input.roomWidth - footprint.width;
  const freeDepth = input.roomDepth - footprint.length;
  const fits = freeWidth >= 0 && freeDepth >= 0;
  const side = cfg.thresholds.side;
  const foot = cfg.thresholds.foot;

  /** @type {Clearance[]} */
  const clearances = [];
  if (input.placement === 'lato') {
    clearances.push({ side: 'lato', cm: r1(freeWidth), level: levelFor(freeWidth, side) });
    clearances.push({ side: 'piedi', cm: r1(freeDepth), level: levelFor(freeDepth, foot) });
  } else if (input.placement === 'centro') {
    const w = freeWidth / 2;
    const d = freeDepth / 2;
    clearances.push({ side: 'sinistra', cm: r1(w), level: levelFor(w, side) });
    clearances.push({ side: 'destra', cm: r1(w), level: levelFor(w, side) });
    clearances.push({ side: 'piedi', cm: r1(d), level: levelFor(d, foot) });
    clearances.push({ side: 'testata', cm: r1(d), level: levelFor(d, side) });
  } else {
    const w = freeWidth / 2;
    clearances.push({ side: 'sinistra', cm: r1(w), level: levelFor(w, side) });
    clearances.push({ side: 'destra', cm: r1(w), level: levelFor(w, side) });
    clearances.push({ side: 'piedi', cm: r1(freeDepth), level: levelFor(freeDepth, foot) });
  }
  const level = fits ? worstLevel(clearances.map((c) => c.level)) : 'bad';
  return { fits, level, footprint, clearances };
}

/**
 * Is a real bed footprint (outside size) possible for the chosen mattress?
 * The outside size of a bed can never be smaller than its mattress.
 *
 * @param {{ width: number, length: number }} mattress Mattress size (cm).
 * @param {{ width: number, length: number }} real Outside size typed by the user (cm).
 * @returns {{ width: boolean, length: boolean }} true = that side is too small (impossible).
 */
export function frameSmallerThanMattress(mattress, real) {
  return { width: real.width < mattress.width, length: real.length < mattress.length };
}

/**
 * Largest standard bed (by mattress area) that fits the room with comfortable (green) space.
 *
 * @param {{ roomWidth: number, roomDepth: number, placement: BedPlacement }} room
 * @param {BedSize[]} sizes
 * @param {BedConfig} cfg
 * @returns {BedSize | null}
 */
export function largestComfortableBed(room, sizes, cfg) {
  const sorted = [...sizes].sort((a, b) => b.width * b.length - a.width * a.length);
  return sorted.find((bed) => checkBed({ ...room, bed }, cfg).level === 'ok') ?? null;
}

/**
 * Real beds of the bed-frame study for one mattress size, checked in the room with their own
 * outer size (I-06). Rows are [mattress width, mattress length, outer width, outer length].
 *
 * @param {{ roomWidth: number, roomDepth: number, placement: BedPlacement }} room
 * @param {BedSize} bed Mattress size chosen in the form.
 * @param {number[][]} rows data/items/bed.json frame.real.rows
 * @param {BedConfig} cfg
 * @returns {{ total: number, ok: number, warn: number, bad: number }}
 */
export function realBedsFit(room, bed, rows, cfg) {
  const count = { total: 0, ok: 0, warn: 0, bad: 0 };
  for (const r of rows) {
    if (r[0] !== bed.width || r[1] !== bed.length) continue;
    count.total++;
    count[checkBed({ ...room, bed, real: { width: r[2], length: r[3] } }, cfg).level]++;
  }
  return count;
}

/**
 * @typedef {object} BedComparison
 * @property {BedSize} size
 * @property {BedResult} result
 * @property {number} side Smallest free space on the long sides of the bed (cm, can be negative).
 * @property {number} foot Free space at the foot of the bed (cm, can be negative).
 * @property {number | null} head Free space behind the headboard (centre placement only), else null.
 * @property {boolean} real True when this row uses the real footprint typed by the user.
 */

/**
 * Every standard bed checked in the same room, smallest first. Every row uses the estimated
 * footprint, except the chosen bed when the user typed its real outside size.
 *
 * @param {{ roomWidth: number, roomDepth: number, placement: BedPlacement }} room
 * @param {BedSize[]} sizes
 * @param {BedConfig} cfg
 * @param {{ id: string, real: { width: number, length: number } | null }} [chosen]
 * @returns {BedComparison[]}
 */
export function compareBeds(room, sizes, cfg, chosen) {
  return [...sizes]
    .sort((a, b) => a.width * a.length - b.width * b.length)
    .map((size) => {
      const real = chosen && chosen.real && chosen.id === size.id ? chosen.real : null;
      const result = checkBed({ ...room, bed: size, real }, cfg);
      const sides = result.clearances
        .filter((c) => c.side === 'sinistra' || c.side === 'destra' || c.side === 'lato')
        .map((c) => c.cm);
      const foot = result.clearances.find((c) => c.side === 'piedi')?.cm ?? 0;
      const head = result.clearances.find((c) => c.side === 'testata')?.cm ?? null;
      return { size, result, side: Math.min(...sides), foot, head, real: real !== null };
    });
}

/**
 * Notes about the Italian minimum bedroom size (D.M. 5 luglio 1975, art. 2).
 *
 * @param {number} roomWidth cm
 * @param {number} roomDepth cm
 * @param {number} bedWidth Mattress width (cm); from legal.twoPeopleMinWidth it counts as a bed for two.
 * @param {BedConfig['legal']} legal
 * @returns {{ area: number, belowOne: boolean, belowTwo: boolean }} area in m² (rounded to 2 decimals for display;
 *   the checks use the exact area).
 */
export function bedroomArea(roomWidth, roomDepth, bedWidth, legal) {
  // Compare the exact area; round only for display (13,9965 m² is still under 14).
  const raw = (roomWidth * roomDepth) / 10000;
  return {
    area: Math.round(raw * 100) / 100,
    belowOne: raw < legal.minAreaOne,
    belowTwo: bedWidth >= legal.twoPeopleMinWidth && raw >= legal.minAreaOne && raw < legal.minAreaTwo,
  };
}

/**
 * @typedef {object} MattressMatch
 * @property {BedSize} size
 * @property {number} gapWidth Frame inner width minus mattress width (cm).
 * @property {number} gapLength
 * @property {Level} level ok = gap within tolerance on both sides, warn = fits but loose.
 */

/**
 * Standard mattresses that go into a bed frame (inner size), best match first. The frame may be
 * typed in either order (width × length or length × width).
 * A mattress fits when it is not larger than the frame; it is a good match when the gap on
 * each side is within the tolerance.
 *
 * @param {{ frameWidth: number, frameLength: number }} input Inner size of the frame (cm).
 * @param {BedSize[]} sizes
 * @param {number} tolerance Max good gap in cm.
 * @returns {MattressMatch[]}
 */
export function matchMattress(input, sizes, tolerance) {
  // A frame typed as length × width (190 × 160) is the same frame: compare short side to width.
  const frameWidth = Math.min(input.frameWidth, input.frameLength);
  const frameLength = Math.max(input.frameWidth, input.frameLength);
  return sizes
    .filter((s) => s.width <= frameWidth && s.length <= frameLength)
    .map((size) => {
      const gapWidth = r1(frameWidth - size.width);
      const gapLength = r1(frameLength - size.length);
      /** @type {Level} */
      const level = gapWidth <= tolerance && gapLength <= tolerance ? 'ok' : 'warn';
      return { size, gapWidth, gapLength, level };
    })
    .sort((a, b) => a.gapWidth + a.gapLength - (b.gapWidth + b.gapLength));
}

/**
 * The standard mattress nearest to the frame, when it is slightly too big for it (up to the tolerance on
 * each side): a 159 cm frame is more likely a 160 cm one measured badly than a 140 cm one.
 *
 * @param {{ frameWidth: number, frameLength: number }} input Inner size of the frame (cm), in either order.
 * @param {BedSize[]} sizes
 * @param {number} tolerance
 * @returns {{ size: BedSize, overWidth: number, overLength: number } | null}
 */
export function nearestLarger(input, sizes, tolerance) {
  const frameWidth = Math.min(input.frameWidth, input.frameLength);
  const frameLength = Math.max(input.frameWidth, input.frameLength);
  /** @param {BedSize} s */
  const distance = (s) => Math.abs(s.width - frameWidth) + Math.abs(s.length - frameLength);
  const size = [...sizes].sort((a, b) => distance(a) - distance(b))[0];
  if (!size) return null;
  const overWidth = r1(Math.max(0, size.width - frameWidth));
  const overLength = r1(Math.max(0, size.length - frameLength));
  return overWidth + overLength > 0 && overWidth <= tolerance && overLength <= tolerance ? { size, overWidth, overLength } : null;
}

/**
 * @typedef {object} TrayFit
 * @property {{ id: string, width: number, depth: number }} size
 * @property {boolean} rotated True when the tray fits only turned by 90°.
 * @property {number} gapWidth Niche width minus tray side along the width (cm).
 * @property {number} gapDepth
 */

/**
 * Standard shower trays that fit a niche (either orientation), largest first.
 *
 * @param {{ nicheWidth: number, nicheDepth: number }} input cm
 * @param {{ id: string, width: number, depth: number }[]} sizes
 * @returns {TrayFit[]}
 */
export function fitShowerTrays(input, sizes) {
  /** @type {TrayFit[]} */
  const out = [];
  for (const size of sizes) {
    const options = [
      { w: size.width, d: size.depth, rotated: false },
      { w: size.depth, d: size.width, rotated: true },
    ].filter((o) => o.w <= input.nicheWidth && o.d <= input.nicheDepth);
    if (!options.length) continue;
    // Prefer the orientation with the smaller total gap; the unrotated one on a tie.
    options.sort((a, b) => input.nicheWidth - a.w + input.nicheDepth - a.d - (input.nicheWidth - b.w + input.nicheDepth - b.d));
    const best = options[0];
    out.push({
      size,
      rotated: best.rotated && size.width !== size.depth,
      gapWidth: r1(input.nicheWidth - best.w),
      gapDepth: r1(input.nicheDepth - best.d),
    });
  }
  return out.sort((a, b) => b.size.width * b.size.depth - a.size.width * a.size.depth || a.gapWidth + a.gapDepth - (b.gapWidth + b.gapDepth));
}

/**
 * @typedef {object} DoorFit
 * @property {{ id: string, width: number, height: number }} size
 * @property {number} needWidth Wall opening the door needs (cm).
 * @property {number} needHeight
 */

/**
 * Standard doors that fit a wall opening, widest first.
 *
 * @param {{ openingWidth: number, openingHeight: number }} input Wall opening (cm).
 * @param {{ id: string, width: number, height: number }[]} sizes
 * @param {{ extraWidth: number, extraHeight: number }} opening Typical opening over the door size.
 * @returns {DoorFit[]}
 */
export function fitDoors(input, sizes, opening) {
  return sizes
    .map((size) => ({ size, needWidth: size.width + opening.extraWidth, needHeight: size.height + opening.extraHeight }))
    .filter((f) => f.needWidth <= input.openingWidth && f.needHeight <= input.openingHeight)
    .sort((a, b) => b.size.width - a.size.width || b.size.height - a.size.height);
}

/**
 * @typedef {object} TableConfig
 * @property {number[]} people
 * @property {Record<string, { label: string, sizes: Record<string, number[]> }>} shapes
 * @property {Threshold} clearance
 */

/**
 * @typedef {object} TableResult
 * @property {boolean} supported A size exists for this shape and number of people.
 * @property {number[]} table [length, width] of the suggested table (cm), [] if unsupported.
 * @property {boolean} fits The table itself fits in the room.
 * @property {number} clearance Smallest free space around the centred table (cm).
 * @property {Level} level
 */

/**
 * Suggested table for N people and the free space around it, table centred in the room.
 * The table's long side follows the room's longer side.
 *
 * @param {{ people: number, shape: string, roomWidth: number, roomLength: number }} input
 * @param {TableConfig} cfg
 * @returns {TableResult}
 */
export function checkTable(input, cfg) {
  const sizes = cfg.shapes[input.shape]?.sizes;
  const table = sizes?.[String(input.people)];
  if (!table || table.length !== 2) {
    return { supported: false, table: [], fits: false, clearance: 0, level: 'bad' };
  }
  const roomLong = Math.max(input.roomWidth, input.roomLength);
  const roomShort = Math.min(input.roomWidth, input.roomLength);
  const tableLong = Math.max(table[0], table[1]);
  const tableShort = Math.min(table[0], table[1]);
  const clearance = r1(Math.min(roomLong - tableLong, roomShort - tableShort) / 2);
  const fits = clearance >= 0;
  return { supported: true, table: [tableLong, tableShort], fits, clearance, level: fits ? levelFor(clearance, cfg.clearance) : 'bad' };
}

/**
 * @typedef {object} ChairConfig
 * @property {{ ok: number, warn: number, high: number }} gap Table top minus seat height (cm): comfortable
 *   from ok, "al limite" from warn, higher than the standard combinations above high.
 * @property {{ ok: number }} thigh Seat to the lowest edge under the table (cm): comfortable from ok.
 */

/**
 * @typedef {object} ChairResult
 * @property {number} gap Table top minus seat height (cm).
 * @property {'low' | 'tight' | 'ok' | 'high'} gapKind low = less than gap.warn; tight = between warn and ok;
 *   ok = from gap.ok to gap.high; high = more than gap.high.
 * @property {number | null} thigh Free space between the seat and the lowest edge under the table
 *   (apron or top), when the user gave it (cm, can be ≤ 0).
 * @property {number | null} arms Margin between the armrests and the lowest edge under the table
 *   (or the table top when that edge is unknown), when the user gave the armrest height (cm).
 * @property {boolean} armsKnownEdge The armrest margin is measured to the edge under the table, not the top.
 * @property {Level} level
 */

/**
 * Chair and table heights (I-02): space for the legs between the seat and the table top, between the
 * seat and the apron (fascia) or top underside, and whether armrests slide under the table.
 * The armrests are plain geometry (≤ 0 = does not pass).
 *
 * @param {{ seat: number, table: number, under?: number, arms?: number }} input cm from the floor:
 *   seat height, table top height, lowest edge under the table (optional), armrest height (optional).
 * @param {ChairConfig} cfg
 * @returns {ChairResult}
 */
export function checkChairTable(input, cfg) {
  const gap = r1(input.table - input.seat);
  /** @type {ChairResult['gapKind']} */
  let gapKind = 'ok';
  if (gap < cfg.gap.warn) gapKind = 'low';
  else if (gap < cfg.gap.ok) gapKind = 'tight';
  else if (gap > cfg.gap.high) gapKind = 'high';
  /** @type {Level[]} */
  const levels = [gapKind === 'low' ? 'bad' : gapKind === 'ok' ? 'ok' : 'warn'];
  const thigh = input.under === undefined ? null : r1(input.under - input.seat);
  if (thigh !== null) levels.push(thigh <= 0 ? 'bad' : thigh < cfg.thigh.ok ? 'warn' : 'ok');
  const edge = input.under ?? input.table;
  const arms = input.arms === undefined ? null : r1(edge - input.arms);
  if (arms !== null && arms <= 0) levels.push('warn');
  return { gap, gapKind, thigh, arms, armsKnownEdge: input.under !== undefined, level: worstLevel(levels) };
}

/**
 * @typedef {object} WardrobeConfig
 * @property {{ cm: number }} depth Typical wardrobe depth (default when the user leaves it empty).
 * @property {{ cm: number }} [minDepth] Shallowest wardrobes on the market (some sliding models).
 * @property {{ cm: number }} doorWidth Typical hinged door leaf width (default).
 * @property {Threshold} passage Passage between bed and wardrobe (sliding doors).
 * @property {{ ok: number, open: number }} hinged Hinged doors: comfortable space in front (open door + passage),
 *   and the space to leave in front of an open door wider than usual.
 */

/**
 * @typedef {object} WardrobeResult
 * @property {boolean} fits Bed and wardrobe both fit along the room depth.
 * @property {number} passage Free space between the foot of the bed and the wardrobe (cm).
 * @property {Level} level
 * @property {number} need Passage needed to be comfortable with this type of door (cm).
 * @property {number} missing Centimetres missing to the comfortable passage (0 = none).
 * @property {boolean} doorsOpen Hinged doors open fully (always true for sliding doors).
 * @property {number} openGap Space left in front of a fully open hinged door (cm, negative = it cannot open fully).
 * @property {boolean} doorTouches A fully open hinged door reaches the bed (door leaf ≥ passage): nobody can pass.
 * @property {number} maxDepth Deepest wardrobe that still leaves a comfortable passage (cm, can be ≤ 0).
 * @property {Level} slidingLevel Level the same passage would have with sliding doors.
 */

/**
 * Bed in front of a wardrobe: free passage between them, and whether hinged doors can open.
 * Hinged doors need the passage to be at least as wide as one door leaf to open fully; the passage is
 * comfortable from hinged.ok, or from the leaf plus hinged.open when the leaf is wider than usual.
 *
 * @param {{ roomDepth: number, bedLength: number, wardrobeDepth: number, doors: 'battente' | 'scorrevole', doorWidth: number }} input cm
 * @param {WardrobeConfig} cfg
 * @returns {WardrobeResult}
 */
export function checkWardrobe(input, cfg) {
  const passage = r1(input.roomDepth - input.bedLength - input.wardrobeDepth);
  const fits = passage >= 0;
  const hinged = input.doors === 'battente';
  const need = hinged ? Math.max(cfg.hinged.ok, input.doorWidth + cfg.hinged.open) : cfg.passage.ok;
  const doorsOpen = !hinged || passage >= input.doorWidth;
  const openGap = r1(passage - input.doorWidth);
  const doorTouches = hinged && openGap <= 0;
  const slidingLevel = fits ? levelFor(passage, cfg.passage) : 'bad';
  /** @type {Level} */
  let level = 'bad';
  if (!fits) level = 'bad';
  else if (!hinged) level = slidingLevel;
  else if (passage >= need) level = 'ok';
  else if (doorsOpen && passage >= cfg.passage.warn) level = 'warn';
  return {
    fits,
    passage,
    level,
    need,
    missing: r1(Math.max(0, need - passage)),
    doorsOpen,
    openGap,
    doorTouches,
    maxDepth: r1(input.roomDepth - input.bedLength - need),
    slidingLevel,
  };
}

/**
 * What kind of wardrobe still leaves a comfortable passage, from the deepest one that fits.
 * none = shallower than any wardrobe on sale (use another wall); shallow = only shallow models;
 * standard = a standard-depth wardrobe fits.
 *
 * @param {number} maxDepth Deepest wardrobe that leaves a comfortable passage (cm).
 * @param {WardrobeConfig} cfg
 * @returns {'none' | 'shallow' | 'standard'}
 */
export function wardrobeDepthAdvice(maxDepth, cfg) {
  if (maxDepth < (cfg.minDepth?.cm ?? cfg.depth.cm)) return 'none';
  if (maxDepth < cfg.depth.cm) return 'shallow';
  return 'standard';
}

/**
 * Model rows of an appliance, from the compact column form the page inlines ({ cols: [widths, depths, …] },
 * see qm_tool_client_data() in inc/tool.php) or the row form of data/items/*.json.
 *
 * @param {{ rows?: (number|string)[][], cols?: (number|string)[][] }} models
 * @returns {(number|string)[][]}
 */
export function unpackRows(models) {
  if (models.rows) return models.rows;
  const cols = models.cols || [];
  const n = cols[0]?.length ?? 0;
  /** @type {(number|string)[][]} */
  const rows = [];
  for (let i = 0; i < n; i++) rows.push(cols.map((c) => c[i]));
  return rows;
}
