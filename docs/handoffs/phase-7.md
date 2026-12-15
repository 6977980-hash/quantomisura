# Handoff → Phase 7 (go live: ids in, AdSense review, then ads on)

From: Phase 6 thread "Build site Phase 6: launch checks" (2026-12-15).
Ali's rules: one phase = one thread; each thread ends by writing the next handoff.
The SPEC phase table ends at 6. Phase 7 is the post-launch phase: it starts when Ali sends ids or
proofreading fixes, not by itself on a timer.

## State right now
- Phase 6 PR (branch `claude/project-thread-vovgku` → `main`), theme **0.7.0**.
- Launch QA done on the live site; results and **Ali's full step list** are in
  `docs/launch-checklist.md` (also in the project files `phase-6/launch-checklist.md`).
- Search engines are still blocked ("Discourage search engines" ticked) until Ali does step B6.
- Still no third-party code: all ids empty in `inc/ads.php` → `qm_ad_config()`,
  `QM_ADS_ENABLED` false.

## What Phase 6 changed
- `inc/setup.php` `qm_redirect_thin_archives()`: feeds (all), category/tag/taxonomy archives,
  post type archives, blog index and internal search now return 404 (HTML content type), like
  author/date archives before. Test: `server.spec.js` "feeds, archives and internal search are 404".
- `inc/ads.php`: `QM_AD_PLACEHOLDERS` default is now **false** (no empty grey boxes on the live
  site). The e2e mu-plugin `qm-test-ads.php` turns it on for tests, unless the cookie
  `qm_test_placeholders=0` (test "launch default" in `ads.spec.js`).
- `templates/page-misura.php`: the `.qm-aside` column is printed only when the sidebar slot has
  output.
- New `inc/launch.php`: `do_action( 'litespeed_purge_all' )` after each content sync and on any
  `blog_public` change; admin dashboard widget **"QuantoMisura: launch status"** (search engine
  visibility, stray static robots.txt / ads.txt in ABSPATH, AdSense/GA4/slot ids, IndexNow key
  URL + last ping, content sync version, count of `review: pending` pages).

## QA notes
- Lighthouse on the live site from the cloud container: the Lighthouse-launched Chrome gets 403
  from the agent proxy. Work-around: start Chromium with Playwright
  (`chromium.launch({args:['--remote-debugging-port=9333']})`, keep it open) and run
  `lighthouse <url> --port=9333`.
- `https://www.bosettiegatti.eu/…` fails through the container proxy (TLS tunnel closes) but
  loads fine from outside (checked with WebFetch). Not a broken link.
- `readme.html` and `wp-login.php` are WordPress core files at the root (outside the theme); fine.

## Open items (Ali) — see docs/launch-checklist.md
1. Delete the stray static `public_html/robots.txt` (no Sitemap line, hides the theme one).
2. Create `info@quantomisura.com`.
3. Data controller ("titolare") name + city for the privacy page.
4. The 3 `TODO-VERIFY` values in `content/sources.json` (bed-foot-passage, bed-frame-allowance,
   mattress-tolerance).
5. Native Italian proofreading of the 21 `review: pending` pages.
6. Untick "Discourage search engines", purge Hostinger CDN, submit sitemap in GSC, import to Bing.
7. AdSense publisher id, CMP message published, auto ads anchor only / vignette off, 4 slot ids,
   GA4 id, ads.txt after approval.
8. Branch protection on `main` (optional).

## Phase 7 scope (when Ali sends things)
- Put the `ca-pub` id (and GA4 id) in `qm_ad_config()`, bump version, deploy. Then on the live
  site: consent banner from an EU visit, AdSense tag loads after interaction, Lighthouse mobile
  ≥ 95 with the tag, 0 console errors.
- Apply proofreading fixes, set `review: approved` per page, bump version.
- Write the titolare name into `content/pages/privacy-policy.md` (and cookie page if needed).
- Update the 3 TODO-VERIFY values once Ali decides.
- After AdSense approval: slot ids in, `QM_ADS_ENABLED` true, check CLS < 0.05 with real ads.
- After launch: GSC coverage check after ~1 week, then SPEC §12 ideas (more pages first:
  frigorifero/lavatrice etc. from the page map).
