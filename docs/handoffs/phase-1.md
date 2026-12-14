# Handoff → Phase 1 (design system, header/footer, templates)

From: Phase 0 thread "Build site Phase 0: theme and CI" (2026-12-14/15).
Rule from Ali: every phase runs in its own thread; each thread ends by writing
`docs/handoffs/phase-<next>.md`. Do not start Phase 1 until Ali says "go" in the new thread.

## State right now
- Phase 0 is **done and live**. PR #1 (theme + CI) and PR #2 (tooling moved to `tooling/`,
  Lighthouse warm-up) are merged to `main`. Hostinger deployed `main` successfully and Ali
  **activated the QuantoMisura theme** (2026-12-15).
- Live check (2026-12-15): https://quantomisura.com/ returns 200 with the theme (`lang="it-IT"`,
  security headers, LiteSpeed cache hit, `noindex` because "Discourage search engines" is ON).
  On LiteSpeed the theme `.htaccess` works: `CLAUDE.md`, `docs/`, `tooling/`, `functions.php` → 403,
  `style.css` → 200. Hostinger also adds its own `content-security-policy: upgrade-insecure-requests`.
- **Standing rule from Ali (2026-12-15): "auto merge ho jo b pr bny"** — Claude merges every PR
  itself (merge commit) as soon as all CI checks are green and there is no conflict.
  Never merge red or pending CI.
- Theme v0.1.0: `functions.php` loads `inc/helpers.php`, `setup.php`, `seo.php` (meta
  description only), `sitemap.php` (pages only), `content-sync.php`, and stubs `schema.php`,
  `ads.php` (`QM_ADS_ENABLED` false), `tool.php`. Only template: `index.php` (fallback,
  handles 404 with "Pagina non trovata").
- Base CSS `assets/css/main.css` is **inlined** in `<head>` by `qm_inline_base_css()`
  (no stylesheet request). Keep inlining critical CSS in Phase 1; budget it (< ~14 KB).
- Assets: use `qm_asset_url( 'assets/…' )` (content-hash `?v=`), never `?ver=`.
- `assets/js/calc.js` has `parseCm()` / `formatCm()` (Italian number format) + unit tests.
- `.htaccess` in the theme is a **whitelist**: only `assets/*.{css,js,mjs,svg,webp,avif,png,jpg,
  gif,ico,woff2}`, `style.css`, `screenshot.png` are served; everything else 403. If Phase 1 adds
  a new public file type (e.g. a `screenshot.png`, fonts are not allowed anyway), extend the
  whitelist and the test in `tooling/tests/e2e/server.spec.js`.
- Content sync: `content/pages/*.md` is empty on purpose (no live pages yet). The e2e uses
  `tooling/tests/fixtures/content/pages/prova-sincronizzazione.md` via a test-only mu-plugin filter
  `qm_content_dir`. **Sync runs once per theme Version** → bump `style.css` Version whenever
  content or templates that sync depends on change. Removed Markdown → page goes to draft.
- Front matter `template:` must be a file path that exists in the theme
  (e.g. `templates/page-misura.php`); otherwise the page gets the default template.
  Phase 1 templates need a `Template Name:` header so WordPress accepts them.

## Deploy (decided)
- First Hostinger deploy of `main` failed: Hostinger saw `composer.json` in the root and ran
  `composer install`, which fails there (`proc_open` not available).
- Ali wants Hostinger to keep deploying `main` (like his other sites). So **all dev tooling moved
  to `tooling/`** (composer, package.json, configs, tests). CI fails if composer/package files
  appear in the root again. A separate `deploy` branch was proposed and **rejected by Ali**;
  do not bring it back. Paths below are relative to `tooling/`.
- This handoff update sits on `dev` only (1 commit ahead of `main`); the Phase 1 PR carries it.

## CI / local commands
- Run in `tooling/`: `npm run check` (php -l, PHPCS WordPress-Extra, tsc --checkJs), `npm test`, `npm run e2e`.
- CI jobs: `Lint, types and unit tests` → `WordPress e2e (wp-env, Playwright, links, Lighthouse)`.
- Lighthouse asserts: perf/a11y/best-practices ≥ 0.95, SEO = 1, CLS ≤ 0.05, LCP ≤ 2000 ms,
  on `/` and `/prova-sincronizzazione/`. Phase 0 scores: 99–100, LCP 0.6 s, CLS 0.
- Playwright smoke checks every page in `PAGES` (tooling/tests/e2e/smoke.spec.js) for 200, no console
  errors/warnings, no PHP notices, lang it-IT, no jQuery/emoji/block CSS, security headers,
  html-validate (recommended; a few core-markup rules off). Add new templates' URLs there.
- Lighthouse: `tooling/tests/bin/warm-up.js` hits each URL 3× first and LHCI takes 3 runs;
  a single cold run once scored 0.92. Thresholds unchanged.
- Cloud container note: Docker Hub rate-limits; start dockerd with
  `--registry-mirror=https://mirror.gcr.io`. wp-env's image build fails in the Claude cloud
  container (apk TLS through the proxy), so Phase 0 verified locally with plain
  `wordpress:php8.2-apache` + `wordpress:cli-php8.2` containers on :8888 using the same mounts as
  `.wp-env.json`; CI on GitHub uses real wp-env.

## Decided in Phase 0
- Cloudflare: not needed for Phases 0–5. Decide at Phase 6 after Lighthouse on Hostinger
  (LiteSpeed Cache + Cloudflare need careful settings together).
- XML-RPC: theme removes all methods; the endpoint file itself is core. Optional later:
  block `xmlrpc.php` at the server/Cloudflare.
- No CSP header yet (AdSense makes a strict CSP hard). Revisit in Phase 5.

## Open items for Ali
- Repo is **public** — Claude recommends making it private. Ali has not answered.
- Branch protection on `main` (require status checks **Lint, types and unit tests** and
  **WordPress e2e**, approvals OFF so Claude can merge): asked, not confirmed yet. Ask Ali.

## Phase 1 scope (SPEC §3, §10)
Design system (CSS custom properties: colours, spacing, type scale with system fonts only),
header + footer (`parts/`), breadcrumbs part, templates `front-page.php`,
`templates/page-misura.php`, `templates/page-hub.php`, `templates/page-legal.php`, mobile first.
Reserve ad-slot boxes with fixed `min-height` and "Pubblicità" label (placeholders, no ad code).
Ali checks the look on his phone. Keep JS ≈ 0 in Phase 1; no jQuery, no external fonts.
