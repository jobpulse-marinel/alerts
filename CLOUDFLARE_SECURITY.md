# JobPulse Cloudflare Security and Live Job Feed

## Production scope

- Cloudflare account: `1ddc3d5349ac245a6c4bbb5614affa12`
- Pages project: `alerts`
- Production branch: `main`
- Production host: `https://alerts-dzx.pages.dev`
- GitHub source: `jobpulse-marinel/alerts`

## Production secrets and bindings

Four encrypted production secrets are configured: `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `SESSION_SECRET`, and `TURNSTILE_SECRET_KEY`. Secret values are never stored in Git or returned by the Cloudflare settings API.

| Binding | Cloudflare resource | Purpose |
| --- | --- | --- |
| `AUTH_KV` | `JobPulse Auth Security` — `21c0d7985cbd4ec08300cd00ff9ba856` | Revocable session records and hashed login-failure counters |
| `JOBS_CACHE_KV` | `JobPulse Public Jobs Cache` — `4c088514fe4c4c359fd3227ae5509b41` | 15-minute cache for normalized public job feeds |

The preview environment intentionally has no production secrets or production KV bindings.

## Authentication controls

- Turnstile server-side verification checks success, hostname, and the `login` action.
- Login requests require same-origin `Origin` and reject cross-site Fetch Metadata.
- JSON request bodies are bounded to 4 KiB; malformed UTF-8 and invalid JSON are rejected.
- Login failures are counted against SHA-256 hashes of the IP address and normalized account identifier. Ten failures trigger a 15-minute cooldown.
- Session cookies use the `__Host-` prefix, `Secure`, `HttpOnly`, `SameSite=Strict`, and `Path=/`.
- HMAC-SHA-256 signs random session identifiers; KV stores the session record for an eight-hour TTL.
- Logout deletes the server-side session record and clears the cookie.
- Authentication responses use `no-store`.
- Pages Functions middleware and static asset headers apply CSP, HSTS, frame protection, MIME sniffing protection, referrer policy, and restrictive Permissions Policy.
- Vite hashed assets are immutable-cacheable; the HTML entry point is not cached.

KV is eventually consistent, so the login throttle is best-effort rather than an atomic global counter. The current `pages.dev` hostname is not attached to a customer-managed DNS zone, so zone-level WAF rate limiting is not available on that hostname. Add WAF rate limiting if a custom domain is connected.

## Live job discovery

The authenticated same-origin endpoint `GET /api/jobs` fetches and normalizes public listings from three sources:

| Source | Feed | Application route / attribution |
| --- | --- | --- |
| Remote OK | `https://remoteok.com/api` | Opens the original Remote OK listing; display Remote OK as source and link to that listing |
| Jobicy | `https://jobicy.com/api/jobs?count=100` | Opens the original Jobicy listing URL for public API access; display Jobicy as source and link back |
| We Work Remotely | `https://weworkremotely.com/remote-jobs.rss` | Opens the original WWR listing; attribute and link to WWR |

The API validates that every source URL is HTTPS and belongs to the expected provider host before returning it to the frontend. It deduplicates listings by employer and title, normalizes categories, types, dates, tags, and salary fields, and continues to return available providers if one feed is temporarily unavailable.

Feed responses are cached in `JOBS_CACHE_KV` for 15 minutes. The dashboard refreshes automatically every 15 minutes while Live Feed is enabled. Manual refresh bypasses the normal cache only when the previous fetch is at least 60 seconds old; if all providers fail, the API serves the last cached feed when available. The public job-feed endpoint requires a valid JobPulse admin session. Source listings remain on their original platforms: JobPulse does not submit applications or claim that opening a listing means an application was submitted.

### External job-board discovery

The dashboard also offers search links to external destinations including LinkedIn, Indeed Philippines, JobStreet Philippines, Glassdoor, Wellfound, Upwork, OnlineJobs.ph, Kalibrr, Bossjob Philippines, PhilJobNet, WorkAbroad.ph, Jora Philippines, Careerjet Philippines, Monster, Google Jobs, Remote OK, Jobicy, and We Work Remotely.

These are external search shortcuts, not authenticated or integrated APIs. Their results are not counted as connected feeds and are not copied into the JobPulse live listing database. No scraping is performed against these destinations.

## Data, queues, and persistence

The production project currently has no D1 database, notification Queue, or separate records API. The live feed is read-only and cached in KV. Saved jobs, alerts, preferences, and application tracking still require a compatible authenticated records API before they can be considered durable across devices or sessions.

No queue was created because there is no scheduled ingestion producer, notification consumer, or durable application-record workflow to process messages. A queue without a consumer would strand messages. If asynchronous notifications or scheduled ingestion are later added, implement a dedicated Worker producer/consumer, idempotency keys, bounded retries, dead-letter queue, observability, and a replay runbook. Do not add D1, R2, or Queues until the relevant persistence model and retention policy are defined.

## Verification checklist

1. Confirm the four production secret names and both KV bindings are present; never expose secret values.
2. Confirm preview has no production secrets or KV bindings.
3. Confirm the login page loads and Turnstile completes on the production hostname.
4. Confirm a valid login creates the `__Host-jobpulse_session` cookie.
5. Confirm `GET /api/auth/session` reports authenticated while signed in.
6. Confirm logout clears the cookie and revokes the server-side session.
7. Confirm repeated invalid credentials eventually return HTTP 429 with `Retry-After`.
8. Confirm `GET /api/jobs` requires authentication, returns provider attribution and source URLs, and caches results.
9. Confirm each Apply now action opens the source listing on the original provider.
10. Confirm browser CSP does not block the app or Turnstile.

Never log passwords, Turnstile tokens, session cookies, or secret values.
