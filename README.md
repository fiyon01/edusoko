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
3. Authentication foundation: Supabase email/password sign-up and login, email confirmation callback, session refresh, protected account and selling routes.\n4. Seller onboarding foundation: private member profile, public seller profile, seller types, pickup/delivery preferences, seller review status and private phone/business verification requests. The first workflow does not collect identity documents; verification badges must wait for an authorised review.
4. Listing creation, image handling and moderation.
5. Messaging, offers and notifications.
6. Sale, exchange and giveaway transaction workflows.
7. Trust, safety, administration and launch hardening.
8. PWA installability, offline resilience and performance validation as part of the relevant experience.

The landing page currently contains illustrative preview cards. They are not live listings and will be replaced by database-backed inventory when the marketplace module is implemented.


## Seller onboarding database setup

Apply the SQL migration in `supabase/migrations` to the connected Supabase project before using `/sell/onboarding`. The migration creates private member profiles, public-safe seller profiles, verification requests and an admin membership table protected by row-level security.

The initial seller workflow deliberately does not request identity document numbers or uploads. Phone and business verification requests are recorded as pending; they are not proof of verification. An administrator must be provisioned in `public.app_admins` through a trusted database/admin process before using privileged review policies. Never let users assign themselves admin membership or place service-role credentials in the browser.


## Seller review operations

The authenticated admin review page is available at `/admin/verifications`. It separates public seller-profile approval from phone, identity and business verification decisions. Identity and phone requests require an authorised check outside the app; the review form requires an audit note and does not accept document uploads.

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
