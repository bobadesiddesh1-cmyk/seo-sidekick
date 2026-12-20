/**
 * shared/gsc-import.js
 * Reads a Google Search Console performance export on-device: the ZIP that
 * "Export → Download CSV" produces, or its Pages.csv on its own. Nothing is
 * uploaded; the file is read with FileReader and unzipped with the browser's
 * own DecompressionStream.
 *
 * Exposes SEO_GSC = {
 *   UPDATES, periods(update, today), fmtDay(d), fmtRange(a, b),
 *   parseCsv(text), readTable(text), unzip(arrayBuffer), readFiles(files)
 * }
 *
 * readFiles() resolves to { rows: [{ url, c0, c1, i0, i1, p0, p1 }], compare,
 * files: [names], note } where 0 is the period before the update and 1 after.
 */
(function (root) {
  'use strict';

  // Google's confirmed core updates (Search Status Dashboard). end is the day
  // Google marked the rollout complete; null while it is still rolling out.
  var UPDATES = [
    { id: '2026-12', label: 'December 2026 core update', start: '2026-12-02', end: '2026-12-18' },
    { id: '2026-11', label: 'November 2026 core update', start: '2026-11-10', end: '2026-11-24' },
    { id: '2026-05', label: 'May 2026 core update', start: '2026-05-21', end: '2026-06-02' },
    { id: '2026-03', label: 'March 2026 core update', start: '2026-03-27', end: '2026-04-08' }
  ];
  var DAY = 86400000;
  var MAX_DAYS = 28;      // compare at most four weeks either side
  var GSC_LAG = 2;        // Search Console data is usually complete up to two days ago

  function day(s) { var p = String(s).split('-'); return Date.UTC(+p[0], +p[1] - 1, +p[2]); }
  function iso(t) { return new Date(t).toISOString().slice(0, 10); }
  var MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  function fmtDay(s, withYear) {
    var d = new Date(day(s));
    return d.getUTCDate() + ' ' + MON[d.getUTCMonth()] + (withYear ? ' ' + d.getUTCFullYear() : '');
  }
  function fmtRange(a, b) {
    var sameYear = a.slice(0, 4) === b.slice(0, 4);
    return fmtDay(a, !sameYear) + ' – ' + fmtDay(b, true);
  }

  /**
   * The two windows to compare. After starts the day after the update began
   * (the first day is partial) and runs to the last day with data, up to 28
   * days. Before is the same number of days, ending the day before the update.
   * today: 'YYYY-MM-DD' (defaults to now).
   */
  function periods(u, today) {
    var t = today ? day(today) : day(iso(Date.now()));
    var start = day(u.start);
    var lastData = t - GSC_LAG * DAY;
    var aStart = start + DAY;
    var aEnd = Math.min(lastData, aStart + (MAX_DAYS - 1) * DAY);
    var len = Math.round((aEnd - aStart) / DAY) + 1;
    if (len < 1) return null;
    var bEnd = start - DAY;
    var bStart = bEnd - (len - 1) * DAY;
    var rolling = !u.end || day(u.end) >= t;
    var overlaps = UPDATES.filter(function (x) {
      if (x.id === u.id || !x.end) return false;
      return day(x.start) <= bEnd && day(x.end) >= bStart;
    });
    return {
      before: [iso(bStart), iso(bEnd)], after: [iso(aStart), iso(aEnd)], days: len,
      rolling: rolling, short: len < 7,
      // After ends before the rollout did: part of the update isn't measured yet.
      partial: !!u.end && aEnd < day(u.end),
      overlaps: overlaps
    };
  }

  // ---- CSV -------------------------------------------------------------------
  function parseCsv(text) {
    text = String(text || '').replace(/^\uFEFF/, '');
    var rows = [], row = [], f = '', q = false, i, c;
    // Search Console's CSV uses commas; a locale export can use semicolons.
    var firstLine = text.slice(0, text.indexOf('\n') === -1 ? text.length : text.indexOf('\n'));
    var sep = (firstLine.split(';').length > firstLine.split(',').length) ? ';' : (firstLine.indexOf('\t') !== -1 && firstLine.indexOf(',') === -1 ? '\t' : ',');
    for (i = 0; i < text.length; i++) {
      c = text[i];
      if (q) {
        if (c === '"') { if (text[i + 1] === '"') { f += '"'; i++; } else q = false; }
        else f += c;
      } else if (c === '"') q = true;
      else if (c === sep) { row.push(f); f = ''; }
      else if (c === '\n' || c === '\r') {
        if (c === '\r' && text[i + 1] === '\n') i++;
        row.push(f); f = '';
        if (row.length > 1 || row[0] !== '') rows.push(row);
        row = [];
      } else f += c;
    }
    if (f !== '' || row.length) { row.push(f); if (row.length > 1 || row[0] !== '') rows.push(row); }
    return rows;
  }

  function num(v) {
    var s = String(v == null ? '' : v).trim().replace(/[%\s\u00a0]/g, '');
    if (!s || s === '-') return 0;
    if (/^\d{1,3}(,\d{3})+(\.\d+)?$/.test(s)) s = s.replace(/,/g, '');
    else if (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(s)) s = s.replace(/\./g, '').replace(',', '.');
    else s = s.replace(',', '.');
    var n = parseFloat(s);
    return isFinite(n) ? n : 0;
  }

  // Dates written in a column header: 2026-12-03, 12/3/26, 3 Dec 2026, Dec 3, 2026.
  function headerDate(h) {
    var m = h.match(/(\d{4})-(\d{2})-(\d{2})/g);
    if (m) return day(m[m.length - 1]);
    m = h.match(/(\d{1,2})\/(\d{1,2})\/(\d{2,4})/g);
    if (m) {
      var p = m[m.length - 1].split('/'), y = +p[2];
      if (y < 100) y += 2000;
      return Date.UTC(y, +p[0] - 1, +p[1]);
    }
    var t = Date.parse(h.replace(/\b(clicks|impressions|ctr|position)\b/ig, ''));
    return isFinite(t) ? t : null;
  }

  var METRIC = [
    ['c', /(^|\s)(clicks|klicks|clics|cliques|clic)\b/i],
    ['i', /(impressions|impressionen|impresiones|impressões|impressioni)/i],
    ['r', /\bctr\b/i],
    ['p', /(position|posición|posição|posizione)/i]
  ];

  /**
   * Turns one Search Console table into rows. Handles both a single-period
   * export (Page, Clicks, Impressions, CTR, Position) and a comparison export
   * (two columns per metric).
   */
  function readTable(text) {
    var t = parseCsv(text);
    if (t.length < 2) throw new Error('The file has no rows.');
    var head = t[0].map(function (h) { return String(h).trim(); });
    var first = (head[0] || '').toLowerCase();
    if (/quer|search term|suchanfrage|consulta|requête/.test(first)) {
      throw new Error('This is the Queries table. Search Console’s export has a Pages table too: use the ZIP file, or Pages.csv from inside it.');
    }
    var urlCol = -1;
    for (var r = 1; r < Math.min(t.length, 6) && urlCol === -1; r++) {
      for (var c = 0; c < t[r].length; c++) if (/^https?:\/\//i.test(String(t[r][c]).trim())) { urlCol = c; break; }
    }
    if (urlCol === -1) throw new Error('No page addresses found. Export the Pages table from Search Console’s Performance report.');
    var cols = { c: [], i: [], r: [], p: [] };
    head.forEach(function (h, k) {
      if (k === urlCol) return;
      for (var j = 0; j < METRIC.length; j++) if (METRIC[j][1].test(h)) { cols[METRIC[j][0]].push(k); break; }
    });
    // Unknown language: fall back to Search Console's fixed column order.
    if (!cols.c.length && (head.length === 5 || head.length === 9)) {
      var n = head.length === 5 ? 1 : 2;
      cols = { c: [], i: [], r: [], p: [] };
      ['c', 'i', 'r', 'p'].forEach(function (k, j) { for (var x = 0; x < n; x++) cols[k].push(1 + j * n + x); });
    }
    if (!cols.c.length) throw new Error('No Clicks column found. Export the Pages table from Search Console’s Performance report.');
    var compare = cols.c.length >= 2;
    // In a comparison export the selected (newer) period comes first. Trust
    // dates or the words "previous"/"last" in the headers when they are there.
    var afterFirst = true;
    if (compare) {
      var h0 = head[cols.c[0]], h1 = head[cols.c[1]];
      var d0 = headerDate(h0), d1 = headerDate(h1);
      if (d0 != null && d1 != null && d0 !== d1) afterFirst = d0 > d1;
      else if (/previous|prior|vorherig|anterior|précédent|precedente/i.test(h0) && !/previous|prior/i.test(h1)) afterFirst = false;
    }
    var A = afterFirst ? 0 : 1, B = afterFirst ? 1 : 0;
    var rows = [], seen = {};
    for (var k = 1; k < t.length; k++) {
      var line = t[k], url = String(line[urlCol] || '').trim();
      if (!/^https?:\/\//i.test(url) || seen[url]) continue;
      seen[url] = 1;
      if (compare) {
        rows.push({ url: url,
          c0: num(line[cols.c[B]]), c1: num(line[cols.c[A]]),
          i0: cols.i.length > 1 ? num(line[cols.i[B]]) : 0, i1: cols.i.length > 1 ? num(line[cols.i[A]]) : 0,
          p0: cols.p.length > 1 ? num(line[cols.p[B]]) : 0, p1: cols.p.length > 1 ? num(line[cols.p[A]]) : 0 });
      } else {
        rows.push({ url: url, c: num(line[cols.c[0]]), i: cols.i.length ? num(line[cols.i[0]]) : 0, p: cols.p.length ? num(line[cols.p[0]]) : 0 });
      }
    }
    if (!rows.length) throw new Error('No page rows found in the file.');
    return { rows: rows, compare: compare };
  }

  // ---- ZIP (store + deflate) ---------------------------------------------
  async function inflateRaw(bytes) {
    if (typeof DecompressionStream === 'undefined') throw new Error('This browser can’t unzip files. Unzip the export and add Pages.csv instead.');
    var ds = new DecompressionStream('deflate-raw');
    var out = new Blob([bytes]).stream().pipeThrough(ds);
    return new Uint8Array(await new Response(out).arrayBuffer());
  }
  async function unzip(buf) {
    var b = new Uint8Array(buf), v = new DataView(buf instanceof ArrayBuffer ? buf : b.buffer, b.byteOffset, b.byteLength);
    var eocd = -1;
    for (var i = b.length - 22; i >= Math.max(0, b.length - 22 - 65535); i--) {
      if (v.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
    }
    if (eocd === -1) throw new Error('This ZIP file looks damaged.');
    var count = v.getUint16(eocd + 10, true), p = v.getUint32(eocd + 16, true);
    var dec = new TextDecoder('utf-8'), files = [];
    for (var n = 0; n < count && p + 46 <= b.length; n++) {
      if (v.getUint32(p, true) !== 0x02014b50) break;
      var method = v.getUint16(p + 10, true), csize = v.getUint32(p + 20, true);
      var nl = v.getUint16(p + 28, true), xl = v.getUint16(p + 30, true), cl = v.getUint16(p + 32, true);
      var off = v.getUint32(p + 42, true);
      var name = dec.decode(b.subarray(p + 46, p + 46 + nl));
      p += 46 + nl + xl + cl;
      if (/\/$/.test(name) || v.getUint32(off, true) !== 0x04034b50) continue;
      var start = off + 30 + v.getUint16(off + 26, true) + v.getUint16(off + 28, true);
      var data = b.subarray(start, start + csize);
      if (method === 0) files.push({ name: name, bytes: data });
      else if (method === 8) files.push({ name: name, bytes: await inflateRaw(data) });
    }
    return files;
  }

  function isZip(buf) { var b = new Uint8Array(buf, 0, Math.min(4, buf.byteLength)); return b[0] === 0x50 && b[1] === 0x4b && b[2] === 3 && b[3] === 4; }
  function readBuf(file) {
    return new Promise(function (resolve, reject) {
      var r = new FileReader();
      r.onload = function () { resolve(r.result); };
      r.onerror = function () { reject(new Error('Could not read ' + file.name + '.')); };
      r.readAsArrayBuffer(file);
    });
  }
  function base(name) { return String(name).split('/').pop(); }

  // Earliest day in a Dates table: tells which of two single-period exports came first.
  function firstDay(text) {
    var t = parseCsv(text), min = null;
    for (var i = 1; i < t.length; i++) { var d = headerDate(String(t[i][0] || '')); if (d != null && (min == null || d < min)) min = d; }
    return min;
  }

  // One file (ZIP or CSV) → { name, table, firstDay }.
  async function readOne(file) {
    var buf = await readBuf(file);
    if (isZip(buf)) {
      var entries = await unzip(buf), dec = new TextDecoder('utf-8');
      var csvs = entries.filter(function (e) { return /\.csv$/i.test(e.name); });
      if (!csvs.length) throw new Error(file.name + ' has no CSV files inside. In Search Console choose Export → Download CSV.');
      // Pages.csv by name, else whichever table lists page addresses.
      csvs.sort(function (a, b) { return (/^pages?\b/i.test(base(b.name)) ? 1 : 0) - (/^pages?\b/i.test(base(a.name)) ? 1 : 0); });
      var table = null, err = null;
      for (var i = 0; i < csvs.length && !table; i++) {
        if (/^(quer|dates|countr|devices|search appearance|filters)/i.test(base(csvs[i].name))) continue;
        try { table = readTable(dec.decode(csvs[i].bytes)); } catch (e) { err = err || e; }
      }
      if (!table) throw err || new Error(file.name + ' has no Pages table.');
      var dates = csvs.filter(function (e) { return /^dates?\b/i.test(base(e.name)); })[0];
      return { name: file.name, table: table, firstDay: dates ? firstDay(dec.decode(dates.bytes)) : null };
    }
    var head = new Uint8Array(buf, 0, Math.min(8, buf.byteLength));
    if (head[0] === 0xd0 && head[1] === 0xcf) throw new Error(file.name + ' is an Excel file. In Search Console choose Export → Download CSV.');
    return { name: file.name, table: readTable(new TextDecoder('utf-8').decode(buf)), firstDay: null };
  }

  /**
   * One comparison export, or two single-period exports (before and after).
   * swap: true flips the order of two single-period files.
   */
  async function readFiles(files, swap) {
    files = Array.prototype.slice.call(files || []);
    if (!files.length) throw new Error('Add the file you exported from Search Console.');
    var read = [];
    for (var i = 0; i < files.length && i < 2; i++) read.push(await readOne(files[i]));
    var cmp = read.filter(function (r) { return r.table.compare; })[0];
    if (cmp) return { rows: cmp.table.rows, compare: true, files: [cmp.name], note: read.length > 1 ? 'Used ' + cmp.name + ' (it already holds both periods).' : '' };
    if (read.length < 2) {
      throw new Error('This export has one period only. In Search Console use Date → Compare with the dates shown, or add two exports: one for before and one for after.');
    }
    var a = read[0], b = read[1], ordered = 'picked';
    if (a.firstDay != null && b.firstDay != null && a.firstDay !== b.firstDay) { if (a.firstDay > b.firstDay) { var x = a; a = b; b = x; } ordered = 'dates'; }
    if (swap) { var y = a; a = b; b = y; }
    var map = {}, rows = [];
    a.table.rows.forEach(function (r) { map[r.url] = { url: r.url, c0: r.c, i0: r.i, p0: r.p, c1: 0, i1: 0, p1: 0 }; });
    b.table.rows.forEach(function (r) {
      var m = map[r.url] || (map[r.url] = { url: r.url, c0: 0, i0: 0, p0: 0 });
      m.c1 = r.c; m.i1 = r.i; m.p1 = r.p;
    });
    Object.keys(map).forEach(function (k) { rows.push(map[k]); });
    return { rows: rows, compare: false, files: [a.name, b.name], ordered: ordered,
      note: 'Before: ' + a.name + ' · After: ' + b.name + (ordered === 'dates' ? ' (ordered by their dates)' : '') };
  }

  var api = { UPDATES: UPDATES, periods: periods, fmtDay: fmtDay, fmtRange: fmtRange, parseCsv: parseCsv,
    readTable: readTable, unzip: unzip, readFiles: readFiles, num: num };
  root.SEO_GSC = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this));
