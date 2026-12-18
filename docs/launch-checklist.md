# quantomisura.com launch checklist (for Ali)

Made in Phase 6 (2026-12-15). Claude ran the launch QA on the live site; the results are at the
end. The steps below are **Ali's**. Do them in this order. The wp-admin Dashboard now has a box
**"QuantoMisura: launch status"** that shows most of these with ✅ / ⚠️.

## A. Before going public (blockers)

**Status 2026-12-18 (Phase 7, theme 0.8.0):** steps 1–5 are done or decided.
1 ✅ no static robots.txt in `public_html` (Ali checked; `readme.html` and `license.txt` deleted too).
The live robots.txt is the WordPress one; the Sitemap line appears only after step 6.
2 ✅ `info@` kept. 3 ✅ titolare = Ali Ahmad (Pakistan), also the named author with LinkedIn.
4 ✅ the 3 values stay as tool defaults (`status: default` in `content/sources.json`).
Step 9 (GSC): ✅ property submitted and verified by Ali; the theme now serves the verification file
`/google16c1481446bbde65.html`, so a deploy can't remove it. Adding the DNS TXT method too is safer.
**Steps 6–9 done 2026-12-18:** search engines allowed, CDN purged, GSC verified (HTML file) and
`wp-sitemap.xml` submitted (status green). Claude checked live: all 21 sitemap pages have
`max-image-preview:large` and no `noindex`; robots.txt ends with the Sitemap line; sitemap 200.
Step 10 ✅ Bing: imported from GSC (Ali, 2026-12-18). Still open: step 11 (IndexNow result in the
Dashboard box after ~1 day).
5 Ali's decision: the site makes **no public claim** about proofreading (neither done nor pending).
When a proofreader really checks the pages, name them with their credentials on the site.

1. **Delete the stray `robots.txt` in `public_html`** (Hostinger File Manager). It is a static
   file from the WordPress install. It hides the theme's own robots.txt, which also lists the
   sitemap. After deleting, https://quantomisura.com/robots.txt must end with
   `Sitemap: https://quantomisura.com/wp-sitemap.xml`.
2. **Create the mailbox `info@quantomisura.com`** (Hostinger > Emails). The contact, privacy and
   cookie pages already show this address. Send one test mail to it.
3. **Data controller name** (privacy "titolare"): send Claude your full name (or company name)
   and the city/country to show on the privacy page. Right now it only says "the site owner",
   which is weak for GDPR.
4. **Confirm or correct the 3 `TODO-VERIFY` values** (used by the "Ci sta?" tool), or say
   "keep as default, the user can change them":
   - passage at the foot of the bed: 70 cm good, 50 cm minimum (source only says 70 cm between
     bed and wardrobe);
   - bed frame bigger than the mattress: +10 cm width, +15 cm length (no source found);
   - max gap between mattress and bed base: 5 cm (source is a forum post).
5. **Italian proofreading of all 21 pages** (all are `review: pending`). Send them to the native
   proofreader. Claude applies the fixes in Git and marks each page `review: approved`.
   Never edit these pages in wp-admin: the next deploy overwrites them.
   Launching before proofreading is possible, but apply to AdSense only after it.

## B. Go public

6. wp-admin > Settings > Reading: **untick "Discourage search engines"** > Save.
   The theme then empties the LiteSpeed cache and pings all pages to IndexNow (Bing, Yandex…).
7. hPanel > Websites > quantomisura.com > **CDN: purge cache** (Hostinger CDN keeps its own copy).
8. Check on your phone: any page > View source shows **no** `noindex`;
   https://quantomisura.com/wp-sitemap.xml opens (it is 404 while search engines are blocked,
   that is normal).
9. **Google Search Console**: add the domain property `quantomisura.com` (DNS TXT record in
   Hostinger DNS), then Sitemaps > submit `wp-sitemap.xml`. Use URL Inspection > "Request
   indexing" on the home page and the 3 main pages (double bed, single bed, shower tray).
10. **Bing Webmaster Tools**: "Import from Google Search Console" (fastest). The sitemap comes
    with it. IndexNow needs no setting in Bing.
11. After about 1 day, open the Dashboard box: the IndexNow line should say result 200 or 202.

## C. AdSense, consent and GA4 (send the ids to Claude)

**On hold (Ali, 2026-12-18): do not connect AdSense yet.** Steps 12–18 wait until Ali says go.

12. **AdSense**: Sites > add `quantomisura.com`. Send Claude the publisher id `ca-pub-…`.
    Claude puts it in the theme: this adds the verification meta tag and the AdSense tag, which
    also brings Google's consent banner. Then click "Request review" in AdSense.
    Best time: after the proofreading, with 20+ pages live (we have 21).
13. **Consent (CMP)**: AdSense > Privacy & messaging > European regulations: create the message
    for quantomisura.com, language Italian, with "Manage options", and **Publish** it.
14. **Auto ads**: only **Anchor ads** on (mobile). **Vignette OFF**, in-page auto ads OFF.
15. **Ad units**: create 4 display units (after-tool, in-content, home, sidebar) and send Claude
    the 4 slot ids. Claude turns real ads on only after AdSense approves the site.
16. **ads.txt**: after approval, upload `ads.txt` to `public_html` with the line AdSense gives.
17. **GA4**: create a property + web stream for https://quantomisura.com, send Claude the
    `G-…` id. In GA4 turn Google Signals off.
18. After the `ca-pub` id is live, Claude re-checks: consent banner shows from an EU visit,
    Lighthouse mobile still ≥ 95, no console errors.

## D. Later / optional

- Branch protection on `main` (GitHub > Settings > Branches): require the CI checks.
- Real author: for now the brand "QuantoMisura" is the author (no fake person). Tell Claude if a
  real person with real experience wants to be named.
- Cloudflare: not needed now. If you add it, tell Claude (it must be named in the privacy page).

## QA results (live site, 2026-12-15, theme 0.6.0)

- All 21 pages return 200 on mobile, 1 `<h1>` each, meta description 116–153 chars,
  self-canonical, valid JSON-LD (Organization, WebSite, WebPage/CollectionPage, FAQPage,
  BreadcrumbList, Article, WebApplication). **0 console errors, 0 failed requests, 0 PHP notices.**
- Lighthouse mobile (home, double bed, shower tray, bedroom hub, table height, privacy):
  **performance 100, accessibility 100, best practices 100**, LCP 0.8–0.9 s, CLS 0, TBT ≤ 8 ms.
  SEO only loses points for `noindex` (search engines still blocked, expected).
- All 9 chart images and all 15 external source links work. http → https, www → non-www and
  missing trailing slash all redirect 301. Theme files (`/docs`, `/tooling`, PHP, `*.md`) are 403.
  `/wp-json/wp/v2/users` is blocked, author pages are 404.
- **Fixed in Phase 6 (theme 0.7.0):** `/feed/`, `/comments/feed/`, the empty
  `/category/uncategorized/` page and internal search `?s=…` were 200 (thin/empty pages);
  they are now 404. The empty grey "Pubblicità" boxes are hidden until real ads run. The
  LiteSpeed cache is emptied after each content sync and when search engines are allowed (so no
  page keeps the old `noindex`). New dashboard box "QuantoMisura: launch status".
- Not checkable yet: the consent banner and the AdSense tag cost (need the `ca-pub` id), the
  IndexNow key file on LiteSpeed (the key is made on the first ping after step 6; the route
  already reaches WordPress).
