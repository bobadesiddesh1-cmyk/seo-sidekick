# Chrome Web Store: submission guide (v3.1.0, copy-paste ready)

Everything to paste into the Chrome Web Store developer dashboard, in dashboard order.
Dashboard: https://chrome.google.com/webstore/devconsole → SEO Sidekick.

## 1. Package
Click **Package → Upload new package** and choose the packaged zip (manifest.json at the zip root; build it with the command at the end of this file).
- Version 3.1.0 (the store needs it higher than the live version; it is).
- No new permissions compared with 3.0, so you won't get a permission warning.

## 2. Store listing

**Name:** keep as is (it comes from the package: "SEO Sidekick — Free On-Page & AI SEO Toolkit").

**Summary** (129 of 132 characters)
```
Free, private page audit in a side panel: a score, top fixes with code, crawler and AI search checks, Core Web Vitals and schema.
```

**Description**
```
SEO Sidekick checks the page you are on and tells you what to fix first, with the code to fix it. It opens in Chrome's side panel, so the site stays in view. No account, no sign-up, no data collected.

Four views, each fits on one screen:

Overview
A score out of 100 across crawling, on-page, speed and AI search, with every issue sorted by impact. Open an issue to see what is wrong, why it matters, the current and recommended value, and code you can copy. Mark fixes done or ignore them, and see what changed since your last check.

Audit
Search snippet preview with pixel widths, titles and meta descriptions, headings, images and links, structured data with corrected JSON-LD, hreflang, and a link highlighter.

Crawl
Indexability (status code, robots rules, canonical, sitemap), Core Web Vitals measured live, server HTML compared with the page after JavaScript runs, content hidden behind buttons and tabs, and whether crawlers get the same page as a normal visitor.

AI search
Whether the page can appear in AI answers, which companies your robots.txt lets in to search, fetch or train, and content changes that make your content easier to quote.

Also included
• Site audit: check up to 500 pages from a sitemap or a URL list, and export to CSV.
• Share: a client report (PDF or HTML), a plain-language email, or developer tickets with acceptance criteria.
• Kept up to date with Google's current rules, including retired rich results such as FAQ.
• Optional writing help from the language model built into Chrome, which runs on your device.

Privacy
Nothing is sent to the developer or to any other company. Checks go straight from your browser to the site you are auditing, and your history stays on your device.

Built by BuildWithSiddesh: https://www.buildwithsiddesh.com/
```

**Category:** Developer Tools · **Language:** English

**Screenshots:** delete all old ones, then upload these five, in this order:
1. `store/screenshots/01-overview.jpg`
2. `store/screenshots/02-fix-detail.jpg`
3. `store/screenshots/07-ai-search.jpg`
4. `store/screenshots/03-crawler-view.jpg`
5. `store/screenshots/05-speed.jpg`

**Small promo tile (440×280):** `store/promo-small-440x280.jpg` (unchanged; re-upload only if it is missing).
**Marquee promo tile (1400×560):** replace it with `store/promo-marquee-1400x560.jpg` (new design).

**Website:** https://www.buildwithsiddesh.com/

## 3. Privacy

**Single purpose**
```
SEO Sidekick is a single-purpose SEO audit tool. When the user opens it on a web page, it inspects that page (and the site's robots.txt and sitemap) and reports what to fix and how: indexability, on-page elements, structured data, page speed, rendering, links, hreflang and readiness for AI search.
```

**Permission justifications**

activeTab
```
Reads the page the user is viewing when they open the side panel, to run the audit (title, meta tags, headings, links, images, structured data and speed timings).
```

scripting
```
Injects the audit scripts into the current page on demand to read its DOM, measure Core Web Vitals and outline elements the user asks to highlight. Nothing is injected until the user opens the panel or runs a check.
```

storage
```
Keeps the user's preferences, the audit history of pages they checked, and issues they marked as done or ignored, on their own device only. Nothing is transmitted.
```

sidePanel
```
Shows the extension's interface in Chrome's side panel so the page stays visible next to the audit.
```

declarativeNetRequestWithHostAccess
```
Used only when the user runs the crawler comparison: the extension fetches the current page once with a search or AI crawler's User-Agent to show whether the site serves crawlers a different response. A temporary session rule changes the User-Agent of the extension's own request only and is removed straight after. The user's browsing traffic is never modified.
```

Host permissions (all sites)
```
Needed to fetch the audited page's server HTML and response headers, the site's robots.txt, llms.txt and XML sitemap, canonical and hreflang targets, and link URLs for the link check. Browsers block these cross-site reads otherwise. Requests happen only while the user audits a page; nothing is fetched in the background and no data is collected.
```

**Are you using remote code?** No.

**Data usage:** tick none of the data types. Then tick all three statements:
- I do not sell or transfer user data to third parties, outside of the approved use cases.
- I do not use or transfer user data for purposes that are unrelated to my item's single purpose.
- I do not use or transfer user data to determine creditworthiness or for lending purposes.

**Privacy policy URL**
```
https://github.com/bobadesiddesh1-cmyk/seo-sidekick/blob/main/PRIVACY.md
```

## 4. Test instructions (if asked)
```
No login or account is needed. Open any public website, then click the SEO Sidekick toolbar icon to open the side panel. The Overview audit runs automatically. Click "Run full audit" to also run the link check and crawler comparison. The other views (Audit, Crawl, AI search) open their sections on click.
```

## 5. Submit
Click **Submit for review**. Reviews usually take a few days. Leave "Publish automatically after review" on if you want it live as soon as it passes.

## Building the package
```
zip -rq seo-sidekick.zip manifest.json background.js icons/icon16.png icons/icon32.png icons/icon48.png icons/icon128.png icons/bws.svg content inject popup shared report bulk -x '*.DS_Store'
```

## Listing rules to keep in mind
- Keep any single keyword under 5 uses in the description, and name only a few brands.
- Don't list crawler or bot names in the description or screenshot captions: a list like that got v2.0.1 rejected for keyword spam.
- From January 2027 the store needs a privacy policy URL on every update; it is set above.
