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
