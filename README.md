# JobPulse

JobPulse is a private job-discovery dashboard that combines public remote-job feeds with search shortcuts to major job boards. Listings remain attributed to their original publishers, and application actions open the original listing rather than a fake or internal application form.

## Production

- **Cloudflare Pages:** https://alerts-dzx.pages.dev
- **GitHub repository:** jobpulse-marinel/alerts
- **Production branch:** main
- **Cloudflare account:** 1ddc3d5349ac245a6c4bbb5614affa12

## Live job feeds

The authenticated GET /api/jobs Pages Function currently reads:

| Provider | Feed | Apply destination |
| --- | --- | --- |
| Remote OK | https://remoteok.com/api | Original Remote OK job listing |
| Jobicy | https://jobicy.com/api/jobs?count=100 | Original Jobicy job listing (public API URL) |
| We Work Remotely | https://weworkremotely.com/remote-jobs.rss | Original We Work Remotely job listing |

Listings are normalized, deduplicated, categorized, sorted by publication date, and cached for 15 minutes in Cloudflare KV. The dashboard refreshes automatically every 15 minutes while live refresh is enabled. A source failure does not prevent successful providers from returning results.

Every live job must have a validated HTTPS URL on its provider's domain. Each card links to the original source, and **Apply now** opens that original listing in a new tab. The applicant completes the application on the employer/provider platform; JobPulse does not submit applications.

### External job-search destinations

The dashboard provides search shortcuts for LinkedIn, Indeed Philippines, JobStreet Philippines, Glassdoor, Wellfound, Upwork, OnlineJobs.ph, Kalibrr, Bossjob Philippines, PhilJobNet, WorkAbroad.ph, Jora Philippines, Careerjet Philippines, Monster, Google Jobs, Remote OK, Jobicy, and We Work Remotely.

These shortcuts open the external sites directly. They are not represented as connected APIs and their listings are not scraped or imported into the JobPulse feed.

## Runtime architecture

- React, Vite, TypeScript, Tailwind CSS
- Cloudflare Pages for the frontend and same-origin Functions
- Cloudflare Turnstile for login challenge verification
- HMAC-SHA-256 signed, eight-hour __Host- session cookie
- Server-side revocation and login-failure throttling in AUTH_KV
- 15-minute public feed cache in JOBS_CACHE_KV
- Security headers from Pages Functions middleware and public/_headers

### Cloudflare bindings

| Binding | Resource | Purpose |
| --- | --- | --- |
| AUTH_KV | JobPulse Auth Security | Session records and login throttling |
| JOBS_CACHE_KV | JobPulse Public Jobs Cache | Normalized job-feed cache |

Production secrets are configured in Cloudflare Pages and are never committed:

- ADMIN_EMAIL
- ADMIN_PASSWORD
- SESSION_SECRET
- TURNSTILE_SECRET_KEY

Preview deployments intentionally do not receive production secrets or production KV bindings.

## Local development

Requirements: Node.js 20+ and npm.

```bash
npm ci
npm run dev
```

Build:

```bash
npm run build
```

Pages Functions are executed by the Cloudflare Pages runtime, not by the Vite development server. Use Wrangler Pages local development with separate local secrets and non-production KV resources when testing the authentication and live-feed Functions.

## Persistence status

The live job feed is operational independently of the optional records API. Saved jobs, alerts, preferences, and application tracking still require a compatible authenticated records API to persist durably across devices and sessions. Do not treat local-only fallback state as a server-side record.

## Documentation

- [Cloudflare deployment guide](CLOUDFLARE_DEPLOYMENT.md)
- [Cloudflare security and live-feed architecture](CLOUDFLARE_SECURITY.md)

## Provider terms and attribution

JobPulse uses provider-published public feeds and keeps source attribution and original listing links visible:

- [Remote OK API and attribution guidance](https://remoteok.com/faq)
- [Jobicy API documentation and fair-use rules](https://jobicy.com/jobs-rss-feed)
- [We Work Remotely public RSS feed](https://weworkremotely.com/remote-job-rss-feed)

Provider feeds and availability may change. JobPulse does not scrape logged-in areas, bypass access controls, or claim every external job board is a connected API.
