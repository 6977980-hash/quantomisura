# Handoff → Phase 8 (go public, AdSense ids, then ads on)

From: Phase 7 thread "Add owner details and trust signals" (2026-12-18). Theme **0.8.0**.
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
- Mailbox stays `info@quantomisura.com`.
- **Proofreading: never say on the site that it is done or that it is pending.** Front matter
  `review: pending` stays internal only (never printed). When a real proofreader checks the
  pages, show "reviewed by <name> + credentials" (then set `review: approved`).
- No city given; the site says "Pakistan" only.

## Facts checked
- **Search Console:** Ali submitted the site in GSC and had pasted the HTML verification tag
  into the head by hand; on 2026-12-18 the live `<head>` had **no** `google-site-verification`
  tag (a manual edit is overwritten by the next deploy). The theme now prints it from
  `content/site.json` → `verification.google` (and `verification.bing` → `msvalidate.01`) on the
  home page only; the wp-admin launch widget has a "Search Console" line. Fill the token when
  Ali sends it (or skip if his GSC property is a DNS-verified Domain property).
- Live https://quantomisura.com/robots.txt (2026-12-18) is the WordPress virtual one
  (no static file). It has no Sitemap line because "Discourage search engines" is still on;
  `qm_robots_txt()` adds AI agents + Sitemap once `blog_public` = 1.

## Open items (Ali) — docs/launch-checklist.md
- B6–B11: untick "Discourage search engines", purge Hostinger CDN, GSC + sitemap, Bing import.
- C12–C17: AdSense `ca-pub`, CMP message, auto ads anchor only, 4 slot ids, ads.txt, GA4 `G-…`.
- Possible GDPR note: a non-EU controller may need an EU representative (art. 27) unless the
  processing is occasional/low risk. Claude flagged it; Ali decides (legal advice is his call).

## Phase 8 scope (when Ali sends things)
- After B6: confirm robots.txt ends with `Sitemap: https://quantomisura.com/wp-sitemap.xml`,
  no `noindex`, sitemap 200.
- `ca-pub` / GA4 ids into `qm_ad_config()`, bump version, live checks (consent banner from an
  EU visit, Lighthouse mobile ≥ 95, 0 console errors).
- After AdSense approval: slot ids, `QM_ADS_ENABLED` true, CLS < 0.05 with real ads.
- Then more pages from the page map (frigorifero, lavatrice, …).
