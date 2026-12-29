// Loader for ByLampa Online Mod.
// Upstream module remains hosted at https://bylampa.github.io/online_mod.js
(function () {
  'use strict';

  var stateKey = '__lampaSyncOnlineModLoader';
  if (window[stateKey] === 'loading' || window[stateKey] === 'loaded') return;

  window[stateKey] = 'loading';

  var script = document.createElement('script');
  script.src = 'https://bylampa.github.io/online_mod.js';
  script.async = false;
  script.onload = function () {
    window[stateKey] = 'loaded';
    console.info('[Online Mod] upstream module loaded');
  };
  script.onerror = function () {
    window[stateKey] = 'error';
    console.error('[Online Mod] failed to load upstream module');
  };

  (document.head || document.documentElement).appendChild(script);
})();