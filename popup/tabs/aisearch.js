/**
 * popup/tabs/aisearch.js — top of the AI search view.
 * Registers window.SEO_TABS.aisearch = { init }.
 *
 * Two answers, from the Overview's audit (no extra requests):
 *   1. Is this page eligible for Google's AI Overviews and AI Mode? Google's
 *      guidance: indexed and allowed to show a snippet; no special markup.
 *   2. Who can read it: robots.txt per AI company, split into search crawlers
 *      (they cite pages in answers), crawlers that fetch on a person's request,
 *      and training-only crawlers (blocking those is a business choice).
 * The longer content analysis stays in the "Content and extractability" section.
 */
(function () {
  'use strict';
  window.SEO_TABS = window.SEO_TABS || {};

  // [company, search crawler, on-request fetcher, training crawler]; '' = none.
  var COMPANIES = [
    ['Google', 'Googlebot', '', 'Google-Extended'],
    ['OpenAI', 'OAI-SearchBot', 'ChatGPT-User', 'GPTBot'],
    ['Anthropic', 'Claude-SearchBot', 'Claude-User', 'ClaudeBot'],
    ['Perplexity', 'PerplexityBot', 'Perplexity-User', ''],
    ['Microsoft', 'Bingbot', '', ''],
    ['Apple', 'Applebot', '', 'Applebot-Extended'],
    ['Meta', 'Meta-WebIndexer', 'Meta-ExternalFetcher', 'Meta-ExternalAgent'],
    ['Amazon', 'Amzn-SearchBot', 'Amzn-User', 'Amazonbot'],
    ['Mistral', 'MistralAI-Index', 'MistralAI-User', 'MistralAI-Training']
  ];

  function init(ctx) {
    window.addEventListener('seo:audit', function () { paint(ctx); });
    paint(ctx);
  }

  function paint(ctx) {
    var wrap = ctx.qs('#aisearch-top');
    if (!wrap) return;
    var el = ctx.el, A = window.SEO_LAST_AUDIT;
    wrap.innerHTML = '';
    if (!A || A.running || !A.data) { wrap.appendChild(el('div', { class: 'sd-note', text: A && A.error ? A.error + '.' : 'Checking…' })); return; }
    var d = A.data, U = window.SEO_RECO_RULES._util;
    var meta = (d.onpage && d.onpage.robots) || '';
    var xr = (d.headers && d.headers.headers && d.headers.headers['x-robots-tag']) || '';
    var status = d.headers && d.headers.status;
    var parsed = d.robots && d.robots.status >= 200 && d.robots.status < 300 && d.robots.body ? U.parseRobots(d.robots.body) : null;
    var allows = function (ua) { return parsed ? U.robotsAllows(parsed.groups, ua, d.path || '/') : true; };

    // 1) Eligibility.
    var checks = [
      [status >= 200 && status < 300, 'Page loads (HTTP ' + (status || '?') + ')'],
      [!/noindex/i.test(meta + ' ' + xr), 'Indexable'],
      [allows('googlebot'), 'Googlebot allowed'],
      [!/nosnippet|max-snippet\s*:\s*0\b/i.test(meta + ' ' + xr), 'Snippets allowed']
    ];
    var eligible = checks.every(function (c) { return c[0]; });
    var card = el('section', { class: 'ais-card ' + (eligible ? 'ok' : 'bad') });
    card.appendChild(el('b', { text: eligible ? 'Eligible for AI Overviews and AI Mode' : 'Not eligible for AI Overviews and AI Mode' }));
    var list = el('div', { class: 'ais-checks' });
    checks.forEach(function (c) { list.appendChild(el('span', { class: c[0] ? 'ok' : 'bad', text: (c[0] ? '✓ ' : '✗ ') + c[1] })); });
    card.appendChild(list);
    card.appendChild(el('p', { text: 'Google says no special markup is needed. To opt out of AI features, use the setting in Search Console; nosnippet and data-nosnippet limit what can be quoted.' }));
    wrap.appendChild(card);

    // 2) Who can read this page.
    var sec = el('section', { class: 'ais-table' });
    sec.appendChild(el('div', { class: 'ais-h' }, [el('b', { text: 'Who can read this page' }),
      el('small', { text: parsed ? 'robots.txt' : (d.robots && d.robots.status === 404 ? 'no robots.txt: everyone' : 'robots.txt not read') })]));
    var tw = el('div', { class: 'tw' });
    var t = el('table', {});
    t.appendChild(el('thead', {}, [el('tr', {}, [
      el('th', { text: 'Company' }), el('th', { text: 'Search' }), el('th', { text: 'On request' }), el('th', { text: 'Training' })
    ])]));
    var tb = el('tbody');
    COMPANIES.forEach(function (c) {
      var tr = el('tr', {}, [el('td', { text: c[0] })]);
      [c[1], c[2], c[3]].forEach(function (ua, i) {
        if (!ua) { tr.appendChild(el('td', { class: 'na', text: '—' })); return; }
        var yes = allows(ua.toLowerCase());
        var td = el('td', { class: yes ? 'ok' : (i === 2 ? 'off' : 'bad'), text: yes ? 'Yes' : 'No', title: ua });
        tr.appendChild(td);
      });
      tb.appendChild(tr);
    });
    t.appendChild(tb); tw.appendChild(t); sec.appendChild(tw);
    var sig = d.robots && d.robots.body ? d.robots.body.match(/^\s*content-signal\s*:\s*(.+)$/im) : null;
    var notes = [];
    if (sig) notes.push('Content-Signal: ' + sig[1].trim());
    notes.push('“On request” crawlers fetch a page when a person asks; some don’t follow robots.txt. Blocking training is a fair choice and doesn’t stop AI search citing you.');
    sec.appendChild(el('p', { class: 'ais-note', text: notes.join(' · ') }));
    wrap.appendChild(sec);
  }

  window.SEO_TABS.aisearch = { init: init };
})();
