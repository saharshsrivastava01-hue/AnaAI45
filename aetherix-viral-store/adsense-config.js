/*
 AETHERIX AdSense connection switch.
 1) Create your AdSense account at https://adsense.google.com/start/
 2) Copy your publisher ID in the form ca-pub-1234567890123456.
 3) Replace the empty string below with that exact ID.
 4) Deploy, add/verify the site in AdSense, and wait for site status = Ready.
 5) Turn on Auto ads in AdSense. Google controls ad delivery and policy review.

 No ID is fabricated. No ad library is loaded until a syntactically valid
 publisher ID is supplied. Loading this code does not bypass approval.
*/
window.AETHERIX_ADSENSE_CONFIG = {
  publisherId: ""
};

(function () {
  "use strict";
  var cfg = window.AETHERIX_ADSENSE_CONFIG || {};
  var id = String(cfg.publisherId || "").trim();
  if (!/^ca-pub-\d{16}$/.test(id)) return;
  if (document.querySelector('script[data-aetherix-adsense="true"]')) return;
  var script = document.createElement("script");
  script.async = true;
  script.crossOrigin = "anonymous";
  script.dataset.aetherixAdsense = "true";
  script.src = "https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=" + encodeURIComponent(id);
  document.head.appendChild(script);
})();