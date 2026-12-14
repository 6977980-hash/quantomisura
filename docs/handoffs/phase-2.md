# Handoff → Phase 2 (the "Ci sta?" tool: engine, UI, tests)

From: Phase 1 thread "Build site Phase 1: design and templates" (2026-12-15).
Rule from Ali: every phase runs in its own thread; each thread ends by writing
`docs/handoffs/phase-<next>.md`. Do not start Phase 2 until Ali says "go" in the new thread.

## State right now
- Phase 1 PR: branch `claude/project-thread-a50ih4` → `main` (see the PR list; merged by Claude
  when CI was green, per Ali's standing auto-merge rule). Theme version **0.2.0**.
- `dev` branch on GitHub is behind `main` after this merge. Next thread: start from `main`
  (or fast-forward `dev` to `main`) before branching.
- Live site has **no content pages yet** (Phase 4), so on quantomisura.com the home shows the
  site name + tagline, the tool box and an empty layout. Ali checks the look on his phone using
  the screenshots in the PR / thread, not the live site.

## What Phase 1 built
- **Design system** in `assets/css/main.css` (inlined, ~10 KB minified, test fails > 14 KB).
  Tokens in `:root`: colours (`--c-brand` #0b4f8a blue, `--c-accent` #f2b134 tape-yellow,
  `--c-ok/warn/bad` + `-soft` for tool results), type scale (system fonts, `clamp()` h1/h2),
  spacing `--s-1..8`, radii, `--ad-h` 280px, `--ad-side-h` 600px. Rule in the file header:
  one declaration or one rule per line (the inliner joins lines without spaces).
  Ready-made classes for Phase 2: `.qm-btn`, `.qm-field`, `.qm-input` (48 px tap targets),
  `.qm-result--ok|warn|bad`.
- **Parts** (`parts/`): `header.php` (doc head, logo SVG, category nav = all published pages using
  the hub template, horizontal scroll on mobile, no JS), `footer.php` (pages using the legal
  template + disclaimer), `breadcrumbs.php`, `cards.php`, `next-question.php`, `related.php`,
  `sources.php`.
- **Templates**: `front-page.php`, `templates/page-misura.php`, `templates/page-hub.php`,
  `templates/page-legal.php`, `page.php` (default), `404.php`, `index.php` (fallback).
  Helpers in `inc/template.php` (`qm_page_by_slug`, `qm_pages_with_template`, `qm_hub_children`,
  `qm_breadcrumbs`, `qm_date_it`, `qm_get_content`, `qm_assemble_misura`).
- **Misura page order** (SPEC §3): content Markdown supplies answer paragraph (first `<p>`, styled
  as the answer box), table, guide, FAQ, sources list. Markers in Markdown place the rest:
  `<!-- qm:tool -->` → tool box + ad slot 1 below it; `<!-- qm:ad -->` → ad slot 2.
  Without markers: tool after the first table (else first paragraph), ad 2 before the middle H2
  (only with ≥ 3 H2s). Then "Prossima domanda", "Misure correlate", "Ultimo controllo" + link to
  `/metodologia-e-fonti/` (if that page exists). Desktop ≥ 1100 px: sticky sidebar ad (600 px).
- **Front matter keys added** (content sync, `inc/content-sync.php`): `parent` (hub slug, stored as
  meta `_qm_parent`, URLs stay flat), `next`, `related` (comma slugs), `checked` (YYYY-MM-DD,
  invalid dates dropped), `item` (tool item type → `data-qm-item` on the tool box),
  `front_page: true` (sync sets Settings → Reading to that page; no wp-admin click needed).
- **Ads** (`inc/ads.php`): `qm_ad_slot( 'after-tool'|'in-content'|'home'|'sidebar' )` prints a
  reserved box with the "Pubblicità" label and an empty `.qm-ad__unit`. No ad code.
  `QM_AD_PLACEHOLDERS` (true) shows the empty boxes while `QM_ADS_ENABLED` is false.
  Open: decide at Phase 6 whether empty boxes stay visible before AdSense approval.
  Phase 5 `ads.js` must skip hidden slots (sidebar is `display:none` below 1100 px).
- **Tool box** (`inc/tool.php`): `qm_tool( $item )` prints `<section id="ci-sta">` with h2 "Ci sta?",
  lead text and a placeholder body ("Lo strumento è in preparazione."). Phase 2 replaces the body.
- Favicon: `assets/img/favicon.svg` (printed only if no Site Icon is set in WordPress).

## Tests added
- `tooling/tests/e2e/templates.spec.js`: header/footer, home, misura order (with and without
  markers), ad slot rules (label, ≥ 280 px, no inputs inside, ≥ 24 px gap below tool), sidebar ad
  only ≥ 1100 px, hub cards, legal/default pages have no ads/tool, 404 layout, no horizontal
  scroll, CLS < 0.05, inlined CSS < 14 KB, no stylesheet links.
- Fixtures in `tooling/tests/fixtures/content/pages/` (home, 2 hubs, 2 misura pages, 1 legal
  page). They use placeholder values ("Esempio A 100 cm"), never real sizes.
- Smoke PAGES and Lighthouse URLs now cover home, a misura page and a hub. Local run:
  75 Playwright tests pass; Lighthouse 100/100/100/100, LCP ~0.8 s, CLS 0 on all three.

## Italian strings written by Claude (review: pending)
Template text needs the native proofreader too (with the Phase 4 pages): "Vai al contenuto",
"Categorie", "Percorso", "Informazioni", "Tutte le misure", "Le misure più cercate",
"Prossima domanda", "Misure correlate", "Ultimo controllo", "Come controlliamo le misure",
"Ultimo aggiornamento", "Ci sta?", "Inserisci le misure del tuo spazio e scopri se ci sta.",
"Lo strumento è in preparazione.", "Pagina non trovata", "La pagina che cerchi non esiste o è
stata spostata.", footer: "Misure standard per la casa, con fonti verificate e lo strumento
«Ci sta?»." and "Le misure sono indicative: controlla sempre le misure reali del prodotto e del
tuo spazio prima di comprare."

## Phase 2 scope (SPEC §4)
- `assets/js/calc.js` (pure functions) for bed, mattress, shower tray, door, table; every rule
  unit-tested incl. edge cases. Thresholds/sizes in `data/items/*.json`, each with a source in
  `content/sources.json` (no source → `TODO-VERIFY`, tell Ali). `.htaccess` blocks `/data`, so
  `inc/tool.php` must inline the item JSON into the page (no public JSON fetch).
- `assets/js/tool.js` (UI, ES module, < 30 KB gz total JS), loaded only on pages with the tool,
  `type="module"` + `defer`-like behaviour; enqueue with `qm_asset_url()`.
- Replace the tool body placeholder; keep the box's height stable when results appear (CLS).
  The answer table stays server-rendered (works without JS).
- Add Playwright tests that fill the tool on mobile + desktop with fixture inputs.
- Universal tool on home: item picker (`data-qm-item=""`).

## Decided by Ali
- Repo stays **public** (Ali, 2026-12-15: "repo private ni krni"). Do not ask again.

## Open items for Ali
- Branch protection on `main` (require both CI checks, approvals off): not confirmed yet.
