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
