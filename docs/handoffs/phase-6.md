# Handoff → Phase 6 (Launch QA, go public, Search Console/Bing, AdSense application)

From: Phase 5 thread "Build site Phase 5: ads and consent" (2026-12-14).
Ali's rules: one phase = one thread; each thread ends by writing the next handoff.
The next phase starts automatically once the previous PR is merged and this file is pushed.

## State right now
- Phase 5 PR #7 (branch `claude/project-thread-fvvbwh` → `main`), merged by Claude with green
  CI. Theme version **0.6.0**.
- **Nothing third-party loads yet.** In `inc/ads.php` → `qm_ad_config()` the publisher id
  (`client`), GA4 id (`ga4`) and slot ids are empty, and `QM_ADS_ENABLED` is `false`. The site
  still shows the empty reserved "Pubblicità" boxes (`QM_AD_PLACEHOLDERS` true).

## What Phase 5 built
- **`inc/ads.php`**: `qm_ad_config()` (filter `qm_ad_config`), with format checks
  (`ca-pub-` + 16 digits, `G-…`, slot = 6–12 digits). When `client` is set: the
  `<meta name="google-adsense-account">` tag, the `#qm-ads-config` JSON, the `ads.js` module,
  and the footer button **"Preferenze privacy"**. Real `<ins class="adsbygoogle">` units only
  when `ads` is true **and** that slot has an id (format `auto` + full-width on content slots,
  `vertical` on the sidebar). An unfilled `in-content` unit collapses (CSS `:has`).
- **`assets/js/ads.js`**: loads `adsbygoogle.js?client=…` on the first interaction (pointer,
  key, touch, scroll) or 3 s after `load`. That tag also delivers **Google's certified CMP**
  (AdSense > Privacy & messaging), which runs the TCF v2.2 API. AdSense reads TCF itself.
  Units are pushed only when shown (`getClientRects`) and within 600 px of the viewport.
  **GA4** loads only when TCF says purpose 1 + vendor 755 (Google) consent, or
  `gdprApplies === false`. It uses consent mode with analytics granted and ad storage, user
  data and personalisation denied, `allow_google_signals: false`, and
  `allow_ad_personalization_signals: false`. When consent is withdrawn later, it sends
  `consent update` denied. The privacy button calls `googlefc.showRevocationMessage`.
- **`inc/indexnow.php`**: the key lives in the option `qm_indexnow_key` (random, made on first
  use) and is served at `/<key>.txt`. After each content sync (the `qm_content_synced` action
  gives the changed page ids) a WP-Cron single event pings `api.indexnow.org`. When `blog_public`
  goes 0 → 1, all pages are pinged once. It pings only if the site is public and
  `wp_get_environment_type() === 'production'` and not localhost. The last result is in the
  option `qm_indexnow_last`. CLI: `wp qm indexnow [--all] [--dry-run]`.
- Cookie and privacy pages now name the "Preferenze privacy" button and the GA4 settings (still
  `review: pending`).
- Tests: `tests/unit/ads.test.js`. `tests/e2e/ads.spec.js` uses the cookie `qm_test_ads=1` and
  the mu-plugin `qm-test-ads.php`, which sets fake ids, and stubs every Google URL. Server spec:
  the IndexNow key file. `env-setup.js` checks the IndexNow dry-run payload.

## What Ali has to do (Phase 6 gate), with what Claude needs back
1. **AdSense publisher id** (`ca-pub-…`): add the site quantomisura.com in AdSense > Sites.
   Send the id to Claude; Claude sets `client` (meta tag + AdSense tag + CMP go live).
2. **CMP**: AdSense > Privacy & messaging > European regulations: create the message for
   quantomisura.com, language Italian, with the "Manage options" button, and **publish** it.
   Without a published message the EEA visitors get no consent banner (and limited ads).
3. **Auto ads settings** (AdSense > Ads > quantomisura.com): only **Anchor ads** on (mobile),
   **Vignette OFF**, in-page auto ads OFF. Ad units: create 4 display units (after-tool,
   in-content, home, sidebar) and send the slot ids. Claude turns on `QM_ADS_ENABLED` only after
   AdSense approves the site.
4. **GA4**: create a GA4 property + web stream for https://quantomisura.com. Send the measurement
   id `G-…`. In GA4, turn Google Signals off and set data retention as you like.
5. **ads.txt**: after approval, upload `ads.txt` to `public_html` (AdSense gives the line).
6. **Bing Webmaster Tools**: sign in at bing.com/webmasters, "Import from Google Search
   Console" (fastest), or add the site and verify by DNS. Submit
   `https://quantomisura.com/wp-sitemap.xml`. IndexNow then works by itself: there is no setting
   in Bing.
7. Still open from Phase 4: create the `info@quantomisura.com` mailbox; give the GDPR data
   controller name ("titolare"); the native Italian proofreading of all 21 pages; the 3
   TODO-VERIFY values; author (brand only for now); branch protection on `main`.

## Phase 6 scope (SPEC §10)
Launch QA on the live site (Hostinger + LiteSpeed Cache): all pages 200, no console errors,
Lighthouse mobile ≥ 95 on the live URLs (check the CMP + AdSense tag cost once the id is set),
canonical/robots/sitemap correct, the `/<key>.txt` key file works on LiteSpeed, and the CMP
banner shows from an EEA IP. Decide whether `QM_AD_PLACEHOLDERS` stays on before approval
(recommend **off** at launch, so there are no empty grey boxes). Then Ali unticks "Discourage
search engines" (this triggers the IndexNow ping for all pages) and submits the sitemap to GSC
and Bing. Apply to AdSense at about 15–20 pages. If Cloudflare is put in front, add it as a
processor in the privacy page.

## Notes for the next thread
- Local test env in the cloud container: the wp-env build fails there. Use plain containers
  (`dockerd --registry-mirror=https://mirror.gcr.io`, `wordpress:php8.2-apache` + `mariadb:11`
  + `wordpress:cli-php8.2`, the theme/mu-plugins/fixtures mounted as in `.wp-env.json`) and a
  `npx` shim that maps `npx wp-env run cli …` to `docker run … wordpress:cli-php8.2`.
  Composer needs `COMPOSER_ALLOW_SUPERUSER=1`, or else the PHPCS standards are not registered.
- Google CMP details used: `googlefc.callbackQueue` with `CONSENT_API_READY` and
  `__tcfapi('addEventListener', 2.2, …)` (developers.google.com/funding-choices/fc-api-docs).
