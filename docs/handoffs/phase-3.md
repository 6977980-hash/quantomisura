# Handoff → Phase 3 (SEO tags, schema, sitemap, robots, breadcrumbs)

From: Phase 2 thread "Build site Phase 2: measurement tool" (2026-12-14).
Ali's rules: one phase = one thread; each thread ends by writing the next handoff.
**New rule (Ali, 2026-12-14): the next phase starts automatically** once the previous PR is merged
and this file is pushed. No "go" needed (also in CLAUDE.md).

## State right now
- Phase 2 PR: branch `claude/project-thread-wa37kb` → `main`, merged by Claude when CI was green
  (Ali's standing auto-merge rule). Theme version **0.3.0**. `dev` fast-forwarded to `main`.
- Live site still has no content pages (Phase 4). The tool shows on the home (universal picker).

## What Phase 2 built
- **Engine** `assets/js/calc.js` (pure, no DOM): `parseCm`, `formatCm`, `levelFor`, `worstLevel`,
  `checkBed`, `largestComfortableBed`, `bedroomArea`, `matchMattress`, `fitShowerTrays`,
  `fitDoors`, `checkTable`. All numbers come from `data/items/*.json`.
- **Data** `data/items/{bed,mattress,shower,door,table}.json`; every size/rule has a `source` id
  (space-separated if several) that must exist in **`content/sources.json`** (unit test enforces it).
- **UI** `assets/js/tool.js` (ES module). Form is server-rendered by `inc/tool.php` (no CLS, labels,
  48 px targets, errors next to the field with `aria-invalid`), result in `.qm-tool__out`
  (`aria-live`), item JSON inlined as `<script type="application/json" class="qm-tool__data">`
  (`/data` is blocked by `.htaccess`). Modules load through the WordPress import map:
  `qm-calc` → calc.js, `qm-tool` → tool.js, both with `?v=<hash>` from `qm_asset_url()`, only on
  pages that print the tool. JS total ≈ 6 KB gzipped (unit test fails ≥ 30 KB).
- **Front matter `item`**: `bed | mattress | shower | door | table`, optional size suffix to
  preselect, e.g. `item: bed-matrimoniale`, `bed-francese`, `bed-una-piazza-e-mezza`,
  `bed-singolo`, `bed-king-size`. Empty `item` = universal tool with picker (home).
- Bed: wall width × room depth, position (testata / testata + lato / centro), optional real bed
  footprint; per-side clearance green/yellow/red; largest comfortable standard bed; note when the
  room is below D.M. 5 luglio 1975 minimums (9 m², 14 m² for beds ≥ 160 cm).
- Mattress: frame inner size → best standard mattress + gap. Shower: niche → trays that fit
  (rotation allowed). Door: wall opening → doors that fit (+10/+5 cm opening), accessibility note
  under 80 cm. Table: people (4/6/8) × shape × space → suggested size + clearance (green ≥ 90,
  yellow 80–89).
- Tests: `tooling/tests/unit/rules.test.js` (every rule incl. exact fit, 0, decimals, huge
  values, unsupported), `data.test.js` (sources), `budget.test.js` (JS size);
  `tooling/tests/e2e/tool.spec.js` (bed on a misura page, preselect, wrong input, home picker with
  mattress/shower/door/table, ad never inside the tool), server spec blocks `/data/items/bed.json`
  and `/content/sources.json`.
- Screenshots for Ali: project files `phase-2/*.png`.

## TODO-VERIFY (Ali must confirm or give a source before launch)
In `content/sources.json`, status `TODO-VERIFY`:
1. `bed-frame-allowance`: bed footprint = mattress + 10 cm width, + 15 cm length (SPEC default, no
   source; users can type the real footprint).
2. `bed-foot-passage`: foot of the bed green ≥ 70, yellow ≥ 50 (source gives 70 cm only for the
   bed–wardrobe passage).
3. `mattress-tolerance`: a gap up to 5 cm counts as a good match (forum source only).
Also weak (sourced, but from guides/retailers, not norms): shower tray list, door +10/+5 opening
(one product example), table clearance 80–90 (Pfister guide).

## Italian strings written by Claude (review: pending)
All tool labels and results in `inc/tool.php` and `assets/js/tool.js` (e.g. "Cosa vuoi
controllare?", "Larghezza della parete (cm)", "Ci sta, con spazio comodo…", "Misure indicative:
controlla sempre…"). Send them to the proofreader with the Phase 4 pages.

## Phase 3 scope (SPEC §6)
- `inc/seo.php`: title `<keyword title> | QuantoMisura` ≤ 60 chars, meta description ≤ 155,
  self-canonical, OG/Twitter tags (OG image = page size chart later), `max-image-preview:large`,
  robots meta; tool state never creates indexable URLs.
- `inc/schema.php`: WebSite + Organization sitewide; WebApplication for the tool; Article with
  real author (Person, from Ali's data, no fake author) + dateModified (front matter `checked`);
  BreadcrumbList (reuse `qm_breadcrumbs()`); FAQPage from the FAQ H3s. No ratings.
- `inc/sitemap.php`: core sitemap pages only (no users/taxonomies/posts).
- robots.txt (virtual, via `robots_txt` filter): allow all + AI crawlers, sitemap line.
- CI: JSON-LD lint against schema.org types; Lighthouse SEO stays 100.

## Open items for Ali
- Branch protection on `main` (require both CI checks, approvals off): still not confirmed.
- Confirm the 3 TODO-VERIFY values above (or say "keep").
