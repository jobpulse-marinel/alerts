# JobPulse

JobPulse is a minimalist, **remote-only** job-discovery dashboard that aggregates live public remote-job APIs and RSS feeds alongside remote search shortcuts to major job boards. Every listing displays its original platform logo and attribution, and **Apply** always opens the verified original listing directly.

## Documentation

| Guide | Contents |
| --- | --- |
| [`DEPLOYMENT.md`](./DEPLOYMENT.md) | End-to-end deployment guide (GitHub Actions CI, Cloudflare Pages, Wrangler CLI, Node.js/Express, rollback & troubleshooting) |
| [`CONFIGURATION.md`](./CONFIGURATION.md) | Complete reference for secrets, `VITE_*` build vars, KV bindings, `_routes.json`, CSP headers, scripts, API endpoints, and `localStorage` keys |
| [`CLOUDFLARE_DEPLOYMENT.md`](./CLOUDFLARE_DEPLOYMENT.md) | Step-by-step Cloudflare Pages GitHub integration & secret setup |
| [`CLOUDFLARE_SECURITY.md`](./CLOUDFLARE_SECURITY.md) | Authentication controls, Turnstile verification, CSP, email escaping, and security verification checklist |
| [`Application/README.md`](./Application/README.md) | Native **Android** (Kotlin/Compose) and **iOS** (Swift/SwiftUI) apps using the same backend & API |

## Live remote job feeds (8 verified sources)

The `GET /api/jobs` endpoint fetches, normalizes, deduplicates, filters strictly to **remote-only** roles, sorts by publication date, and caches listings for 15 minutes:

| Platform | Format | Public Endpoint | Apply Destination |
| --- | --- | --- | --- |
| Remote OK | JSON | `https://remoteok.com/api` | Original Remote OK listing |
| Jobicy | JSON | `https://jobicy.com/api/jobs?count=100` | Original Jobicy listing |
| We Work Remotely | RSS | `https://weworkremotely.com/remote-jobs.rss` | Original We Work Remotely listing |
| Remotive | JSON | `https://remotive.com/api/remote-jobs?limit=100` | Original Remotive listing |
| Arbeitnow | JSON | `https://www.arbeitnow.com/api/job-board-api` | Original Arbeitnow listing (`remote === true` only) |
| Working Nomads | JSON | `https://www.workingnomads.com/api/exposed_jobs/` | Original Working Nomads listing |
| Himalayas | JSON | `https://himalayas.app/jobs/api?limit=50` | Original Himalayas listing |
| NoDesk | RSS | `https://nodesk.co/remote-jobs/index.xml` | Original NoDesk listing |

Each listing URL is validated against HTTPS and its provider's hostname allowlist before being displayed or opened. A failure on one source never blocks the remaining sources from returning live listings.

### External remote job-search destinations

JobPulse also provides direct remote search shortcuts for LinkedIn, Indeed Philippines, JobStreet Philippines, Glassdoor, Wellfound, Upwork, OnlineJobs.ph, Kalibrr, Bossjob Philippines, PhilJobNet, WorkAbroad.ph, Jora Philippines, Careerjet Philippines, Monster, Google Jobs, Remote OK, Jobicy, and We Work Remotely.

## Features

- **Chronological timeline & list views** with each platform's SVG logo displayed on the timeline node and across every card, drawer, and source row.
- **Minimalist loading & error handling** with skeleton states, retryable inline errors, a root error boundary, and clean non-technical UI copy (no raw backend details or logs shown in the interface).
- **Login, profile settings & session controls** with Cloudflare Turnstile verification, show/hide password toggle, profile display fields, verified account email, session expiry display, and one-click sign-out.
- **Real-time new job detection & notification sounds** comparing each sync against seen listing IDs, with synthesized Web Audio tones (`Chime`, `Ping`, `Pulse`), volume control, and mute toggle.
- **Alerts, OTP & HTML email delivery** supporting per-posting and digest modes, keyword/category/source/type/salary filters, toggleable in-app/desktop/email channels, sandboxed HTML + plain-text email preview, one-time verification codes, and optional encrypted SMTP delivery.
- **Saved jobs & application tracking** with persistent snapshots, `To apply` / `Applied` status filters, and CSV/JSON export.
- **Copyable repo SVG/PNG assets** stored in `public/brand/` (4 brand marks & app icons), `public/logos/` (23 platform logos), and `public/icons/` (33 uniform UI icons).
- **Responsive layout** across mobile, tablet, and desktop with safe-area bottom navigation, smooth GPU-composited animations, and full `prefers-reduced-motion` support.

## Architecture

- React 18, Vite 6, TypeScript, Tailwind CSS
- Uniform SVG icon & platform logo system (`src/components/Icons.tsx` backed by `public/`)
- Cloudflare Pages Functions (`functions/`) with `public/_routes.json` (`include: ["/api/*"]`) and `public/_headers`
- Express + Vite server (`server.ts`) running the same Web-Standard API handlers locally or on Node.js hosts
- Authentication via `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `SESSION_SECRET`, `TURNSTILE_SECRET_KEY`, and `AUTH_KV`
- Optional SMTP delivery for alert emails, OTP verification codes, and test emails (`SMTP_SERVER`, `SMTP_USERNAME`, `SMTP_PASSWORD`, plus optional `SMTP_PORT`, `ALERT_FROM_EMAIL`, `ALERT_TO_EMAIL`)
- Browser persistence via `localStorage`, with optional remote sync via `VITE_API_BASE_URL`

## Local development

Requirements: **Node.js 20+** and Bun or npm.

```bash
bun install   # or: npm install
npm run dev
```

Checks & build:

```bash
npm run typecheck
npm run lint
npm run build
```

Production start (Node.js):

```bash
npm start
```

Cloudflare Pages local preview & deploy:

```bash
npm run cf:dev
npm run cf:deploy
```

## Provider terms and attribution

JobPulse uses provider-published public remote feeds and keeps source attribution and original listing links visible. It does not scrape logged-in areas, bypass access controls, or claim external job-search links are connected APIs.
