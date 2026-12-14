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

// Remove WordPress demo content (Hello world, Sample Page, ...) so only synced pages exist.
/** @param {string} out */
const ids = (out) => out.split(/\s+/).filter((id) => /^\d+$/.test(id));
const all = ids(wp('post', 'list', '--post_type=post,page', '--post_status=any', '--format=ids'));
const managed = new Set(ids(wp('post', 'list', '--post_type=page', '--post_status=any', '--meta_key=_qm_managed', '--format=ids')));
const demo = all.filter((id) => !managed.has(id));
if (demo.length) wp('post', 'delete', ...demo, '--force');
