# Handoff → Phase 0 (theme skeleton + CI)

From: planning thread "Validate furniture planner niche" (2026-12-15).
Rule from Ali: every phase runs in its own thread, and every thread ends by writing
`docs/handoffs/phase-<next>.md` for the next phase.

## State right now
- Domain **quantomisura.com** bought. WordPress installed on Hostinger.
  WP settings done: site language Italiano (Ali's own profile is English), permalinks "Post name",
  "Discourage search engines" ON (keep until Phase 6), default junk plugins removed.
- Plugin: **LiteSpeed Cache** installed, default settings. Do NOT ask Ali to enable its page
  optimization (minify/combine/lazy load) before Phase 6.
- Hostinger Git **auto-deploy is ON**: branch `main` → `public_html/wp-content/themes/quantomisura`.
  So merging to `main` = live. Theme is not activated yet.
- Repo `6977980-hash/quantomisura` (currently **public**; Claude advised making it private,
  Ali has not confirmed). `main` has only README.md. Branch `dev` has `CLAUDE.md` + `docs/SPEC.md`
  (spec v1) + this file.
- Cloudflare: recommended, not confirmed set up yet. Ask Ali.

## Phase 0 scope (from docs/SPEC.md §10)
1. Theme skeleton: `style.css` header, `functions.php`, `index.php`, `inc/` stubs, front-end
   cleanup (no jQuery/emoji/block CSS for visitors), security headers.
2. `.htaccess` in theme root that denies web access to `*.md`, `/docs`, `/tests`, `/content`,
   raw `/data/*.json`, `package*.json`, `/.github`. Test it in e2e.
3. `package.json` scripts: `test`, `check`, `e2e`; `.github/workflows/ci.yml` (PHP lint, PHPCS,
   tsc --checkJs, node:test, wp-env + Playwright smoke + Lighthouse CI, html/link checks).
4. Content-sync stub (`inc/content-sync.php`) that upserts pages from `content/pages/*.md` on
   theme version change, with one dummy test page proven in wp-env.
5. PR `dev` → `main` with green CI. Then Ali: enable branch protection on `main` (required
   checks), activate theme in wp-admin, confirm a blank styled page loads with no errors.

## Ali's must-haves (do not drop)
AdSense-policy safe, high RPM via pageviews/session, mobile-first, Lighthouse ≥ 95, reserved
ad slots (no CLS), legal pages, strong schema/SEO/AEO/GEO, zero bugs or console errors,
tool on homepage and every keyword page, honest E-E-A-T, evergreen content.

## Talking to Ali
Roman Urdu/English, short. English words for Italian terms, Italian keyword only in quotes.
Ask for his go before starting each next phase.

## Useful project files
- Keyword lists + page map: `/mnt/project-files/keywords/` (italy-page-map.csv = 28 pages).
- Research docs (Claude Docs): critical review, AdSense verdict, final GO, site blueprint
  (https://claude.ai/artifact/AoMRa14P23tMd1j8DDuYtR).
