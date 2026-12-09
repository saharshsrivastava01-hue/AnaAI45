# AETHERIX Commerce — Marketplace launch status

## Business model
Hybrid commerce: AETHERIX-owned inventory plus third-party marketplace sellers. Initial vertical: home, kitchen, bathroom, closet and home utility.

## Current deployment
- Static storefront: https://aetherix-commerce-v2.onrender.com
- Deployment branch: `aetherix-commerce-build-2026-12-09`
- Publish directory: `aetherix-commerce-live`
- Render auto-deploys commits to this branch.

## Added launch preparation pages
- `seller-portal.html`: seller application draft generator. It downloads a JSON draft locally and does not transmit data or approve sellers.
- `checkout.html`: checkout readiness and payment safety page. No payments are collected.

## Before accepting real orders
1. Register the legal merchant and complete payment-provider KYC.
2. Select and approve Razorpay/Cashfree (or another supported provider).
3. Build a server-side order API; create orders only from verified catalogue prices and inventory.
4. Verify payment signatures and webhooks server-side; never trust browser success callbacks alone.
5. Add a persistent database for products, sellers, inventory, orders, refunds and audit records.
6. Define marketplace commission, seller verification, settlement schedule, tax invoices, shipping, returns, warranties and grievance handling.
7. Test end-to-end in payment-provider test mode, then request explicit owner approval before switching to live credentials.

## Before activating suppliers
- Verify legal identity and business contact details.
- Verify product authenticity, safety, labelling, image rights and resale rights.
- Confirm SKU, stock feed, wholesale price, MOQ, fulfilment, delivery coverage, return/refund and warranty terms.
- Execute written seller agreement and publish only approved listings.

## Advertising and monetisation
No paid ads or publisher ads are active. Spend remains approval-only. No revenue, traffic or virality is guaranteed.

## Deployment
Render static site `aetherix-commerce-v2` is configured for auto-deploy on commits to `aetherix-commerce-build-2026-12-09`, publishing `aetherix-commerce-live`. Confirm the latest deploy is live before sharing the new pages.
