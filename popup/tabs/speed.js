/**
 * popup/tabs/speed.js — Crawl › Speed: Core Web Vitals of this visit.
 * Registers window.SEO_TABS.speed = { init }.
 *
 * The Overview measures the vitals as part of every audit (inject/vitals.js)
 * and announces them in its `seo:audit` event; this section draws them and
 * can measure again, e.g. after the user clicks around so INP has data.
 */
(function () {
  'use strict';
  window.SEO_TABS = window.SEO_TABS || {};

  var state = { ctx: null, busy: false };
  var LABEL = { good: 'Good', ni: 'Needs work', poor: 'Poor' };

  function init(ctx) {
    state.ctx = ctx;
    window.addEventListener('seo:audit', function () { paint(ctx); });
    paint(ctx);
  }
  function fmt(metric, v) {
    if (v == null) return '—';
    if (metric === 'cls') return String(v);
    if (metric === 'inp') return v + 'ms';
    return (v / 1000).toFixed(v < 1000 ? 2 : 1) + 's';
  }

  function paint(ctx) {
    var wrap = ctx.qs('#speed-results');
    if (!wrap) return;
    var el = ctx.el, A = window.SEO_LAST_AUDIT, R = window.SEO_RECO_RULES;
    var v = A && A.data ? A.data.vitals : null;
    wrap.innerHTML = '';
    if (!A || A.running) { wrap.appendChild(el('div', { class: 'sd-note', text: 'Measuring…' })); return; }
    if (!v) { wrap.appendChild(el('div', { class: 'sd-note', text: 'Speed could not be measured on this page.' })); return; }
    var U = R._util;
    var tiles = el('div', { class: 'cwv' });
    [['lcp', 'LCP', 'Largest paint'], ['inp', 'INP', 'Response to clicks'], ['cls', 'CLS', 'Layout shift']].forEach(function (m) {
      var rt = U.vitalsRating(m[0], v[m[0]]);
      tiles.appendChild(el('div', { class: 'cwv-t ' + (rt || 'na') }, [
        el('span', { class: 'cwv-k', text: m[1] }),
        el('b', { text: fmt(m[0], v[m[0]]) }),
        el('span', { class: 'cwv-s', text: rt ? LABEL[rt] : (m[0] === 'inp' ? 'Click the page, then measure again' : 'Not measured') })
      ]));
    });
    wrap.appendChild(tiles);
    var bits = [];
    if (v.ttfb != null) bits.push('Server response ' + (v.ttfb / 1000).toFixed(2) + 's');
    if (v.fcp != null) bits.push('First paint ' + (v.fcp / 1000).toFixed(1) + 's');
    if (v.lcpEl && v.lcpEl.tag) bits.push('Largest element: <' + v.lcpEl.tag + '>' + (v.lcpEl.bytes ? ' · ' + Math.round(v.lcpEl.bytes / 1024) + ' KB' : ''));
    if (bits.length) wrap.appendChild(el('div', { class: 'cwv-meta', text: bits.join(' · ') }));
    var row = el('div', { class: 'sd-actions' });
    var b = el('button', { class: 'sd-btn', type: 'button' });
    b.innerHTML = '<span>' + (state.busy ? 'Measuring…' : 'Measure again') + '</span>';
    b.disabled = state.busy;
    b.addEventListener('click', async function () {
      state.busy = true; paint(ctx);
      try { if (window.SEO_OVERVIEW) await window.SEO_OVERVIEW.remeasureVitals(); } finally { state.busy = false; paint(ctx); }
    });
    row.appendChild(b);
    wrap.appendChild(row);
    wrap.appendChild(el('div', { class: 'sd-note', text: 'This visit on this device. Google ranks on real users’ data (the Core Web Vitals report in Search Console), which can differ.' }));
    if (window.SEO_RECO) wrap.appendChild(window.SEO_RECO.section(ctx, 'Fixes', '', R.vitals(v),
      { empty: '✓ Core Web Vitals look good on this visit.' }));
  }

  window.SEO_TABS.speed = { init: init };
})();
