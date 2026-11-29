# STRIPE_INTEGRATION_TODO — NÉVIX TV

Scenario B: no Checkout Session creation call or Stripe SDK existed in the NÉVIX source inspected. The new authenticated, server-side hosted Checkout endpoint is test-only and disabled by default. No live payments, Premium activation, UI changes, or webhook processing are enabled by this commit.

## Values to Replace

**Files containing placeholders:**
- [nevix-api/server.mjs](nevix-api/server.mjs)

Set the following server-side environment variables in Render, not in the public repository.

| Field | Current Value | What to Set |
|---|---|---|
| mode | subscription | Already resolved: recurring NÉVIX TV Premium, USD 1.50 monthly. Do not change to payment. |
| success_url (STRIPE_SUCCESS_URL) | https://example.com/success?session_id={CHECKOUT_SESSION_ID} | Actual NÉVIX return page, e.g. https://nevix-tv-personal.onrender.com/?stripe=success&session_id={CHECKOUT_SESSION_ID}; keep the literal template. Returning to this page must not grant access. |
| cancel_url (STRIPE_CANCEL_URL) | https://example.com/cancel | Actual cancel/return URL, e.g. https://nevix-tv-personal.onrender.com/?stripe=cancel |
| line_items[0].price (STRIPE_PRICE_ID) | price_... | Test Price ID supplied by the owner: price_1UhEZhPn4uxUxB9vVijES1q8. Verify it in Stripe and verify recurring USD 1.50/month in the same test environment. |
| STRIPE_SECRET_KEY | unset | Stripe test secret key (sk_test_...). Enter directly into Render Environment; never commit or share it. |
| STRIPE_TEST_CHECKOUT_ENABLED | unset | true only for authorized sandbox tests, after the above values are configured. Keep unset/false otherwise. |

## Configured Parameters

**Files containing these parameters:**
- [nevix-api/server.mjs](nevix-api/server.mjs)

| Parameter | Value |
|---|---|
| ui_mode | hosted_page |
| billing_address_collection | auto |
| phone_number_collection | enabled: false |
| automatic_tax | enabled: false |
| allow_promotion_codes | false |
| payment_method_collection | always |
| submit_type | auto |
| integration_identifier | hosted_web_0001 |
| origin_context | web |

## Setup and next steps

1. Stripe Node SDK 23.2.0 is pinned in [nevix-api/package.json](nevix-api/package.json). Render installs dependencies using its existing build command. No API version override is specified. No browser publishable key is needed for this hosted redirect implementation. Do not place secrets in the static site or GitHub.
2. In [Render API environment](https://dashboard.render.com/web/srv-dbts2cjl550s7396frj0), configure the test key and values above, then enable test checkout only when ready. Leave real billing disabled. Obtain test keys at https://dashboard.stripe.com/test/apikeys.
3. Existing account authentication is reused. POST /api/create-checkout-session on https://nevix-catalog-api.onrender.com from the NÉVIX web origin with the signed-in user's Authorization: Bearer token. On success the server returns JSON {url}; redirect the browser to that Stripe-hosted URL. The browser button and actual success/cancel UI are still TODO. Never trust a redirect or query parameter as payment confirmation.
4. Before offering a subscription to real customers, implement verified user-to-Stripe mapping (server-side authenticated user ID, session/customer/subscription IDs), signed webhooks with raw body and a STRIPE_WEBHOOK_SECRET, replay/idempotency protections, and durable updates to the existing Supabase nevix_entitlements premium_until field. There is an existing entitlement reader, but no Stripe resource persistence pattern in the inspected source. Do not grant access merely for checkout.session.completed without checking payment status. Handle invoice.paid, invoice.payment_failed, customer.subscription.updated/deleted and asynchronous payment completion/failure as applicable. Add reconciliation, cancellation/customer portal and tracking before live checkout. Ensure one active paid membership per account. Existing ads and catalog permissions are unchanged.
5. Sandbox QA: authenticate; confirm missing configuration returns 503 and unauthorized requests fail; configure sandbox; verify Stripe Checkout displays USD 1.50 monthly and successful redirect. Use test card 4242 4242 4242 4242, future expiry, any valid-format CVC. For decline use 4000 0000 0000 0002. Verify cancellation, renewal, failed renewal, idempotency, and expiration after the webhook and entitlement integration is implemented. Test transactions do not transfer real money. No end-to-end payment has been verified at commit time.
6. Before going live: review content distribution rights, Stripe eligibility, tax requirements (automatic tax is currently disabled by the user's Checkout Studio configuration), subscription disclosures, and refund/cancellation policies. Create the live-mode recurring product/price separately, configure live secrets and signed webhooks securely, remove the test-only gate only after authorization and QA, and validate the live settings. Never reuse a sandbox Price ID in live mode.

## Project structure

- Modified [nevix-api/server.mjs](nevix-api/server.mjs): one authenticated test Checkout route in the existing Node HTTP server.
- Modified [nevix-api/package.json](nevix-api/package.json): Stripe SDK dependency.
- Added this TODO file. No additional routes, middleware, schema changes, or frontend modifications.

## Resources

- https://docs.stripe.com/payments/checkout
- https://docs.stripe.com/billing/subscriptions/webhooks
- https://docs.stripe.com/testing
- https://support.stripe.com
- https://docs.stripe.com/mcp
