# quantomisura.com — development spec

Status: draft v1 (2026-12-15), waiting for Ali's approval. No code until Ali says "go" for Phase 0.

## 1. Product

**What:** the most trustworthy Italian site for home measurements. Every page answers one
measurement question in the first line, shows a to-scale diagram, and has a "Ci sta?" tool
that checks the size against the user's own space.

**Why it wins:** Ahrefs shows KD 0 and DR 1–21 sites in the Italian top 3 for these queries
(Dec 2026 check). Those pages are thin blog posts. We beat them with a direct answer + visual +
tool + sources, which an AI Overview cannot replace.

**Who:** Italians about to buy a bed, mattress, sofa, shower tray, door, table. Mostly mobile.

**Money:** AdSense (RPM focus: pageviews per session + viewable, policy-safe placements).
Amazon.it affiliate only in Phase 2+, after traffic.

## 2. Architecture

- **WordPress** on Hostinger, **classic PHP theme** (not a block theme), hand-coded, this repo.
- **Deploy:** Hostinger Git, branch `main` → `public_html/wp-content/themes/quantomisura`.
  Work on `dev`, PR to `main`, merge only with green CI. Ali enables branch protection on `main`
  (required checks) after Phase 0.
- **No build step on the server.** Front-end JS is plain modern JavaScript (ES modules) with
  JSDoc types, type-checked in CI with `tsc --checkJs`. CSS is plain CSS (custom properties).
- **Content in Git:** `content/pages/*.md` (front matter + Markdown). On theme version change,
  the theme upserts WordPress pages by slug (title, content, template, meta). Pages stay native
  WordPress pages, so core sitemap, permalinks and caching work normally.
- **Data in Git:** `data/items/*.json` (standard sizes per item type), `content/sources.json`.
- **Plugins:** LiteSpeed Cache only. Cloudflare (free) in front of Hostinger.
- **Front-end cleanup:** dequeue jQuery, block-library CSS, global styles, emoji script,
  oEmbed, Dashicons for visitors; disable XML-RPC, comments, author/date archives, attachment
  pages; remove `?ver=` noise from our own assets (use file hash instead).

### Repo layout (target)

```
style.css               theme header only + tiny reset
functions.php           bootstrap, require inc/*
inc/
  setup.php             theme supports, cleanup, security headers
  seo.php               title, meta description, canonical, OG/Twitter, robots, hreflang-ready
  schema.php            JSON-LD builders
  sitemap.php           core sitemap tweaks (pages only)
  content-sync.php      Git content -> WP pages upsert
  ads.php               ad slot component + config (publisher id, enabled flag)
  tool.php              renders tool markup + inlines item data for the page
templates/              page-misura.php, page-hub.php, front-page.php, page-legal.php
parts/                  header, footer, breadcrumbs, faq, sources, related, next-question
assets/css/             main.css (critical inlined), tool.css
assets/js/              tool.js (UI), calc.js (pure math, unit-tested), ads.js (lazy loader)
assets/img/             SVG icons, logo; size-chart WebP per page
content/pages/*.md      page content (Italian)
content/sources.json    every fact -> source URL + date checked
data/items/*.json       sizes and rules per item type
tests/                  calc tests, e2e (Playwright), lighthouse config
.github/workflows/ci.yml
.htaccess               deny *.md, /docs, /tests, /content, /data/*.json raw access, package files
```

## 3. Page template ("misura" page)

Order on every keyword page (example: double bed, "misure letto matrimoniale"):

1. Breadcrumbs.
2. H1 + **answer paragraph** (40–60 words, the numbers in the first sentence).
3. **Sizes table** (HTML) + **to-scale SVG diagram** with a human outline.
4. **"Ci sta?" tool**, preselected to this item.
5. **Ad slot 1** (below the tool result, never between inputs).
6. Practical guide (H2s phrased as questions, first sentence = answer).
7. Comparison with related sizes (overlay SVG).
8. **Ad slot 2** (in content).
9. FAQ (4–6 real "People also ask" questions).
10. **"Next question" box** → next logical page (e.g. bed → wardrobe clearance).
11. Related sizes links.
12. Sources & method + "Ultimo controllo: <date>".

