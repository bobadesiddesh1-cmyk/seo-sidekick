/**
 * shared/nudge.js — the one-time "rate SEO Sidekick" card (on-device only).
 *
 * Counts finished page audits in chrome.storage.local. From the 5th audit on,
 * the Overview shows a small card asking for a store rating. It is shown to
 * everyone the same way (never only to people who seem happy), and either
 * button retires it for good: "Rate it" opens the store's reviews page, "Not
 * now" just hides it. Nothing is sent anywhere; the store page is opened by
 * the user's own click.
 *
 * Exposes window.SEO_NUDGE = { countAudit, shouldShow, done, REVIEWS_URL, AFTER }.
 */
(function () {
  'use strict';

  var KEY = 'seo_nudge';
  var AFTER = 5;   // show from this many finished audits
  var REVIEWS_URL = 'https://chromewebstore.google.com/detail/ekafflcfpnmjkgmkkjnlkonimgepobaa/reviews' +
    '?utm_source=extension&utm_medium=rating-card';

  function store() { return window.SEO_STORE; }

  async function read() {
    var s = store(); if (!s) return { audits: 0, state: 'wait' };
    var v = await s.get(KEY, null);
    if (!v || typeof v !== 'object') v = {};
    return { audits: +v.audits || 0, state: v.state || 'wait', at: v.at || 0 };
  }

  // Call once per finished audit (not when an audit is only extended).
  async function countAudit() {
    var s = store(); if (!s) return null;
    var v = await read();
    if (v.state === 'wait') v.audits++;
    await s.set(KEY, v);
    return v;
  }

  async function shouldShow() {
    var v = await read();
    return v.state === 'wait' && v.audits >= AFTER;
  }

  // how: 'rated' | 'later'. Either way the card never comes back.
  async function done(how) {
    var s = store(); if (!s) return;
    var v = await read();
    v.state = how === 'rated' ? 'rated' : 'later';
    v.at = Date.now();
    await s.set(KEY, v);
  }

  window.SEO_NUDGE = { countAudit: countAudit, shouldShow: shouldShow, done: done, REVIEWS_URL: REVIEWS_URL, AFTER: AFTER };
})();
