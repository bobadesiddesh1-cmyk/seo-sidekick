# Privacy Policy — SEO Sidekick

_Last updated: 25 December 2026 (applies to version 3.3 and later)_

**SEO Sidekick does not collect, store, transmit, or sell any personal data.**
There are no accounts, no analytics, no telemetry, no ads and no tracking of any
kind. The extension sends nothing to the developer. Everything it does happens
in your own browser. The only thing the developer can ever receive is an answer
you choose to give on the optional feedback page described under
[If you remove the extension](#if-you-remove-the-extension).

## What data we collect

**None.** We do not collect personally identifiable information, browsing
history, web form data, authentication information, location, financial
information, health information, or personal communications.

## What stays on your device

The extension saves a few things in your browser's own storage
(`chrome.storage.local` and the side panel's local storage). They never leave
your computer and are not shared with the developer or anyone else:

- your preferences, such as the light or dark theme and the last view you opened;
- the audit history of pages you have checked (scores and issue lists), so the
  Overview can show what changed since last time;
- issues you mark as **Done** or **Ignore**, kept per website;
- your bulk audit lists and results;
- Search Console data you import for the core update report: page addresses
  with their clicks, impressions and positions, and the checks run on the pages
  that moved most (kept for your last 5 sites);
- a count of the audits you have run and whether you have answered the one-time
  "Is SEO Sidekick useful?" card, so the card is shown once and never again.

Search Console files you add are read inside the extension's own page. They
are never uploaded anywhere, and the extension does not connect to your Search
Console account. You can delete an imported report with **Remove this data**.

Removing the extension deletes all of it. You can also clear history for a page
from the History view.

## Network requests

SEO Sidekick only makes network requests while you are auditing a page, and they
go **directly from your browser to the website you are checking**, never to the
developer or to any other company:

- the current page itself (to read its server HTML, status code and response
  headers);
- that site's `robots.txt`, `llms.txt` and XML sitemap;
- the canonical URL and hreflang alternate pages the current page points to;
- the links on the page, when you run the link check or the full audit;
- the current page fetched with a search or AI crawler's user agent, when you
  run the crawler check or the full audit;
- the URLs you enter yourself, when you run a bulk audit;
- up to 100 pages from a Search Console report you import (the ones whose
  clicks moved most), to check what the losing pages have in common.

Nothing from these requests is logged, stored remotely or sent anywhere else.

The extension also opens these pages, only in a new tab:

- the Chrome Web Store reviews page, when you click **Rate it** on the rating
  card;
- its own welcome page, once, when you first install it (this page is part of
  the extension and makes no requests).

## If you remove the extension

When you remove SEO Sidekick, Chrome opens a short page on
buildwithsiddesh.com asking what made you remove it. Chrome opens this page
itself; the extension sends nothing. The page's address carries only the
extension's version number.

Answering is optional. If you answer, the website stores your reason, your
optional comment and the version number, without your name or email address.
That page is part of the BuildWithSiddesh website and is covered by its own
privacy policy at https://www.buildwithsiddesh.com/privacy. You can simply
close it.

## Page speed measurement

Core Web Vitals (LCP, INP, CLS) are measured inside the page you are viewing,
using the browser's built-in performance data. No speed data is sent to Google
or to any other service.

## On-device AI

Some optional features (drafting titles, meta descriptions, alt text and
structured data, and explaining root causes) use the AI model
built into Chrome (Gemini Nano, via Chrome's Prompt API) when your browser has
it. That model runs **entirely on your device**: the page text it reads is not
sent to Google, to the developer or to anyone else. If the model is not
available, these features are simply hidden.

## Permissions

Permissions are used only to provide the features above:

- **activeTab / scripting** — to read the current page's content (title,
  headings, links, images, structured data, speed timings) when you audit it.
- **host permissions (all sites)** — so the checks above can fetch the page's
  server HTML, `robots.txt`, sitemaps, link targets and response headers of the
  site you are checking. Browsers block these cross-site reads otherwise.
- **storage** — to keep the preferences, history and Done/Ignore lists
  described above on your device.
- **sidePanel** — to show the extension in Chrome's side panel.
- **declarativeNetRequestWithHostAccess** — when you run the crawler check, to
  send that one request with a crawler's user agent (for example Googlebot). The
  rule applies only to the extension's own request and is removed straight
  after; your normal browsing is never changed.

## Data sharing and sale

We do not sell, rent, transfer or share any data, because we do not collect any.
We do not use data for any purpose unrelated to auditing the page you are
viewing, and never to determine creditworthiness or for lending.

## Children

SEO Sidekick is a tool for website owners and is not directed at children. It
collects no data from anyone.

## Changes to this policy

If this policy changes, the updated version will be posted at this address with
a new "Last updated" date.

## Contact

Questions? Contact the developer at **bobadesiddesh1@gmail.com**, or visit
https://www.buildwithsiddesh.com/.
