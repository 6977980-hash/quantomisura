# Handoff → Phase 8 (site is public; AdSense on hold until Ali says go)

From: Phase 7 thread "Add owner details and trust signals" (2026-12-18). Theme **0.8.1**.
Ali's rules: one phase = one thread; each thread ends by writing the next handoff.

## What Phase 7 changed
- **Real author:** `content/site.json` author = Ali Ahmad, "Fondatore di QuantoMisura",
  page `chi-siamo`, sameAs = his LinkedIn. JSON-LD: the Person node is on every page and the
  Organization has `founder` → that Person; misura Articles use it as author.
- **Byline** (`parts/byline.php`) under the H1 of misura pages: "Di Ali Ahmad · Aggiornato il …"
  (link to /chi-siamo/, `rel="author"`). The date = `qm_modified_iso()` = JSON-LD dateModified.
  e2e check in `seo.spec.js`.
- `chi-siamo.md`: new section "Chi cura il sito" (Ali Ahmad, runs it from Pakistan, LinkedIn).
- `privacy-policy.md`: titolare = Ali Ahmad (Pakistan), plus one line that the controller is
  outside the EU and GDPR applies (art. 3.2).
- `metodologia-e-fonti.md`: removed the claim that a native speaker proofreads every text, and
  "la segnaliamo come da verificare" (rules without a precise source are only starting values).
- `content/sources.json`: the 3 TODO-VERIFY rules → `status: default` with `decision` (Ali:
  keep the current values). Unit test allows `default` (needs `decision`).

## Decided by Ali (2026-12-18)
- **No claims about how texts are written:** the site says nothing about AI drafting and nothing
  about human approval/review (theme 0.8.1 removed the AI line from `metodologia-e-fonti`).
- Mailbox stays `info@quantomisura.com`.
- **Proofreading: never say on the site that it is done or that it is pending.** Front matter
  `review: pending` stays internal only (never printed). When a real proofreader checks the
  pages, show "reviewed by <name> + credentials" (then set `review: approved`).
- No city given; the site says "Pakistan" only.

## Facts checked
- 2026-12-18 live check of all 21 sitemap pages (HTML + JSON-LD): no word about review,
  proofreading or "pending". `review:` lives only in the front matter of `content/pages/*.md` and
  in the wp-admin launch widget (admins only); it is never printed on the site.
- **Search Console:** Ali has a URL-prefix property `https://quantomisura.com/`, verified with the
  HTML tag he pasted by hand; on 2026-12-18 that tag was gone from the live `<head>` (overwritten
  by a deploy). Ali sent the HTML-file method instead: the theme now serves
  `/google16c1481446bbde65.html` (from `content/site.json` → `verification.google_file`,
  `qm_google_verification_file()` in `inc/seo.php`, e2e test in `server.spec.js`). The theme can
  also print a meta tag (`verification.google`, `verification.bing`). wp-admin launch widget has
  a "Search Console" line. Suggested to Ali: add the DNS TXT method too.
- Live https://quantomisura.com/robots.txt (2026-12-18) is the WordPress virtual one
  (no static file). It has no Sitemap line because "Discourage search engines" is still on;
  `qm_robots_txt()` adds AI agents + Sitemap once `blog_public` = 1.

## Open items (Ali) — docs/launch-checklist.md
- B6–B9 ✅ done 2026-12-18 (site public, CDN purged, GSC verified + sitemap submitted). Live
  check: no `noindex` on the 21 pages, robots.txt has the Sitemap line, sitemap 200.
  Note: any URL with an unknown query string (e.g. `?v=123`) gets `noindex` on purpose; test
  without query strings.
- B10 ✅ Bing: imported from GSC (2026-12-18).
- B11 IndexNow result 200/202 in the Dashboard box (can't be read from
  outside: the key file name is only in wp-admin).
- **AdSense on hold (Ali, 2026-12-18): don't connect it until Ali says so.** Then C12–C17: AdSense `ca-pub`, CMP message, auto ads anchor only, 4 slot ids, ads.txt, GA4 `G-…`.
- Possible GDPR note: a non-EU controller may need an EU representative (art. 27) unless the
  processing is occasional/low risk. Claude flagged it; Ali decides (legal advice is his call).

## Phase 8 scope (when Ali sends things)
- GSC coverage check after ~1 week.
- `ca-pub` / GA4 ids into `qm_ad_config()`, bump version, live checks (consent banner from an
  EU visit, Lighthouse mobile ≥ 95, 0 console errors).
- After AdSense approval: slot ids, `QM_ADS_ENABLED` true, CLS < 0.05 with real ads.
- Then more pages from the page map (frigorifero, lavatrice, …).

## Update 2026-12-18: ChatGPT audit cross-check (theme 0.9.0)
- Bed tool: refuses a real outside size smaller than the mattress (and only one of the two
  real-size fields filled); estimate note now shows the +10/+15 cm allowance; new note about a
  wardrobe in front of the bed (subtract ~60 cm depth, ~70 cm passage ideal); legal area note
  reworded as a separate "Nota sulla superficie" (two-person rule only if two people sleep there).
- 180 × 190 "Matrimoniale largo" added to the bed presets (not to the charts).
- altezza-tavolo: leg-space maths made explicit (table − top thickness − seat; 75−4−45 = 26 cm).
- Legal minimums: "in linea generale, salvo deroghe e regole locali" on bed pages; matrimoniale
  page explains the 2,55 m mountain exception and the 2024 "Salva casa" 2,40 m derogation
  (source `salva-casa-2024`).
- Thin hubs (bagno, porte-e-finestre, soggiorno) got a quick table + checks from their child
  pages; removed "finestre arriveranno presto".
- Feature ideas rated in the thread (wardrobe-distance calculator, bed comparison, chair-height
  check, door/sofa checker, 2D preview): none built, waiting for Ali.
