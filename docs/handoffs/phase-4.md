# Handoff → Phase 4 (Content: 10 launch pages, hubs, legal pages)

From: Phase 3 thread "Build site Phase 3: SEO and schema" (2026-12-14).
Ali's rules: one phase = one thread; each thread ends by writing the next handoff.
The next phase starts automatically once the previous PR is merged and this file is pushed.

## State right now
- Phase 3 PR #5 (`claude/project-thread-3rcy05` → `main`) merged by Claude with green CI.
  Theme version **0.4.0**.
- `content/pages/` is still empty on the live site: Phase 4 fills it.

## What Phase 3 built
- `inc/seo.php`
  - `<title>`: `<title or seo_title> | QuantoMisura`, max 60 chars (front page:
    `QuantoMisura | <seo_title or tagline>`). Runtime shortens as a safety net, but
    `tooling/tests/unit/seo-content.test.js` FAILS CI when a content file is too long.
  - Meta description max 155 (same unit test). Required on every published page.
  - Own self-canonical (core `rel_canonical` removed); query strings never in the canonical.
  - OG/Twitter: `og:image` = front matter `image` (theme path under `assets/img/`, e.g. the
    page's size-chart WebP), else `assets/img/logo.png`. `twitter:card` = summary_large_image
    when the image is landscape ≥ 600 px.
  - Robots meta through core `wp_robots`: `max-image-preview:large`; `noindex, follow` on 404
    and on any non-tracking query string (`utm_*`, gclid, fbclid… stay indexable).
  - Virtual robots.txt: allow all + named AI crawlers, `Disallow: /wp-admin/`, sitemap line.
    While "Discourage search engines" is on, core's `Disallow: /` is kept on purpose.
- `inc/schema.php`: one `@graph` per page: Organization (+ logo), WebSite, WebPage
  (CollectionPage on hubs; `["WebPage","FAQPage"]` when the body has an H2 "Domande frequenti"
  (or "FAQ") followed by H3 questions), BreadcrumbList (= visible crumbs), Article on misura
  pages (dateModified = `checked` if newer than the post), WebApplication where the tool is.
- `content/site.json`: brand, logo, `same_as`, and the **author** (`name`, `job_title`, `page`,
  `same_as`). `author.name` is EMPTY, so articles use the Organization as author.
- `inc/sitemap.php`: pages only + `lastmod`.
- New front matter: `seo_title`, `image` (see header of `inc/content-sync.php`).
- Tests: `tooling/tests/e2e/seo.spec.js` (schema.org vocabulary lint via
  `tests/e2e/lib/schema-lint.js`, downloaded from schema.org at test time, Google required
  fields, canonical/OG/robots, robots.txt, sitemap, noindex rules).

## Rules for Phase 4 content (so CI stays green)
- Write FAQs as `## Domande frequenti` + `### Question?` + answer paragraph: they become FAQPage.
- Keep `title` + " | QuantoMisura" ≤ 60, or add a shorter `seo_title`. Description ≤ 155.
- Home page Markdown: set `seo_title` (e.g. a short tagline), else the WordPress tagline is used.
- Every new size/rule needs a source in `content/sources.json`; pages get `review: pending`.
- Bump the theme Version in `style.css` with every content change.
- Chi siamo must be honest (real owner). Its slug `chi-siamo` is the author page in site.json.

## Phase 4 scope (SPEC §7–8)
10 launch pages (SPEC §8 table), hubs (Camera da letto, Bagno, Porte e finestre, Soggiorno),
legal/trust pages (Privacy, Cookie, Termini, Disclaimer, Chi siamo, Contatti, Metodologia e
fonti). Size-chart image per page (WebP, used as `image`). All `review: pending`.

## Open items for Ali
- **Author for schema/E-E-A-T:** give the real name (and optional role, public profile URL)
  of the person who writes/checks the pages, or say "brand only". Until then: Organization.
- Branch protection on `main` (require both CI checks): still not confirmed.
- 3 TODO-VERIFY values from Phase 2 (`bed-frame-allowance`, `bed-foot-passage`,
  `mattress-tolerance`): confirm or say "keep".
- Hostinger: make sure there is no physical `robots.txt` in `public_html` (it would override
  the theme's virtual one).
- At launch (Phase 6): untick "Discourage search engines", then submit
  `https://quantomisura.com/wp-sitemap.xml` to Google Search Console and Bing.
