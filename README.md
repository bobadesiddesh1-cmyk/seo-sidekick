# SEO Sidekick — Free On-Page & SERP Toolkit

The free **SEO Minion replacement**. Seven daily SEO checks in one toolbar icon:
broken links, on-page analysis with word count, AI/GEO readiness, technical
indexability, hreflang validation, dofollow/nofollow highlighting, and a live
pixel-width title/meta preview. It opens as a **docked side panel** so the page
stays visible next to it.

**Zero account · zero paywall · zero sign-in.** Everything runs on your device.
The only network requests the extension ever makes are ones *you* explicitly
trigger: the link/hreflang checks and the robots.txt / sitemap fetches on the
AI/GEO and Tech tabs. No analytics, no
telemetry, no remote config, no sign-in.

---

## What's new in v3.3: welcome page and feedback

- **Welcome page.** Opens once on first install (not on updates): pin the icon, start with Overview, check AI search, then audit a whole site or a core update. It runs inside the extension and makes no requests.
- **One-time rating card.** From the 5th finished audit, Overview shows "Is SEO Sidekick useful?" with **Rate it** (opens the store's reviews page) and **Not now**. Either button retires it for good. It is shown to everyone the same way. Only a count of audits and the answer are kept, in `chrome.storage.local` (`shared/nudge.js`).
- **Uninstall feedback.** When the extension is removed, Chrome opens a one-question page on buildwithsiddesh.com (`chrome.runtime.setUninstallURL`). The extension sends nothing; the link carries only the version number. Answering is optional and anonymous.
- **New store summary line** in the manifest: top fixes with code, AI search and crawler checks, page speed, and which pages a core update hit.

## What's new in v3.2: core update impact report

**v3.2.1:** new icon and colours (navy, pale blue and cyan) to match [buildwithsiddesh.com](https://www.buildwithsiddesh.com/). Features are unchanged.

See which parts of your site a Google core update hit, using your own Search Console data. Open it from the ⋯ menu (**Core update impact**) or the new tab on the Site audit page.

1. **Pick the update** (March, May, November or December 2026, or custom dates). SEO Sidekick works out two windows of the same length: after starts the day after the update began (its first day is partial) and runs to the latest Search Console data, up to 28 days; before is the same number of days ending the day before the update. It warns when the update is still rolling out, when the data window is short, or when the before window overlaps an earlier update.
2. **Export from Search Console**: Performance → Date → Compare → Custom with the dates shown, then Export → Download CSV. Drop in the ZIP, its Pages.csv, or two single-period exports.
3. **The report**: clicks, impressions, average position and pages lost, gained or steady (a change of 25% or more, among pages with at least 10 clicks); the folders or page types that moved; and the pages that lost or gained most.
4. **What the losing pages share**: the 50 pages that lost most and the 50 that gained most are fetched and checked (server HTML, like the Site audit). A trait counts as a *likely cause* only when it is much more common on the losers (at least 20% of them, 15 points more and nearly twice as often as on the winners). Something just as common on pages that gained is marked *unlikely*. Losing pages that now error, redirect or are noindex are listed separately as technical drops.
5. **In the side panel**, a page that lost or gained shows its before and after numbers on Overview, with the likely reasons found on it.

The file is read in the browser and the result is kept in `chrome.storage.local` (last 5 sites); **Remove this data** deletes it.

## What's new in v3.1: up-to-date Google rules

- **FAQ rich results**: Google stopped showing them for all sites on 7 May 2026. FAQ markup is now reported as valid but with no rich result, and FAQ fixes are low priority.
- **Retired rich results** are flagged instead of reported as eligible: Course info, Estimated salary, Learning video, Special announcement, Vehicle listing, ClaimReview and Practice problem. Dataset markup is noted as Dataset Search only.
- **Online-only events** are marked as not eligible for Event rich results.
- **New checks**: HTML over Googlebot's 2 MB limit, a noindex that JavaScript adds or removes, and a robots meta tag that ends up outside `<head>`.
- **Fewer false alarms**: a company named inside other markup (for example a course provider) is no longer flagged as a broken Organization entry, and a review nested in a product no longer needs `itemReviewed`.
- Up-to-date AI crawler names, a refreshed privacy policy (linked from the ⋯ menu) and new store screenshots.

## What's new in v3.0: a redesigned panel

- **Four views instead of ten tabs**: Overview, Audit, Crawl and AI search. Every view fits one side-panel screen; each tool sits in a collapsible section with its status in the header and starts only when opened.
- **Overview**: a page-vitals strip (status, indexable, canonical, % server-rendered, LCP), a 0–100 score with category bars (the formula is one tap away), and the fixes as one line each with filters. A tap opens the fix with its code.
- **Mark done / Ignore**, remembered per site on this device.
- **Live Core Web Vitals** (LCP, INP, CLS) for this visit, with fixes for the largest-paint element (Crawl › Speed).
- **AI search view**: eligibility for AI Overviews and AI Mode, and which AI companies' crawlers robots.txt lets read the page (search, on request, training).
- **Share sheet** for the client report, email, developer tickets, spreadsheet and plain-text plan; a ⋯ menu with site audit, re-run and a System/Light/Dark theme; Alt+Shift+S opens the panel.

## What's new in v2.1: recommendations that think like an SEO

- **Canonical intelligence** (`shared/seo-intel.js`): URL parameters are classified (tracking, session, pagination, sorting/display, filters, search, variants, content-selecting). A canonical that drops tracking, sorting or page-1 parameters is recognised as correct. Real mistakes are flagged: page N canonicalised to page 1, inner page → homepage, staging/preview domains, http canonicals, tracking parameters inside the canonical, dropped content parameters. The canonical target is fetched and checked for redirects, errors, noindex and chains.
- **Context-aware rules**: noindex on cart, search and filtered pages is treated as expected; snippet advice is skipped on paginated, search and utility pages; title/description length uses pixel widths and is low priority (not a ranking factor); multiple H1s are low priority.
- **Page-type awareness**: AI/GEO content advice (author, dates, citations, summaries) only appears where it makes sense, e.g. articles, not category or cart pages.
- **AI crawlers**: search/citation crawlers are separated from training-only crawlers; blocking training is treated as a legitimate choice.
- **Up-to-date schema facts**: FAQ rich results are limited to government/health sites, How-to rich results and the sitelinks search box are retired.

## What's new in v2.0

- **Before/after history**: every Fixes-tab audit is saved on your device. The next check of the same URL shows what was fixed, what's new and the issue trend.
- **Hand off**: a printable client report (Save as PDF / HTML), a jargon-free client email, and one dev ticket per fix with acceptance criteria (Markdown or Jira CSV).
- **Content behind clicks** (Render tab): load-more buttons, accordions and tabs that load on click, links with no real URL, all highlighted on the live page.
- **Crawler view** (Render tab): fetches the page as Googlebot, Bingbot, GPTBot, OAI-SearchBot, ClaudeBot and PerplexityBot and compares each with your browser (blocks, bot-only noindex, redirects, content/title/canonical parity).
- **Site audit** (`bulk/bulk.html`, opened from the Fixes tab): up to 500 pages from a sitemap or a URL list, with site-wide duplicates, a top-issues view and CSV exports.

## Install (load unpacked)

1. Clone or download this folder.
2. Open `chrome://extensions` in Chrome (or any Chromium browser).
3. Toggle **Developer mode** on (top-right).
4. Click **Load unpacked** and select the `seo-sidekick/` folder.
5. Pin **SEO Sidekick** to your toolbar. Click the icon on any page.

No build step. No npm. No bundler. It loads exactly as-is.

---

## The seven modules

Clicking the toolbar icon opens SEO Sidekick as a **docked side panel** on the
right — big and full-height, with the page still visible beside it. The panel
**follows the active tab**: switch tabs or navigate, and it re-analyzes the new
page automatically.

Switch between seven tabs. **Every tab runs automatically** — there are no "run"
buttons: the moment you open a tab it analyzes the current page (the AI/GEO and
Tech tabs run on first open and cache the result; each has a small ↻ Refresh to
re-run). Tab switching is instant.

### 1 · Links — Broken Link Checker
Click **Scan this page for broken links**. The extension collects every
same-document `<a href>` (relative URLs resolved, duplicates removed, and
`mailto:`/`tel:`/`javascript:`/`#`-only anchors skipped), caps at 300 links in
DOM order (truncation is noted in the UI), and checks each one:

- The links are collected from the page, then checked **from the background
  service worker** (which has host permissions and therefore bypasses CORS), so
  **external** links get real HTTP statuses — not "Unknown (CORS)". Each check is
  **HEAD first**, falling back to **GET** when a server rejects HEAD (405/403/501)
  or the HEAD errors. Links are checked anonymously (no cookies sent), i.e. the
  way a crawler sees them.
- **6 concurrent requests**, the rest queued; **8s timeout** each via
  `AbortController`; one bad URL never hangs the batch (`Promise.allSettled`).
- **Classification:** 2xx = OK (hidden by default), 3xx / `response.redirected` =
  Redirect (final destination shown; a second hop is detected and labelled
  "2+ redirect hops"), 4xx/5xx/timeout/network error = Broken (red).
- Results table sorts broken-first, shows status, anchor (truncated to 60 chars),
  URL, and internal/external type. **Click any row** to open the URL in a new tab.
  **Export CSV** writes every checked link (RFC-4180 quoted, UTF-8 BOM for Excel).

### 6 · On-Page — On-Page Elements Analyzer
Runs **automatically** when you open the panel. Reads the current page's on-page
SEO elements directly from the DOM and reports them at a glance:

- **Word count (main content only)** — the headline figure counts the words in
  the page's **main content region**, not the whole page. It first looks for a
  real content root — `<main>`, `[role="main"]`, or `<article>` — and if none
  exists, it picks the block that holds the most paragraph text (a light
  Readability-style density heuristic). Within that root it counts visible `<p>`
  paragraph text while **excluding boilerplate**: `<nav>`, `<header>`, `<footer>`,
  `<aside>`, `<form>`, ARIA landmark roles (navigation/banner/contentinfo/…), and
  elements whose class/id look like nav, menu, sidebar, footer, header,
  breadcrumb, comments, cookie/consent, share/social, related, newsletter, etc.
  The card shows which region it counted from. Secondary references are also
  shown: paragraph count, heading words, reading time (~200 wpm), and a "whole
  page" figure (all body text) so you can see how much boilerplate was excluded.
  Tokenization uses Unicode letter/number matching, so accented and non-Latin
  scripts count correctly and contractions/hyphenated terms count as one word.
- **Title** and **meta description** with character lengths (color-coded against
  common length guidance).
- **Headings outline** — the H1–H6 count grid **plus the full heading structure**
  in document order, indented by level, so you can see the whole outline at a
  glance. Flags a missing/duplicate H1 and any **skipped level** (e.g. H2 → H4).
- **Links inventory** — total / unique / internal / external / nofollow counts,
  plus the **full list** of links (URL + anchor text) split into Internal /
  External tabs; links with no anchor text are flagged. Export **all links** or
  just **links without anchor text** to CSV.
- **Images inventory** — image / without-`alt` / empty-`alt` / without-`title`
  counts, plus the **full list** with a **thumbnail** and URL for each, split into
  Without alt / With alt tabs, each tagged with alt/title status. Export **all
  images** or just **incomplete** ones (missing alt or title) to CSV.
- **Indexability** — canonical (with a self-match indicator), meta robots
  (flags `noindex`), viewport, `lang`, and charset.
- **Social tags** — `og:title` / `og:description` / `og:image` and
  `twitter:card` presence.
- **Structured data (schema.org)** — detects all three formats: **JSON-LD**,
  **Microdata** (`itemscope`/`itemtype`), and **RDFa** (`typeof`/`vocab`). For
  JSON-LD it lists each item's `@type` and its properties, flags **invalid
  JSON-LD** blocks, and runs a light **validation** — warning when a common type
  is missing a recommended property (e.g. "Article is missing recommended
  property author", "Product is missing offers"). Nested items (`@graph`,
  `mainEntity`, `itemListElement`, offers, etc.) are walked too. **Each JSON-LD
  block has a download icon** to save its raw JSON as a `.json` file, plus an
  "Export all schema" button.
- **Export CSV** writes every metric for the page, including the schema formats,
  types, item counts, and validation warnings.

### 9 · Tech — Technical & Indexability
Runs automatically when you open the tab — a crawlability/indexability audit that
reads what DOM-only tools miss, the **response headers**:

- **"Will Google index this?" verdict** — one clear answer combining HTTP status,
  the **`X-Robots-Tag` response header**, meta robots, canonical, and the
  robots.txt rule for this path. Hard blockers (noindex, non-200) vs. soft caveats
  (robots.txt disallow, canonical to another URL) are separated.
- **Response headers** — status, `X-Robots-Tag`, `content-type`, cache, encoding,
  server, HSTS/CSP/X-Frame — the headers most on-page extensions ignore.
- **robots.txt** — status, rule count, declared **sitemaps**, and whether
  Googlebot is allowed for the current path.
- **XML sitemap** — finds the sitemap (from robots.txt or `/sitemap.xml`), reports
  whether it's a **sitemap index** or URL set, the URL count, and **whether the
  current page is listed** in it.

### 8 · AI/GEO — AI Search / GEO Readiness
Runs automatically when you open the tab — the differentiator for the AI-search
era. On-device except for fetching the site's own `robots.txt`/`llms.txt`.

- **AI crawler access** — reads `robots.txt` and reports, for the current path,
  whether each major AI crawler is **allowed or blocked**: `GPTBot`,
  `OAI-SearchBot`, `ChatGPT-User`, `ClaudeBot`, `Claude-Web`, `PerplexityBot`,
  `Google-Extended`, `Applebot-Extended`, `CCBot`, `Bytespider`, `Amazonbot`,
  `Meta-ExternalAgent` — plus whether an **`llms.txt`** file exists. (Full
  longest-match robots semantics with `*`/`$` wildcards and UA-group fallback.)
- **AI extractability score** (0–100 + letter grade) — how quotable the page is
  for AI answers: answer-first structure, **question-style headings**, lists/
  tables, a **TL;DR/summary**, **FAQ/HowTo schema**, author + dates (E-E-A-T),
  outbound citations, concrete stats, and short paragraphs. Each missing signal
  comes with a one-line fix.
- **Keyword density** — top words and **2- and 3-word phrases** (stopword-filtered)
  from the **main content**, with density %, and whether your top term appears in
  the title / H1 / meta.
- **Readability** — Flesch reading ease + grade level, average sentence length,
  and an approximate passive-voice count.

### 7 · Speed — PageSpeed Insights
Click **Run test** to fetch a Lighthouse report for the current page from
Google's public **PageSpeed Insights (PSI) API**, with a **Mobile / Desktop**
toggle. It shows:

- The big **Performance score** (0–100, color-coded), plus the **Accessibility**,
  **Best Practices**, and **SEO** category scores.
- **Lab data** (Lighthouse): LCP, CLS, TBT, FCP, Speed Index, TTI — each with a
  pass/average/fail dot.
- **Real-user data** (Chrome UX Report / CrUX, 28-day) when the URL has enough
  traffic: LCP, INP, CLS, FCP and an overall Fast/Average/Slow rating. Pages
  without enough field data show a clear note (lab data still applies).
- An optional **Google API key** field (stored locally) to raise the rate limit
  for heavy use — keyless works for occasional checks.

> **Privacy note.** This is the one feature that talks to a third party: when you
> click Run test, the current page's **URL is sent to Google's PSI API** (that's
> how the test works). It's only ever sent on that click — never automatically —
> and only public http(s) URLs can be tested (local, private, and browser pages
> are blocked in the UI). Nothing else leaves your device.

### 2 · Hreflang — Hreflang Validator
Runs **automatically** when you open the popup (no button). It reads the current
page's `<link rel="alternate" hreflang="…">` tags directly from the DOM and
validates:

- **(a)** the language value against a real **184-entry ISO 639-1 list** (plus a
  2-letter ISO 3166-1 region shape and the literal `x-default`) — real membership,
  not just regex shape;
- **(b)** the href is an absolute URL;
- **(c)** **reciprocity** — each target's HTML is fetched and checked for a
  hreflang tag pointing *back* to this page ("missing return tag" if not);
- **(d)** the page has a **self-referencing** hreflang tag;
- **(e)** **duplicate** hreflang values across tags.

Each tag gets ✓/✗ per check and a plain-English issue description. A page with no
hreflang tags shows a clean **"No hreflang tags found"** empty state — not an
error. Cross-origin targets that block CORS are reported as "CORS — unverified"
(a soft warning, since the tag may still be correct — we just can't read the
remote HTML from the browser).

### 3 · Highlight — Dofollow/Nofollow Highlighter
Flip the toggle to outline every link on the page. The outline reads on **two
axes** so you interpret color + style together:

| | Internal (solid) | External (dashed) |
|---|---|---|
| **Dofollow** (green) | solid green | dashed green |
| **Nofollow** (red) | solid red | dashed red |

`nofollow` covers `rel` containing `nofollow`, `sponsored`, or `ugc`. Styling is a
**single injected stylesheet + classes** (never per-element inline styles) for
performance, and toggling off removes the style and classes so the page is
visually identical to the original — non-destructive, no DOM wrapping.

A draggable, dismissible **legend** (Shadow DOM, dark-mode aware) floats on the
page, and **live counts** (total / dofollow / nofollow / internal / external)
update in the popup and legend as you scroll or the DOM changes
(MutationObserver, debounced 400ms).

### 5 · Preview — Pixel-Width SERP Snippet Preview
Auto-populates the current tab's `<title>` and `meta[name=description]`, both
live-editable. As you type it renders a **pixel-accurate mock Google result card**
(Shadow DOM, favicon + URL breadcrumb + title + description, dark-mode aware) and
shows:

- **Pixel width** (primary) via a hidden canvas + `measureText()`, with **char
  count** as a secondary reference.
- A **live width bar**: green under the limit, amber near it (≥90%), red over,
  with a marker at the truncation point.
- **Title** limit ≈ 580px (desktop). **Description** shows **both** desktop
  (≈920px) and mobile (≈680px) truncation guides. The mock card truncates the
  text exactly where the pixel limit falls and inserts a `…`.
- **Copy** buttons for the edited title and meta.

> **Font note (approximation).** Google's exact SERP font stack isn't public. We
> approximate it with `20px arial` (title) and `14px arial` (description) via
> canvas `measureText()`. Widths are very close but treat them as guidance, not
> a pixel-perfect guarantee — this is documented in `DECISIONS.md`.

---

## Privacy

The single reason this exists: the incumbent put its free tier behind a paywall.
SEO Sidekick collects **nothing**. It has no account system, no server, no
analytics, and makes **no** network request except:

1. the link-check / hreflang-target fetches you explicitly trigger, and

Permissions requested: `storage` (local history + preferences only), `activeTab`
and `scripting` (to inject the on-demand tools when you click a button), and
`host_permissions` for all sites — this is required **only** so the Broken Link
Checker's background worker can fetch the link targets you ask it to check
(browsers block cross-origin checks from the page itself via CORS). It is used
solely for the checks you explicitly trigger; nothing is fetched in the
background on its own, and nothing is sent anywhere. The only persistent content
script runs on Google search result pages, purely for the "Viewing as" badge and
reading the current query.

---

## Acceptance tests (walkthrough)

1. **Loads clean.** Load unpacked → open the popup on any normal page and on a
   `google.com/search?q=…` page → no console errors.
2. **Module 1.** Open a page with a known 404 link and a working link → Scan →
   the 404 is flagged red, the working link is hidden (counted as OK), CSV export
   downloads with correct quoting. On a page with a redirecting link the redirect
   destination (and 2+ hop label where applicable) is shown.
3. **Module 2.** On a page whose alternates are missing a return tag → the tag is
   flagged with a plain-English message. On a page with no hreflang tags → clean
   "No hreflang tags found" empty state, not an error.
4. **Module 3.** Toggle on → internal/external and dofollow/nofollow links are
   visually distinguishable by outline color + style, counts update live as you
   scroll → toggle off → the page looks identical to the original.
6. **Module 5.** Type a long title → the pixel bar goes amber then red at the
   correct truncation point, the mock card updates live and truncates with `…`,
   and the copy buttons work.
7. **Module 6.** Open the popup on a content page → the On-Page tab shows a word
   count driven by the page's `<p>` text (nav/menu/script text excluded), correct
   H1–H6 counts, image alt stats, canonical/robots, and JSON-LD types; CSV export
   downloads every metric.
9. **Tabs.** All seven tabs switch instantly with no re-scan.

---

## File structure

```
seo-sidekick/
├── manifest.json                 MV3 manifest (storage, activeTab, scripting, host_permissions)
├── background.js                 service worker — scripting-injection orchestration
├── content/
│   ├── highlighter.js            Module 3 — link highlight styling + legend (injected)
│   ├── render-highlighter.js     Render tab — outlines JS-only content on the live page
│   └── click-scan.js             Render tab — content behind clicks
├── report/                       printable client report page
├── bulk/                         site audit page (sitemap / URL list) + core update impact view
├── welcome/                      first-run page, opened once on install
├── inject/
│   ├── link-checker.js           Module 1 — self-contained injected function
│   ├── hreflang-checker.js       Module 2 — self-contained injected function
│   ├── onpage-analyzer.js        Module 6 — on-page elements + word count
│   ├── content-analyzer.js       Module 8 — GEO extractability + keyword density + readability
│   └── snippet-reader.js         Module 5 — reads title/meta from active tab
├── popup/
│   ├── popup.html / popup.css / popup.js   5-tab shell + router
│   └── tabs/                     links.js, onpage.js, ai.js, tech.js, speed.js, hreflang.js, highlight.js preview.js
├── shared/
│   ├── storage.js                chrome.storage.local promise wrapper + history
│   ├── csv.js                    RFC-4180 CSV builder + download
│   ├── iso-languages.js          full 184-entry ISO 639-1 list + validator
│   ├── pixel-measure.js          canvas measureText helpers
│   ├── reco-rules.js / recos.js  recommendation engine (rules + renderer)
│   ├── history.js                before/after audit history per URL
│   ├── nudge.js                  one-time rating card (audit count, on-device)
│   ├── handoff.js                client report, client email, dev tickets
│   ├── botview.js                crawler view (Googlebot & AI bots vs browser)
│   ├── gsc-import.js             reads Search Console exports (ZIP / CSV) on-device
│   └── impact.js                 core update analysis + per-page lookup for the panel
├── icons/                        16 / 32 / 48 / 128 PNGs
├── DECISIONS.md                  engineering decisions & defaults
└── README.md
```

---

## Chrome Web Store listing draft

**Title:** SEO Sidekick — Free On-Page & AI SEO Toolkit

**Summary (132 chars):**
> Free, no account. Broken links, on-page analyzer, AI/GEO readiness, indexability, hreflang, link highlighter & snippet preview.

**Description:**
> **Free, no account, no sign-in.**
>
> SEO Sidekick puts eight daily SEO checks behind one toolbar icon, with nothing
> to sign up for and no analytics. Everything runs locally in your browser.
>
> • **Broken Link Checker** — scan up to 300 links from the background worker
>   (real statuses for external links), redirect detection, sortable results, CSV.
> • **On-Page Analyzer** — title, meta, full heading outline, link & image
>   inventories, schema validation with per-block export, and a main-content word
>   count that ignores nav/header/footer/sidebars.
> • **AI / GEO Readiness** — AI-crawler access audit (GPTBot, ClaudeBot,
>   PerplexityBot, Google-Extended…), an AI extractability score, keyword density
>   and readability. Built for the AI-search era.
> • **Technical & Indexability** — a "Will Google index this?" verdict from the
>   X-Robots-Tag header + meta robots + canonical + robots.txt, plus a sitemap check.
> • **Hreflang Validator** — real ISO 639-1 code validation, self-reference and
>   duplicate detection, and return-tag reciprocity checks with plain-English fixes.
> • **Dofollow/Nofollow Highlighter** — outline every link by follow status and
>   internal/external scope, with live counts and a draggable legend.
> • **Pixel-Width Snippet Preview** — pixel-accurate title/meta widths with
>   desktop + mobile truncation points and a live Google-style preview card.
>
> No analytics. No telemetry. No sign-in. Built for SEO professionals who want a
> fast, private on-page + AI-search toolkit — for free.
