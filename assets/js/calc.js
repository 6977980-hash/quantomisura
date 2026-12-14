// @ts-check
/**
 * Pure measurement helpers for the "Ci sta?" tool. No DOM access here (unit-tested in Node).
 * Phase 0 ships the number helpers; the fit rules arrive in Phase 2.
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
  const cleaned = input.trim().toLowerCase().replace(/\s*cm$/, '').replace(/\s+/g, '');
  if (!/^\d+([.,]\d+)?$/.test(cleaned)) {
    return null;
  }
  const value = Number(cleaned.replace(',', '.'));
  return Number.isFinite(value) && value <= max ? value : null;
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
