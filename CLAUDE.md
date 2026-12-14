# quantomisura.com — rules for Claude Code

Italian "measurements" site (furniture, appliances, home) with a "Ci sta?" (will it fit?) tool on every page.
Money comes from Google AdSense. Owner: Ali (GitHub `6977980-hash`).

**Full spec: [docs/SPEC.md](docs/SPEC.md). Read it before any work.**

## How this repo deploys (important)

- This repo IS the WordPress theme. After CI passes on `main`, the `deploy` job copies only the
  runtime files (`tests/bin/build-deploy.sh`) to branch **`deploy`**, and Hostinger Git
  auto-deploys `deploy` into `public_html/wp-content/themes/quantomisura`.
  **Anything merged to `main` goes live** a few minutes later. Never push to `deploy` by hand.
- Why: Hostinger runs `composer install` when it sees `composer.json` and fails (no `proc_open`).
  So `composer.json`, `package.json`, docs and tests must never be on the deployed branch. If you
  add a new runtime file or folder, add it to the whitelist in `tests/bin/build-deploy.sh`.
- Never push or commit directly to `main`. Work on `dev` (or a feature branch), open a PR, and
  merge only when every CI check is green.
- **Ali's standing rule (2026-12-15): merge every PR yourself** (merge commit) as soon as all CI
  checks are green and there is no conflict. Never merge with red or pending checks.
- Hostinger does not run any build. Everything the site needs must be committed as plain files
  (PHP, CSS, JS, JSON, SVG). No `node_modules`, no build output that is not committed.
- Files that must never be served publicly (`*.md`, `/docs`, `/tests`, `/content`, `/.github`,
  `package*.json`) are blocked by the theme's `.htaccess`. Keep that file working.

## Working with Ali

- Ali writes Roman Urdu/English. Reply in Roman Urdu/English, short and clear.
- When explaining, use English words for Italian terms; show the Italian keyword only in quotes
  or brackets, e.g. double bed ("misure letto matrimoniale"). The site itself is 100% Italian.
- Work one approved phase at a time (see SPEC "Phases"). Do not start a new phase without Ali's go.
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

## Commands

- `npm test` — unit tests (node:test, `tests/unit/`)
- `npm run check` — PHP lint, PHPCS (WordPress-Extra), JS type check (`tsc --checkJs`).
  Needs `composer install` once (PHPCS lives in `vendor/`, never committed or deployed).
- `npm run e2e` — WordPress in Docker (wp-env on :8888, theme active, content synced from
  `tests/fixtures/content/`) + Playwright (mobile + desktop, HTML validation, `.htaccess` block
  checks) + linkinator + Lighthouse CI (mobile). Stop with `npm run env:stop`.
- CI (`.github/workflows/ci.yml`) runs `static` then `e2e` on every PR to `main`/`dev`.

## Content sync (how pages get into WordPress)

- `content/pages/*.md` with front matter (`title`, `slug`, `description`, `template`, `status`,
  `review`). Parsed by `inc/content-sync.php` (Markdown via bundled Parsedown).
- Runs once per theme **Version** in `style.css`: **bump the version whenever content changes**,
  otherwise the live site keeps the old text. Also runs on theme activation and with
  `wp qm content-sync --force`.
- Removing a Markdown file moves its page to draft (never deletes).