Plus one **WebP size-chart image** per page (alt text in Italian, also used as OG image).

**Homepage:** short answer (3–4 key sizes, tool stays on the first phone screen) → universal tool → "Misure standard in breve" table (each row links to its page) → how to use the tool + how to measure → FAQ (FAQPage schema) → category hubs → top pages. In `content/pages/home.md` the text before `<!-- qm:tool -->` goes above the tool, the rest below.
**Hub pages:** Camera da letto, Bagno, Porte e finestre, Soggiorno, Cucina (later).

## 4. The "Ci sta?" tool

One engine (`calc.js`, pure functions, no DOM), one UI (`tool.js`), item configs in JSON.
Units: cm in, cm out. Italian number format (comma decimal). Works without JS? The answer
table and diagram are server-rendered; only the checker needs JS.

| Item type | User inputs | Output |
|---|---|---|
| Bed (all sizes) | room width × length; bed against wall? (none / one side / headboard only) | fits yes/no; clearance each side + foot with colour (green/yellow/red); largest standard size that fits comfortably |
| Mattress | bed frame inner size | matching standard mattress sizes |
| Shower tray | niche width × depth | standard trays that fit (with margin) |
| Door | wall opening width × height | standard door sizes that fit, clear passage width |
| Table | number of people; room width × length | table size range; does it fit with chair space |
| Sofa (Phase 1b) | wall length; room depth | 2/3/4-seater that fits, walkway in front |

Default comfort thresholds (editable in JSON, each needs a source before launch):
bed sides green ≥ 60 cm, yellow 45–59, red < 45; bed foot green ≥ 70, yellow 50–69, red < 50;
chair space behind table ≥ 90 cm comfortable. Mattress vs frame: frame = mattress + allowance per
bed type (median of the bed-frame study, data/studies/bed-frames.json, page /ingombro-letto/:
semplice +8/+8 cm, contenitore +12/+9 = default (Ali 2026-12-20), imbottito +19/+20; user can type the real size).

Italian legal minimums (D.M. 5 luglio 1975): bedroom ≥ 9 m² (1 person), ≥ 14 m² (2 people),
ceiling ≥ 2,70 m. Tool shows a note when a bedroom is below these. Source:
https://www.bosettiegatti.eu/info/norme/statali/1975_dm_05_07.htm

Tests: every rule has unit tests incl. edge cases (exact fit, 0, negative, decimals, huge values,
non-numeric). Result text must never claim certainty: "Ci sta" + "misura sempre il telaio reale".

## 5. AdSense

- Manual units only. Auto ads off except **mobile anchor**. **No vignette.**
- Slots: after tool result, mid content, desktop sticky sidebar (≥ 1024 px). Max 3 in content.
- Each slot: wrapper with fixed `min-height` (mobile 280 px, desktop 280 px; sidebar 600 px),
  neutral background, label "Pubblicità". Below-the-fold slots may collapse when
  `data-ad-status="unfilled"`.
- `ads.js` loads `adsbygoogle` after consent and on first interaction or idle (fallback 3 s).
- Config in `inc/ads.php`: `QM_ADS_ENABLED` (false until approval), publisher id, slot ids.
- `ads.txt` at web root (Ali uploads it to `public_html` once; it is outside the theme).
- **Consent:** Google "Privacy & messaging" certified CMP (EEA). GA4 loads only after consent.

## 6. SEO, AEO, GEO

- Titles: `<keyword-led title> | QuantoMisura`, ≤ 60 chars. Meta description ≤ 155 chars.
- Self-canonical, `lang="it-IT"`, OG/Twitter tags, `max-image-preview:large`.
- Core sitemap: pages only (disable users/taxonomies/posts if unused). robots.txt: allow all,
  allow AI crawlers (GPTBot, ClaudeBot, PerplexityBot, Google-Extended), sitemap line.
- Tool state never creates indexable URLs (no query-param pages; `noindex` if any).
- JSON-LD: WebSite, Organization (sitewide); WebApplication (tool); Article with real author
  (Person) + dateModified; BreadcrumbList; FAQPage; Dataset (Phase 2 data study). No ratings.
