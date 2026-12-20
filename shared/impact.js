/**
 * shared/impact.js
 * Core update impact: which pages and parts of a site lost or gained clicks
 * between two Search Console periods, and which page traits are much more
 * common on the losers than on the winners.
 *
 * Everything runs and stays on-device (chrome.storage.local).
 *
 * Exposes SEO_IMPACT = {
 *   classify(row), analyse(rows, site), groups(rows, by, site), signals(doc, m, page),
 *   compare(losers, winners), SIGNALS, save(report), load(site), latest(), lookup(url)
 * }
 */
(function (root) {
  'use strict';

  var KEY = 'seo_impact_v1';
  var MAX_SITES = 5;
  var CHANGE = 0.25;        // a ±25% click change counts as lost or gained
  var MIN_CLICKS = 10;      // fewer clicks than this in both periods is noise

  function originOf(u) { try { return new URL(u).origin; } catch (e) { return ''; } }

  // 'lost' | 'gained' | 'steady' | 'low' (too few clicks to judge).
  function classify(r) {
    var top = Math.max(r.c0, r.c1);
    if (top < MIN_CLICKS) return 'low';
    if (r.c0 === 0) return 'gained';
    var ch = (r.c1 - r.c0) / r.c0;
    if (ch <= -CHANGE) return 'lost';
    if (ch >= CHANGE) return 'gained';
    return 'steady';
  }
  function pct(a, b) { return a ? (b - a) / a : (b ? 1 : 0); }
  // Average position weighted by impressions (the way Search Console totals it).
  function wpos(rows, k) {
    var s = 0, w = 0;
    rows.forEach(function (r) { var i = r['i' + k], p = r['p' + k]; if (i && p) { s += p * i; w += i; } });
    return w ? s / w : 0;
  }

  // The site most of the exported URLs belong to.
  function mainOrigin(rows) {
    var n = {}, best = '', max = 0;
    rows.forEach(function (r) { var o = originOf(r.url); n[o] = (n[o] || 0) + r.c0 + r.c1 + 1; if (n[o] > max) { max = n[o]; best = o; } });
    return best;
  }

  function analyse(rows, site) {
    site = site || mainOrigin(rows);
    var t = { c0: 0, c1: 0, i0: 0, i1: 0, lost: 0, gained: 0, steady: 0, low: 0 };
    rows.forEach(function (r) {
      r.cls = classify(r);
      t.c0 += r.c0; t.c1 += r.c1; t.i0 += r.i0; t.i1 += r.i1;
      t[r.cls]++;
    });
    t.p0 = wpos(rows, 0); t.p1 = wpos(rows, 1);
    var losers = rows.filter(function (r) { return r.cls === 'lost'; }).sort(function (a, b) { return (b.c0 - b.c1) - (a.c0 - a.c1); });
    var winners = rows.filter(function (r) { return r.cls === 'gained'; }).sort(function (a, b) { return (b.c1 - b.c0) - (a.c1 - a.c0); });
    return { site: site, totals: t, losers: losers, winners: winners, pages: rows.length };
  }

  // ---- grouping -----------------------------------------------------------
  function sectionOf(u, site) {
    try {
      var x = new URL(u), seg = x.pathname.split('/').filter(Boolean);
      var key = seg.length > 1 || (seg.length === 1 && /\/$/.test(x.pathname)) ? '/' + seg[0] + '/' : '/ (top level)';
      return x.origin === site ? key : x.host + key;
    } catch (e) { return '/ (top level)'; }
  }
  var TYPE_LABEL = { article: 'Articles and blog posts', product: 'Product pages', category: 'Category and listing pages', home: 'Home page',
    utility: 'Account, cart and checkout', search: 'Internal search results', other: 'Other pages' };
  function typeOf(u) {
    var I = root.SEO_INTEL;
    return I ? I.pageType({ url: u }) : 'other';
  }
  // by: 'section' | 'type'. Sorted by clicks before the update.
  function groups(rows, by, site) {
    var map = {};
    rows.forEach(function (r) {
      var k = by === 'type' ? typeOf(r.url) : sectionOf(r.url, site);
      var g = map[k] || (map[k] = { key: k, label: by === 'type' ? (TYPE_LABEL[k] || k) : k, pages: 0, c0: 0, c1: 0, lost: 0, gained: 0 });
      g.pages++; g.c0 += r.c0; g.c1 += r.c1;
      if (r.cls === 'lost') g.lost++; else if (r.cls === 'gained') g.gained++;
    });
    return Object.keys(map).map(function (k) { var g = map[k]; g.change = pct(g.c0, g.c1); return g; })
      .sort(function (a, b) { return (b.c0 - a.c0) || (b.c1 - a.c1); });
  }

  // ---- page traits (from the server HTML) -----------------------------------
  var SIGNALS = [
    { key: 'thin', label: 'Under 400 words', why: 'Short pages that don’t fully answer the search tend to lose ground in core updates.' },
    { key: 'noByline', label: 'No author or date shown', why: 'Readers and Google can’t tell who wrote it or when. Add a byline and a published or updated date.' },
    { key: 'stale', label: 'Not updated in over two years', why: 'The newest date on the page is more than two years before the update.' },
    { key: 'jsOnly', label: 'Main content needs JavaScript', why: 'The server HTML is almost empty until scripts run.' },
    { key: 'noDesc', label: 'No meta description', why: 'Not a ranking factor itself, but here it marks the pages that got less care. Review their content first.' },
    { key: 'noSchema', label: 'No structured data', why: 'Markup alone doesn’t move rankings, but here it marks the less developed pages. Improve the content first, then add markup.' },
    { key: 'noH1', label: 'No H1 heading', why: 'Pages without a main heading are often templated or unfinished.' },
    { key: 'canonElsewhere', label: 'Canonical points to another page', why: 'Google may be showing the other page instead of this one.' }
  ];

  function dates(doc) {
    var out = [];
    try {
      Array.prototype.forEach.call(doc.querySelectorAll('script[type="application/ld+json" i]'), function (s) {
        var re = /"date(?:Modified|Published|Created)"\s*:\s*"([^"]{8,40})"/g, m;
        while ((m = re.exec(s.textContent || ''))) out.push(m[1]);
      });
      ['article:modified_time', 'article:published_time', 'og:updated_time'].forEach(function (p) {
        var e = doc.querySelector('meta[property="' + p + '"]'); if (e) out.push(e.getAttribute('content') || '');
      });
      Array.prototype.slice.call(doc.querySelectorAll('[itemprop="dateModified"],[itemprop="datePublished"],time[datetime]'), 0, 6).forEach(function (e) {
        out.push(e.getAttribute('content') || e.getAttribute('datetime') || '');
      });
    } catch (e) {}
    return out.map(function (s) { return Date.parse(s); }).filter(function (t) { return isFinite(t) && t > 631152000000; });
  }
  function hasAuthor(doc) {
    try {
      if (doc.querySelector('meta[name="author" i],[rel~="author"],[itemprop="author"],[class*="author" i],[class*="byline" i]')) return true;
      return Array.prototype.some.call(doc.querySelectorAll('script[type="application/ld+json" i]'), function (s) { return /"author"\s*:/.test(s.textContent || ''); });
    } catch (e) { return false; }
  }

  /**
   * Traits of one audited page. doc: the parsed server HTML; m: the shared
   * extractor's metrics; p: the Site audit's page record.
   */
  function signals(doc, m, p, updateStart) {
    var words = (m && m.words && m.words.body) || 0;
    var fw = (m && m.frameworks) || [];
    var ds = dates(doc);
    var newest = ds.length ? Math.max.apply(null, ds) : 0;
    var ref = updateStart ? Date.parse(updateStart) : Date.now();
    var jsOnly = words < 50 && fw.length > 0;
    return {
      thin: !jsOnly && words < 400,
      noByline: !hasAuthor(doc) && !ds.length,
      stale: !!newest && ref - newest > 730 * 86400000,
      jsOnly: jsOnly,
      noDesc: !(m && m.metaDescription),
      noSchema: !(m && m.jsonLd && m.jsonLd.types && m.jsonLd.types.length),
      noH1: !(m && m.headingCounts && m.headingCounts.h1),
      canonElsewhere: !!(p && p.canonStatus === 'different')
    };
  }

  // A page that now errors, redirects or is noindex dropped for a technical
  // reason, not because of the core update.
  function technical(a) {
    if (!a) return '';
    if (!a.status) return 'Did not respond';
    if (a.status >= 400) return 'Returns HTTP ' + a.status;
    if (a.redirected) return 'Redirects elsewhere';
    if (a.noindex) return 'Set to noindex';
    return '';
  }

  /**
   * losers / winners: arrays of audit results { sig, status, ... }. Returns one
   * row per trait with its share in each group and a verdict:
   * 'likely' | 'maybe' | 'unlikely' | 'unknown' (too few pages to compare).
   */
  function compare(losers, winners) {
    var L = losers.filter(function (a) { return a && a.sig && !technical(a); });
    var W = winners.filter(function (a) { return a && a.sig && !technical(a); });
    var enough = L.length >= 8 && W.length >= 8;
    return SIGNALS.map(function (s) {
      var l = L.length ? L.filter(function (a) { return a.sig[s.key]; }).length / L.length : 0;
      var w = W.length ? W.filter(function (a) { return a.sig[s.key]; }).length / W.length : 0;
      var v;
      if (!enough) v = 'unknown';
      else if (l >= 0.2 && l - w >= 0.15 && l >= 1.8 * w) v = 'likely';
      else if (l - w >= 0.1) v = 'maybe';
      else v = 'unlikely';
      return { key: s.key, label: s.label, why: s.why, lost: l, won: w, nl: L.length, nw: W.length, verdict: v };
    }).filter(function (r) { return Math.max(r.lost, r.won) >= 0.1; })
      .sort(function (a, b) {
        var o = { likely: 0, maybe: 1, unknown: 2, unlikely: 3 };
        return (o[a.verdict] - o[b.verdict]) || ((b.lost - b.won) - (a.lost - a.won));
      });
  }

  // ---- storage ------------------------------------------------------------
  function store() { return root.SEO_STORE; }
  async function all() { var s = store(); var v = s ? await s.get(KEY, null) : null; return v && typeof v === 'object' ? v : { sites: {}, order: [] }; }
  async function save(report) {
    var s = store(); if (!s || !report || !report.site) return false;
    var db = await all();
    db.sites[report.site] = report;
    db.order = [report.site].concat((db.order || []).filter(function (o) { return o !== report.site; }));
    db.order.slice(MAX_SITES).forEach(function (o) { delete db.sites[o]; });
    db.order = db.order.slice(0, MAX_SITES);
    return s.set(KEY, db);
  }
  async function load(site) { var db = await all(); return site ? db.sites[originOf(site) || site] || null : null; }
  async function latest() { var db = await all(); return db.order && db.order.length ? db.sites[db.order[0]] || null : null; }
  async function remove(site) {
    var s = store(); if (!s) return;
    var db = await all(); delete db.sites[site];
    db.order = (db.order || []).filter(function (o) { return o !== site; });
    await s.set(KEY, db);
  }

  function variants(u) {
    var out = [];
    try {
      var x = new URL(u); x.hash = '';
      out.push(x.href);
      var noQ = x.origin + x.pathname;
      out.push(noQ);
      out.push(/\/$/.test(noQ) ? noQ.replace(/\/+$/, '') : noQ + '/');
    } catch (e) {}
    return out;
  }
  /**
   * The imported numbers for one URL (for the side panel), or null.
   * Rows are stored compactly as [url, c0, c1, i0, i1, p0, p1].
   */
  async function lookup(url) {
    var db = await all();
    var o = originOf(url);
    var rep = db.sites[o];
    if (!rep) {
      // A Domain property can hold several hosts; check every saved site.
      rep = (db.order || []).map(function (k) { return db.sites[k]; }).filter(function (r) {
        return r && r.rows && r.rows.some(function (x) { return originOf(x[0]) === o; });
      })[0];
    }
    if (!rep || !rep.rows) return null;
    var vs = variants(url), row = null;
    for (var i = 0; i < vs.length && !row; i++) row = rep.rows.filter(function (x) { return x[0] === vs[i]; })[0] || null;
    if (!row) return null;
    var r = { url: row[0], c0: row[1], c1: row[2], i0: row[3], i1: row[4], p0: row[5], p1: row[6] };
    r.cls = classify(r);
    var a = rep.audits && rep.audits[r.url];
    var likely = (rep.causes || []).filter(function (c) { return c.verdict === 'likely' || c.verdict === 'maybe'; });
    r.reasons = a && a.sig ? likely.filter(function (c) { return a.sig[c.key]; }).map(function (c) { return c.label; }) : [];
    r.technical = technical(a);
    r.update = rep.update; r.site = rep.site; r.ranges = rep.ranges;
    return r;
  }

  var api = { KEY: KEY, CHANGE: CHANGE, MIN_CLICKS: MIN_CLICKS, classify: classify, analyse: analyse, groups: groups,
    signals: signals, technical: technical, compare: compare, SIGNALS: SIGNALS, pct: pct, mainOrigin: mainOrigin,
    save: save, load: load, latest: latest, remove: remove, lookup: lookup };
  root.SEO_IMPACT = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this));
