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
3. Authentication foundation: Supabase email/password sign-up and login, email confirmation callback, session refresh, protected account and selling routes. Profile completion and seller verification follow after the auth provider is configured.
4. Listing creation, image handling and moderation.
5. Messaging, offers and notifications.
6. Sale, exchange and giveaway transaction workflows.
7. Trust, safety, administration and launch hardening.
8. PWA installability, offline resilience and performance validation as part of the relevant experience.

The landing page currently contains illustrative preview cards. They are not live listings and will be replaced by database-backed inventory when the marketplace module is implemented.
