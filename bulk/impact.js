/**
 * bulk/impact.js — the "Core update impact" view of the Site audit page.
 *
 * 1. Pick a core update; the page works out a before and an after window of
 *    the same length and shows them to enter in Search Console (Compare).
 * 2. The Pages export (ZIP or CSV) is read on-device (shared/gsc-import.js).
 * 3. Pages are split into lost / gained / steady (±25% clicks), grouped by
 *    folder or page type, and the 50 biggest losers and 50 biggest winners are
 *    fetched and checked like the Site audit (server HTML). A trait counts as a
 *    likely cause only if it is much more common on losers than on winners.
 *
 * Nothing leaves the browser: the page fetches go straight to the site.
 */
(function () {
  'use strict';

  var G = window.SEO_GSC, I = window.SEO_IMPACT;
  var AUDIT_EACH = 50, CONCURRENCY = 4;
  var S = { report: null, view: 'audit', updateId: G.UPDATES[0].id, custom: { start: '', end: '' },
    files: null, parsed: null, swap: false, readErr: '', reading: false,
    by: 'section', groupsAll: false, list: 'lost', shown: 25, auditing: false, stop: false, done: 0, total: 0 };

  function $(s, r) { return (r || document).querySelector(s); }
  function B() { return window.__SEO_bulk; }
  function el(t, a, k) { return B().el(t, a, k); }
  function btn(l, f, c) { return B().btn(l, f, c); }
  function fmtN(n) { return Math.round(n).toLocaleString('en'); }
  function compact(n) {
    if (n >= 1e6) return (n / 1e6).toFixed(n >= 1e7 ? 1 : 2).replace(/\.?0+$/, '') + 'M';
    if (n >= 1e4) return (n / 1e3).toFixed(n >= 1e5 ? 0 : 1).replace(/\.0$/, '') + 'K';
    return fmtN(n);
  }
  function pctTxt(ch) { return (ch > 0 ? '+' : ch < 0 ? '−' : '') + Math.abs(Math.round(ch * 100)) + '%'; }
  function arrow(ch) { return ch < 0 ? '▼ ' : ch > 0 ? '▲ ' : ''; }
  function pathOf(u, site) { try { var x = new URL(u); return (x.origin === site ? '' : x.host) + (x.pathname || '/') + x.search; } catch (e) { return u; } }
  function hostOf(u) { try { return new URL(u).hostname.replace(/^www\./, ''); } catch (e) { return ''; } }
  function strip(u) { try { var x = new URL(u); x.hash = ''; return x.href.replace(/\/$/, ''); } catch (e) { return u; } }

  function update() {
    if (S.updateId === 'custom') {
      if (!S.custom.start) return null;
      return { id: 'custom', label: 'Change from ' + G.fmtDay(S.custom.start, true), start: S.custom.start, end: S.custom.end || S.custom.start, custom: true };
    }
    return G.UPDATES.filter(function (u) { return u.id === S.updateId; })[0];
  }

  // ---- views ----------------------------------------------------------------
  function setView(v, push) {
    S.view = v;
    document.querySelectorAll('.bk-view').forEach(function (b) {
      var on = b.getAttribute('data-view') === v;
      b.classList.toggle('on', on); b.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    $('#view-audit').hidden = v !== 'audit';
    $('#view-impact').hidden = v !== 'impact';
    $('#bk-title').textContent = v === 'impact' ? 'Core update impact' : 'Site audit';
    $('#bk-sub').textContent = v === 'impact' ? 'Which parts of your site a Google core update hit, from your own Search Console data.'
      : 'Check up to 500 pages from a sitemap or a URL list — the server HTML, as crawlers see it.';
    document.title = 'SEO Sidekick — ' + (v === 'impact' ? 'Core update impact' : 'Site audit');
    if (push) {
      try { var q = new URLSearchParams(location.search); if (v === 'impact') q.set('view', 'impact'); else q.delete('view'); history.replaceState(null, '', '?' + q.toString()); } catch (e) {}
    }
    if (v === 'impact') paint();
  }

  function paint() {
    var root = $('#view-impact');
    root.innerHTML = '';
    if (S.report) paintReport(root); else paintImport(root);
  }

  // ---- 1. import --------------------------------------------------------------
  function paintImport(root) {
    root.appendChild(el('section', { class: 'bk-card im-intro' }, [
      el('h1', { text: 'See what a core update changed' }),
      el('p', { text: 'Pick the update and add your Search Console data. SEO Sidekick shows which parts of the site went up or down, then checks the pages that moved most to find what the losing pages have in common.' })
    ]));
    var grid = el('div', { class: 'im-steps' });
    grid.appendChild(stepUpdate());
    grid.appendChild(stepExport());
    grid.appendChild(stepFile());
    root.appendChild(grid);
  }
  function stepHead(n, t) { return el('div', { class: 'im-step-h' }, [el('span', { class: 'im-num', text: String(n) }), el('b', { text: t })]); }

  function stepUpdate() {
    var card = el('section', { class: 'bk-card im-step' }, [stepHead(1, 'Pick the update')]);
    var list = el('div', { class: 'im-upd', role: 'radiogroup', 'aria-label': 'Core update' });
    var today = new Date().toISOString().slice(0, 10);
    G.UPDATES.forEach(function (u) {
      var live = !u.end || u.end >= today;
      list.appendChild(option(u.id, u.label, live ? 'Since ' + G.fmtDay(u.start, true) + ' · still rolling out' : G.fmtRange(u.start, u.end) + ' · complete'));
    });
    var custom = option('custom', 'Custom dates', 'Any change you want to look at');
    list.appendChild(custom);
    card.appendChild(list);
    if (S.updateId === 'custom') {
      var row = el('div', { class: 'im-custom' });
      var s = el('input', { type: 'date', class: 'input', 'aria-label': 'Change started on' }); s.value = S.custom.start;
      var e = el('input', { type: 'date', class: 'input', 'aria-label': 'Change ended on (optional)' }); e.value = S.custom.end;
      s.addEventListener('change', function () { S.custom.start = s.value; paint(); });
      e.addEventListener('change', function () { S.custom.end = e.value; paint(); });
      row.appendChild(el('label', {}, [el('span', { text: 'Started' }), s]));
      row.appendChild(el('label', {}, [el('span', { text: 'Ended (optional)' }), e]));
      card.appendChild(row);
    }
    return card;
  }
  function option(id, label, sub) {
    var on = S.updateId === id;
    var inp = el('input', { type: 'radio', name: 'im-upd', value: id });
    inp.checked = on;
    inp.addEventListener('change', function () { S.updateId = id; S.parsed = null; S.readErr = ''; paint(); });
    return el('label', { class: 'im-opt' + (on ? ' on' : '') }, [inp, el('span', {}, [el('b', { text: label }), el('small', { text: sub })])]);
  }

  function stepExport() {
    var card = el('section', { class: 'bk-card im-step' }, [stepHead(2, 'Export from Search Console')]);
    var u = update(), per = u ? G.periods(u) : null;
    if (!u) { card.appendChild(el('p', { class: 'bk-hint', text: 'Pick the day the change started.' })); return card; }
    if (!per) { card.appendChild(el('p', { class: 'im-warn', text: 'There is no data after this date yet. Search Console shows data from about two days ago.' })); return card; }
    var ol = el('ol', { class: 'im-ol' });
    var a = el('a', { href: 'https://search.google.com/search-console/performance/search-analytics', target: '_blank', rel: 'noopener', text: 'Search Console → Performance' });
    ol.appendChild(el('li', {}, ['Open ', a, ' and pick your site.']));
    ol.appendChild(el('li', {}, ['Click ', el('b', { text: 'Date' }), ', then ', el('b', { text: 'Compare' }), ' → ', el('b', { text: 'Custom' }), ', and enter these dates:']));
    var dates = el('div', { class: 'im-dates' }, [
      el('div', {}, [el('span', { text: 'First range (after)' }), el('b', { text: G.fmtRange(per.after[0], per.after[1]) })]),
      el('div', {}, [el('span', { text: 'Second range (before)' }), el('b', { text: G.fmtRange(per.before[0], per.before[1]) })])
    ]);
    var copy = btn('Copy dates', function () {
      var txt = 'After: ' + per.after[0] + ' to ' + per.after[1] + '\nBefore: ' + per.before[0] + ' to ' + per.before[1];
      try { navigator.clipboard.writeText(txt).then(function () { copy.querySelector('span').textContent = 'Copied'; setTimeout(function () { copy.querySelector('span').textContent = 'Copy dates'; }, 1500); }); } catch (e) {}
    }, 'bk-mini');
    dates.appendChild(copy);
    ol.appendChild(dates);
    ol.appendChild(el('li', {}, ['Click ', el('b', { text: 'Apply' }), ', then ', el('b', { text: 'Export' }), ' → ', el('b', { text: 'Download CSV' }), '.']));
    card.appendChild(ol);
    periodNotes(per, u).forEach(function (n) { card.appendChild(el('p', { class: 'im-warn', text: n })); });
    card.appendChild(el('p', { class: 'bk-hint', text: per.days + ' days on each side, skipping the update’s first day. Search Console exports up to 1,000 pages, which is usually most of the traffic.' }));
    return card;
  }
  function periodNotes(per, u) {
    var out = [];
    if (per.rolling && !u.custom) out.push('Still rolling out: rankings can keep moving until Google says it’s complete, so check again afterwards.');
    else if (per.partial) out.push('The after window ends before the rollout finished, so late changes aren’t in it yet.');
    if (per.short) out.push('Only ' + per.days + ' day' + (per.days === 1 ? '' : 's') + ' of data so far: weekday patterns can skew a short comparison.');
    per.overlaps.forEach(function (o) { out.push('The before window overlaps the ' + o.label + ', so part of what you see may come from that one.'); });
    return out;
  }

  function stepFile() {
    var card = el('section', { class: 'bk-card im-step' }, [stepHead(3, 'Add the file')]);
    var input = el('input', { type: 'file', accept: '.zip,.csv,text/csv,application/zip', multiple: 'multiple', class: 'im-file' });
    var drop = el('label', { class: 'im-drop' + (S.parsed ? ' ok' : '') }, [
      input,
      el('b', { text: S.parsed ? '✓ ' + fmtN(S.parsed.rows.length) + ' pages · both periods found' : 'Drop the ZIP here or choose a file' }),
      el('small', { text: S.parsed ? S.parsed.files.join(', ') : 'Pages.csv on its own works too, and so do two single-period exports.' })
    ]);
    input.addEventListener('change', function () { read(input.files); });
    ['dragenter', 'dragover'].forEach(function (ev) { drop.addEventListener(ev, function (e) { e.preventDefault(); drop.classList.add('over'); }); });
    ['dragleave', 'drop'].forEach(function (ev) { drop.addEventListener(ev, function (e) { e.preventDefault(); drop.classList.remove('over'); }); });
    drop.addEventListener('drop', function (e) { if (e.dataTransfer && e.dataTransfer.files.length) read(e.dataTransfer.files); });
    card.appendChild(drop);
    if (S.reading) card.appendChild(el('div', { class: 'status busy', text: 'Reading the file…' }));
    if (S.readErr) card.appendChild(el('div', { class: 'status err', text: S.readErr }));
    if (S.parsed && S.parsed.note) {
      var note = el('p', { class: 'bk-hint', text: S.parsed.note + ' ' });
      if (!S.parsed.compare && S.parsed.ordered !== 'dates') {
        var sw = el('button', { type: 'button', class: 'im-linkbtn', text: 'Swap before and after' });
        sw.addEventListener('click', function () { S.swap = !S.swap; read(S.files); });
        note.appendChild(sw);
      }
      card.appendChild(note);
    }
    card.appendChild(el('p', { class: 'im-private', text: 'The file is read in this tab and stays on your computer. Nothing is uploaded.' }));
    var go = btn('Show the impact', build, 'bk-primary im-go');
    if (!S.parsed || !update()) go.disabled = true;
    card.appendChild(go);
    return card;
  }
  async function read(files) {
    if (!files || !files.length) return;
    S.files = files; S.reading = true; S.readErr = ''; S.parsed = null; paint();
    try { S.parsed = await G.readFiles(files, S.swap); }
    catch (e) { S.readErr = e.message || 'Could not read the file.'; }
    S.reading = false; paint();
  }

  function build() {
    var u = update(), per = u && G.periods(u);
    if (!S.parsed || !u || !per) return;
    var rows = S.parsed.rows;
    var site = I.mainOrigin(rows);
    S.stop = true; S.auditing = false;   // a check still running for an earlier report stops itself
    S.report = {
      v: 1, site: site, ts: Date.now(), files: S.parsed.files,
      update: { id: u.id, label: u.label, start: u.start, end: u.end || null, custom: !!u.custom },
      ranges: { before: per.before, after: per.after, days: per.days },
      notes: periodNotes(per, u),
      rows: rows.map(function (r) { return [r.url, r.c0, r.c1, r.i0, r.i1, Math.round(r.p0 * 10) / 10, Math.round(r.p1 * 10) / 10]; }),
      audits: {}, causes: [], audited: false
    };
    S.list = 'lost'; S.shown = 25; S.groupsAll = false;
    I.save(S.report);
    try { var q = new URLSearchParams(location.search); q.set('view', 'impact'); q.set('site', site); history.replaceState(null, '', '?' + q.toString()); } catch (e) {}
    paint();
    window.scrollTo(0, 0);
    auditMovers();
  }

  // ---- 2. checking the pages that moved most --------------------------------
  function rowsOf(rep) { return rep.rows.map(function (x) { return { url: x[0], c0: x[1], c1: x[2], i0: x[3], i1: x[4], p0: x[5], p1: x[6] }; }); }

  async function auditMovers() {
    var rep = S.report;
    if (!rep || S.auditing) return;
    var an = I.analyse(rowsOf(rep), rep.site);
    var urls = an.losers.slice(0, AUDIT_EACH).concat(an.winners.slice(0, AUDIT_EACH)).map(function (r) { return r.url; });
    S.auditing = true; S.stop = false; S.done = 0; S.total = urls.length;
    rep.audits = {};
    paint();
    var next = 0;
    async function worker() {
      while (!S.stop && S.report === rep) {
        var i = next++;
        if (i >= urls.length) return;
        var r = await B().fetchText(urls[i]);
        var p = B().auditPage(urls[i], r, false, { signals: true, updateStart: rep.update.start });
        rep.audits[urls[i]] = { status: p.status, redirected: !!(p.redirected && p.finalUrl && strip(p.finalUrl) !== strip(urls[i])),
          noindex: !!p.noindex, title: p.title || '', sig: p.sig || null };
        S.done++;
        if (S.done % 8 === 0 || S.done === urls.length) { recompute(rep, an); paintCausesOnly(); }
      }
    }
    var pool = [];
    for (var w = 0; w < Math.min(CONCURRENCY, urls.length); w++) pool.push(worker());
    await Promise.all(pool);
    if (S.report !== rep) return;
    recompute(rep, an);
    rep.audited = !S.stop;
    S.auditing = false;
    I.save(rep);
    paint();
  }
  function recompute(rep, an) {
    var L = an.losers.slice(0, AUDIT_EACH).map(function (r) { return rep.audits[r.url]; }).filter(Boolean);
    var W = an.winners.slice(0, AUDIT_EACH).map(function (r) { return rep.audits[r.url]; }).filter(Boolean);
    rep.causes = I.compare(L, W);
  }
  function paintCausesOnly() {
    var old = $('#im-causes');
    if (!old || S.view !== 'impact') return;
    old.replaceWith(causesCard(S.report, I.analyse(rowsOf(S.report), S.report.site)));
  }

  // ---- 3. the report ----------------------------------------------------------
  function paintReport(root) {
    var rep = S.report, rows = rowsOf(rep), an = I.analyse(rows, rep.site), t = an.totals;
    var head = el('div', { class: 'im-top' }, [
      el('div', { class: 'im-title' }, [
        el('h1', { text: rep.update.label }),
        el('p', { text: 'Before ' + G.fmtRange(rep.ranges.before[0], rep.ranges.before[1]) + ' vs after ' + G.fmtRange(rep.ranges.after[0], rep.ranges.after[1]) +
          ' · ' + hostOf(rep.site) + ' · ' + fmtN(an.pages) + ' pages from Search Console' })
      ]),
      el('div', { class: 'im-acts' }, [
        btn('Change update or file', function () { S.report = null; S.parsed = null; S.files = null; S.stop = true; S.auditing = false; paint(); }),
        btn('Export CSV', function () { window.SEO_CSV.download('core-update-impact-' + hostOf(rep.site) + '.csv', csv(rep, an)); }, 'bk-primary')
      ])
    ]);
    root.appendChild(head);
    // Recompute the notes for the current date (a rollout may have finished).
    var u = rep.update.custom ? rep.update : (G.UPDATES.filter(function (x) { return x.id === rep.update.id; })[0] || rep.update);
    var per = G.periods(u);
    var notes = (rep.notes || []).filter(function (n) { return !/^Still rolling out/.test(n) || (per && per.rolling); });
    notes.forEach(function (n) { root.appendChild(el('div', { class: 'im-note', text: n })); });

    var posCh = t.p1 && t.p0 ? t.p1 - t.p0 : 0;
    root.appendChild(el('div', { class: 'im-kpis' }, [
      kpi('Clicks', compact(t.c1), I.pct(t.c0, t.c1), 'was ' + compact(t.c0)),
      kpi('Impressions', compact(t.i1), I.pct(t.i0, t.i1), 'was ' + compact(t.i0)),
      kpiPos(t.p1, posCh, t.p0),
      el('div', { class: 'im-kpi' }, [
        el('span', { class: 'im-kpi-l', text: 'Pages' }),
        el('div', { class: 'im-kpi-v' }, [el('b', { class: 'c-bad', text: fmtN(t.lost) }), el('small', { text: ' lost  ' }),
          el('b', { class: 'c-ok', text: fmtN(t.gained) }), el('small', { text: ' gained' })]),
        el('small', { class: 'im-kpi-s', text: fmtN(t.steady) + ' steady' + (t.low ? ' · ' + fmtN(t.low) + ' with under ' + I.MIN_CLICKS + ' clicks' : '') })
      ])
    ]));

    var two = el('div', { class: 'im-two' });
    two.appendChild(groupsCard(rows, rep.site));
    two.appendChild(causesCard(rep, an));
    root.appendChild(two);
    root.appendChild(pagesCard(rep, an));
    var foot = el('p', { class: 'bk-hint' }, ['Lost or gained means clicks changed by 25% or more, among pages with at least ' + I.MIN_CLICKS + ' clicks. Your Search Console data stays on this computer. ']);
    var del = el('button', { type: 'button', class: 'im-linkbtn', text: 'Remove this data' });
    del.addEventListener('click', async function () { await I.remove(rep.site); S.report = null; S.stop = true; S.auditing = false; paint(); });
    foot.appendChild(del);
    root.appendChild(foot);
  }
  function kpi(label, value, ch, sub) {
    return el('div', { class: 'im-kpi' }, [
      el('span', { class: 'im-kpi-l', text: label }),
      el('div', { class: 'im-kpi-v' }, [el('b', { text: value }), el('span', { class: 'im-delta ' + (ch < -0.005 ? 'c-bad' : ch > 0.005 ? 'c-ok' : ''), text: arrow(ch) + pctTxt(ch) })]),
      el('small', { class: 'im-kpi-s', text: sub })
    ]);
  }
  function kpiPos(p1, ch, p0) {
    // A higher position number is worse.
    return el('div', { class: 'im-kpi' }, [
      el('span', { class: 'im-kpi-l', text: 'Average position' }),
      el('div', { class: 'im-kpi-v' }, [el('b', { text: p1 ? p1.toFixed(1) : '—' }),
        p1 && p0 ? el('span', { class: 'im-delta ' + (ch > 0.05 ? 'c-bad' : ch < -0.05 ? 'c-ok' : ''), text: (ch > 0.05 ? '▼ ' : ch < -0.05 ? '▲ ' : '') + Math.abs(ch).toFixed(1) }) : null]),
      el('small', { class: 'im-kpi-s', text: p0 ? 'was ' + p0.toFixed(1) + ' (lower is better)' : 'weighted by impressions' })
    ]);
  }

  function seg(opts, cur, onPick, label) {
    var s = el('div', { class: 'im-seg', role: 'group', 'aria-label': label });
    opts.forEach(function (o) {
      var b = el('button', { type: 'button', class: o[0] === cur ? 'on' : '', 'aria-pressed': o[0] === cur ? 'true' : 'false', text: o[1] });
      b.addEventListener('click', function () { onPick(o[0]); });
      s.appendChild(b);
    });
    return s;
  }

  function groupsCard(rows, site) {
    var card = el('section', { class: 'bk-card' });
    card.appendChild(el('div', { class: 'bk-h' }, [el('b', { text: 'Which parts of the site were hit' }),
      seg([['section', 'Folder'], ['type', 'Page type']], S.by, function (v) { S.by = v; S.groupsAll = false; paint(); }, 'Group by')]));
    var gs = I.groups(rows, S.by, site);
    var max = gs.reduce(function (m, g) { return Math.max(m, Math.abs(g.change)); }, 0.01);
    var shown = S.groupsAll ? gs : gs.slice(0, 8);
    var tbl = el('table', { class: 'im-tbl im-tbl-s' });
    tbl.appendChild(el('thead', {}, [el('tr', {}, [
      el('th', { scope: 'col', style: 'width:30%', text: S.by === 'type' ? 'Page type' : 'Folder' }),
      el('th', { scope: 'col', class: 'num', style: 'width:11%', text: 'Pages' }),
      el('th', { scope: 'col', class: 'num', style: 'width:23%', text: 'Clicks' }),
      el('th', { scope: 'col', style: 'width:22%', text: 'Change' }),
      el('th', { scope: 'col', class: 'num', style: 'width:14%', title: 'Pages lost / gained', text: 'Lost/won' })
    ])]));
    var tb = el('tbody');
    shown.forEach(function (g) {
      var bar = el('span', { class: 'im-bar ' + (g.change < 0 ? 'neg' : 'pos') });
      bar.style.width = Math.max(3, Math.round(Math.abs(g.change) / max * 100)) + '%';
      tb.appendChild(el('tr', {}, [
        el('td', { class: 'im-mono', text: g.label }),
        el('td', { class: 'num', text: fmtN(g.pages) }),
        el('td', { class: 'num', text: compact(g.c0) + ' → ' + compact(g.c1) }),
        el('td', {}, [el('div', { class: 'im-chg' }, [el('span', { class: 'im-track' }, [bar]), el('b', { class: g.change < -0.005 ? 'c-bad' : g.change > 0.005 ? 'c-ok' : '', text: pctTxt(g.change) })])]),
        el('td', { class: 'num' }, [el('span', { class: 'c-bad', text: String(g.lost) }), ' / ', el('span', { class: 'c-ok', text: String(g.gained) })])
      ]));
    });
    tbl.appendChild(tb);
    card.appendChild(el('div', { class: 'im-scroll' }, [tbl]));
    if (gs.length > 8) {
      var more = el('button', { type: 'button', class: 'im-linkbtn', text: S.groupsAll ? 'Show the top 8' : 'Show all ' + gs.length });
      more.addEventListener('click', function () { S.groupsAll = !S.groupsAll; paint(); });
      card.appendChild(more);
    }
    return card;
  }

  var VERDICT = { likely: ['Likely cause', 'bad'], maybe: ['Worth a look', 'warn'], unlikely: ['Unlikely cause', 'mute'], unknown: ['Not enough pages', 'mute'] };
  function causesCard(rep, an) {
    var card = el('section', { class: 'bk-card', id: 'im-causes' });
    card.appendChild(el('div', { class: 'bk-h' }, [el('b', { text: 'What the losing pages share' }),
      el('small', { text: 'Compared with the pages that gained' })]));
    if (S.auditing && S.report === rep) {
      var bar = el('div', { class: 'bk-progress' }, [el('div', { class: 'bk-progress-fill' })]);
      bar.firstChild.style.width = (S.total ? Math.round(S.done / S.total * 100) : 0) + '%';
      card.appendChild(el('div', { class: 'status busy', text: 'Checking the pages that moved most: ' + S.done + ' of ' + S.total + '…' }));
      card.appendChild(bar);
    }
    var tech = an.losers.slice(0, AUDIT_EACH).filter(function (r) { return I.technical(rep.audits[r.url]); });
    if (tech.length) {
      card.appendChild(el('div', { class: 'im-tech' }, [el('b', { text: tech.length + ' losing page' + (tech.length === 1 ? ' now errors, redirects or is noindex' : 's now error, redirect or are noindex') + '. ' }),
        'That’s a technical drop, not the core update: fix these first. They’re left out of the comparison below.']));
    }
    var cs = rep.causes || [];
    if (!cs.length && !S.auditing) {
      card.appendChild(el('p', { class: 'bk-hint', text: !an.losers.length ? 'No page lost 25% or more of its clicks.' : 'No trait stood out on the losing pages.' }));
    }
    var list = el('div', { class: 'im-causes' });
    cs.forEach(function (c) {
      var v = VERDICT[c.verdict];
      list.appendChild(el('div', { class: 'im-cause ' + c.verdict }, [
        el('div', { class: 'im-cause-h' }, [el('b', { text: c.label }), el('span', { class: 'im-verdict ' + v[1], text: v[0] })]),
        share('Lost pages', c.lost, 'neg'), share('Gained pages', c.won, 'pos'),
        c.verdict === 'likely' || c.verdict === 'maybe' ? el('small', { text: c.why }) : null
      ]));
    });
    card.appendChild(list);
    if (cs.length) {
      var n = cs[0];
      card.appendChild(el('p', { class: 'bk-hint', text: 'Checked ' + n.nl + ' losing and ' + n.nw + ' gaining pages (up to ' + AUDIT_EACH + ' that moved most each way), from the server HTML. A trait counts as a likely cause only when it is much more common on pages that lost. Something just as common on pages that gained didn’t cause the drop.' }));
    }
    var acts = el('div', { class: 'sd-actions' });
    if (S.auditing && S.report === rep) acts.appendChild(btn('Stop', function () { S.stop = true; }));
    else if (an.losers.length || an.winners.length) acts.appendChild(btn(rep.audited ? 'Check the pages again' : 'Check the pages', auditMovers));
    card.appendChild(acts);
    return card;
  }
  function share(label, v, cls) {
    var f = el('span', { class: 'im-bar ' + cls }); f.style.width = Math.round(v * 100) + '%';
    return el('div', { class: 'im-share' }, [el('span', { text: label }), el('span', { class: 'im-track' }, [f]), el('b', { text: Math.round(v * 100) + '%' })]);
  }

  function pagesCard(rep, an) {
    var card = el('section', { class: 'bk-card' });
    var pick = { lost: an.losers, gained: an.winners };
    var rows = pick[S.list] || an.losers;
    card.appendChild(el('div', { class: 'bk-h' }, [
      el('b', { text: S.list === 'gained' ? 'Pages that gained the most' : 'Pages that lost the most' }),
      seg([['lost', 'Lost ' + an.losers.length], ['gained', 'Gained ' + an.winners.length]], S.list, function (v) { S.list = v; S.shown = 25; paint(); }, 'Show pages')
    ]));
    if (!rows.length) { card.appendChild(el('p', { class: 'bk-hint', text: S.list === 'gained' ? 'No page gained 25% or more.' : 'No page lost 25% or more.' })); return card; }
    var likely = (rep.causes || []).filter(function (c) { return c.verdict === 'likely' || c.verdict === 'maybe'; });
    var tbl = el('table', { class: 'im-tbl' });
    tbl.appendChild(el('thead', {}, [el('tr', {}, [
      el('th', { scope: 'col', style: 'width:31%', text: 'Page' }),
      el('th', { scope: 'col', class: 'num', style: 'width:13%', text: 'Clicks' }),
      el('th', { scope: 'col', class: 'num', style: 'width:8%', text: 'Change' }),
      el('th', { scope: 'col', class: 'num', style: 'width:12%', text: 'Position' }),
      el('th', { scope: 'col', style: 'width:36%', text: 'Found on the page' })
    ])]));
    var tb = el('tbody');
    rows.slice(0, S.shown).forEach(function (r) {
      var a = rep.audits[r.url], chips = el('div', { class: 'im-chips' });
      var tech = I.technical(a);
      if (tech) chips.appendChild(el('span', { class: 'im-chip bad', text: tech }));
      else if (a && a.sig) {
        var hits = likely.filter(function (c) { return a.sig[c.key]; });
        hits.forEach(function (c) { chips.appendChild(el('span', { class: 'im-chip ' + (c.verdict === 'likely' ? 'bad' : 'warn'), text: c.label })); });
        if (!hits.length) chips.appendChild(el('span', { class: 'im-chip', text: S.list === 'lost' && likely.length ? 'None of the likely causes' : 'Checked' }));
      } else chips.appendChild(el('span', { class: 'im-muted', text: S.auditing ? 'Checking…' : 'Not checked' }));
      var ch = I.pct(r.c0, r.c1);
      tb.appendChild(el('tr', {}, [
        el('td', {}, [el('a', { class: 'im-url', href: r.url, target: '_blank', rel: 'noopener', title: r.url, text: pathOf(r.url, rep.site) }),
          a && a.title ? el('small', { class: 'im-sub', text: a.title }) : null]),
        el('td', { class: 'num', text: fmtN(r.c0) + ' → ' + fmtN(r.c1) }),
        el('td', { class: 'num ' + (ch < 0 ? 'c-bad' : 'c-ok'), text: r.c0 ? pctTxt(ch) : 'new' }),
        el('td', { class: 'num', text: (r.p0 ? r.p0.toFixed(1) : '—') + ' → ' + (r.p1 ? r.p1.toFixed(1) : '—') }),
        el('td', {}, [chips])
      ]));
    });
    tbl.appendChild(tb);
    card.appendChild(el('div', { class: 'im-scroll' }, [tbl]));
    if (rows.length > S.shown) {
      var more = el('button', { type: 'button', class: 'im-linkbtn', text: 'Show 25 more (' + (rows.length - S.shown) + ' left)' });
      more.addEventListener('click', function () { S.shown += 25; paint(); });
      card.appendChild(more);
    }
    card.appendChild(el('p', { class: 'bk-hint', text: 'Open a page with the SEO Sidekick panel for its full audit: the panel shows this update’s numbers for that page too.' }));
    return card;
  }

  function csv(rep, an) {
    var out = [['URL', 'Result', 'Clicks before', 'Clicks after', 'Click change %', 'Impressions before', 'Impressions after', 'Position before', 'Position after', 'Folder', 'Checked', 'Found on the page']];
    var likely = (rep.causes || []).filter(function (c) { return c.verdict === 'likely' || c.verdict === 'maybe'; });
    var label = { lost: 'Lost', gained: 'Gained', steady: 'Steady', low: 'Under ' + I.MIN_CLICKS + ' clicks' };
    rowsOf(rep).sort(function (a, b) { return (a.c1 - a.c0) - (b.c1 - b.c0); }).forEach(function (r) {
      var a = rep.audits[r.url], cls = I.classify(r);
      var found = a ? (I.technical(a) || (a.sig ? likely.filter(function (c) { return a.sig[c.key]; }).map(function (c) { return c.label; }).join('; ') : '')) : '';
      var folder = I.groups([r], 'section', rep.site)[0].label;
      out.push([r.url, label[cls], r.c0, r.c1, r.c0 ? Math.round(I.pct(r.c0, r.c1) * 100) : '', r.i0, r.i1, r.p0 || '', r.p1 || '', folder, a ? 'yes' : 'no', found]);
    });
    return window.SEO_CSV.toCsv(out);
  }

  // ---- start ----------------------------------------------------------------
  document.addEventListener('DOMContentLoaded', async function () {
    document.querySelectorAll('.bk-view').forEach(function (b) {
      b.addEventListener('click', function () { setView(b.getAttribute('data-view'), true); });
    });
    var q = new URLSearchParams(location.search);
    var site = q.get('site') || '';
    try { S.report = site ? await I.load(site) : await I.latest(); } catch (e) { S.report = null; }
    if (S.report && !S.report.rows) S.report = null;
    if (q.get('view') === 'impact') setView('impact', false);
  });

  window.__SEO_impactView = { state: S, paint: paint, setView: setView };
})();
