# AETHERIX Revenue Engine

Owner-console MVP for a combined AI-video-services and digital-products business.

## Current features
- Service and digital-product catalogue with indicative starting prices.
- Local enquiry capture and simple lead-status workflow.
- Owner-entered verified-receipt ledger (INR).
- 70/20/10 allocation model: video subscriptions / operating reserve / refunds and fees.
- Multiple AI-video subscription requests with approval and budget-reservation checks.
- JSON backup and CSV revenue export.

## Safety and limitations
- This is a static browser MVP. Data is stored in localStorage on the current device; it is not a shared multi-user database.
- The receipt ledger records the owner's attestation. It does not connect to or independently verify a bank account.
- No payment gateway is connected. There is no live checkout, payment collection, refund processing, invoicing, tax calculation or automated payout.
- Subscription approvals reserve budget in this local ledger only. They do not purchase a subscription or send money.
- No customer emails, WhatsApp messages, advertisements, or other external communications are sent.
- Never store payment-card details, UPI PINs, passwords, API keys or bank credentials in this app.

## Preview locally
Open `index.html` in a modern browser. For a local server, run:
```bash
python -m http.server 8000
```
Then open `http://localhost:8000/aetherix-revenue-engine/` from the repository root.

## Deployment (requires owner approval)
The existing Render service `aetherix-market` is configured to publish the separate `aetherix-viral-store` directory from branch `aetherix-viral-store`. This MVP is on branch `aetherix/revenue-engine-2026-12-11` and has not been deployed or connected to a new Render service. Do not change the existing storefront's branch or publish directory to deploy this MVP.

Before accepting live payments, select a payment provider and complete account KYC, settlement-bank verification, server-side order creation, signed webhook verification, idempotency, refund handling, privacy/terms pages and a test-mode review. Keep live keys in the hosting provider's private environment variables, never in browser code or Git. Enabling a payment provider or deploying a new service requires the owner's explicit approval.

## Next engineering milestones
1. Add a secure backend and persistent database for leads, orders, receipts, audit history and subscription requests.
2. Add authenticated owner access and role-based permissions.
3. Integrate one payment provider in test mode; verify webhook signatures and reconcile settlements.
4. Add an approval-gated purchase workflow that cannot execute payments without a separate explicit confirmation.
5. Add email notifications only after sender/domain setup and owner approval.
