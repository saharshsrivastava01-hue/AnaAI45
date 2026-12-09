# AETHERIX publisher monetisation — staged setup

Status: OFF / not deployed / no account changes.

## What this does
- Provides a publisher-ad bootstrap for Google AdSense.
- Requires a real approved publisher ID and ad-unit slot IDs.
- Requires an explicit consent marker in the page head.
- Does not create Google Ads or Meta Ads campaigns.
- Makes no ad-network request while disabled or missing valid configuration.

## Enable only after approval
1. Apply for AdSense using the real AETHERIX site and complete required content, ownership, privacy and consent disclosures.
2. After approval, create ad units and obtain the publisher client ID (ca-pub-...) and slot IDs.
3. Have the owner review and approve the exact IDs, privacy/consent implementation and deployment.
4. In aetherix-commerce-live/ad-monetization.js, set enabled true, the publisher client and slot IDs.
5. Add the consent marker only after a compliant consent-management flow is implemented and the visitor choice is recorded:
   <meta name="aetherix-ads-consent" content="granted">
6. Deploy only after separate owner approval.

## Google / Meta advertising
- Paid Google Ads and Meta Ads campaigns are not created or running.
- Approved daily paid-media budget is ₹0, so no paid campaign should be launched.
- Meta Audience Network eligibility for website placements must be confirmed separately; it is not a drop-in replacement for AdSense.
- Never use automated clicks, self-clicks, incentivised clicks, fake traffic or impression manipulation.

## Revenue reality
Publisher revenue is not guaranteed. It depends on approval, eligible traffic, ad fill, geography, advertiser demand, viewability and policy compliance. A ₹5 trillion revenue target cannot be promised.