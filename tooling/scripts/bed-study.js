// @ts-check
/**
 * Bed-frame study (data/studies/bed-frames.json): how much bigger than the mattress real beds are.
 * Used by the unit test that checks data/items/bed.json and the study page, and by
 * `npm run study` to print the numbers for the page.
 */
import { readFileSync } from 'node:fs';

/**
 * @typedef {object} StudyBed
 * @property {string} brand
 * @property {string} model
 * @property {string} type semplice | contenitore | imbottito
 * @property {{ width: number, length: number }} mattress
 * @property {{ width: number, length: number }} outer
 * @property {string} url
 * @property {string} checked
 */

export const TYPES = ['semplice', 'contenitore', 'imbottito'];

/** @returns {{ checked: string, beds: StudyBed[], retailers: { brand: string, name: string, url: string }[] }} */
export function loadStudy() {
  return JSON.parse(readFileSync(new URL('../../data/studies/bed-frames.json', import.meta.url), 'utf8'));
}

/**
 * Median of a list of numbers (mean of the two middle values for an even count).
 * @param {number[]} values
 */
export function median(values) {
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

/**
 * Percentile with linear interpolation between closest ranks (p in 0..1).
 * @param {number[]} values
 * @param {number} p
 */
export function percentile(values, p) {
  const s = [...values].sort((a, b) => a - b);
  const i = (s.length - 1) * p;
  const lo = Math.floor(i);
  return s[lo] + (s[Math.min(lo + 1, s.length - 1)] - s[lo]) * (i - lo);
}

/** Round to whole cm, .5 up (same as the site). @param {number} n */
export const cm = (n) => Math.round(n);

/**
 * Allowance (outer size minus mattress) per bed type.
 * @param {StudyBed[]} beds
 */
export function allowanceByType(beds) {
  return TYPES.map((type) => {
    const rows = beds.filter((b) => b.type === type);
    const w = rows.map((b) => b.outer.width - b.mattress.width);
    const l = rows.map((b) => b.outer.length - b.mattress.length);
    return {
      type,
      count: rows.length,
      extraWidth: cm(median(w)),
      extraLength: cm(median(l)),
      // Middle half of the beds (25th to 75th percentile).
      lowWidth: cm(percentile(w, 0.25)),
      highWidth: cm(percentile(w, 0.75)),
      lowLength: cm(percentile(l, 0.25)),
      highLength: cm(percentile(l, 0.75)),
    };
  });
}

/**
 * Median outer size per mattress size and type (only groups with at least `min` beds).
 * @param {StudyBed[]} beds
 * @param {number} [min]
 */
export function outerBySize(beds, min = 3) {
  /** @type {Map<string, StudyBed[]>} */
  const groups = new Map();
  for (const b of beds) {
    const key = `${b.mattress.width}x${b.mattress.length}|${b.type}`;
    groups.set(key, [...(groups.get(key) || []), b]);
  }
  return [...groups.entries()]
    .filter(([, rows]) => rows.length >= min)
    .map(([key, rows]) => {
      const [size, type] = key.split('|');
      const [width, length] = size.split('x').map(Number);
      return {
        width,
        length,
        type,
        count: rows.length,
        outerWidth: cm(median(rows.map((b) => b.outer.width))),
        outerLength: cm(median(rows.map((b) => b.outer.length))),
      };
    })
    .sort((a, b) => a.width - b.width || a.length - b.length || TYPES.indexOf(a.type) - TYPES.indexOf(b.type));
}

/** Count of distinct models. @param {StudyBed[]} beds */
export const modelCount = (beds) => new Set(beds.map((b) => `${b.brand}|${b.model}`)).size;

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split('/').pop() || '')) {
  const { beds } = loadStudy();
  console.log(`${beds.length} rows, ${modelCount(beds)} models`);
  console.table(allowanceByType(beds));
  console.table(outerBySize(beds));
}
