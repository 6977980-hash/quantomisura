# quantomisura.com — rules for Claude Code

Italian "measurements" site (furniture, appliances, home) with a "Ci sta?" (will it fit?) tool on every page.
Money comes from Google AdSense. Owner: Ali (GitHub `6977980-hash`).

**Full spec: [docs/SPEC.md](docs/SPEC.md). Read it before any work.**

## How this repo deploys (important)

- This repo IS the WordPress theme. Hostinger Git auto-deploys branch `main` into
  `public_html/wp-content/themes/quantomisura`. **Anything merged to `main` goes live.**
- **All dev tooling lives in `tooling/`** (composer, npm, PHPCS, tsconfig, Playwright, Lighthouse,
  wp-env, tests). Never put `composer.json` or `package.json` in the repo root: Hostinger then
  runs `composer install` / npm on deploy and the deploy fails (no `proc_open`). CI enforces it.
- Never push or commit directly to `main`. Work on `dev` (or a feature branch), open a PR, and
  merge only when every CI check is green.
- **Ali's standing rule (2026-12-15): merge every PR yourself** (merge commit) as soon as all CI
  checks are green and there is no conflict. Never merge with red or pending checks.
- Hostinger does not run any build. Everything the site needs must be committed as plain files
  (PHP, CSS, JS, JSON, SVG). No `node_modules`, no build output that is not committed.
- The theme `.htaccess` is a whitelist: only `assets/*` files and `style.css` are public;
  `/docs`, `/tooling`, `/content`, `/data`, `/.github`, `*.md`, PHP files get 403. Keep it working.

## Working with Ali

- Ali writes Roman Urdu/English. Reply in Roman Urdu/English, short and clear.
- When explaining, use English words for Italian terms; show the Italian keyword only in quotes
  or brackets, e.g. double bed ("misure letto matrimoniale"). The site itself is 100% Italian.
- Work one phase at a time (see SPEC "Phases").
- **Ali's standing rule (2026-12-14): the next phase starts automatically.** When a phase's PR is
  merged and its `phase-<N+1>.md` handoff is pushed, the next phase starts without asking Ali for a go.
- After each phase: say what changed, the PR link, and what Ali must check or click.
- **One phase = one thread.** Start by reading `docs/handoffs/phase-<N>.md`. Before the thread
  ends, write `docs/handoffs/phase-<N+1>.md` (state now, what was decided, open items, next scope,
  what Ali still has to do) and push it to `dev`.

## Non-negotiables

- **AdSense policy:** no ads near buttons/inputs of the tool, label every ad "Pubblicità", no
  vignette/full-screen ads, no wording that invites clicks on ads, no fake content.
- **Performance budget (mobile):** Lighthouse ≥ 95, LCP < 2.0 s, CLS < 0.05, INP < 200 ms.
  JS per page < 30 KB (gzipped), no jQuery on the front end, no external fonts, no page builder.
- **Ad slots reserve space** (fixed `min-height`) so ads never shift the layout.
- **One plugin only** (LiteSpeed Cache). Everything else (SEO tags, schema, sitemap tweaks,
  ad slots) lives in this theme. Ask Ali before adding any plugin.
- **Facts:** every standard size or rule on the site must have a source recorded in
  `content/sources.json`. Never invent numbers. If unsure, mark it `TODO-VERIFY` and tell Ali.
- **E-E-A-T honesty:** no fake authors, fake reviews, fake ratings or fake "experts".
- **Italian quality:** content drafted by Claude is flagged `review: pending` in its front matter
  until a native Italian proofreader approves it. Tell Ali which pages are pending.
- **Content source of truth is Git** (`content/`). The theme syncs it into WordPress pages.
  Never tell Ali to edit those pages in wp-admin; edits there get overwritten.
- **Zero errors:** no PHP warnings/notices, no browser console errors, no broken links, valid HTML.

## Commands (run inside `tooling/`)

- First time: `cd tooling && composer install && npm ci`.
- `npm test` — unit tests (node:test, `tooling/tests/unit/`)
- `npm run check` — PHP lint, PHPCS (WordPress-Extra), JS type check (`tsc --checkJs`).
- `npm run e2e` — WordPress in Docker (wp-env on :8888, theme active, content synced from
  `tooling/tests/fixtures/content/`) + Playwright (mobile + desktop, HTML validation, `.htaccess`
  checks) + linkinator + Lighthouse CI (mobile). Stop with `npm run env:stop`.
- `npm run e2e:content` — after `e2e`: switches wp-env to the real `content/pages` and runs
  `tests/e2e/content.spec.js` + linkinator + Lighthouse on real pages (CI runs it too).
- `npm run charts` — regenerate the size-chart WebP images (`assets/img/charts/`) from `data/items`.
- CI (`.github/workflows/ci.yml`) runs `static` then `e2e` on every PR to `main`/`dev`.

## Content sync (how pages get into WordPress)

- `content/pages/*.md` with front matter (`title`, `slug`, `description`, `template`, `status`,
  `review`, plus `parent`, `next`, `related`, `checked`, `item`, `front_page`, `seo_title`, `image`, `dataset`; see the header of
  `inc/content-sync.php`). Place the tool and ad 2 with `<!-- qm:tool -->` / `<!-- qm:ad -->`. Parsed by `inc/content-sync.php` (Markdown via bundled Parsedown).
- Runs once per theme **Version** in `style.css`: **bump the version whenever content changes**,
  otherwise the live site keeps the old text. Also runs on theme activation and with
  `wp qm content-sync --force`.
- Removing a Markdown file moves its page to draft (never deletes).
