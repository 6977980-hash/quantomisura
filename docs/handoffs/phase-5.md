# Handoff → Phase 5 (Ads component, CMP, GA4 after consent, IndexNow)

From: Phase 4 thread "Build site Phase 4: content pages" (2026-12-14).
Ali's rules: one phase = one thread; each thread ends by writing the next handoff.
The next phase starts automatically once the previous PR is merged and this file is pushed.

## State right now
- Phase 4 PR (branch `claude/project-thread-qbm12a` → `main`), merged by Claude with green CI.
  Theme version **0.5.0**. The live site now has 21 real pages (content sync ran on deploy).
- All pages are `review: pending` (Italian drafted by Claude). Ali sends them to a native
  Italian proofreader. After the proofreader's edits: change the Markdown, set
  `review: approved`, bump the theme Version.

## What Phase 4 built
- `content/pages/`: home (front page), 9 misura pages (SPEC §8), 4 hubs (camera-da-letto,
  bagno, porte-e-finestre, soggiorno), 7 legal/trust pages (chi-siamo, metodologia-e-fonti,
  contatti, privacy-policy, cookie-policy, termini-e-condizioni, disclaimer). `menu_order` sets
  the order in the nav, footer and "Le misure più cercate" (home shows the first 8 misura pages).
- Size charts: `assets/img/charts/*.webp` (1200×675, drawn to scale from `data/items/*.json`,
  person 175 cm for scale). Generator: `tooling/scripts/charts.js` (`npm run charts`, renders in
  Chromium, no image tools). Each misura page uses it as `image` (OG/schema) and shows it as a
  figure: new front matter `image_alt`, marker `<!-- qm:chart -->` (else after the first table),
  `qm_insert_chart()` in `inc/template.php`, lazy-loaded with width/height (no CLS).
- `content/sources.json`: new sources `arredamento-letto-matrimoniale`, `dlgs81-scrivania`,
  `planner5d-piano-cucina`; longer quotes for the existing ones. No new TODO-VERIFY values are
  stated as facts in the pages (the 3 Phase 2 ones are only used by the tool).
- Tests: `tooling/tests/unit/content.test.js` (slugs, links, parent/next/related, misura page
  structure, FAQ 3–6, every "## Fonti" link must be in sources.json, SPEC pages exist).
  `tooling/tests/e2e/content.spec.js` + `npm run e2e:content`: CI switches wp-env to the real
  content (option `qm_test_content=real` read by the test mu-plugin), then Playwright
  (all 21 pages, mobile + desktop, HTML valid, chart loads, FAQPage/Article schema, no overflow),
  linkinator from `/`, Lighthouse on 4 real pages (`lighthouserc.content.json`).
  Local run: 46/46 content e2e, fixture e2e 134/134, Lighthouse 100/100/100/100 on all 4.
- Mobile screenshots: project files `phase-4/` (home, double bed page, table height page, hub).

## Phase 5 must re-check (written ahead in the legal pages)
- **Privacy policy** and **Cookie policy** already describe Google AdSense + GA4 loading only
  after consent through a CMP, and "un link per le preferenze sulla privacy in fondo alle
  pagine". Phase 5 must add that footer link (Google CMP "Privacy & messaging" re-open link)
  and update both pages if the real setup differs (e.g. Cloudflare added, other cookies).
- Hosting processor is named as Hostinger. If Cloudflare goes in front (Phase 6), add it.

## Open items for Ali
- **Contact email:** pages use `info@quantomisura.com`. Ali must create this mailbox in
  Hostinger (or give another address; then change contatti, privacy, cookie pages).
- **Privacy "titolare del trattamento":** GDPR needs the name (person or business) of the data
  controller. The page now says "il gestore del sito quantomisura.com" + email. Ali gives his
  name/business name (and optionally city) before launch (Phase 6 gate, also for AdSense).
- **Author for schema/E-E-A-T:** still Organization only ("brand only" until Ali answers).
- **Metodologia** page says texts are drafted with AI help and proofread by a native speaker:
  true only after proofreading, so proofreading must finish before launch.
- 3 TODO-VERIFY values from Phase 2 (`bed-frame-allowance`, `bed-foot-passage`,
  `mattress-tolerance`): confirm or say "keep".
- Branch protection on `main`, no physical `robots.txt` in `public_html`: still to confirm.

## Phase 5 scope (SPEC §5, §10)
`assets/js/ads.js` lazy loader (after consent + interaction/idle, skip hidden slots), keep
`QM_ADS_ENABLED` false; publisher id/slot config in `inc/ads.php`; Google certified CMP
(EEA) wiring; GA4 only after consent; IndexNow ping on deploy; Bing Webmaster notes for Ali.
JS budget < 30 KB gz per page, no CLS, Lighthouse ≥ 95.
