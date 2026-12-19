/**
 * inject/vitals.js — Core Web Vitals for this visit, measured in the page.
 *
 * Reads the browser's own buffered performance entries, so nothing is
 * re-loaded and nothing leaves the device:
 *   LCP  largest-contentful-paint (last candidate, plus what the element is)
 *   CLS  layout-shift, grouped into session windows (1s gap, 5s cap), worst window
 *   INP  event timing, the slowest interaction so far (needs a click or key press)
 *   plus TTFB and FCP from navigation and paint timing for context.
 *
 * This is one visit on this device (lab-like), not Chrome UX Report field data.
 * Defines self.__SEO_measureVitals() -> Promise<result>; idempotent.
 */
(function () {
  'use strict';
  if (self.__SEO_measureVitals) return;

  function collect(type, opts) {
    return new Promise(function (resolve) {
      var out = [];
      try {
        var po = new PerformanceObserver(function (list) { out = out.concat(list.getEntries()); });
        po.observe(Object.assign({ type: type, buffered: true }, opts || {}));
        // Buffered entries arrive in the next task; give them a moment.
        setTimeout(function () {
          try { out = out.concat(po.takeRecords()); po.disconnect(); } catch (e) {}
          resolve(out);
        }, 250);
      } catch (e) { resolve(out); }
    });
  }
  function describe(el) {
    if (!el || !el.tagName) return null;
    var tag = el.tagName.toLowerCase();
    var d = { tag: tag };
    if (tag === 'img') {
      d.src = el.currentSrc || el.src || '';
      d.loading = el.getAttribute('loading') || '';
      d.fetchpriority = el.getAttribute('fetchpriority') || '';
    } else {
      try {
        var bg = getComputedStyle(el).backgroundImage;
        if (bg && bg !== 'none') d.bg = bg.replace(/^url\(["']?|["']?\)$/g, '').slice(0, 300);
      } catch (e) {}
      d.text = (el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 80);
    }
    return d;
  }
  function resourceSize(url) {
    if (!url) return 0;
    try {
      var r = performance.getEntriesByName(url)[0];
      return r ? (r.transferSize || r.encodedBodySize || 0) : 0;
    } catch (e) { return 0; }
  }

  self.__SEO_measureVitals = function () {
    return Promise.all([
      collect('largest-contentful-paint'),
      collect('layout-shift'),
      collect('event', { durationThreshold: 16 })
    ]).then(function (res) {
      var out = { lcp: null, cls: null, inp: null, ttfb: null, fcp: null, lcpEl: null, interactions: 0 };
      var lcps = res[0];
      if (lcps.length) {
        var last = lcps[lcps.length - 1];
        out.lcp = Math.round(last.startTime);
        out.lcpEl = describe(last.element);
        if (out.lcpEl && (out.lcpEl.src || last.url)) {
          out.lcpEl.src = out.lcpEl.src || last.url;
          out.lcpEl.bytes = resourceSize(out.lcpEl.src);
        }
      }
      // CLS: largest session window.
      var shifts = res[1].filter(function (e) { return !e.hadRecentInput; });
      var worst = 0, cur = 0, first = 0, prev = 0;
      shifts.forEach(function (e) {
        if (cur && e.startTime - prev < 1000 && e.startTime - first < 5000) cur += e.value;
        else { cur = e.value; first = e.startTime; }
        prev = e.startTime;
        if (cur > worst) worst = cur;
      });
      out.cls = Math.round(worst * 1000) / 1000;
      // INP: slowest interaction (ignore entries without an interactionId).
      var byId = {};
      res[2].forEach(function (e) {
        if (!e.interactionId) return;
        byId[e.interactionId] = Math.max(byId[e.interactionId] || 0, e.duration);
      });
      var ids = Object.keys(byId);
      out.interactions = ids.length;
      if (ids.length) {
        var d = ids.map(function (k) { return byId[k]; }).sort(function (a, b) { return b - a; });
        // With many interactions INP is close to the 98th percentile, not the max.
        out.inp = Math.round(d[Math.min(d.length - 1, Math.floor(ids.length / 50))]);
      }
      try {
        var nav = performance.getEntriesByType('navigation')[0];
        if (nav) out.ttfb = Math.round(nav.responseStart);
        var fcp = performance.getEntriesByName('first-contentful-paint')[0];
        if (fcp) out.fcp = Math.round(fcp.startTime);
      } catch (e) {}
      return out;
    });
  };
})();
