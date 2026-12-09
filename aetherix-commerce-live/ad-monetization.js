/* AETHERIX publisher monetisation bootstrap. SAFE DEFAULT: disabled. */
(() => {
  "use strict";
  const CONFIG = Object.freeze({
    enabled: false,
    network: "adsense",
    publisherClient: "", // approved ca-pub-... ID
    slots: Object.freeze({ top: '', mid: '', bottom: '' }),
    format: "auto",
    fullWidthResponsive: true
  });

  if (!CONFIG.enabled || !/^ca-pub-[0-9]+$/.test(CONFIG.publisherClient)) return;
  if (!document.querySelector('meta[name="aetherix-ads-consent"][content="granted"]')) return;

  const anchors = [["top", document.querySelector("main")], ["mid", document.querySelector("#products")], ["bottom", document.querySelector("footer")]];
  const active = anchors.filter(([key, anchor]) => anchor && /^[0-9]+$/.test(CONFIG.slots[key] || ''));
  if (!active.length) return;
  const script = document.createElement('script');
  script.async = true; script.crossOrigin = 'anonymous';
  script.src = 'https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=' + encodeURIComponent(CONFIG.publisherClient);
  script.onload = () => {
    for (const [key, anchor] of active) {
      const wrap = document.createElement('aside'); wrap.className = 'ax-publisher-ad';
      wrap.setAttribute('aria-label', 'Advertisement');
      const label = document.createElement('small'); label.textContent = 'Advertisement';
      const ad = document.createElement('ins'); ad.className = 'adsbygoogle'; ad.style.display = 'block';
      ad.setAttribute('data-ad-client', CONFIG.publisherClient);
      ad.setAttribute('data-ad-slot', CONFIG.slots[key]);
      ad.setAttribute('data-ad-format', CONFIG.format);
      if (CONFIG.fullWidthResponsive) ad.setAttribute('data-full-width-responsive', 'true');
      wrap.append(label, ad);
      if (key === 'top') anchor.prepend(wrap); else if (key === 'mid') anchor.after(wrap); else anchor.before(wrap);
      try { (window.adsbygoogle = window.adsbygoogle || []).push({}); } catch (_) { wrap.remove(); }
    }
  };
  document.head.appendChild(script);
})();