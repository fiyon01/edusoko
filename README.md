# EduSoko

EduSoko is a Kenyan marketplace for school and learning essentials. People can discover, buy, sell, exchange and give away useful items.

## Stack

- Next.js App Router
- React 19 + TypeScript
- Tailwind CSS 4
- Lucide icons

## Local development

Requirements: Node.js 20.9 or later.

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Quality checks

```bash
npm run typecheck
npm run lint
npm run build
```

## Product principles

- Mobile-first and usable on low-bandwidth connections.
- Keep the first page light: avoid large hero videos, unnecessary animation libraries and oversized image downloads.
- Buyers can browse without creating an account.
- Build in complete, tested modules; do not expose unfinished transaction or payment flows.
- Direct buyer-to-seller payment is the initial product direction. EduSoko does not hold customer funds.

## Build sequence

1. Foundation and landing page.
2. Marketplace browsing, category pages, search and listing details.
3. Authentication foundation: Supabase email/password sign-up and login, email confirmation callback, session refresh, protected account and selling routes.
4. Seller onboarding foundation: private member profile, public seller profile, seller types, pickup/delivery preferences, seller review status and private phone/business verification requests. The first workflow does not collect identity documents; verification badges must wait for an authorised review.
4. Listing creation, image handling and moderation.
5. Messaging, offers and notifications.
6. Sale, exchange and giveaway transaction workflows.
7. Trust, safety, administration and launch hardening.
8. PWA installability, offline resilience and performance validation as part of the relevant experience.

The landing page currently contains illustrative preview cards. They are not live listings and will be replaced by database-backed inventory when the marketplace module is implemented.


## Seller onboarding database setup

Apply the SQL migration in `supabase/migrations` to the connected Supabase project before using `/sell/onboarding`. The migration creates private member profiles, public-safe seller profiles, verification requests and an admin membership table protected by row-level security.

Email-confirmed users can activate basic seller access and publish ordinary listings without a National ID review. The National ID check is optional and intended for additional trust privileges and higher-risk activity; it is encrypted and reviewed manually. Phone numbers are optional profile information and are not phone-verified. An administrator must be provisioned in `public.app_admins` through a trusted database/admin process before using privileged review policies. Never let users assign themselves admin membership or place service-role credentials in the browser.


## Seller review operations

The authenticated admin review page is available at `/admin/verifications`. Optional seller identity checks are reviewed manually by authorised administrators; no government identity database or automated validation provider is connected. The review form requires an audit note and records administrator access.

Provision an administrator only from the Supabase SQL editor or another trusted server-side process, after confirming the account identity:

```sql
insert into public.app_admins (user_id)
values ('AUTH_USER_UUID')
on conflict (user_id) do nothing;
```

Replace the placeholder with the intended user's UUID from Supabase Authentication. Never expose admin provisioning in the client.


## Buyer and seller registration

Signup asks each person whether they are joining as a **Buyer** or **Seller**. Buyer accounts do not ask for a National ID. A buyer can later start selling from the account area. Choosing Seller sends the person to seller setup.

## Seller National ID protection

Seller National ID is collected only in the seller onboarding flow, after the seller profile exists and after the person accepts the on-screen purpose notice. It is used to confirm the identity of the person operating a seller account, reduce impersonation and fraudulent seller accounts, and support marketplace trust and safety. It is not a public profile field and is not sent to buyers.

The application encrypts the ID with AES-256-GCM in the server-side API before storing it. The encryption key must be configured as a server-only environment variable named `SELLER_ID_ENCRYPTION_KEY` (64 hexadecimal characters / 32 random bytes). Generate it with:

```bash
openssl rand -hex 32
```

Set the generated value in the local server environment and the deployment provider's server environment. Do not add it to `NEXT_PUBLIC_*`, expose it to the browser, or commit it to Git. Without this key, ID submission and administrator reveal stay disabled.

Apply all migrations in timestamp order. The administrator review workspace can reveal the ID only after an administrator explicitly requests it; each reveal and review decision is recorded in `seller_identity_access_events`. Only provision trusted administrators in `app_admins`.

Before production launch, publish a privacy notice covering the controller/contact details, lawful basis, access controls, retention period, data-subject rights and complaint route. Define and implement a retention/deletion schedule for identity records. Do not collect IDs from minors; seller activity for under-18 users must be managed by a parent or legal guardian.


## Seller workspace, giveaways and notifications

