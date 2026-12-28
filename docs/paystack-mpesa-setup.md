# Paystack M-Pesa setup

EduSoko uses Paystack's Kenya M-Pesa STK push for two platform fees:

- KSh 50 conversation unlock, paid once by the buyer for that conversation.
- Optional delivery fee, paid by the buyer after accepting the manual quote. The seller never accepts or pays this fee.

The product purchase price is not collected by EduSoko. Buyers continue paying sellers directly.

## Server environment

Set `PAYSTACK_SECRET_KEY` as a server-only environment variable in local development and the production deployment. Use the test secret key for testing and the live secret key only after Paystack activates the Kenya M-Pesa channel for the business.

Do not use a `NEXT_PUBLIC_` prefix and never commit the secret key.

Existing Supabase server variables are also required:

- `NEXT_PUBLIC_SUPABASE_URL`
- `SUPABASE_SERVICE_ROLE_KEY`

## Paystack dashboard

1. Confirm the Paystack business account is enabled to accept payments in Kenya.
2. In Paystack Dashboard → Settings/Preferences, enable the Mobile Money payment channel (Paystack documents M-PESA under this channel).
3. Configure a webhook URL:

   `https://edusoko.vercel.app/api/paystack/webhook`

4. Use Paystack test mode first. Confirm the webhook is reachable over HTTPS before switching to live mode.

Paystack's M-PESA Charge API sends an STK prompt to the phone number supplied by the buyer. The customer must approve the prompt within the provider's 180-second window.

## Database

Apply `supabase/migrations/20261228660000_paystack_mpesa_platform_fees.sql` after the existing connection-fee, optional-delivery, delivery-tracking and rider migrations. Then apply `supabase/migrations/20261228670000_delivery_quote_and_readiness_workflow.sql`.

The migration:
- Creates a server-only payment-attempt ledger.
- Allows Paystack as a provider for the existing KSh 50 fee records.
- Adds delivery payment state and reference fields.
- Moves fully accepted delivery quotes into `awaiting_payment`.
- Changes the delivery quote payer to buyer-only.
- Allows rider assignment only after a verified delivery payment.

## Confirmation rules

The browser never marks a fee as paid. The webhook verifies the Paystack signature, independently verifies the transaction with Paystack, checks the exact KES amount, and then calls the restricted database confirmation function.

The M-Pesa prompt response alone is not proof of payment. The app also checks the Paystack verify endpoint when a webhook is delayed. Do not manually edit payment rows to unlock a conversation or release a delivery.

## Test checklist

- KSh 50 connection fee: successful M-Pesa payment unlocks contact/location sharing for that conversation only.
- Failed or abandoned connection payment: sharing remains locked and retry is possible.
- Duplicate webhook: no duplicate unlock or duplicate delivery progression.
- Delivery: buyer requests delivery, seller adds pickup, admin quotes, both participants accept.
- Buyer pays the exact quoted fee: only after verified payment does the delivery become ready for rider assignment.
- Failed delivery payment: rider assignment remains blocked and buyer can retry.
- Self-collection: remains available and does not trigger a delivery fee.
- Product payment: remains a separate direct buyer-to-seller arrangement.


## Delivery events versus payment webhooks

Paystack only sends payment-provider events to `/api/paystack/webhook`. EduSoko verifies the signature and independently verifies successful charges before changing payment state. A successful charge never marks an item as paid or a package as ready.

Quote issued/declined, seller package readiness, rider assignment and tracking updates are EduSoko application events. Their database functions save the state change and in-app notifications together, with the transaction page as the notification destination. They are not fabricated Paystack webhook events.


## Troubleshooting: “Payment method not configured”

This response comes from Paystack when the M-PESA/mobile-money channel is not enabled for the merchant account (or the deployment is using a key for an account/environment where it is not enabled).

1. Sign in to the Paystack Dashboard for the account that owns the API key used by EduSoko.
2. Open **Preferences** and enable **Mobile Money**.
3. Confirm the deployment's server-only `PAYSTACK_SECRET_KEY` belongs to that same account and environment (test key for test mode; live key for live mode).
4. Redeploy/restart the application after changing environment variables, then retry the KSh 50 payment.

Do not put the secret key in a `NEXT_PUBLIC_` variable or commit it. If Mobile Money is already enabled and the error persists, contact Paystack support with the failed charge reference and merchant account details. A failed charge does not unlock the conversation.
