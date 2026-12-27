# EduSoko

EduSoko is a Kenya-first marketplace for school and learning essentials. People can discover, buy, sell, exchange and give away useful items.

## Stack

- Next.js 15 (App Router) and React 19
- TypeScript
- Tailwind CSS 4
- Lucide icons
- Progressive Web App foundation with a lightweight service worker

Supabase, Socket.IO and transaction services will be introduced in the modules that need them. They are intentionally not wired into the landing-page milestone.

## Local development

Requirements: Node.js 20.9 or newer.

```bash
npm install
npm run dev
```

Open http://localhost:3000.

## Quality checks

```bash
npm run typecheck
npm run lint
npm run build
```

## First milestone: landing page

- EduSoko navy, green and orange brand system
- Responsive landing page and mobile navigation
- Category discovery and marketplace calls to action
- Accessible controls and reduced-motion support
- PWA manifest, SVG app icon and basic offline homepage fallback

## Product architecture principles

- Browse without an account; authenticate when an action requires it.
- Direct seller payments: EduSoko does not collect or hold buyer funds.
- Category attributes are data-driven, not hardcoded into separate listing forms.
- Transaction state and permissions are enforced on the server.
- Design for low-bandwidth connections: avoid large hero media, compress listing images, paginate results and cache only safe public app-shell resources.