- AEO: question-style H2s, answer-first sentences, numbers with units, HTML tables.
- GEO: unique facts (tool, legal minimums, later the bed-frame data study), visible sources,
  "last checked" dates, detailed Chi siamo + Metodologia pages.
- Bing Webmaster Tools + IndexNow ping on deploy (Phase 5).

## 7. Legal & trust pages (Italian)

Privacy Policy, Cookie Policy, Termini e condizioni, Disclaimer (measurements are guidance;
check the manufacturer's sizes), Chi siamo (real owner, honest), Contatti (form-free: email),
Metodologia e fonti.

## 8. Launch content (10 pages + hubs + legal)

| # | Page (slug) | Main keyword | Volume band |
|---|---|---|---|
| 1 | / (homepage tool) | — | — |
| 2 | /misure-letto-matrimoniale/ | misure letto matrimoniale | 10K–100K |
| 3 | /misure-letto-una-piazza-e-mezza/ | misure letto una piazza e mezza | 10K–100K |
| 4 | /misure-letto-singolo/ | misure letto singolo | 1K–10K |
| 5 | /misure-letto-alla-francese/ | misure letto alla francese | 1K–10K |
| 6 | /misure-letto-king-size/ | misure letto king size | 1K–10K |
| 7 | /misure-materassi/ | misure materassi | 1K–10K |
| 8 | /misure-piatto-doccia/ | misure piatto doccia | 1K–10K |
| 9 | /misure-porta-standard/ | misure porta standard | 1K–10K |
| 10 | /altezza-tavolo/ | altezza tavolo | 1K–10K |

Then 3–5 pages per week from the page map (project file `keywords/italy-page-map.csv`).

## 9. Quality gates (CI on every PR to `main`)

1. `php -l` on all PHP; PHPCS (WordPress-Core, theme-relevant rules).
2. `tsc --checkJs --noEmit` on `assets/js`; `npm test` (calc unit tests, 100 % of rules).
3. wp-env (Docker WordPress) boots with the theme, content sync runs, then:
   - Playwright: every launch page returns 200, no console errors, no PHP notices in output,
     tool returns correct results for fixture inputs on mobile and desktop viewports.
   - HTML validation (vnu) and internal link check (linkinator).
   - Lighthouse CI (mobile) on 3 pages: performance ≥ 95, SEO 100, best practices ≥ 95,
     accessibility ≥ 95, CLS < 0.05.
   - JSON-LD validated against schema.org types (structured-data lint).
4. Any failure blocks the merge.

## 10. Phases (Ali approves each one)

| Phase | Work | Ali checks |
|---|---|---|
| 0 | Theme skeleton, `.htaccess`, CI pipeline, content-sync stub | Branch protection on `main`; theme shows in wp-admin |
| 1 | Design system, header/footer, page/hub/home templates (mobile first) | Look & feel on phone |
| 2 | Tool engine + UI + tests (bed, mattress, shower tray, door, table) | Try the tool |
| 3 | SEO tags, schema, sitemap, robots, breadcrumbs | — |
| 4 | Content: 10 launch pages, hubs, legal pages (review: pending) | Send to Italian proofreader |
| 5 | Ads component (disabled), CMP, GA4-after-consent, IndexNow | Set up CMP in AdSense |
| 6 | Launch QA, then Ali unticks "Discourage search engines", submits sitemap to GSC + Bing | Apply to AdSense at ~15–20 pages |

## 11. Not in scope (do not build)

Vignette ads, popups, newsletter, comments, user accounts, AI chatbot, 3D planner, automatic
room layout optimizer, hundreds of auto-generated pages, "cm in pollici" page, Japanese or other
languages (until Italy is proven), any paid API.

## 12. Phase 2 ideas (after launch)

Original bed-frame size study (100+ real products from Italian retailers, facts only),
"passa dalla porta?" (sofa/mattress through door) tool, printable floor-tape guide,
WhatsApp share of results, Amazon.it affiliate boxes.
