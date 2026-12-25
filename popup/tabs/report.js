/**
 * popup/tabs/report.js — the Overview: one fast screen for the whole audit.
 * Registers window.SEO_TABS.report = { init } and window.SEO_OVERVIEW.
 *
 * Runs every fast analyzer (on-page, schema, content, headers, robots.txt,
 * llms.txt, sitemap, hreflang, rendering, content behind clicks, Core Web
 * Vitals), aggregates recommendations from the shared rules
 * (shared/reco-rules.js) and shows them as:
 *   - a 0–100 score with category bars (how it is built is one tap away)
 *   - one-line fixes with filters; a tap opens the fix with its code
 *   - Mark done / Ignore, remembered per site on this device
 *   - before/after history, hand-off views (email, tickets) via Share
 * The slow, network-heavy checks (broken links, crawler view) run only from
 * "Run full audit". Every finished audit is announced as a `seo:audit` event
 * so the vitals strip, section badges, Speed and AI search views update.
 */
(function () {
  'use strict';
  window.SEO_TABS = window.SEO_TABS || {};

  var state = { ctx: null, running: false, data: null, links: null, scanning: false,
               bots: null, botsBusy: false, botsProgress: '', full: false,
               pageType: null, clusters: null, aiBusy: false,
               // before/after history (shared/history.js)
               hist: null, histCount: 0, histSaved: false, trend: [], newKeys: {},
               // what the Overview shows: list | detail | email | tickets | history | insight | how
               view: 'list', detailKey: '', filter: 'all', showAll: false,
               // Mark done / Ignore, per site: { issueKey: { s: 'done'|'ignored', t: ms, title } }
               triage: {} };

  function init(ctx) {
    state.ctx = ctx;
    if (state.data) render(ctx);
    else run(ctx);
  }

  function ok(r) { return r && r.ok ? r.data : null; }
  // Reuse the page GET already made for headers — no extra request.
  function rawMetricsFrom(httpRes, url) {
    try {
      if (!httpRes || !httpRes.body || !window.__SEO_extractRenderMetrics) return null;
      var doc = new DOMParser().parseFromString(httpRes.body, 'text/html');
      var m = window.__SEO_extractRenderMetrics(doc, url);
      if (m && httpRes.truncated) m.truncated = true;
      return m;
    } catch (e) { return null; }
  }
  function activeUrl(ctx) { return ctx.activeTab && ctx.activeTab.url ? ctx.activeTab.url : ''; }
  function setStatus(ctx, text, isErr) {
    var s = ctx.qs('#report-status');
    if (!s) return;
    s.className = 'status' + (isErr ? ' err' : (text ? ' busy' : ''));
    s.textContent = text;
  }

  async function run(ctx, force) {
    if (state.running) return;
    if (state.data && !force) { render(ctx); return; }
    var url = activeUrl(ctx);
    if (!/^https?:\/\//i.test(url)) {
      setStatus(ctx, 'Open a normal website tab to run an audit.', true);
      emit({ error: 'Open a website to audit it' });
      return;
    }
    var origin = '', path = '/';
    try { var u = new URL(url); origin = u.origin; path = u.pathname || '/'; } catch (e) {}

    state.running = true; state.view = 'list';
    setStatus(ctx, 'Checking this page', false);
    renderSkeleton(ctx);

    var res = await Promise.all([
      ctx.send({ type: 'analyze-onpage' }),
      ctx.send({ type: 'analyze-schema' }),
      ctx.send({ type: 'analyze-content' }),
      ctx.send({ type: 'fetch-resource', url: url, method: 'GET' }),
      ctx.send({ type: 'fetch-resource', url: origin + '/robots.txt' }),
      ctx.send({ type: 'fetch-resource', url: origin + '/llms.txt', method: 'HEAD' }),
      ctx.send({ type: 'check-hreflang' }),
      ctx.send({ type: 'analyze-rendered' }),
      ctx.send({ type: 'measure-vitals' })
    ]);
    var robots = ok(res[4]);
    var sitemapUrl = origin + '/sitemap.xml';
    if (robots && robots.body) { var m = robots.body.match(/^\s*sitemap:\s*(\S+)/im); if (m) sitemapUrl = m[1].trim(); }
    var sitemap = ok(await ctx.send({ type: 'fetch-resource', url: sitemapUrl }));
    var pageHttp = ok(res[3]);
    var onpageData = ok(res[0]);
    var canonicalTarget = null;
    if (onpageData && onpageData.canonical && window.SEO_INTEL) {
      var cst = window.SEO_INTEL.canonicalAssess(url, onpageData.canonical).status;
      if (cst !== 'self' && cst !== 'missing') {
        try { canonicalTarget = ok(await ctx.send({ type: 'fetch-resource', url: new URL(onpageData.canonical, url).href, method: 'GET' })); } catch (e) {}
      }
    }
    var clicks = ok(await ctx.send({ type: 'scan-clicks', rawHtml: pageHttp && pageHttp.body ? pageHttp.body : '' }));

    state.running = false;
    setStatus(ctx, '', false);
    state.data = {
      url: url, path: path, origin: origin,
      onpage: onpageData, schema: ok(res[1]), content: ok(res[2]),
      headers: pageHttp, robots: robots, llms: ok(res[5]), hreflang: ok(res[6]), sitemap: sitemap,
      rendered: ok(res[7]), rawMetrics: rawMetricsFrom(pageHttp, url), clicks: clicks,
      canonicalTarget: canonicalTarget, vitals: ok(res[8])
    };
    state.impact = null;
    try { if (window.SEO_IMPACT) state.impact = await window.SEO_IMPACT.lookup(url); } catch (e) {}
    await loadTriage();
    state.histSaved = false;
    await updateHistory(false);
    state.nudge = false;
    try {
      if (window.SEO_NUDGE) { await window.SEO_NUDGE.countAudit(); state.nudge = await window.SEO_NUDGE.shouldShow(); }
    } catch (e) { /* the rating card is optional; never break the audit */ }
    render(ctx);
  }

  // Re-measure Core Web Vitals (after interacting with the page, for INP).
  async function remeasureVitals(ctx) {
    if (!state.data) return null;
    var v = ok(await ctx.send({ type: 'measure-vitals' }));
    if (v) { state.data.vitals = v; render(ctx); }
    return v;
  }

  async function checkCrawlers(ctx) {
    if (state.botsBusy || !state.data || !window.SEO_BOTVIEW) return;
    state.botsBusy = true; state.botsProgress = 'Starting…'; render(ctx);
    try {
      state.bots = await window.SEO_BOTVIEW.run(ctx, state.data.url, function (i, n, a) {
        state.botsProgress = a.label + ' (' + (i + 1) + '/' + n + ')';
        setStatus(ctx, 'Fetching as ' + state.botsProgress, false);
      });
      await updateHistory(true);
    } catch (e) { state.bots = null; }
    state.botsBusy = false; setStatus(ctx, '', false);
    render(ctx);
  }

  async function scanLinks(ctx) {
    if (state.scanning) return;
    state.scanning = true; render(ctx);
    setStatus(ctx, 'Checking every link on the page', false);
    var resp = await ctx.send({ type: 'scan-links' });
    state.scanning = false;
    setStatus(ctx, '', false);
    if (resp && resp.ok) { state.links = resp.data; await updateHistory(true); render(ctx); }
    else { render(ctx); setStatus(ctx, (resp && resp.error) ? resp.error : 'Link scan failed.', true); }
  }

  // "Run full audit": everything, including the checks that make many requests.
  async function fullAudit(ctx) {
    if (state.full) return;
    state.full = true;
    try {
      await run(ctx, true);
      if (!state.data) return;
      await scanLinks(ctx);
      await checkCrawlers(ctx);
    } finally { state.full = false; render(ctx); }
  }

  function aggregate(d) {
    var R = window.SEO_RECO_RULES, all = [];
    function add(list, src) {
      (list || []).forEach(function (r) {
        var c = {}; for (var k in r) if (Object.prototype.hasOwnProperty.call(r, k)) c[k] = r[k];
        c.source = c.source || src; all.push(c);
      });
    }
    if (!R) return all;
    add(R.onpage(d.onpage), 'On-Page');
    add(R.tech({ onpage: d.onpage, headers: d.headers, robots: d.robots, sitemap: d.sitemap, url: d.url, path: d.path,
      canonicalTarget: d.canonicalTarget }), 'Tech');
    var schemaTypes = (d.schema && d.schema.allTypes) || [];
    add(R.ai({ content: d.content, robots: d.robots, llms: d.llms, url: d.url, path: d.path, schemaTypes: schemaTypes,
      pageType: state.pageType && state.pageType.type && /^(product|article|category|home)$/.test(state.pageType.type) ? state.pageType.type : null }), 'AI/GEO');
    add(R.hreflang(d.hreflang), 'Hreflang');
    add(R.schema(d.schema), 'Schema');
    add(R.render({ raw: d.rawMetrics, rendered: d.rendered, url: d.url }), 'Render');
    if (R.clicks && d.clicks) add(R.clicks(d.clicks), 'Clicks');
    if (R.vitals && d.vitals) add(R.vitals(d.vitals), 'Speed');
    if (R.botview && state.bots) add(R.botview(state.bots), 'Crawlers');
    if (state.links) add(R.links(state.links), 'Links');
    add(pageTypeRecos(d), 'Page type');
    // Dedupe: the same fix can be reported by two tools (e.g. a canonical
    // mismatch shows in On-Page and Tech). Collapse them, combining sources.
    var seen = {}, out = [];
    all.forEach(function (r) {
      var key = r.title + '|' + (r.current == null ? '' : r.current) + '|' + (r.recommended == null ? '' : r.recommended);
      if (seen[key]) {
        var prev = seen[key];
        if (prev.source.indexOf(r.source) === -1) prev.source += ' · ' + r.source;
      } else { seen[key] = r; out.push(r); }
    });
    var order = { high: 0, med: 1, low: 2 };
    out.sort(function (a, b) { return (order[a.sev] == null ? 1 : order[a.sev]) - (order[b.sev] == null ? 1 : order[b.sev]); });
    return out;
  }

  // ---- Page-type awareness ------------------------------------------------
  // Once the model classifies the page, we expect the schema that page type
  // actually needs, instead of checking every page identically.
  var EXPECTED_SCHEMA = {
    product: { types: ['Product'], label: 'Product' },
    article: { types: ['Article', 'NewsArticle', 'BlogPosting'], label: 'Article' },
    localbusiness: { types: ['LocalBusiness', 'Organization'], label: 'LocalBusiness' },
    homepage: { types: ['Organization', 'WebSite'], label: 'Organization + WebSite' },
    category: { types: ['ItemList', 'CollectionPage'], label: 'ItemList' },
    contact: { types: ['Organization', 'LocalBusiness'], label: 'Organization' }
  };
  function pageTypeRecos(d) {
    var pt = state.pageType;
    if (!pt || !pt.type) return [];
    var exp = EXPECTED_SCHEMA[pt.type];
    if (!exp) return [];
    var have = (d.schema && d.schema.allTypes) || [];
    var hit = exp.types.some(function (t) { return have.indexOf(t) !== -1; });
    if (hit) return [];
    return [{
      sev: pt.type === 'product' || pt.type === 'localbusiness' ? 'high' : 'med',
      title: 'This looks like a ' + pt.type + ' page but has no ' + exp.label + ' schema',
      detail: (pt.why ? pt.why + ' ' : '') +
        'Pages of this type are expected to carry ' + exp.types.join(' or ') +
        ' structured data — without it you cannot win the rich results this page type qualifies for.',
      current: have.length ? ('schema found: ' + have.slice(0, 6).join(', ')) : 'no schema on the page',
      recommended: 'add ' + exp.label + ' schema'
    }];
  }

  // ---- Root-cause clustering ----------------------------------------------
  // Grouping is deterministic (reliable); the model only narrates the fix.
  // Themes are shared with the client email / report (shared/handoff.js).
  var THEMES = (window.SEO_HANDOFF && window.SEO_HANDOFF.THEMES) || [];
  var SEVW = { high: 3, med: 2, low: 1 };
  function clusterRecos(recos) {
    var used = {}, groups = [];
    THEMES.forEach(function (t) {
      var items = recos.filter(function (r, i) { return !used[i] && t.test(r); });
      recos.forEach(function (r, i) { if (!used[i] && t.test(r)) used[i] = true; });
      if (items.length >= 2) groups.push({ label: t.label, items: items,
        weight: items.reduce(function (a, r) { return a + (SEVW[r.sev] || 1); }, 0) });
    });
    groups.sort(function (a, b) { return b.weight - a.weight; });
    return groups.slice(0, 5);
  }

  async function runAiInsight(ctx) {
    if (state.aiBusy) return;
    state.aiBusy = true; render(ctx);
    try {
      var pc = await ctx.pageContext();
      if (!pc) throw new Error('no context');
      // 1) classify the page
      try {
        var t = await window.SEO_AI.run('pageType', pc);
        if (t.variants && t.variants[0]) {
          var j = JSON.parse(t.variants[0].text);
          if (j && j.type) state.pageType = { type: String(j.type).toLowerCase(), confidence: j.confidence || '', why: j.why || '' };
        }
      } catch (e) { /* classification is best-effort */ }
      // 2) narrate the deterministic clusters
      try {
        var groups = clusterRecos(aggregate(state.data));
        if (groups.length) {
          var text = groups.map(function (g, i) {
            return (i + 1) + '. ' + g.label + ': ' + g.items.map(function (r) { return r.title; }).join('; ');
          }).join('\n');
          var c = await window.SEO_AI.run('cluster', { url: state.data.url, clusterText: text });
          groups.forEach(function (g, i) { g.fix = (c.variants[i] && c.variants[i].text) || ''; });
        }
        state.clusters = groups;
      } catch (e) { state.clusters = clusterRecos(aggregate(state.data)); }
    } catch (e) { /* surfaced by the empty state below */ }
    if (state.pageType) await updateHistory(true);
    state.aiBusy = false; render(ctx);
  }

  function renderAiInsight(ctx, wrap, recos) {
    var el = ctx.el;
    var sec = el('div', { class: 'ai-insight' });
    var head = el('div', { class: 'ai-insight-hd' }, [
      el('span', { class: 'ai-spark', text: '✨' }),
      el('div', {}, [
        el('b', { text: 'AI insight' }),
        el('small', { text: 'Runs entirely on your device — page type + what is actually causing these issues.' })
      ])
    ]);
    sec.appendChild(head);

    if (state.pageType) {
      var pt = state.pageType;
      sec.appendChild(el('div', { class: 'ai-ptype' }, [
        el('span', { class: 'ai-ptype-tag', text: pt.type }),
        el('span', { class: 'ai-ptype-why', text: (pt.why || '') + (pt.confidence ? ' (' + pt.confidence + ' confidence)' : '') })
      ]));
    }
    (state.clusters || []).forEach(function (g) {
      var box = el('div', { class: 'ai-cluster' });
      box.appendChild(el('div', { class: 'ai-cluster-hd' }, [
        el('b', { text: g.label }),
        el('span', { class: 'ai-cluster-n', text: g.items.length + ' issues' })
      ]));
      if (g.fix) box.appendChild(el('div', { class: 'ai-cluster-fix', text: '→ ' + g.fix }));
      box.appendChild(el('div', { class: 'ai-cluster-items',
        text: g.items.map(function (r) { return r.title; }).join(' · ') }));
      sec.appendChild(box);
    });

    if (!state.pageType && !state.clusters) {
      sec.appendChild(el('div', { class: 'ai-insight-cta' }, [
        tbtn(ctx, state.aiBusy ? 'Analysing…' : 'Analyse this page with on-device AI',
          function () { runAiInsight(ctx); })
      ]));
    }
    wrap.appendChild(sec);
  }

  // ---- Before/after history ------------------------------------------------
  // Every audit of a URL is saved on-device; the next audit is compared with it.
  // extend=true means the SAME audit grew (link scan / AI page type added), so
  // the latest snapshot is replaced rather than a new one appended.
  var BASE_SOURCES = ['On-Page', 'Tech', 'AI/GEO', 'Hreflang', 'Schema', 'Render'];
  function sameAudit(a, b) {
    if (!a || !b || a.counts.total !== b.counts.total) return false;
    if ((a.sources || []).slice().sort().join('|') !== (b.sources || []).slice().sort().join('|')) return false;
    var ka = a.issues.map(function (i) { return i.k; }).sort().join('\n');
    var kb = b.issues.map(function (i) { return i.k; }).sort().join('\n');
    return ka === kb;
  }
  async function updateHistory(extend) {
    var H = window.SEO_HISTORY;
    if (!H || !state.data) return;
    try {
      var sources = BASE_SOURCES.slice();
      if (state.data.clicks) sources.push('Clicks');
      if (state.data.vitals) sources.push('Speed');
      if (state.links) sources.push('Links');
      if (state.bots) sources.push('Crawlers');
      if (state.pageType) sources.push('Page type');
      var snap = H.snapshot(aggregate(state.data), { sources: sources });
      var arr = await H.list(state.data.url);
      var last = arr[arr.length - 1];
      // An unchanged re-check (e.g. the panel reloaded) doesn't push the real
      // "last check" out of view — it refreshes the latest snapshot instead.
      var replace = (extend && state.histSaved) || sameAudit(last, snap);
      var prev = replace ? arr[arr.length - 2] : last;
      arr = await H.record(state.data.url, snap, replace);
      state.histSaved = true;
      state.hist = prev ? H.diff(prev, snap) : null;
      state.histBaseline = !!(state.hist && state.hist.baseline);
      if (state.histBaseline) state.hist = null;
      state.histCount = arr.length;
      state.trend = arr.slice(-6).map(function (x) { return x.counts.total; });
      state.newKeys = {};
      if (state.hist) state.hist.added.forEach(function (i) { state.newKeys[i.k] = true; });
    } catch (e) { /* history is a nice-to-have; never break the audit */ }
  }
  async function clearHistory(ctx) {
    if (!window.SEO_HISTORY || !state.data) return;
    await window.SEO_HISTORY.clear(state.data.url);
    state.hist = null; state.histCount = 0; state.histSaved = false; state.trend = []; state.newKeys = {};
    await updateHistory(false);
    render(ctx);
  }
  function fmtWhen(ts) {
    try {
      return new Date(ts).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
    } catch (e) { return ''; }
  }
  function renderHistory(ctx, wrap) {
    var el = ctx.el, h = state.hist;
    if (!window.SEO_HISTORY || !state.histSaved) return;
    if (!h) {
      wrap.appendChild(el('div', { class: 'hist hist-first' }, state.histBaseline ? [
        el('b', { text: 'New baseline saved.' }),
        el('span', { text: ' SEO Sidekick’s recommendations were updated since your last check, so comparisons start again from this audit.' })
      ] : [
        el('b', { text: 'First check of this URL saved.' }),
        el('span', { text: ' Fix a few things, then re-run — you’ll see exactly what was fixed and what’s new.' })
      ]));
      return;
    }
    var box = el('div', { class: 'hist' });
    var head = el('div', { class: 'hist-hd' }, [
      el('b', { text: 'Since last check' }),
      el('small', { text: fmtWhen(h.prevTs) })
    ]);
    var clr = el('button', { class: 'hist-clear', type: 'button', text: 'Clear history' });
    clr.addEventListener('click', function () { clearHistory(ctx); });
    head.appendChild(clr);
    box.appendChild(head);

    box.appendChild(el('div', { class: 'hist-chips' }, [
      el('span', { class: 'hist-chip fixed', text: '✓ ' + h.fixed.length + ' fixed' }),
      el('span', { class: 'hist-chip new', text: '▲ ' + h.added.length + ' new' }),
      el('span', { class: 'hist-chip same', text: h.unchanged + ' still open' })
    ]));
    if (state.trend.length > 1) {
      box.appendChild(el('div', { class: 'hist-trend' }, [
        el('span', { text: 'Issues over the last ' + state.trend.length + ' checks: ' }),
        el('b', { text: state.trend.join(' → ') })
      ]));
    }
    if (h.fixed.length) {
      var fx = el('details', { class: 'hist-list' });
      fx.appendChild(el('summary', { text: 'Fixed since last check (' + h.fixed.length + ')' }));
      h.fixed.forEach(function (i) { fx.appendChild(el('div', { class: 'hist-item fixed', text: i.title })); });
      box.appendChild(fx);
    }
    if (h.added.length) {
      box.appendChild(el('div', { class: 'hist-note', text: 'New issues are tagged “New” in the action plan below.' }));
    }
    wrap.appendChild(box);
  }

  // ---- Hand-off: client report, client email, dev tickets ------------------
  function handoffPayload(d, recos) {
    var counts = { high: 0, med: 0, low: 0, total: recos.length };
    recos.forEach(function (r) { counts[r.sev] = (counts[r.sev] || 0) + 1; });
    var clean = recos.map(function (r) {
      return { sev: r.sev, title: r.title, detail: r.detail, source: r.source,
               current: r.current, recommended: r.recommended, code: r.code };
    });
    return { url: d.url, date: Date.now(), recos: clean, counts: counts,
             pageType: state.pageType, hist: state.hist };
  }
  var REPORT_KEEP = 5;
  async function openReport(d, recos) {
    var id = 'r' + Date.now().toString(36);
    var S = window.SEO_STORE;
    await S.set('seo_report:' + id, handoffPayload(d, recos));
    var ids = await S.get('seo_report_ids', []);
    if (!Array.isArray(ids)) ids = [];
    ids.push(id);
    if (ids.length > REPORT_KEEP) {
      var drop = ids.slice(0, ids.length - REPORT_KEEP).map(function (x) { return 'seo_report:' + x; });
      ids = ids.slice(ids.length - REPORT_KEEP);
      try { chrome.storage.local.remove(drop); } catch (e) {}
    }
    await S.set('seo_report_ids', ids);
    try { chrome.tabs.create({ url: chrome.runtime.getURL('report/report.html?id=' + id) }); } catch (e) {}
  }
  function copyText(t) {
    try { navigator.clipboard.writeText(t); return; } catch (e) {}
    try {
      var ta = document.createElement('textarea');
      ta.value = t; document.body.appendChild(ta); ta.select();
      document.execCommand('copy'); document.body.removeChild(ta);
    } catch (e2) {}
  }
  function copyBtn(ctx, label, getText) {
    return tbtn(ctx, label, function (ev) {
      copyText(getText());
      var s = ev.currentTarget.querySelector('span'), o = s.textContent;
      s.textContent = 'Copied ✓';
      setTimeout(function () { s.textContent = o; }, 1200);
    });
  }
  // ---- Hand-off views (opened from the Share sheet) --------------------------
  function handoffView(ctx, wrap, kind, d, recos) {
    var el = ctx.el, HO = window.SEO_HANDOFF;
    if (!HO) return;
    var p = handoffPayload(d, recos), host = hostOf(d);
    var box = el('div', { class: 'ov-pane' });
    if (kind === 'email') {
      var m = HO.clientEmail(p);
      var full = 'Subject: ' + m.subject + '\n\n' + m.body;
      box.appendChild(el('h2', { class: 'ov-h2', text: 'Client email' }));
      box.appendChild(el('div', { class: 'handoff-sub' }, [el('span', { text: 'Subject' }), el('b', { text: m.subject })]));
      box.appendChild(el('pre', { class: 'handoff-pre', text: m.body }));
      var acts = el('div', { class: 'handoff-row' }, [
        copyBtn(ctx, 'Copy email', function () { return full; }),
        tbtn(ctx, 'Download .txt', function () {
          window.SEO_CSV.downloadText('seo-email-' + host + '.txt', full, 'text/plain');
        })
      ]);
      var mailto = 'mailto:?subject=' + encodeURIComponent(m.subject) + '&body=' + encodeURIComponent(m.body);
      if (mailto.length < 1900) {
        var a = el('a', { class: 'sd-btn', href: mailto, target: '_blank', rel: 'noopener' });
        a.innerHTML = '<span>Open in email app</span>';
        acts.appendChild(a);
      }
      box.appendChild(acts);
      box.appendChild(el('div', { class: 'handoff-tip', text: 'Plain-language and jargon-free. Replace [Name] and [Your name], and attach the client report.' }));
    } else {
      var tickets = HO.devTickets(p);
      box.appendChild(el('h2', { class: 'ov-h2', text: 'Developer tickets (' + tickets.length + ')' }));
      box.appendChild(el('div', { class: 'handoff-row' }, [
        copyBtn(ctx, 'Copy all (Markdown)', function () { return HO.ticketsMarkdown(tickets); }),
        tbtn(ctx, 'Download .md', function () {
          window.SEO_CSV.downloadText('seo-tickets-' + host + '.md', HO.ticketsMarkdown(tickets), 'text/markdown');
        }),
        tbtn(ctx, 'Jira CSV', function () {
          window.SEO_CSV.download('seo-tickets-jira-' + host + '.csv', HO.ticketsJiraCsv(tickets));
        })
      ]));
      var list = el('div', { class: 'tk-list' });
      tickets.forEach(function (t) {
        var it = el('details', { class: 'tk' });
        it.appendChild(el('summary', {}, [
          el('span', { class: 'tk-pri ' + t.priority.toLowerCase(), text: t.priority }),
          el('span', { class: 'tk-t', text: t.title })
        ]));
        it.appendChild(el('pre', { class: 'handoff-pre', text: t.description }));
        it.appendChild(el('div', { class: 'handoff-row' }, [
          copyBtn(ctx, 'Copy ticket', function () { return '# ' + t.title + '\n\n' + t.description; })
        ]));
        list.appendChild(it);
      });
      box.appendChild(list);
      box.appendChild(el('div', { class: 'handoff-tip', text: 'One ticket per fix, with acceptance criteria. Paste into Linear, GitHub or Notion, or import the CSV into Jira.' }));
    }
    wrap.appendChild(box);
  }

  function share(kind) {
    var ctx = state.ctx, d = state.data;
    if (!ctx || !d) return;
    var recos = openRecos();
    if (kind === 'report') openReport(d, recos);
    else if (kind === 'csv') window.SEO_CSV.download('seo-sidekick-issues-' + hostOf(d) + '.csv', issuesCsv(d, recos));
    else if (kind === 'text') copyText(actionPlanText(d, recos));
    else if (kind === 'email' || kind === 'tickets') { state.view = kind; render(ctx); }
  }

  // ---- Mark done / Ignore ------------------------------------------------------
  // Ignored stays hidden on this site until restored. Done hides an issue until
  // a later audit no longer finds it (it is fixed) or 14 days pass.
  var DONE_TTL = 14 * 864e5;
  function triageKey() { return 'seo_triage:' + ((state.data && state.data.origin) || ''); }
  function keyOf(r) { return window.SEO_HISTORY ? window.SEO_HISTORY.issueKey(r) : String(r.title || '').toLowerCase(); }
  async function loadTriage() {
    var S = window.SEO_STORE;
    state.triage = S ? (await S.get(triageKey(), {})) || {} : {};
    // Done items the audit no longer finds were fixed: forget them.
    var present = {};
    aggregate(state.data).forEach(function (r) { present[keyOf(r)] = true; });
    var changed = false, now = Date.now();
    Object.keys(state.triage).forEach(function (k) {
      var t = state.triage[k];
      if (t && t.s === 'done' && (!present[k] || now - t.t > DONE_TTL)) { delete state.triage[k]; changed = true; }
    });
    if (changed) saveTriage();
  }
  function saveTriage() { if (window.SEO_STORE) window.SEO_STORE.set(triageKey(), state.triage); }
  function setTriage(r, s) {
    var k = keyOf(r);
    if (s) state.triage[k] = { s: s, t: Date.now(), title: r.title };
    else delete state.triage[k];
    saveTriage();
  }
  function triageOf(r) { var t = state.triage[keyOf(r)]; return t ? t.s : ''; }
  function allRecos() {
    if (!state.data) return [];
    var recos = aggregate(state.data);
    if (window.SEO_HISTORY) recos.forEach(function (r) { if (state.newKeys[keyOf(r)]) r.isNew = true; });
    return recos;
  }
  function openRecos() { return allRecos().filter(function (r) { return !triageOf(r); }); }

  // ---- The score -------------------------------------------------------------------
  // Transparent on purpose: each category starts at 100 and loses points per open
  // issue (High 22, Medium 9, Low 3); Speed comes from the Core Web Vitals ratings.
  var CATS = [
    { key: 'crawl', label: 'Crawl & index', w: 0.35, src: ['Tech', 'Render', 'Clicks', 'Crawlers', 'Links'] },
    { key: 'onpage', label: 'On-page', w: 0.3, src: ['On-Page', 'Schema', 'Hreflang', 'Page type'] },
    { key: 'speed', label: 'Speed', w: 0.15, src: ['Speed'] },
    { key: 'ai', label: 'AI search', w: 0.2, src: ['AI/GEO'] }
  ];
  var PENALTY = { high: 22, med: 9, low: 3 };
  function catOf(r) {
    var first = String(r.source || '').split('·')[0].trim();
    for (var i = 0; i < CATS.length; i++) if (CATS[i].src.indexOf(first) !== -1) return CATS[i].key;
    return 'onpage';
  }
  function scores(recos) {
    var out = {}, v = state.data && state.data.vitals, U = window.SEO_RECO_RULES && window.SEO_RECO_RULES._util;
    CATS.forEach(function (c) { out[c.key] = 100; });
    recos.forEach(function (r) { var k = catOf(r); if (k !== 'speed') out[k] -= PENALTY[r.sev] || 9; });
    // Speed: good 100, needs improvement 60, poor 25, averaged over what was measured.
    var pts = { good: 100, ni: 60, poor: 25 }, got = [];
    if (v && U) ['lcp', 'cls', 'inp'].forEach(function (m) { var rt = U.vitalsRating(m, v[m]); if (rt) got.push(pts[rt]); });
    out.speed = got.length ? got.reduce(function (a, b) { return a + b; }, 0) / got.length : null;
    var sum = 0, wsum = 0;
    CATS.forEach(function (c) {
      if (out[c.key] == null) return;
      out[c.key] = Math.max(0, Math.round(out[c.key]));
      sum += out[c.key] * c.w; wsum += c.w;
    });
    out.total = wsum ? Math.round(sum / wsum) : 0;
    return out;
  }
  function tone(n) { return n >= 85 ? 'ok' : (n >= 60 ? 'warn' : 'bad'); }

  // ---- Announce the audit to the rest of the panel -----------------------------
  function emit(extra) {
    var recos = state.data ? openRecos() : [];
    var detail = extra || { data: state.data, recos: recos, all: state.data ? allRecos() : [],
      scores: state.data ? scores(recos) : null, links: state.links, bots: state.bots,
      running: state.running, scanning: state.scanning, botsBusy: state.botsBusy };
    window.SEO_LAST_AUDIT = detail;
    try { window.dispatchEvent(new CustomEvent('seo:audit', { detail: detail })); } catch (e) {}
  }

  // ---- Rendering ------------------------------------------------------------------
  var SEV_LABEL = { high: 'High', med: 'Med', low: 'Low' };
  function firstSentence(s) {
    s = String(s || '').replace(/\s+/g, ' ').trim();
    var m = s.match(/^.*?[.!?](\s|$)/);
    return (m ? m[0] : s).trim();
  }
  function backBar(ctx, label, right) {
    var el = ctx.el;
    var bar = el('div', { class: 'ov-back' });
    var b = el('button', { class: 'ov-back-btn', type: 'button' });
    b.innerHTML = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="m15 6-6 6 6 6"/></svg><span>' + ctx.escapeHtml(label || 'All fixes') + '</span>';
    b.addEventListener('click', function () { state.view = 'list'; render(ctx); });
    bar.appendChild(b);
    if (right) bar.appendChild(right);
    return bar;
  }
  function renderSkeleton(ctx) {
    var wrap = ctx.qs('#report-results');
    if (!wrap) return;
    wrap.innerHTML = '<div class="ov-skel" aria-hidden="true"><div class="sk-ring"></div><div class="sk-lines"><i></i><i></i><i></i><i></i></div></div>' +
      '<div class="ov-skel-rows" aria-hidden="true"><i></i><i></i><i></i><i></i></div>';
    emit({ running: true });
  }

  function render(ctx) {
    var wrap = ctx.qs('#report-results');
    if (!wrap) return;
    wrap.innerHTML = '';
    var d = state.data;
    if (!d) return;
    var recos = allRecos();
    var open = recos.filter(function (r) { return !triageOf(r); });
    if (state.view === 'detail') renderDetail(ctx, wrap, recos);
    else if (state.view === 'email' || state.view === 'tickets') { wrap.appendChild(backBar(ctx)); handoffView(ctx, wrap, state.view, d, open); }
    else if (state.view === 'history') { wrap.appendChild(backBar(ctx)); renderHistory(ctx, wrap); }
    else if (state.view === 'insight') { wrap.appendChild(backBar(ctx)); renderAiInsight(ctx, wrap, open); }
    else renderList(ctx, wrap, recos, open);
    emit();
  }

  // This page's numbers from an imported core update report (Site audit page).
  function impactCard(ctx) {
    var r = state.impact, el = ctx.el;
    if (!r || (r.cls !== 'lost' && r.cls !== 'gained')) return null;
    var lost = r.cls === 'lost';
    var ch = r.c0 ? Math.round((r.c1 - r.c0) / r.c0 * 100) : 0;
    var box = el('section', { class: 'ov-impact ' + r.cls });
    box.appendChild(el('div', { class: 'ov-imp-h' }, [
      el('b', { text: (r.update && r.update.label) || 'Core update' }),
      el('span', { class: 'ov-imp-pill', text: lost ? 'Lost clicks' : 'Gained clicks' })
    ]));
    var nums = 'Clicks ' + r.c0.toLocaleString('en') + ' → ' + r.c1.toLocaleString('en') + (r.c0 ? ' (' + (ch > 0 ? '+' : '−') + Math.abs(ch) + '%)' : '');
    if (r.p0 && r.p1) nums += ' · Position ' + r.p0.toFixed(1) + ' → ' + r.p1.toFixed(1);
    box.appendChild(el('div', { class: 'ov-imp-n', text: nums }));
    if (r.technical) box.appendChild(el('div', { class: 'ov-imp-why', text: 'When checked: ' + r.technical.toLowerCase() + '. That’s a technical drop, not the update.' }));
    else if (lost && r.reasons.length) box.appendChild(el('div', { class: 'ov-imp-why', text: 'Likely reasons on this page: ' + r.reasons.join(', ') + '.' }));
    var go = el('button', { class: 'ov-link', type: 'button', text: 'See the whole site →' });
    go.addEventListener('click', function () {
      try { chrome.tabs.create({ url: chrome.runtime.getURL('bulk/bulk.html?view=impact&site=' + encodeURIComponent(r.site || '')) }); } catch (e) {}
    });
    box.appendChild(go);
    return box;
  }

  // One-time rating card (shared/nudge.js). Either button retires it for good.
  function nudgeCard(ctx) {
    var el = ctx.el, N = window.SEO_NUDGE;
    var box = el('section', { class: 'ov-nudge', 'aria-label': 'Rate SEO Sidekick' });
    box.appendChild(el('b', { text: 'Is SEO Sidekick useful?' }));
    box.appendChild(el('p', { text: 'A rating on the Chrome Web Store helps other SEOs find it. It takes about 30 seconds.' }));
    var rate = el('button', { type: 'button', class: 'ov-btn primary', text: 'Rate it' });
    var later = el('button', { type: 'button', class: 'ov-btn', text: 'Not now' });
    function close(how) {
      state.nudge = false;
      try { N.done(how); } catch (e) {}
      render(ctx);
    }
    rate.addEventListener('click', function () {
      try { chrome.tabs.create({ url: N.REVIEWS_URL }); } catch (e) { try { window.open(N.REVIEWS_URL, '_blank', 'noopener'); } catch (e2) {} }
      close('rated');
    });
    later.addEventListener('click', function () { close('later'); });
    box.appendChild(el('div', { class: 'ov-nudge-row' }, [rate, later]));
    return box;
  }

  function renderList(ctx, wrap, recos, open) {
    var el = ctx.el, sc = scores(open);
    // Score + category bars.
    var top = el('section', { class: 'ov-score' });
    var ring = el('div', { class: 'ov-ring ' + tone(sc.total), role: 'img', 'aria-label': 'Score ' + sc.total + ' out of 100' });
    ring.style.setProperty('--p', sc.total + '%');
    ring.innerHTML = '<div class="ov-ring-in"><b>' + sc.total + '</b><small>of 100</small></div>';
    top.appendChild(ring);
    var cats = el('div', { class: 'ov-cats' });
    CATS.forEach(function (c) {
      var v = sc[c.key];
      var row = el('div', { class: 'ov-cat' }, [
        el('span', { class: 'ov-cat-l', text: c.label }),
        el('span', { class: 'ov-bar' }, [el('span', { class: 'ov-bar-f ' + (v == null ? '' : tone(v)) })]),
        el('span', { class: 'ov-cat-v', text: v == null ? '—' : String(v) })
      ]);
      if (v != null) row.querySelector('.ov-bar-f').style.width = v + '%';
      cats.appendChild(row);
    });
    var how = el('button', { class: 'ov-link', type: 'button', text: 'How the score works' });
    how.addEventListener('click', function () { state.view = 'how'; render(ctx); });
    cats.appendChild(how);
    top.appendChild(cats);
    var imp = impactCard(ctx);
    if (imp) wrap.appendChild(imp);
    wrap.appendChild(top);
    if (state.view === 'how') {
      wrap.appendChild(el('div', { class: 'ov-how' }, [
        el('p', { text: 'Each category starts at 100 and loses 22 points per open High issue, 9 per Medium and 3 per Low. Speed comes from Core Web Vitals measured on this visit: good 100, needs improvement 60, poor 25. The total weights Crawl & index 35%, On-page 30%, AI search 20% and Speed 15%. Ignored and done issues don’t count.' })
      ]));
      state.view = 'list';
    }

    // History, one line.
    var hl = el('button', { class: 'ov-hist', type: 'button' });
    var h = state.hist;
    if (h) {
      var delta = state.trend.length > 1 ? state.trend[state.trend.length - 2] - state.trend[state.trend.length - 1] : 0;
      hl.textContent = 'Since ' + fmtWhen(h.prevTs) + ': ' + h.fixed.length + ' fixed, ' + h.added.length + ' new' +
        (delta ? ' · ' + (delta > 0 ? delta + ' fewer issues' : (-delta) + ' more issues') : '');
    } else hl.textContent = state.histBaseline ? 'New baseline saved after the rules update' : 'First check of this page saved · re-check after fixing';
    hl.addEventListener('click', function () { state.view = 'history'; render(ctx); });
    wrap.appendChild(hl);
    if (state.nudge) wrap.appendChild(nudgeCard(ctx));

    // Filters.
    var counts = { high: 0, med: 0, low: 0, done: 0, ignored: 0 };
    recos.forEach(function (r) { var t = triageOf(r); if (t) counts[t]++; else counts[r.sev] = (counts[r.sev] || 0) + 1; });
    var FILTERS = [['all', 'All', open.length], ['high', 'High', counts.high], ['med', 'Medium', counts.med], ['low', 'Low', counts.low]];
    if (counts.done) FILTERS.push(['done', 'Done', counts.done]);
    if (counts.ignored) FILTERS.push(['ignored', 'Ignored', counts.ignored]);
    var fr = el('div', { class: 'ov-filters', role: 'group', 'aria-label': 'Filter fixes' });
    FILTERS.forEach(function (f) {
      var b = el('button', { type: 'button', class: 'ov-chip' + (state.filter === f[0] ? ' on' : ''), 'aria-pressed': state.filter === f[0] ? 'true' : 'false', text: f[1] + ' ' + f[2] });
      b.addEventListener('click', function () { state.filter = f[0]; state.showAll = false; render(ctx); });
      fr.appendChild(b);
    });
    wrap.appendChild(fr);

    // Fixes, one line each.
    var list = recos.filter(function (r) {
      var t = triageOf(r);
      if (state.filter === 'done' || state.filter === 'ignored') return t === state.filter;
      if (t) return false;
      return state.filter === 'all' || r.sev === state.filter;
    });
    var LIMIT = 6, shown = state.showAll ? list : list.slice(0, LIMIT);
    var box = el('div', { class: 'ov-list' });
    if (!list.length) {
      box.appendChild(el('div', { class: 'ov-empty', text: state.filter === 'all' ? '✓ Nothing left to fix on this page.' : 'Nothing in this filter.' }));
    }
    shown.forEach(function (r) {
      var row = el('button', { type: 'button', class: 'ov-row' });
      var sev = el('span', { class: 'ov-sev ' + r.sev, text: SEV_LABEL[r.sev] || 'Med' });
      var txt = el('span', { class: 'ov-row-t' }, [
        el('b', { text: r.title }),
        el('small', { text: String(r.source || '').split('·')[0].trim() + ' · ' + firstSentence(r.detail || (r.current != null ? 'Now: ' + r.current : '')) })
      ]);
      row.appendChild(sev);
      row.appendChild(txt);
      if (r.isNew) row.appendChild(el('span', { class: 'reco-new', text: 'New' }));
      row.insertAdjacentHTML('beforeend', '<svg class="ov-chev" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>');
      row.addEventListener('click', function () { state.view = 'detail'; state.detailKey = keyOf(r); render(ctx); });
      box.appendChild(row);
    });
    if (list.length > LIMIT) {
      var more = el('button', { type: 'button', class: 'ov-more' }, [
        el('span', { text: state.showAll ? 'Show fewer' : 'Show ' + (list.length - LIMIT) + ' more' })
      ]);
      more.addEventListener('click', function () { state.showAll = !state.showAll; render(ctx); });
      box.appendChild(more);
    }
    wrap.appendChild(box);

    // Not yet run: the slower checks.
    var pending = [];
    if (!state.links) pending.push('broken links');
    if (!state.bots) pending.push('crawler view');
    if (pending.length && !state.full) wrap.appendChild(el('div', { class: 'ov-note', text: 'Not checked yet: ' + pending.join(' and ') + '. “Run full audit” adds them.' }));

    // On-device AI root causes, only where it can run.
    if (window.SEO_AI && open.length >= 2) {
      window.SEO_AI.availability().then(function (a) {
        if (a === 'unsupported' || a === 'unavailable' || state.view !== 'list') return;
        if (ctx.qs('#report-results .ov-ai')) return;
        var b = el('button', { type: 'button', class: 'ov-ai', text: '✨ Explain the root causes with on-device AI' });
        b.addEventListener('click', function () { state.view = 'insight'; render(ctx); if (!state.clusters && !state.aiBusy) runAiInsight(ctx); });
        var note = ctx.qs('#report-results .ov-foot');
        if (note) note.parentNode.insertBefore(b, note); else wrap.appendChild(b);
      });
    }

    // Bottom actions.
    var foot = el('div', { class: 'ov-foot' });
    var sh = el('button', { type: 'button', class: 'ov-btn', text: 'Share report' });
    sh.addEventListener('click', function () { if (window.SEO_SHELL) window.SEO_SHELL.openShare(); });
    var busy = state.full || state.scanning || state.botsBusy;
    var label = busy ? (state.scanning ? 'Checking links…' : (state.botsBusy ? 'Checking crawlers…' : 'Auditing…'))
      : ((state.links && state.bots) ? 'Re-run audit' : 'Run full audit');
    var go = el('button', { type: 'button', class: 'ov-btn primary', text: label });
    go.disabled = busy;
    go.addEventListener('click', function () { if (state.links && state.bots) run(ctx, true); else fullAudit(ctx); });
    foot.appendChild(sh); foot.appendChild(go);
    wrap.appendChild(foot);
  }

  function renderDetail(ctx, wrap, recos) {
    var el = ctx.el;
    // Navigate within what the list shows (open issues, or the current triage filter).
    var pool = recos.filter(function (r) {
      var t = triageOf(r);
      if (state.filter === 'done' || state.filter === 'ignored') return t === state.filter;
      return !t && (state.filter === 'all' || r.sev === state.filter);
    });
    var idx = -1;
    pool.forEach(function (r, i) { if (idx < 0 && keyOf(r) === state.detailKey) idx = i; });
    var r = idx >= 0 ? pool[idx] : recos.filter(function (x) { return keyOf(x) === state.detailKey; })[0];
    if (!r) { state.view = 'list'; renderList(ctx, wrap, recos, recos.filter(function (x) { return !triageOf(x); })); return; }

    var nav = el('div', { class: 'ov-back-r' });
    if (idx >= 0) {
      nav.appendChild(el('span', { class: 'ov-pos', text: (idx + 1) + ' of ' + pool.length }));
      var nx = el('button', { type: 'button', class: 'ov-iconbtn', 'aria-label': 'Next fix' });
      nx.innerHTML = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>';
      nx.disabled = pool.length < 2;
      nx.addEventListener('click', function () { state.detailKey = keyOf(pool[(idx + 1) % pool.length]); render(ctx); });
      nav.appendChild(nx);
    }
    wrap.appendChild(backBar(ctx, 'All fixes', nav));

    var pane = el('div', { class: 'ov-pane fix-detail' });
    pane.appendChild(el('div', { class: 'ov-meta' }, [
      el('span', { class: 'ov-sev ' + r.sev, text: { high: 'High', med: 'Medium', low: 'Low' }[r.sev] || 'Medium' }),
      el('span', { text: String(r.source || '') })
    ]));
    pane.appendChild(el('h2', { class: 'ov-h2', text: r.title }));
    var card = window.SEO_RECO.card(ctx, r);
    var code = card.querySelector('.reco-code');
    if (code) code.open = true;
    pane.appendChild(card);

    var t = triageOf(r);
    var acts = el('div', { class: 'ov-acts' });
    var copyWhat = r.code || (r.recommended != null ? String(r.recommended) : r.title + '\n' + (r.detail || ''));
    acts.appendChild(copyBtnPlain(ctx, r.code ? 'Copy fix' : 'Copy', copyWhat, 'primary'));
    var done = el('button', { type: 'button', class: 'ov-btn', text: t === 'done' ? 'Not done' : 'Mark done' });
    done.addEventListener('click', function () { setTriage(r, t === 'done' ? '' : 'done'); afterTriage(ctx, pool, idx); });
    var ign = el('button', { type: 'button', class: 'ov-btn', text: t === 'ignored' ? 'Restore' : 'Ignore' });
    ign.addEventListener('click', function () { setTriage(r, t === 'ignored' ? '' : 'ignored'); afterTriage(ctx, pool, idx); });
    acts.appendChild(done); acts.appendChild(ign);
    pane.appendChild(acts);
    pane.appendChild(el('p', { class: 'ov-small', text: 'Done hides a fix until the next audit stops finding it. Ignored stays hidden on this site until you restore it.' }));
    wrap.appendChild(pane);

    var next = pool.filter(function (x, i) { return i !== idx; }).slice(0, 2);
    if (next.length) {
      var up = el('div', { class: 'ov-list ov-next' });
      up.appendChild(el('div', { class: 'ov-next-h', text: 'Up next' }));
      next.forEach(function (x) {
        var row = el('button', { type: 'button', class: 'ov-row' }, [
          el('span', { class: 'ov-sev ' + x.sev, text: SEV_LABEL[x.sev] || 'Med' }),
          el('span', { class: 'ov-row-t' }, [el('b', { text: x.title })])
        ]);
        row.addEventListener('click', function () { state.detailKey = keyOf(x); render(ctx); });
        up.appendChild(row);
      });
      wrap.appendChild(up);
    }
  }
  function afterTriage(ctx, pool, idx) {
    var rest = pool.filter(function (x, i) { return i !== idx && !triageOf(x); });
    if (rest.length && state.filter !== 'done' && state.filter !== 'ignored') { state.detailKey = keyOf(rest[Math.min(idx, rest.length - 1)]); }
    else state.view = 'list';
    render(ctx);
  }
  function copyBtnPlain(ctx, label, text, cls) {
    var b = ctx.el('button', { type: 'button', class: 'ov-btn ' + (cls || ''), text: label });
    b.addEventListener('click', function () {
      copyText(text);
      b.textContent = 'Copied ✓';
      setTimeout(function () { b.textContent = label; }, 1200);
    });
    return b;
  }

  function tbtn(ctx, label, onClick) {
    var b = ctx.el('button', { class: 'sd-btn' });
    b.innerHTML = '<span>' + ctx.escapeHtml(label) + '</span>';
    b.addEventListener('click', onClick);
    return b;
  }
  function hostOf(d) { try { return new URL(d.url).hostname; } catch (e) { return 'page'; } }

  function actionPlanText(d, recos) {
    var order = { high: 0, med: 1, low: 2 };
    var list = recos.slice().sort(function (a, b) { return (order[a.sev] || 1) - (order[b.sev] || 1); });
    var L = [];
    L.push('SEO Sidekick — Action plan');
    L.push('URL: ' + d.url);
    L.push('Generated: ' + new Date().toString());
    L.push('Total: ' + recos.length + ' recommendation(s)');
    L.push('=====================================================');
    L.push('');
    list.forEach(function (r, i) {
      L.push((i + 1) + '. [' + (r.sev || 'med').toUpperCase() + '] (' + (r.source || '') + ') ' + r.title);
      if (r.detail) L.push('   ' + r.detail);
      if (r.current != null) L.push('   Now: ' + r.current);
      if (r.recommended != null) L.push('   Use: ' + r.recommended);
      if (r.code) { L.push('   Fix:'); r.code.split('\n').forEach(function (ln) { L.push('     ' + ln); }); }
      L.push('');
    });
    return L.join('\n');
  }

  // Export every issue + recommendation as an Excel-friendly CSV (one row each).
  function issuesCsv(d, recos) {
    var order = { high: 0, med: 1, low: 2 };
    var PLABEL = { high: 'High', med: 'Medium', low: 'Low' };
    var list = recos.slice().sort(function (a, b) { return (order[a.sev] || 1) - (order[b.sev] || 1); });
    var rows = [['#', 'Priority', 'Source', 'Issue', 'Explanation', 'Current value', 'Recommended value', 'Fix code', 'Page URL']];
    list.forEach(function (r, i) {
      rows.push([
        i + 1,
        PLABEL[r.sev] || 'Medium',
        r.source || '',
        r.title || '',
        r.detail || '',
        r.current == null ? '' : r.current,
        r.recommended == null ? '' : r.recommended,
        r.code || '',
        d.url || ''
      ]);
    });
    return window.SEO_CSV.toCsv(rows);
  }

  window.SEO_TABS.report = { init: init };
  window.SEO_OVERVIEW = {
    run: function (force) { if (state.ctx) return run(state.ctx, force); },
    fullAudit: function () { if (state.ctx) return fullAudit(state.ctx); },
    remeasureVitals: function () { return state.ctx ? remeasureVitals(state.ctx) : null; },
    checkCrawlers: function () { if (state.ctx) return checkCrawlers(state.ctx); },
    scanLinks: function () { if (state.ctx) return scanLinks(state.ctx); },
    share: share,
    hasData: function () { return !!state.data; }
  };
})();
