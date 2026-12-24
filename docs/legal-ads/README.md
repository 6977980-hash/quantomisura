# Legal pages for when ads start

`cookie-policy.md`, `privacy-policy.md`, `disclaimer.md` and `termini-e-condizioni.md` here are the full
texts for the AdSense phase (consent banner from Google's CMP, "Preferenze privacy" button, Google AdSense, GA4 after consent).

The live pages in `content/pages/` describe only what runs today (no ads, no analytics, no
third-party cookies; audit 2026-12-18, G-01).

In the same PR that sets the AdSense publisher id in `inc/ads.php`:
1. copy these four files over the files with the same name in `content/pages/`
   (keep the front matter of the live files if it changed);
2. check that GA4 is listed only if a GA4 id is set;
3. bump the theme Version in `style.css`.