The seller workspace includes:
- A seller overview for awaiting handovers, giveaway requests and completed handovers; product inventory remains on its own page.
- Listing management and a dedicated giveaway request workspace.
- A realtime in-app notification centre with unread counts, mark-read actions and notification preferences.
- Loading skeletons for seller dashboard and giveaway pages to avoid a blank refresh state.

### Giveaway workflow

A giveaway is a listing with no price. A buyer with a confirmed email can request it and optionally send a short note. The giver reviews requests and selects one recipient; the item is then reserved. Other pending requests are declined automatically. Either participant can release a selected reservation if collection cannot happen, returning the item to active availability. The giver and recipient must each confirm the handover before the listing becomes completed (status: given_away).

A giveaway listing represents one item and one recipient in this first version. For multiple copies, create separate listings until quantity-based allocation is implemented. A giveaway must remain free: no deposit, compulsory purchase or hidden payment. Any optional delivery cost must be disclosed and agreed separately. Encourage public collection points and do not publish home addresses.

### Notifications

Notifications are stored in public.notifications and protected by row-level security so each person can read and mark only their own notifications. Database workflows generate events; the browser cannot create arbitrary notifications. Supabase Realtime delivers new in-app notifications without requiring a page refresh.

The current event pipeline covers giveaway requests, recipient selection/decline, reservation release, completed handovers and administrator-driven listing status changes. The event type contract also reserves events for messages, offers, listing expiry and transaction updates.

Notification preferences are stored in public.notification_preferences. In-app notification delivery is active. Email preferences are saved but actual email delivery is not active until an email provider and background delivery worker are configured. Web push is not active; it requires a PWA push subscription and permission flow.

### New database migrations

After applying the earlier authentication, seller identity and listing migrations, apply these migrations in timestamp order:

1. 20261227220000_notifications_and_giveaways.sql
2. 20261227221000_giveaway_controls_and_notification_permissions.sql
3. 20261227222000_notification_realtime_preferences.sql
4. 20261227223000_expand_notification_event_types.sql
5. 20261227224000_giveaway_release_and_retry.sql
6. 20261227225000_enforce_giveaway_handover_integrity.sql

The application code is committed to GitHub, but these migrations have not been applied to the connected Supabase project from this development session. Do not consider the live giveaway or notification workflow ready until the migrations have been applied and tested against that project.


## Buyer and seller messaging

The messaging module uses listing-specific private conversations:
- A buyer starts one conversation per product with its seller; reopening the same product returns the existing conversation.
- Conversation and message reads are restricted to the two participants by row-level security.
- Message writes go through authenticated database RPCs, with input length validation, idempotency keys and a basic per-user rate limit.
- Supabase Realtime streams new messages and conversation updates. Unread counts are tracked separately for buyer and seller.
- New messages create in-app notifications. Opening the conversation marks its related message notifications as read.
- Conversations remain accessible to their participants after a product is reserved or completed.
- The first version supports text only. Attachments, typing indicators and presence are not yet enabled. Members can block or unblock another participant, report a member or an individual message, and see when messaging is disabled. Administrators review reports and limited recent conversation context at `/admin/message-reports`. No phone numbers, email addresses or payment credentials are exposed through the chat.

Apply these messaging migrations after the notification and giveaway migrations above:

7. 20261227230000_listing_messaging.sql
8. 20261227231000_messaging_safety_and_inactive_product_access.sql
9. 20261227232000_message_inbox_performance.sql
10. 20261227233000_sync_message_read_notifications.sql
11. 20261227234000_messaging_blocking_and_reports.sql
12. 20261227235000_direct_sale_payment_and_handover.sql\n13. 20261227236000_category_specific_listing_fields.sql

Messaging code is committed to GitHub, but the migrations have not been applied to the Supabase project in this development session. Test participant isolation, realtime delivery, retry/idempotency, notification read state, block enforcement and report moderation after applying them.



## Direct sale payment and handover

Sale transactions are created by the seller from the conversation with the intended buyer. Starting the arrangement reserves the listing for that conversation and snapshots the agreed listing title, image, location and price. The price is fixed for that transaction; if the parties agree a different amount, the seller must update the listing before starting the transaction.

