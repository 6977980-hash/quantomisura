// Request each audited URL a few times before Lighthouse so PHP opcache and WordPress object
// loading are warm. A cold first request on a CI runner has a slow server response that a real
// visitor (behind LiteSpeed Cache) never sees, and it made single Lighthouse runs flaky.
import { readFileSync } from 'node:fs';

const file = process.argv[2] ?? 'lighthouserc.json';
const config = JSON.parse(readFileSync(new URL(`../../${file}`, import.meta.url), 'utf8'));
/** @type {string[]} */
const urls = config.ci.collect.url;

for (const url of urls) {
  for (let i = 0; i < 3; i += 1) {
    const response = await fetch(url);
    await response.arrayBuffer();
    if (!response.ok) {
      console.error(`warm-up: ${url} returned ${response.status}`);
      process.exit(1);
    }
  }
}
console.log(`warm-up: ${urls.length} URLs ready`);
