/* welcome/welcome.js — first-run page, opened once by background.js on install. */
(function () {
  'use strict';
  try { document.getElementById('wl-ver').textContent = 'v' + chrome.runtime.getManifest().version; } catch (e) {}
  function open(path) {
    try { chrome.tabs.create({ url: chrome.runtime.getURL(path) }); }
    catch (e) { location.href = '../' + path; }
  }
  document.getElementById('wl-bulk').addEventListener('click', function () { open('bulk/bulk.html'); });
  document.getElementById('wl-impact').addEventListener('click', function () { open('bulk/bulk.html?view=impact'); });
})();
