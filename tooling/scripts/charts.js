// Size-chart images (WebP, 1200 px wide) for the misura pages: assets/img/charts/<name>.webp,
// plus <name>-600.webp and <name>-900.webp for srcset (inc/template.php qm_insert_chart()).
// Each chart is an SVG drawn to scale from data/items/*.json (sourced sizes), rendered in
// Chromium and encoded to WebP by the browser (no image tools needed).
// Run after changing sizes: cd tooling && node scripts/charts.js [name ...]   (commit the WebP files)
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { chromium } from '@playwright/test';
import { loadStudy as loadBeds, outerBySize } from './bed-study.js';
import { frameAllowance } from '../../assets/js/calc.js';
import { loadStudy as loadEprel, studyModels, categoryStats, fridgeStats, dishwasherStats } from './eprel-study.js';

const root = new URL('../../', import.meta.url);
const OUT = new URL('assets/img/charts/', root);
const W = 1200;
const H = 675;
/** Responsive widths written next to the 1200 px file (<name>-600.webp, <name>-900.webp). */
const VARIANTS = [600, 900];
const C = { brand: '#0b4f8a', accent: '#f2b134', ink: '#1b2430', muted: '#5b6675', line: '#c9d2dd', soft: '#eef3f8', hi: '#fff4d6' };

/** @param {string} name */
const item = (name) => JSON.parse(readFileSync(new URL(`data/items/${name}.json`, root), 'utf8'));
/** @param {number} n */
const it = (n) => String(n).replace('.', ',');
/** @param {string} s */
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');

/**
 * Standing person outline (for scale), feet at (x, base), height h px.
 * @param {number} x @param {number} base @param {number} h @param {string} label
 */
function person(x, base, h, label) {
  const u = h / 175;
  const head = 11 * u;
  const top = base - h;
  return `<g fill="none" stroke="${C.muted}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
<circle cx="${x}" cy="${top + head}" r="${head}"/>
<path d="M${x} ${top + 2 * head} V${base - 85 * u} M${x - 22 * u} ${top + 2 * head + 30 * u} L${x} ${top + 2 * head + 10 * u} L${x + 22 * u} ${top + 2 * head + 30 * u} M${x - 24 * u} ${top + 2 * head + 75 * u} L${x - 22 * u} ${top + 2 * head + 30 * u} M${x + 24 * u} ${top + 2 * head + 75 * u} L${x + 22 * u} ${top + 2 * head + 30 * u} M${x - 14 * u} ${base} L${x} ${base - 85 * u} L${x + 14 * u} ${base}"/>
</g><text x="${x}" y="${base + 30}" text-anchor="middle" font-size="18" fill="${C.muted}">${esc(label)}</text>`;
}

/**
 * Frame: background, title, subtitle, footer. Body is a string (full height) or
 * { body, h } from a chart that sizes its own height (no empty band).
 * @param {string} title @param {string} sub @param {string|{body:string,h:number}} content
 */
