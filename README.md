# JobPulse

JobPulse is a minimalist, **remote-only** job-discovery dashboard that aggregates live public remote-job APIs and RSS feeds alongside remote search shortcuts to major job boards. Every listing displays its original platform logo and attribution, and **Apply** always opens the verified original listing directly.

## Live remote job feeds (8 verified APIs & RSS)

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
- **Real-time new job detection** comparing each sync against seen listing IDs.
- **Complete notifications center** with `All`, `Unread`, `Alerts`, and `New` tabs, mark-all-read, dismiss, clear-all, and optional **desktop browser notifications**.
- **Full keyword alerts** with live match previews, quick-add presets, edit/pause/resume/delete controls, and one-click match filtering.
- **Saved jobs & application tracking** with persistent snapshots, `To apply` / `Applied` status filters, and CSV/JSON export.
- **Sources & API inspector** listing every endpoint URL with copy-to-clipboard, live status, response latency, job count, and per-source visibility toggles.

## Architecture

- React 18, Vite 6, TypeScript, Tailwind CSS
- Custom unified SVG icon & platform logo system (`src/components/Icons.tsx`)
- Express + Vite server (`server.ts`) running the Cloudflare Pages Functions handlers locally/in Node.js with in-memory TTL caching
- Optional admin authentication via `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `SESSION_SECRET`, and `TURNSTILE_SECRET_KEY` (documented in `.env.example`)
- Browser persistence via `localStorage`, with optional remote sync via `VITE_API_BASE_URL`

## Local development

Requirements: Node.js 20+ and npm.

```bash
npm install
npm run dev
```

Build:

```bash
npm run build
```

Production start:

```bash
npm start
```

## Provider terms and attribution

JobPulse uses provider-published public remote feeds and keeps source attribution and original listing links visible. It does not scrape logged-in areas, bypass access controls, or claim external job-search links are connected APIs.
