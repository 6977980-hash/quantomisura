// @ts-check
/**
 * "Scarica immagine" of the room planner: the SVG plan as a PNG, made in the browser (nothing is sent).
 * Imported only on click (import map: "qm-plan-png"), so it does not weigh on the page load.
 */

/** Style properties an SVG outside the page needs written on every node. */
const PROPS = ['fill', 'stroke', 'stroke-width', 'stroke-dasharray', 'opacity', 'font-size', 'font-weight', 'font-family', 'paint-order'];
/** Image width and caption height in pixels. */
const WIDTH = 1600;
const CAPTION = 90;

/**
 * @param {SVGSVGElement} source The plan on the page.
 * @param {string} caption
 * @returns {Promise<void>} Rejects when the browser cannot draw the image.
 */
export async function savePng(source, caption) {
  const { x, y, width, height } = source.viewBox.baseVal;
  const px = Math.round((WIDTH * height) / width);
  const copy = /** @type {SVGSVGElement} */ (source.cloneNode(true));
  const from = source.querySelectorAll('*');
  copy.querySelectorAll('*').forEach((node, i) => {
    const css = getComputedStyle(from[i]);
    node.setAttribute('style', PROPS.map((p) => `${p}:${css.getPropertyValue(p)}`).join(';'));
  });
  copy.setAttribute('viewBox', `${x} ${y} ${width} ${height}`);
  copy.setAttribute('width', String(WIDTH));
  copy.setAttribute('height', String(px));

  const img = new Image();
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(copy))}`;
  await img.decode();
  const canvas = document.createElement('canvas');
  canvas.width = WIDTH;
  canvas.height = px + CAPTION;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('canvas');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(img, 0, 0, WIDTH, px);
  ctx.fillStyle = '#1a2330';
  ctx.font = '600 40px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(caption, WIDTH / 2, px + CAPTION / 2);

  /** @type {Blob} */
  const blob = await new Promise((ok, no) => {
    canvas.toBlob((b) => (b ? ok(b) : no(new Error('png'))), 'image/png');
  });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = 'pianta-stanza.png';
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 60000);
}
