# quantomisura.com — rules for Claude Code

Italian "measurements" site (furniture, appliances, home) with a "Ci sta?" (will it fit?) tool on every page.
Money comes from Google AdSense. Owner: Ali (GitHub `6977980-hash`).

**Full spec: [docs/SPEC.md](docs/SPEC.md). Read it before any work.**

## How this repo deploys (important)

- This repo IS the WordPress theme. Hostinger Git auto-deploys branch `main` into
  `public_html/wp-content/themes/quantomisura`. **Anything merged to `main` goes live.**
- Never push or commit directly to `main`. Work on `dev` (or a feature branch), open a PR, and
  merge only when every CI check is green.
- Hostinger does not run any build. Everything the site needs must be committed as plain files
  (PHP, CSS, JS, JSON, SVG). No `node_modules`, no build output that is not committed.
- Files that must never be served publicly (`*.md`, `/docs`, `/tests`, `/content`, `/.github`,
  `package*.json`) are blocked by the theme's `.htaccess`. Keep that file working.

## Working with Ali

- Ali writes Roman Urdu/English. Reply in Roman Urdu/English, short and clear.
- When explaining, use English words for Italian terms; show the Italian keyword only in quotes
  or brackets, e.g. double bed ("misure letto matrimoniale"). The site itself is 100% Italian.
- Work one approved phase at a time (see SPEC "Phases"). Do not start a new phase without Ali's go.
- After each phase: say what changed, the PR link, and what Ali must check or click.
- **One phase = one thread.** Start by reading `docs/handoffs/phase-<N>.md`. Before the thread
  ends, write `docs/handoffs/phase-<N+1>.md` (state now, what was decided, open items, next scope,
  what Ali still has to do) and push it to `dev`.

## Non-negotiables

- **AdSense policy:** no ads near buttons/inputs of the tool, label every ad "Pubblicità", no
  vignette/full-screen ads, no wording that invites clicks on ads, no fake content.
- **Performance budget (mobile):** Lighthouse ≥ 95, LCP < 2.0 s, CLS < 0.05, INP < 200 ms.
  JS per page < 30 KB (gzipped), no jQuery on the front end, no external fonts, no page builder.
- **Ad slots reserve space** (fixed `min-height`) so ads never shift the layout.
- **One plugin only** (LiteSpeed Cache). Everything else (SEO tags, schema, sitemap tweaks,
  ad slots) lives in this theme. Ask Ali before adding any plugin.
- **Facts:** every standard size or rule on the site must have a source recorded in
  `content/sources.json`. Never invent numbers. If unsure, mark it `TODO-VERIFY` and tell Ali.
- **E-E-A-T honesty:** no fake authors, fake reviews, fake ratings or fake "experts".
- **Italian quality:** content drafted by Claude is flagged `review: pending` in its front matter
  until a native Italian proofreader approves it. Tell Ali which pages are pending.
- **Content source of truth is Git** (`content/`). The theme syncs it into WordPress pages.
  Never tell Ali to edit those pages in wp-admin; edits there get overwritten.
- **Zero errors:** no PHP warnings/notices, no browser console errors, no broken links, valid HTML.

## Commands (once Phase 0 is done)

- `npm test` — calculation unit tests (node:test)
- `npm run check` — PHP lint, PHPCS, JS type check (tsc --checkJs), HTML/links checks
- `npm run e2e` — WordPress in Docker (wp-env) + Playwright + Lighthouse CI
