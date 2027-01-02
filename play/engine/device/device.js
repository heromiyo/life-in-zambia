// Device helper. Loads first, before the game. Two jobs, and it sends nothing anywhere:
// 1. Low-end phones: window.LIZ_DEVICE = { lowEnd, saveData, detailed }, worked out from what the browser already tells
//    every page (memory class, processor count, the Data Saver setting, screen size). Nothing is stored or sent.
//    The game reads it to turn on light graphics by default.
// 2. Offline play: registers service-worker.js so the game opens without data after the first visit.
//    Silent, and skipped where service workers are not allowed (inside an iframe, on plain http, old browsers).
'use strict';
(function () {
  var nav = navigator, conn = nav.connection || {}, mem = nav.deviceMemory, cores = nav.hardwareConcurrency;
  var saveData = conn.saveData === true;
  try { saveData = saveData || matchMedia('(prefers-reduced-data: reduce)').matches; } catch (e) {}
  var side = Math.min(screen.width || 9999, screen.height || 9999), dpr = window.devicePixelRatio || 1;
  var lowEnd = saveData ||
    (typeof mem === 'number' && mem <= 2) ||            // Chrome reports memory in rough steps: 0.5, 1, 2, 4, 8
    (typeof cores === 'number' && cores <= 4) ||
    (side <= 420 && dpr >= 3);                          // phone-sized screen with many pixels for a small GPU to fill
  // detailed: may this device fetch the detailed 3D people (about 200 KB each)? A laptop, a desktop or a big tablet, and a
  // strong phone. Never with Data Saver or on a slow line. If they turn out too slow, engine/three-d/fit.js takes them away again.
  var phone = side < 600, apple = /iPhone|iPad|Macintosh/.test(nav.userAgent), memory = typeof mem === 'number' ? mem : apple ? 8 : 4;
  var detailed = !saveData && !/2g|3g/.test(conn.effectiveType || '') && (phone ? memory >= 8 && (cores || 2) >= 6 : memory >= 4 && (cores || 4) > 2);
  window.LIZ_DEVICE = Object.freeze({ lowEnd: !!lowEnd, saveData: !!saveData, detailed: detailed });

  // ---- offline ----
  try {
    if (!('serviceWorker' in nav) || !window.isSecureContext || window.self !== window.top || !/^https?:$/.test(location.protocol)) return;
    // On a contributor's own machine, old copies of models would hide their changes: add ?offline to test it there.
    if (/^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname) && !/[?&]offline\b/.test(location.search)) return;
    var reg = nav.serviceWorker.register('service-worker.js');
    // Files this page fetched before the service worker was ready go into its cache too. The list is the page's
    // own same-origin files; the worker takes them from the browser's HTTP cache where it can.
    var keep = function () {
      reg.then(function (r) {
        var sw = r.active || r.waiting || r.installing; if (!sw || !window.performance || !performance.getEntriesByType) return;
        var urls = [location.href.split('#')[0]];
        performance.getEntriesByType('resource').forEach(function (e) { if (e.name.indexOf(location.origin + '/') === 0) urls.push(e.name); });
        sw.postMessage({ type: 'keep', urls: urls });
      }).catch(function () {});
    };
    reg.catch(function () {});
    window.addEventListener('load', function () { setTimeout(keep, 5000); setTimeout(keep, 45000); });
  } catch (e) {}
})();
