# AETHERIX Market

A static, mobile-first storefront prototype for the AETHERIX home and kitchen concept.

## Features
- Responsive product catalogue with search, category/material/price filters and sorting.
- Product quick views, saved favourites, local shopping bag and quantity controls.
- Product and collection sharing using the Web Share API with clipboard fallback.
- Browser-generated order enquiry that can be copied or downloaded.
- No external JavaScript framework, package installation, database or paid runtime required.

## Current launch status
This is a catalogue and lead-enquiry prototype, not a production payment/fulfilment system. Product names, concepts and prices are illustrative. The website does not verify stock, suppliers, pricing, taxes, shipping or returns. It does not take payment, transmit order details, reserve inventory or confirm purchases.

Before accepting real orders:
1. Replace the sample catalogue with supplier-verified products, photos, specifications, stock and approved prices.
2. Configure a verified store contact route and publish privacy/terms/returns/shipping policies.
3. Connect a payment provider through a secure backend (never place secret API keys in browser code).
4. Add persistent order storage, inventory controls, customer notifications, refund handling and security review.
5. Test the complete buyer and seller workflows before launch.

## Deployment
This directory is published as a Render Static Site. No purchased domain or build step is required. Render supplies an `onrender.com` URL. Git pushes to the configured branch trigger redeployment automatically.

## Local preview
Open `index.html` in a modern browser. Cart and favourites are saved in that browser's local storage.


## Google AdSense preparation

AdSense is NOT active yet. No publisher account or publisher ID has been created, so the site does not load Google's ad script and does not display ads.

Files:
- `adsense-config.js` — safe loader; remains inert until a valid `ca-pub-XXXXXXXXXXXXXXXX` publisher ID is entered.
- `privacy.html` — current browser-storage and future advertising privacy disclosure; the operator must review/update it for actual jurisdictions, services, legal entity and support contact.
- `about.html`, `contact.html`, `guides.html` — supporting project transparency and original shopping guides.

Activation steps:
1. The owner creates an AdSense account and completes Google's identity/payment setup.
2. In AdSense, add `https://aetherix-market.onrender.com` as a site.
3. Enter the exact publisher ID in `adsense-config.js` (do not expose passwords or verification codes).
4. Deploy the change so Google can verify site ownership using the AdSense script.
5. In AdSense, complete any required tasks, configure an appropriate consent message/CMP for relevant regions, and request site review.
6. Wait until the AdSense site status is `Ready`; only then enable Auto ads in AdSense. Google controls review and ad serving.
7. Copy the exact ads.txt record provided by AdSense into `aetherix-viral-store/ads.txt` (the published site's root). Do not use a guessed publisher ID.
8. Verify that AdSense reports the site and ads.txt correctly.

Google's review can take a few days or, in some cases, 2–4 weeks. A valid account and source code do not guarantee approval. Before applying, the operator should add real verified products, accurate business identity and contact details, complete site policies, and enough original, useful content. The current catalogue is a prototype with illustrative product concepts and prices, and may not yet satisfy Google's content-quality review.

Official references:
- https://support.google.com/adsense/answer/9724
- https://support.google.com/adsense/answer/7584263
- https://support.google.com/adsense/answer/9274019
- https://support.google.com/adsense/answer/12171612
- https://support.google.com/adsense/answer/13554116


### Hosting/domain eligibility warning

The current public address `aetherix-market.onrender.com` is a Render-hosted subdomain. Google's AdSense URL guidance says standard sign-up URLs must be standard domains; subdomains are only allowed for supported host-partner sites (for example, Blogger). Do not assume the Render subdomain will be accepted for AdSense registration. To monetize this exact storefront, use a domain you control and verify that domain with AdSense. A no-purchase alternative is to publish original content on a supported host partner such as Blogger and apply to monetize that hosted content; ads on that blog do not automatically appear on the Render storefront.

Official URL guidance: https://support.google.com/adsense/answer/2784438
