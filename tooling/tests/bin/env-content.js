// Switch the wp-env site from the test fixtures to the real content (content/pages) and sync it.
// Fixture pages become drafts (the sync never deletes). Run after the fixture e2e steps.
import { execFileSync } from 'node:child_process';

/** @param {string[]} args */
function wp(...args) {
  process.stdout.write(execFileSync('npx', ['wp-env', 'run', 'cli', 'wp', ...args], { encoding: 'utf8' }));
}

wp('option', 'update', 'qm_test_content', 'real');
wp('qm', 'content-sync', '--force');