The workflow is deliberately direct-pay and does not use escrow:
1. Buyer and seller agree the price, payment method, collection/delivery method and practical details in their private conversation.
2. Seller starts the sale handover from that conversation. The listing is reserved and a transaction record is created.
3. Buyer pays the seller directly using the method they agreed (for example, M-Pesa) and marks **I have sent the payment**. This is only the buyer's statement; it is not proof or verification.
4. Seller checks their own M-Pesa/bank account and confirms receipt only after funds are actually visible and cleared. This creates the confirmed-sales dashboard value. EduSoko does not read M-Pesa, verify a transaction code, receive screenshots or confirm payment independently.
5. After the item physically changes hands, buyer and seller each confirm handover. Only after both confirmations does the transaction complete and the listing become sold.
6. Before the buyer reports payment, either party can cancel the arrangement and the listing becomes active again. Once payment is reported, cancellation is frozen. Either party can raise an issue, which pauses further confirmations and notifies administrators at `/admin/sales-disputes`.

The seller overview's **Confirmed sales value** is gross value of transactions where the seller explicitly confirmed receipt; it is not profit and expenses are not deducted. Disputed sales are excluded. The dashboard separates payments awaiting confirmation, handovers awaiting the other participant, giveaway requests and fully completed sales. Listing asking prices and buyer payment claims never count as earnings.

Do not ask users to upload payment screenshots or share M-Pesa PINs, OTPs, passwords or full payment credentials. If payment verification automation is later needed, integrate an authorised payment provider/Daraja flow with proper business onboarding and server-side callbacks; do not infer verification from a user-entered transaction code.

Apply `20261227235000_direct_sale_payment_and_handover.sql` after the messaging and safety migrations. The migration `20261227225000_enforce_giveaway_handover_integrity.sql` also fixes the malformed dollar-quote delimiter in the requested-giveaway RLS helper. The migration files and UI are committed, but they have not been applied to the live Supabase project in this development session. Test with separate buyer and seller accounts before enabling real transactions.


## Category-specific product details

Product fields now adapt to the selected category. Curriculum, grade/form and subject are shown only for textbooks and revision materials. Calculators are a separate top-level category with optional types (scientific, basic, graphing or financial). Maths & science covers geometry sets, laboratory equipment and science kits; other categories have relevant optional item types. Brand/model remains optional. Apply migration `20261227236000_category_specific_listing_fields.sql` after the existing marketplace migrations before publishing listings with item types.


## Two-party exchange handover

For exchange listings, the seller starts an exchange handover from the private conversation after both members agree what is being swapped. The listing is reserved for that conversation. The two participants independently confirm only after the physical exchange happens; the listing closes only after both confirmations. Either party may cancel before either person confirms. If something goes wrong, either participant can raise an issue, which pauses further confirmations and notifies administrators. No payment is collected or verified for an exchange.

The transaction history includes exchange handovers. A seller cannot mark an exchange complete alone, and a reserved exchange cannot be reopened while an active handover exists.

Apply `20261227237000_two_party_exchange_handover.sql` after the category-specific listing migration. All migrations are committed, but they still need to be applied and tested in the Supabase project.

### Listing RLS permission fix

Apply `20261227238000_fix_listing_auth_rls.sql` after the listing migrations. It replaces the listing insert policy's direct `auth.users` lookup with a narrowly scoped `SECURITY DEFINER` helper that returns only the current user's email-confirmation state. This avoids granting the `authenticated` role direct SELECT access to `auth.users`.

The migration is committed to GitHub but must still be applied to the Supabase project. After applying it, retry product creation while signed in as an email-confirmed seller whose `seller_profiles.status` is `approved`.


### Public seller pages and business storefronts

Apply `20261227239000_seller_public_pages_and_business_stores.sql` after the existing seller-profile and listing migrations. It adds a unique shareable public slug to every seller profile and optional storefront fields for bookshops, school suppliers and registered businesses. Individual sellers receive a public product page automatically; eligible business sellers can enable a branded store from Seller profile settings. Public pages expose only approved seller display information and active listings, never private contact details or identity data.

The migration is committed but must still be applied to Supabase before the public seller page and store links can work. Individual seller URLs use `/seller/<public-slug>`; business storefronts use `/store/<public-slug>`.

### Readable public seller and store URLs

After applying `20261227239000_seller_public_pages_and_business_stores.sql`, apply `20261227240000_clean_public_seller_slugs.sql`. The follow-up migration rebuilds existing seller/store slugs from their public display name or store name. URLs are readable (for example `/seller/kamaa` or `/store/amina-books`). If a name is already in use, EduSoko assigns a numeric suffix such as `kamaa-2`; it never exposes account IDs in public URLs. Existing share links change when this migration is applied, so sellers should share their newly generated link from the dashboard.
