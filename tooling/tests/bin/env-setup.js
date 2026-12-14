// Prepares the wp-env site for e2e: activate the theme, pretty permalinks, static front page,
// then run the content sync from the fixture folder.
import { execFileSync } from 'node:child_process';

/** @param {string[]} args */
function wp(...args) {
  const out = execFileSync('npx', ['wp-env', 'run', 'cli', 'wp', ...args], { encoding: 'utf8' });
  process.stdout.write(out);
  return out.trim();
}

wp('theme', 'activate', 'quantomisura');
wp('rewrite', 'structure', '/%postname%/', '--hard');
wp('option', 'update', 'blogdescription', 'Misure standard per la casa e lo strumento Ci sta?');
wp('qm', 'content-sync', '--force');
// Fixed IndexNow key so tests/e2e/server.spec.js can fetch the key file.
wp('option', 'update', 'qm_indexnow_key', '0123456789abcdef0123456789abcdef');

// Remove WordPress demo content (Hello world, Sample Page, ...) so only synced pages exist.
/** @param {string} out */
const ids = (out) => out.split(/\s+/).filter((id) => /^\d+$/.test(id));
const all = ids(wp('post', 'list', '--post_type=post,page', '--post_status=any', '--format=ids'));
const managed = new Set(ids(wp('post', 'list', '--post_type=page', '--post_status=any', '--meta_key=_qm_managed', '--format=ids')));
const demo = all.filter((id) => !managed.has(id));
if (demo.length) wp('post', 'delete', ...demo, '--force');

// IndexNow payload (dry run, nothing is sent): host, key, key file URL, home + every page.
const dry = wp('qm', 'indexnow', '--all', '--dry-run');
const payload = JSON.parse(dry.slice(dry.indexOf('{'), dry.lastIndexOf('}') + 1));
const pages = ids(wp('post', 'list', '--post_type=page', '--post_status=publish', '--format=ids'));
if (
  payload.key !== '0123456789abcdef0123456789abcdef' ||
  payload.host !== 'localhost' ||
  payload.keyLocation !== 'http://localhost:8888/0123456789abcdef0123456789abcdef.txt' ||
  payload.urlList[0] !== 'http://localhost:8888/' ||
  // The home page is itself a page (front_page), so the list is exactly the published pages.
  payload.urlList.length !== pages.length ||
  new Set(payload.urlList).size !== pages.length
) {
  throw new Error('IndexNow dry run gave an unexpected payload');
}
