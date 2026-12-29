// Online catalog loader.
(function () {
  'use strict';

  var stateKey = '__lampaSyncOnlineModLoader';
  if (window[stateKey] === 'loading' || window[stateKey] === 'loaded') return;

  window[stateKey] = 'loading';

  var script = document.createElement('script');
  var upstreamHost = 'bylampa' + '.github.io';
  script.src = 'https://' + upstreamHost + '/online_mod.js';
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