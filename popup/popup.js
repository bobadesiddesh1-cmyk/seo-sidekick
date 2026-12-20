/**
 * popup/popup.js — the side panel shell (v3): four views, lazy sections.
 *
 *   Overview   the audit at a glance (tabs/report.js)
 *   Audit      sections hosting the on-page tools: preview, on-page, schema,
 *              links, hreflang, link highlighter
 *   Crawl      indexing, speed, server vs JavaScript, crawler view, clicks
 *   AI search  eligibility + crawler access (tabs/aisearch.js), content analysis
 *
 * Each section is a <details>; its tool module starts the first time it opens,
 * so nothing slow runs until it is wanted. The Overview's `seo:audit` event
 * fills the page-vitals strip and every section's status badge. Also here:
 * the Share sheet, the ⋯ menu (site audit, re-run, theme), keyboard support for
 * the tabs, and following the browser tab the panel is docked beside.
 */
(function () {
  'use strict';

  var ctx = {
    activeTab: null,          // {id, url, title}
    send: sendBg,
    qs: function (s, r) { return (r || document).querySelector(s); },
    qsa: function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); },
    el: makeEl,
    escapeHtml: escapeHtml,
    pageContext: pageContext
  };

  // Compact page extract for on-device AI prompts. Fetched once per panel load.
  var _pageCtx = null;
  function pageContext() {
    if (_pageCtx) return _pageCtx;
    _pageCtx = sendBg({ type: 'page-context' }).then(function (r) {
      return (r && r.ok && r.data) ? r.data : null;
    });
    return _pageCtx;
  }

  function sendBg(message) {
    // Always target the analyzed tab explicitly (the side panel persists across
    // tab switches, so we can't rely on the worker's own "active tab").
    if (message && !message.tabId && ctx.activeTab && ctx.activeTab.id != null &&
        message.type !== 'fetch-resource') {
      message.tabId = ctx.activeTab.id;
      message.tabUrl = ctx.activeTab.url;
    }
    return new Promise(function (resolve) {
      try {
        chrome.runtime.sendMessage(message, function (resp) {
          if (chrome.runtime && chrome.runtime.lastError) {
            resolve({ ok: false, error: chrome.runtime.lastError.message });
            return;
          }
          resolve(resp || { ok: false, error: 'No response' });
        });
      } catch (e) {
        resolve({ ok: false, error: String(e) });
      }
    });
  }

  function makeEl(tag, attrs, children) {
    var e = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) {
      if (k === 'class') e.className = attrs[k];
      else if (k === 'text') e.textContent = attrs[k];
      else if (k === 'html') e.innerHTML = attrs[k];
      else e.setAttribute(k, attrs[k]);
    });
    if (children) (Array.isArray(children) ? children : [children]).forEach(function (c) {
      if (c == null) return;
      e.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
    });
    return e;
  }

  function escapeHtml(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  // ---- Modules -------------------------------------------------------------------
  var TABS = {}; // name -> module (registered by tab files on window.SEO_TABS)
  var initialized = {};
  function registerTabs() {
    var reg = window.SEO_TABS || {};
    Object.keys(reg).forEach(function (name) { TABS[name] = reg[name]; });
  }
  function start(name) {
    var mod = TABS[name];
    if (!mod) return;
    if (!initialized[name] && typeof mod.init === 'function') {
      initialized[name] = true;
      try { mod.init(ctx); } catch (e) { /* isolate a module failure */ }
    }
    if (typeof mod.onShow === 'function') { try { mod.onShow(ctx); } catch (e) {} }
  }

  // ---- Views -----------------------------------------------------------------------
  var VIEWS = ['overview', 'audit', 'crawl', 'aisearch'];
  function activate(name, opts) {
    if (VIEWS.indexOf(name) === -1) name = 'overview';
    ctx.qsa('.vtabs .tab').forEach(function (t) {
      var on = t.getAttribute('data-tab') === name;
      t.setAttribute('aria-selected', on ? 'true' : 'false');
      t.tabIndex = on ? 0 : -1;
    });
    ctx.qsa('.view').forEach(function (v) { v.classList.toggle('is-active', v.getAttribute('data-view') === name); });
    if (name === 'aisearch') start('aisearch');
    if (opts && opts.sec) openSection(opts.sec);
    else window.scrollTo(0, 0);
  }
  function openSection(key) {
    var d = ctx.qs('.sec[data-sec="' + key + '"]');
    if (!d) return;
    d.open = true;
    setTimeout(function () { try { d.scrollIntoView({ block: 'start', behavior: 'smooth' }); } catch (e) { d.scrollIntoView(); } }, 30);
  }
  function currentView() {
    var t = document.querySelector('.vtabs .tab[aria-selected="true"]');
    return t ? t.getAttribute('data-tab') : 'overview';
  }
  function wireViews() {
    var tabs = ctx.qsa('.vtabs .tab');
    tabs.forEach(function (t, i) {
      t.addEventListener('click', function () { activate(t.getAttribute('data-tab')); });
      t.addEventListener('keydown', function (e) {
        var j = e.key === 'ArrowRight' ? i + 1 : e.key === 'ArrowLeft' ? i - 1 : e.key === 'Home' ? 0 : e.key === 'End' ? tabs.length - 1 : null;
        if (j == null) return;
        e.preventDefault();
        var n = tabs[(j + tabs.length) % tabs.length];
        activate(n.getAttribute('data-tab')); n.focus();
      });
    });
    ctx.qsa('.sec').forEach(function (d) {
      d.addEventListener('toggle', function () {
        if (d.open) start(d.getAttribute('data-mod'));
      });
    });
  }

  // ---- Status from the Overview's audit ---------------------------------------
  // Which open recommendations belong to which section (by the tool that found them).
  var SEC_SRC = {
    preview: function (r) { return has(r, 'On-Page') && /title|description/i.test(r.title); },
    onpage: 'On-Page', schema: ['Schema', 'Page type'], links: 'Links', hreflang: 'Hreflang',
    tech: 'Tech', speed: 'Speed', render: 'Render', bots: 'Crawlers', clicks: 'Clicks', aicontent: 'AI/GEO'
  };
  function has(r, src) {
    return String(r.source || '').split('·').some(function (s) { return s.trim() === src; });
  }
  function badges(A) {
    ctx.qsa('.sec-badge').forEach(function (b) {
      var key = b.getAttribute('data-badge'), m = SEC_SRC[key];
      var cls = 'b-off', txt = '·';
      if (key === 'highlight') { txt = 'Tool'; }
      else if (A && A.running) { txt = '…'; }
      else if (A && A.data && m) {
        if (key === 'links' && !A.links) txt = 'Scan';
        else if (key === 'bots' && !A.bots) txt = 'Run';
        else {
          var list = A.recos.filter(typeof m === 'function' ? m : function (r) {
            return (Array.isArray(m) ? m : [m]).some(function (s) { return has(r, s); });
          });
          if (!list.length) { cls = 'b-ok'; txt = 'Passed'; }
          else {
            var worst = list.some(function (r) { return r.sev === 'high'; }) ? 'high' : (list.some(function (r) { return r.sev === 'med'; }) ? 'med' : 'low');
            cls = 'b-' + worst; txt = list.length + (list.length === 1 ? ' fix' : ' fixes');
          }
        }
      }
      b.className = 'sec-badge ' + cls;
      b.textContent = txt;
    });
  }
  function chip(text, tone, target, title) {
    var b = makeEl('button', { type: 'button', class: 'vchip ' + tone, text: text });
    if (title) b.title = title;
    if (target) b.addEventListener('click', function () { activate(target[0], { sec: target[1] }); });
    return b;
  }
  function vitalsStrip(A) {
    var box = ctx.qs('#vitals');
    if (!box) return;
    box.innerHTML = '';
    if (!A || A.running) { box.appendChild(makeEl('span', { class: 'vchip wait', text: 'Checking this page…' })); return; }
    if (A.error || !A.data) { box.appendChild(makeEl('span', { class: 'vchip wait', text: A.error || 'No audit yet' })); return; }
    var d = A.data, U = window.SEO_RECO_RULES && window.SEO_RECO_RULES._util;
    var st = d.headers && d.headers.status;
    if (st) box.appendChild(chip(st + (st >= 200 && st < 300 ? ' OK' : ''), st >= 200 && st < 300 ? 'ok' : (st < 400 ? 'warn' : 'bad'), ['crawl', 'tech'], 'HTTP status'));
    var meta = (d.onpage && d.onpage.robots) || '', xr = (d.headers && d.headers.headers && d.headers.headers['x-robots-tag']) || '';
    var robotsOk = true;
    if (U && d.robots && d.robots.status >= 200 && d.robots.status < 300 && d.robots.body) robotsOk = U.robotsAllows(U.parseRobots(d.robots.body).groups, 'googlebot', d.path || '/');
    var indexable = st >= 200 && st < 300 && !/noindex/i.test(meta + ' ' + xr) && robotsOk;
    box.appendChild(chip(indexable ? 'Indexable' : 'Not indexable', indexable ? 'ok' : 'bad', ['crawl', 'tech']));
    if (window.SEO_INTEL) {
      var ca = window.SEO_INTEL.canonicalAssess(d.url, d.onpage && d.onpage.canonical).status;
      var CA = { self: ['Canonical ✓', 'ok'], consolidated: ['Canonical ✓', 'ok'], missing: ['No canonical', 'warn'], different: ['Canonical elsewhere', 'warn'], issue: ['Canonical issue', 'bad'] }[ca];
      if (CA) box.appendChild(chip(CA[0], CA[1], ['audit', 'onpage']));
    }
    if (U && d.rawMetrics && d.rendered) {
      var ra = U.renderAnalyze(d.rawMetrics, d.rendered);
      if (ra) box.appendChild(chip(ra.coverage + '% server-rendered', ra.coverage >= 85 ? 'ok' : (ra.coverage >= 50 ? 'warn' : 'bad'), ['crawl', 'render']));
    }
    var v = d.vitals;
    if (U && v && v.lcp != null) {
      var rt = U.vitalsRating('lcp', v.lcp);
      box.appendChild(chip('LCP ' + (v.lcp / 1000).toFixed(v.lcp < 1000 ? 2 : 1) + 's', rt === 'good' ? 'ok' : (rt === 'ni' ? 'warn' : 'bad'), ['crawl', 'speed'], 'Largest Contentful Paint on this visit'));
    }
  }
  function urlPill() {
    var p = ctx.qs('#page-url'), t = ctx.activeTab;
    if (!p) return;
    var txt = 'SEO Sidekick';
    if (t && /^https?:/i.test(t.url || '')) {
      try { var u = new URL(t.url); txt = u.hostname.replace(/^www\./, '') + (u.pathname === '/' ? '' : u.pathname); } catch (e) {}
      p.title = t.url;
    }
    p.textContent = txt;
  }

  // ---- Share sheet --------------------------------------------------------------
  var lastFocus = null;
  function openShare() {
    var w = ctx.qs('#share-sheet');
    if (!w) return;
    var A = window.SEO_LAST_AUDIT;
    var sub = ctx.qs('#share-sub');
    if (sub) sub.textContent = A && A.data ? (A.recos.length + ' open fixes · score ' + (A.scores ? A.scores.total : '—') + ' · ' + new Date().toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })) : 'Run the audit first.';
    ctx.qsa('[data-share]', w).forEach(function (b) { b.disabled = !(A && A.data); });
    lastFocus = document.activeElement;
    w.hidden = false;
    var first = ctx.qs('[data-share]', w);
    if (first) first.focus();
  }
  function closeShare() {
    var w = ctx.qs('#share-sheet');
    if (!w || w.hidden) return;
    w.hidden = true;
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }
  function wireShare() {
    var w = ctx.qs('#share-sheet');
    ctx.qs('#btn-share').addEventListener('click', openShare);
    w.addEventListener('click', function (e) {
      var t = e.target.closest('[data-close],[data-share]');
      if (!t) return;
      if (t.hasAttribute('data-close')) { closeShare(); return; }
      var kind = t.getAttribute('data-share');
      closeShare();
      if (kind === 'email' || kind === 'tickets') activate('overview');
      if (window.SEO_OVERVIEW) window.SEO_OVERVIEW.share(kind);
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') { closeShare(); closeMenu(); }
    });
  }

  // ---- ⋯ menu and theme ------------------------------------------------------------
  function closeMenu() {
    var m = ctx.qs('#more-menu'), b = ctx.qs('#btn-more');
    if (!m || m.hidden) return;
    m.hidden = true; b.setAttribute('aria-expanded', 'false');
  }
  function applyTheme(t) {
    if (t === 'light' || t === 'dark') document.documentElement.setAttribute('data-theme', t);
    else document.documentElement.removeAttribute('data-theme');
    ctx.qsa('[data-theme-set]').forEach(function (b) { b.setAttribute('aria-checked', b.getAttribute('data-theme-set') === (t || 'system') ? 'true' : 'false'); });
  }
  function wireMenu() {
    var m = ctx.qs('#more-menu'), b = ctx.qs('#btn-more');
    b.addEventListener('click', function (e) {
      e.stopPropagation();
      var open = m.hidden;
      m.hidden = !open; b.setAttribute('aria-expanded', open ? 'true' : 'false');
      if (open) { var f = ctx.qs('[role="menuitem"]', m); if (f) f.focus(); }
    });
    document.addEventListener('click', function (e) { if (!m.hidden && !m.contains(e.target)) closeMenu(); });
    m.addEventListener('click', function (e) {
      var act = e.target.closest('[data-act]'), th = e.target.closest('[data-theme-set]');
      if (th) {
        var t = th.getAttribute('data-theme-set');
        applyTheme(t);
        if (window.SEO_STORE) window.SEO_STORE.set('seo_theme', t);
        return;
      }
      if (!act) return;
      closeMenu();
      var a = act.getAttribute('data-act');
      if (a === 'rerun' && window.SEO_OVERVIEW) { activate('overview'); window.SEO_OVERVIEW.run(true); }
      if (a === 'bulk' || a === 'impact') {
        var site = '', q = [];
        try { site = new URL(ctx.activeTab.url).origin; } catch (err) {}
        if (a === 'impact') q.push('view=impact');
        if (/^https?:/.test(site)) q.push('site=' + encodeURIComponent(site));
        try { chrome.tabs.create({ url: chrome.runtime.getURL('bulk/bulk.html' + (q.length ? '?' + q.join('&') : '')) }); } catch (err) {}
      }
    });
  }

  // ---- Following the browser tab ---------------------------------------------------
  async function loadActiveTab() {
    try {
      var tabs = await new Promise(function (resolve) {
        chrome.tabs.query({ active: true, currentWindow: true }, resolve);
      });
      ctx.activeTab = tabs && tabs[0] ? tabs[0] : null;
    } catch (e) { ctx.activeTab = null; }
  }

  // The side panel stays open as the user switches/navigates tabs. Follow the
  // active page: on a real change, reload the panel (all module state lives in
  // per-file closures, so a reload is the clean way to re-analyze the new page).
  // The selected view is preserved across the reload via sessionStorage.
  var reloadTimer = null;
  function followActiveTab() {
    function schedule() {
      if (reloadTimer) clearTimeout(reloadTimer);
      reloadTimer = setTimeout(function () {
        var prevTab = ctx.activeTab;
        var prevId = prevTab && prevTab.id;
        var prevUrl = prevTab && prevTab.url;
        loadActiveTab().then(function () {
          var t = ctx.activeTab;
          if (!t) return;
          // Our own pages (client report, bulk audit) open in a new tab — keep
          // showing the page that was being analysed instead of reloading.
          if (prevTab && isOwnPage(t.url)) { ctx.activeTab = prevTab; return; }
          if (t.id === prevId && t.url === prevUrl) return; // nothing changed
          try { sessionStorage.setItem('seo_tab', currentView()); } catch (e) {}
          location.reload();
        });
      }, 350);
    }
    try { chrome.tabs.onActivated.addListener(schedule); } catch (e) {}
    try {
      chrome.tabs.onUpdated.addListener(function (tabId, info) {
        if (info.status === 'complete' && ctx.activeTab && tabId === ctx.activeTab.id) schedule();
      });
    } catch (e) {}
  }
  function isOwnPage(url) {
    try { return !!url && url.indexOf(chrome.runtime.getURL('')) === 0; } catch (e) { return false; }
  }

  // Older builds remembered a tab name; map it onto the new views.
  var LEGACY = { report: ['overview'], links: ['audit', 'links'], onpage: ['audit', 'onpage'], schema: ['audit', 'schema'],
    hreflang: ['audit', 'hreflang'], highlight: ['audit', 'highlight'], preview: ['audit', 'preview'],
    tech: ['crawl', 'tech'], render: ['crawl', 'render'], ai: ['aisearch'] };

  document.addEventListener('DOMContentLoaded', async function () {
    registerTabs();
    wireViews();
    wireShare();
    wireMenu();
    window.SEO_SHELL = { openShare: openShare, activate: activate, openSection: openSection };
    if (window.SEO_STORE) window.SEO_STORE.get('seo_theme', 'system').then(applyTheme);
    window.addEventListener('seo:audit', function (e) { vitalsStrip(e.detail); badges(e.detail); });
    await loadActiveTab();
    urlPill();
    followActiveTab();

    var startView = 'overview', sec = null;
    try { startView = sessionStorage.getItem('seo_tab') || 'overview'; } catch (e) {}
    if (LEGACY[startView]) { sec = LEGACY[startView][1]; startView = LEGACY[startView][0]; }
    // The speed and AI search views listen for the audit, so start them first.
    start('speed');
    start('aisearch');
    start('report');
    activate(startView, sec ? { sec: sec } : null);
  });
})();