function frame(title, sub, content) {
  const body = typeof content === 'string' ? content : content.body;
  const fh = typeof content === 'string' ? H : content.h;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${fh}" viewBox="0 0 ${W} ${fh}" font-family="DejaVu Sans, Arial, sans-serif">
<rect width="${W}" height="${fh}" fill="#fff"/>
<rect width="${W}" height="10" fill="${C.brand}"/>
<text x="48" y="66" font-size="36" font-weight="700" fill="${C.ink}">${esc(title)}</text>
<text x="48" y="102" font-size="21" fill="${C.muted}">${esc(sub)}</text>
${body}
<text x="48" y="${fh - 22}" font-size="17" fill="${C.muted}">Disegno in scala · misure in cm</text>
<text x="${W - 48}" y="${fh - 22}" font-size="18" font-weight="700" fill="${C.brand}" text-anchor="end">quantomisura.com</text>
</svg>`;
}

/**
 * Rectangles (w × h cm) side by side on one baseline, to scale. Front views get a standing
 * person for scale; plan (top) views get a 1 m scale bar instead (a standing person makes no
 * sense seen from above). The image is only as tall as the drawing needs.
 * @param {{w:number,h:number,name:string,hi?:boolean}[]} rects
 * @param {{person?: boolean}} [opt]
 * @returns {{body:string,h:number}}
 */
function rectsRow(rects, opt = {}) {
  const left = 48;
  const right = W - 48 - (opt.person ? 90 : 0);
  const gap = 28;
  const top = 175;
  const maxH = Math.max(...rects.map((r) => r.h), opt.person ? 175 : 0);
  const sumW = rects.reduce((s, r) => s + r.w, 0);
  const scale = Math.min((right - left - gap * (rects.length - 1)) / sumW, (H - 105 - top) / maxH);
  const base = top + Math.ceil(maxH * scale);
  const h = base + (opt.person ? 105 : 120);
  let x = left;
  let out = '';
  for (const r of rects) {
    const w = r.w * scale;
    const h = r.h * scale;
    const y = base - h;
    out += `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="6" fill="${r.hi ? C.hi : C.soft}" stroke="${r.hi ? C.accent : C.line}" stroke-width="${r.hi ? 5 : 3}"/>`;
    if (r.name) out += `<text x="${x + w / 2}" y="${y - 14}" text-anchor="middle" font-size="${r.hi ? 21 : 18}" font-weight="${r.hi ? 700 : 400}" fill="${r.hi ? C.ink : C.muted}">${esc(r.name)}</text>`;
    out += `<text x="${x + w / 2}" y="${base - h / 2 + 7}" text-anchor="middle" font-size="${w < 100 ? 16 : 19}" font-weight="700" fill="${r.hi ? C.ink : C.brand}">${it(r.w)} × ${it(r.h)}</text>`;
    x += w + gap;
  }
  if (opt.person) {
    out += person(Math.min(x + 40, W - 48 - 40), base, 175 * scale, '175 cm');
  } else {
    const len = 100 * scale;
    const y = base + 44;
    out += `<g stroke="${C.ink}" stroke-width="3"><line x1="${W - 48 - len}" x2="${W - 48}" y1="${y}" y2="${y}"/><line x1="${W - 48 - len}" x2="${W - 48 - len}" y1="${y - 9}" y2="${y + 9}"/><line x1="${W - 48}" x2="${W - 48}" y1="${y - 9}" y2="${y + 9}"/></g>`;
    out += `<text x="${W - 48 - len - 12}" y="${y + 7}" text-anchor="end" font-size="18" fill="${C.ink}">1 m</text>`;
  }
  return { body: out, h };
}

/**
 * Side view of furniture heights (table-like shapes) with a person.
 * @param {{h:number,h2?:number,name:string,w?:number,kind?:'seat'|'table'}[]} items
 */
function heights(items) {
  const left = 60;
  const base = H - 105;
  const top = 160;
  const scale = (base - top) / 180;
  const slot = (W - 48 - 120 - left) / items.length;
  let out = `<line x1="40" x2="${W - 40}" y1="${base}" y2="${base}" stroke="${C.ink}" stroke-width="3"/>`;
  items.forEach((t, i) => {
    const cx = left + slot * i + slot / 2;
    const w = (t.w ?? 65) * scale;
    const h = t.h * scale;
    const y = base - h;
    const color = t.kind === 'seat' ? C.muted : C.brand;
    out += `<rect x="${cx - w / 2}" y="${y}" width="${w}" height="8" rx="2" fill="${color}"/>`;
    out += `<rect x="${cx - w / 2 + 6}" y="${y}" width="6" height="${h}" fill="${color}"/><rect x="${cx + w / 2 - 12}" y="${y}" width="6" height="${h}" fill="${color}"/>`;
    if (t.h2) {
      const y2 = base - t.h2 * scale;
      out += `<rect x="${cx - w / 2}" y="${y2}" width="${w}" height="${y - y2}" fill="${C.accent}" opacity="0.35"/>`;
    }
    const label = t.h2 ? `${it(t.h)}–${it(t.h2)} cm` : `${it(t.h)} cm`;
    const ly = base - (t.h2 ?? t.h) * scale - 16;
    out += `<text x="${cx}" y="${ly}" text-anchor="middle" font-size="22" font-weight="700" fill="${C.ink}">${label}</text>`;
    out += `<text x="${cx}" y="${base + 30}" text-anchor="middle" font-size="18" fill="${C.muted}">${esc(t.name)}</text>`;
  });
  out += person(W - 48 - 50, base, 175 * scale, '175 cm');
  return out;
}

/**
 * Plan view of a bed in front of a wardrobe along the room depth, to scale, with the passage.
 * Sizes: bed 160 × 190 + default frame type (bed.json, bed-frame study), wardrobe depth and passage (wardrobe.json).
 */
function bedWardrobe() {
  const b = item('bed');
  const wd = item('wardrobe');
  const m = b.sizes.find((/** @type {{id:string}} */ x) => x.id === 'matrimoniale');
  // Same example as the page (audit K-01): the study's median outer size for this mattress and the default type.
  const row = outerBySize(loadBeds().beds).find((r) => r.width === m.width && r.length === m.length && r.type === b.frame.default);
  if (!row) throw new Error(`bed study: no ${m.width} × ${m.length} ${b.frame.default} row`);
  const bedW = row.outerWidth;
  const bedL = row.outerLength;
  const pass = wd.passage.ok;
  const depth = wd.depth.cm;
  const room = bedL + pass + depth;
  const top = 175;
  const wall = bedW + 70; // drawn part of the room width (cm)
  const scale = Math.min((W - 140) / room, (H - 100 - (top + 40)) / wall);
  const left = (W - room * scale) / 2;
  const roomH = wall * scale;
  const y0 = top + 40;
  const bedY = y0 + (roomH - bedW * scale) / 2;
  const x1 = left + bedL * scale;
  const x2 = x1 + pass * scale;
  const x3 = x2 + depth * scale;
  const dim = (/** @type {number} */ a, /** @type {number} */ c, /** @type {string} */ t, /** @type {string} */ col) =>
    `<line x1="${a + 4}" x2="${c - 4}" y1="${top + 8}" y2="${top + 8}" stroke="${col}" stroke-width="3"/><line x1="${a}" x2="${a}" y1="${top - 6}" y2="${top + 22}" stroke="${col}" stroke-width="3"/><line x1="${c}" x2="${c}" y1="${top - 6}" y2="${top + 22}" stroke="${col}" stroke-width="3"/><text x="${(a + c) / 2}" y="${top - 8}" text-anchor="middle" font-size="21" font-weight="700" fill="${col}">${esc(t)}</text>`;
  return `<rect x="${left}" y="${y0}" width="${x3 - left}" height="${roomH}" fill="none" stroke="${C.ink}" stroke-width="4"/>
<rect x="${left}" y="${bedY}" width="${bedL * scale}" height="${bedW * scale}" rx="8" fill="${C.soft}" stroke="${C.line}" stroke-width="3"/>
<rect x="${left}" y="${bedY}" width="${14}" height="${bedW * scale}" fill="${C.line}"/>
<text x="${left + (bedL * scale) / 2}" y="${bedY + (bedW * scale) / 2 + 8}" text-anchor="middle" font-size="22" font-weight="700" fill="${C.brand}">letto ${it(bedW)} × ${it(bedL)}</text>
<rect x="${x1}" y="${y0 + 2}" width="${x2 - x1}" height="${roomH - 4}" fill="${C.hi}"/>
<text x="${(x1 + x2) / 2}" y="${y0 + roomH / 2 + 8}" text-anchor="middle" font-size="20" font-weight="700" fill="${C.ink}" transform="rotate(-90 ${(x1 + x2) / 2} ${y0 + roomH / 2})">passaggio</text>
<rect x="${x2}" y="${y0}" width="${x3 - x2}" height="${roomH}" fill="${C.soft}" stroke="${C.brand}" stroke-width="3"/>
<text x="${(x2 + x3) / 2}" y="${y0 + roomH / 2 + 8}" text-anchor="middle" font-size="20" font-weight="700" fill="${C.brand}" transform="rotate(-90 ${(x2 + x3) / 2} ${y0 + roomH / 2})">armadio</text>
${dim(left, x1, `${it(bedL)} cm`, C.muted)}${dim(x1, x2, `${it(pass)} cm`, C.ink)}${dim(x2, x3, `${it(depth)} cm`, C.brand)}`;
}

/**
 * Plan view of the planner's example bedroom (350 × 400 cm): double bed with the default frame, two
 * nightstands, wardrobe in front of the bed, door; passages coloured with the tool thresholds.
 * Sizes: bed.json (+ default frame type), nightstand.json, wardrobe.json (depth, 4 leaves), door.json.
 */
function bedroomPlan() {
  const b = item('bed');
  const wd = item('wardrobe');
  const ns = item('nightstand');
  const door = item('door').accessibleWidth.cm;
  const m = b.sizes.find((/** @type {{id:string}} */ x) => x.id === 'matrimoniale');
  const f = frameAllowance(b.frame, b.frame.default, m); // same estimate as the planner's example
  const room = { w: 350, d: 400 };
  const bed = { w: m.width + f.extraWidth, d: m.length + f.extraLength };
  const ward = { w: 4 * wd.doorWidth.cm, d: wd.depth.cm };
  const top = 140;
  const s = (H - top - 60) / room.d;
  const x0 = (W - room.w * s) / 2 - 190;
  const X = (/** @type {number} */ cm) => x0 + cm * s;
  const Y = (/** @type {number} */ cm) => top + cm * s;
  const bx = Math.round((room.w - bed.w) / 2);
  const wx = Math.round((room.w - ward.w) / 2);
  const side = bx;
  const pass = room.d - bed.d - ward.d;
  const dpos = Math.round(bed.d + (pass - door) / 2);
  const rect = (/** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ w, /** @type {number} */ h, /** @type {string} */ fill, /** @type {string} */ stroke) =>
    `<rect x="${X(x)}" y="${Y(y)}" width="${w * s}" height="${h * s}" fill="${fill}" stroke="${stroke}" stroke-width="3"/>`;
  const label = (/** @type {number} */ x, /** @type {number} */ y, /** @type {string} */ t, /** @type {string} */ col) =>
    `<text x="${X(x)}" y="${Y(y) + 7}" text-anchor="middle" font-size="20" font-weight="700" fill="${col}">${esc(t)}</text>`;
  const green = '#bfe5cb';
  const ok = '#17663a';
  const lx = X(room.w) + 60;
  const legend = [
    `Stanza ${room.w} × ${room.d} cm = ${it((room.w * room.d) / 10000)} m²`,
    `Letto ${it(bed.w)} × ${it(bed.d)} (con contenitore)`,
    `Comodini ${ns.width.cm} × ${ns.depth.cm}`,
    `Armadio ${ward.w} × ${ward.d}`,
    `Porta ${door} cm`,
  ].map((t, i) => `<text x="${lx}" y="${top + 40 + i * 36}" font-size="21" fill="${C.ink}">${esc(t)}</text>`).join('');
  return `${rect(0, 0, room.w, room.d, '#fff', 'none')}
${rect(0, 0, side, bed.d, green, 'none')}${rect(bx + bed.w, 0, room.w - bx - bed.w, bed.d, green, 'none')}${rect(bx, bed.d, bed.w, pass, green, 'none')}
${rect(bx, 0, bed.w, bed.d, C.soft, C.brand)}<rect x="${X(bx)}" y="${Y(0)}" width="${bed.w * s}" height="${24 * s}" fill="#fff" stroke="${C.brand}" stroke-width="2"/>
${rect(bx - ns.width.cm, 0, ns.width.cm, ns.depth.cm, '#efe9dd', '#6b5a3a')}${rect(bx + bed.w, 0, ns.width.cm, ns.depth.cm, '#efe9dd', '#6b5a3a')}
${rect(wx, room.d - ward.d, ward.w, ward.d, '#e9e3d6', '#6b5a3a')}
<path d="M${X(0)} ${Y(dpos + door)} L${X(door)} ${Y(dpos + door)} A${door * s} ${door * s} 0 0 0 ${X(0)} ${Y(dpos)} Z" fill="rgba(11,79,138,.08)" stroke="${C.brand}" stroke-width="2" stroke-dasharray="6 5"/>
<rect x="${X(0) - 4}" y="${Y(dpos)}" width="8" height="${door * s}" fill="#fff"/>
<line x1="${X(0)}" y1="${Y(dpos + door)}" x2="${X(door)}" y2="${Y(dpos + door)}" stroke="${C.ink}" stroke-width="5"/>
<rect x="${X(0)}" y="${Y(0)}" width="${room.w * s}" height="${room.d * s}" fill="none" stroke="${C.ink}" stroke-width="6"/>
<rect x="${X(0) - 4}" y="${Y(dpos)}" width="8" height="${door * s}" fill="#fff"/>
${label(bx + bed.w / 2, bed.d / 2, 'letto', C.brand)}${label(room.w / 2, room.d - ward.d / 2, 'armadio', '#6b5a3a')}
${label(side / 2, bed.d / 2 + 30, `${side}`, ok)}${label(room.w - side / 2, bed.d / 2 + 30, `${side}`, ok)}${label(room.w / 2, bed.d + pass / 2, `${it(pass)}`, ok)}
${legend}
<text x="${lx}" y="${top + 40 + 5 * 36 + 20}" font-size="21" font-weight="700" fill="${ok}">Verde = passaggio comodo</text>`;
}

/**
 * Plan view: a flat sheet laid over a mattress (both to scale), several pairs side by side.
 * @param {{sheet:[number,number],mat:[number,number],name:string}[]} pairs
 */
function sheetsOver(pairs) {
  const left = 48;
  const right = W - 48;
  const gap = 90;
  const top = 185;
  const base = H - 80;
  const maxH = Math.max(...pairs.map((p) => p.sheet[1]));
  const sumW = pairs.reduce((s, p) => s + p.sheet[0], 0);
  const scale = Math.min((right - left - gap * (pairs.length - 1)) / sumW, (base - top) / maxH);
  let x = left + (right - left - (sumW * scale + gap * (pairs.length - 1))) / 2;
  let out = '';
  for (const p of pairs) {
    const sw = p.sheet[0] * scale;
    const sh = p.sheet[1] * scale;
    const mw = p.mat[0] * scale;
    const mh = p.mat[1] * scale;
    const y = base - sh;
    const mx = x + (sw - mw) / 2;
    const my = y + (sh - mh) / 2;
    out += `<rect x="${x}" y="${y}" width="${sw}" height="${sh}" rx="4" fill="${C.hi}" stroke="${C.accent}" stroke-width="4" stroke-dasharray="10 6"/>`;
    out += `<rect x="${mx}" y="${my}" width="${mw}" height="${mh}" rx="6" fill="${C.soft}" stroke="${C.brand}" stroke-width="3"/>`;
    out += `<text x="${x + sw / 2}" y="${y - 40}" text-anchor="middle" font-size="21" font-weight="700" fill="${C.ink}">${esc(p.name)}</text>`;
    out += `<text x="${x + sw / 2}" y="${y - 12}" text-anchor="middle" font-size="18" fill="${C.muted}">lenzuolo sopra ${it(p.sheet[0])} × ${it(p.sheet[1])}</text>`;
    out += `<text x="${x + sw / 2}" y="${my + mh / 2 - 4}" text-anchor="middle" font-size="18" font-weight="700" fill="${C.brand}">materasso</text>`;
    out += `<text x="${x + sw / 2}" y="${my + mh / 2 + 20}" text-anchor="middle" font-size="18" font-weight="700" fill="${C.brand}">${it(p.mat[0])} × ${it(p.mat[1])}</text>`;
    x += sw + gap;
  }
  return out;
}

const bed = item('bed');
const bedSizes = bed.sizes.filter((/** @type {{id:string}} */ s) => !['matrimoniale-200', 'matrimoniale-largo', 'singolo-largo', 'singolo-200', 'singolo-largo-200', 'una-piazza-e-mezza-200', 'francese-200'].includes(s.id));
/** @param {string} id */
const bedChart = (id) => {
  const s = bed.sizes.find((/** @type {{id:string}} */ x) => x.id === id);
  return frame(
    `Letto ${s.label.toLowerCase()}: ${it(s.width)} × ${it(s.length)} cm`,
    'Misure standard del materasso in Italia, viste dall\'alto, a confronto',
    rectsRow(bedSizes.map((/** @type {any} */ b) => ({ w: b.width, h: b.length, name: b.label, hi: b.id === id }))),
  );
};

const mattress = item('mattress');
const mattressIds = ['80x190', '90x190', '120x190', '140x190', '160x190', '180x200'];
/** @type {Record<string,string>} */
const SHORT = { '80x190': 'Singolo', '90x190': 'Largo', '120x190': 'Piazza e ½', '140x190': 'Francese', '160x190': 'Matrimoniale', '180x200': 'King size' };
const shower = item('shower');
const showerIds = ['70x70', '80x80', '90x90', '100x100', '70x90', '80x100', '70x120', '90x120'];
const door = item('door');
// Washing machine study (data/studies/lavatrici.json): median width × depth per type, from EPREL.
const washers = studyModels(loadEprel('lavatrici'));
const washerStats = categoryStats(washers);
/** @type {Record<string,string>} */
const WASHER_NAME = { standard: 'standard', slim: 'slim', maxi: 'grande capacità', alto: 'carica dall\'alto', incasso: 'da incasso' };
// Fridge study (data/studies/frigoriferi.json): median width × height per type, front view.
const fridges = /** @type {any[]} */ (studyModels(loadEprel('frigoriferi')));
/** @type {Record<string,string>} */
const FRIDGE_NAME = { standard: 'standard', largo: 'largo', americano: 'americano', stretto: 'stretto', sottotavolo: 'sottotavolo', incasso: 'da incasso' };
// Dishwasher study (data/studies/lavastoviglie.json): median width × height per type, front view.
const dishwashers = /** @type {any[]} */ (studyModels(loadEprel('lavastoviglie')));
/** @type {Record<string,string>} */
const DISH_NAME = { 'incasso-60': 'incasso 60', 'incasso-45': 'incasso 45', 'libera-60': 'libera 60', 'libera-45': 'libera 45', compatta: 'compatta' };
const studyCount = JSON.parse(readFileSync(new URL('data/studies/bed-frames.json', root), 'utf8')).beds.length;

/** @type {Record<string,string>} */
const charts = {
  'letto-matrimoniale': bedChart('matrimoniale'),
  'letto-una-piazza-e-mezza': bedChart('una-piazza-e-mezza'),
  'letto-singolo': bedChart('singolo'),
  'letto-alla-francese': bedChart('francese'),
  'letto-king-size': bedChart('king-size'),
  materassi: frame(
    'Misure dei materassi più comuni',
    'Dal singolo al king size, viste dall\'alto, in scala',
    rectsRow(mattressIds.map((id) => {
      const s = mattress.sizes.find((/** @type {{id:string}} */ x) => x.id === id);
      return { w: s.width, h: s.length, name: SHORT[id] };
    })),
  ),
  'piatto-doccia': frame(
    'Misure piatto doccia standard',
    'Quadrati e rettangolari più diffusi, visti dall\'alto; comodo da 80 cm di larghezza',
    rectsRow(showerIds.map((id) => {
      const s = shower.sizes.find((/** @type {{id:string}} */ x) => x.id === id);
      return { w: s.width, h: s.depth, name: id === '80x100' ? 'comodo' : '', hi: id === '80x100' };
    })),
  ),
  'porta-standard': frame(
    'Misure porta interna standard',
    'Larghezza dell\'anta 60, 70, 80 o 90 cm, altezza 210 cm (vista frontale)',
    rectsRow(door.sizes.filter((/** @type {any} */ d) => d.height === 210).map((/** @type {any} */ d) => ({ w: d.width, h: d.height, name: `porta ${d.width}`, hi: d.width === 80 })), { person: true }),
  ),
  // Bed-frame study: median outer size of each bed type for one mattress. 160 × 200 because it is the
  // double-bed size with enough beds of all three types (there is no simple 160 × 190 frame in the study).
  'ingombro-letto': frame(
    'Quanto è grande un letto matrimoniale 160 × 200',
    `Il materasso e l'ingombro mediano per tipo di letto (studio su ${studyCount} letti), visti dall'alto`,
    rectsRow([
      { w: 160, h: 200, name: 'materasso' },
      ...bed.frame.types.map((/** @type {{id:string}} */ t) => ({ id: t.id, extra: frameAllowance(bed.frame, t.id, { width: 160, length: 200 }) })).map((/** @type {{id:string,extra:{extraWidth:number,extraLength:number}}} */ t) => ({
        w: 160 + t.extra.extraWidth,
        h: 200 + t.extra.extraLength,
        name: { semplice: 'struttura semplice', contenitore: 'con contenitore', imbottito: 'imbottito' }[t.id] || t.id,
        hi: t.id === bed.frame.default,
      })),
    ]),
  ),
  'progettare-camera-da-letto': frame(
    'Progettare la camera da letto: la pianta in scala',
    'Esempio visto dall\'alto: letto matrimoniale, comodini, armadio di fronte al letto e porta',
    bedroomPlan(),
  ),
  'distanza-letto-armadio': frame(
    'Distanza tra letto e armadio: circa 70 cm',
    'Matrimoniale 160 × 190 con contenitore, passaggio comodo e armadio profondo 60 cm, visti dall\'alto',
    bedWardrobe(),
  ),
  lavatrice: frame(
    'Misure lavatrice: larghezza × profondità',
    `Misure mediane per tipo, viste dall'alto (${String(washers.length).replace(/\B(?=(\d{3})+(?!\d))/g, '.')} lavatrici in vendita, dati EPREL)`,
    rectsRow(washerStats.map((s) => ({ w: s.w.median, h: s.d.median, name: WASHER_NAME[s.id], hi: s.id === 'standard' }))),
  ),
  frigorifero: frame(
    'Misure frigorifero: larghezza × altezza',
    `Misure mediane per tipo, viste di fronte (${String(fridges.length).replace(/\B(?=(\d{3})+(?!\d))/g, '.')} frigoriferi in vendita, dati EPREL)`,
    rectsRow(fridgeStats(fridges).map((s) => ({ w: s.w.median, h: s.h.median, name: FRIDGE_NAME[s.id], hi: s.id === 'standard' })), { person: true }),
  ),
  lavastoviglie: frame(
    'Misure lavastoviglie: larghezza × altezza',
    `Misure mediane per tipo, viste di fronte (${String(dishwashers.length).replace(/\B(?=(\d{3})+(?!\d))/g, '.')} lavastoviglie in vendita, dati EPREL)`,
    rectsRow(dishwasherStats(dishwashers).map((s) => ({ w: s.w.median, h: s.h.median, name: DISH_NAME[s.id], hi: s.id === 'incasso-60' })), { person: true }),
  ),
  // Sheets: sources carillo-lenzuola (lenzuolo sopra 250 × 290 matrimoniale, 160 × 290 singolo),
  // ikea-valevag (materassi 160 × 200 e 90 × 200).
  lenzuola: frame(
    'Misure lenzuola: il lenzuolo sopra e il materasso',
    'Matrimoniale e singolo visti dall\'alto, in scala: il lenzuolo sopra va rimboccato',
    sheetsOver([
      { sheet: [250, 290], mat: [160, 200], name: 'Matrimoniale' },
      { sheet: [160, 290], mat: [90, 200], name: 'Singolo' },
    ]),
  ),
  // Heights: sources arredamento-tavolo (tavolo 75–80, seduta 45), dlgs81-scrivania (70–80),
  // planner5d-piano-cucina (piano cucina 85–95, bar americano 110).
  'altezza-tavolo': frame(
    'Altezza tavolo: le misure standard',
    'Seduta, tavolo da pranzo, scrivania, piano cucina e bancone, di lato, in scala',
    heights([
      { h: 45, name: 'seduta sedia', w: 45, kind: 'seat' },
      { h: 75, h2: 80, name: 'tavolo da pranzo' },
      { h: 70, h2: 80, name: 'scrivania' },
      { h: 85, h2: 95, name: 'piano cucina' },
      { h: 110, name: 'bancone bar', w: 70 },
    ]),
  ),
};

mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch(process.env.QM_CHROMIUM ? { executablePath: process.env.QM_CHROMIUM } : {});
const page = await browser.newPage();
// Optional names on the command line render only those charts (keeps the other files untouched).
const only = process.argv.slice(2);
for (const [name, svg] of Object.entries(charts)) {
  if (only.length && !only.includes(name)) continue;
  const h = Number((/height="(\d+(?:\.\d+)?)"/.exec(svg) ?? [])[1]);
  for (const w of [W, ...VARIANTS]) {
    const dataUrl = await page.evaluate(async ({ svg, w, h }) => {
      const img = new Image();
      img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
      await img.decode();
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = /** @type {CanvasRenderingContext2D} */ (canvas.getContext('2d'));
      ctx.drawImage(img, 0, 0, w, h);
      return canvas.toDataURL('image/webp', 0.86);
    }, { svg, w, h: Math.round((h * w) / W) });
    const buf = Buffer.from(dataUrl.split(',')[1], 'base64');
    const file = w === W ? `${name}.webp` : `${name}-${w}.webp`;
    writeFileSync(new URL(file, OUT), buf);
    console.log(`${file} ${Math.round(buf.length / 1024)} KB`);
  }
}
await browser.close();
