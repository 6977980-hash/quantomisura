// Runs `php -l` on every PHP file in the theme (skips vendor/node_modules). Exit 1 on any error.
import { execFileSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { join } from 'node:path';

const skip = new Set(['node_modules', 'vendor', '.git', '.lighthouseci', 'test-results']);

/** @param {string} dir @returns {string[]} */
function phpFiles(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    if (skip.has(entry.name)) return [];
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return phpFiles(path);
    return entry.name.endsWith('.php') ? [path] : [];
  });
}

let failed = 0;
// Run from tooling/: lint the whole repo (theme + test helpers).
const files = phpFiles('..');
for (const file of files) {
  try {
    execFileSync('php', ['-d', 'display_errors=1', '-l', file], { stdio: 'pipe' });
  } catch (error) {
    failed += 1;
    const out = /** @type {{ stdout?: Buffer, stderr?: Buffer }} */ (error);
    process.stderr.write(`${out.stdout ?? ''}${out.stderr ?? ''}`);
  }
}
console.log(`php -l: ${files.length - failed}/${files.length} files OK`);
process.exit(failed ? 1 : 0);
