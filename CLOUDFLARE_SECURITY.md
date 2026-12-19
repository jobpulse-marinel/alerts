# JobPulse Cloudflare Security and Runtime

## Production scope

- Cloudflare account: `1ddc3d5349ac245a6c4bbb5614affa12`
- Pages project: `alerts`
- Production branch: `main`
- Production host: `https://alerts-dzx.pages.dev`
- GitHub source: `jobpulse-marinel/alerts`

## Production authentication configuration

The Pages project has four encrypted production secrets:

- `ADMIN_EMAIL`
- `ADMIN_PASSWORD`
- `SESSION_SECRET`
- `TURNSTILE_SECRET_KEY`

The values are intentionally not stored in Git and cannot be read back from the Pages settings API.

### Pages Functions binding

| Binding | Resource | Purpose |
| --- | --- | --- |
| `AUTH_KV` | `JobPulse Auth Security` (`21c0d7985cbd4ec08300cd00ff9ba856`) | Server-side session records and hashed login-failure counters |

Preview environment deliberately has no production authentication secrets or production KV binding. Do not copy production credentials into preview deployments.

## Implemented controls

- Turnstile server-side verification checks success, request hostname, and action `login`.
- Login requests require same-origin `Origin` and reject cross-site Fetch Metadata.
- JSON body is bounded to 4 KiB and malformed UTF-8 / invalid JSON is rejected.
- Login failure counters are keyed by SHA-256 hashes of the client IP and normalized account identifier; ten failed attempts trigger a 15-minute cooldown.
- Session cookies use the `__Host-` prefix, `Secure`, `HttpOnly`, `SameSite=Strict`, and `Path=/`.
- Session signatures use HMAC-SHA-256; random session identifiers are stored in KV with an eight-hour TTL.
- Logout deletes the server-side session record as well as clearing the browser cookie.
- Session and authentication responses are marked `no-store`.
- Pages Functions middleware and static asset headers apply CSP, HSTS, frame protection, MIME sniffing protection, referrer policy, and a restrictive Permissions Policy.
- Hashed Vite assets are cacheable as immutable; the HTML entry point is not cached.

### Rate-limit note

KV is an eventually consistent store. The login throttle is a useful best-effort application control, not a globally atomic counter. The production hostname is currently a `pages.dev` hostname without a customer-managed zone, so a zone WAF rate-limit rule cannot be attached to it. Add WAF rate limiting if a custom domain is connected. Keep Turnstile enabled.

## Bindings, data, and queues

The production Pages project currently has no D1 database, no records API Worker, and no queue. The dashboard's sample listings and live simulation are frontend demo behavior. It does not currently run a real job-source ingestion or notification pipeline.

No queue was created intentionally: a Queue without a real producer and a deployed consumer would accumulate messages without processing them. Pages Functions can publish to supported Queue producer bindings, but Queue consumers require a Worker. When a real ingestion/notification backend is commissioned, deploy a dedicated Worker API and a separate Queue consumer with:
- a producer binding for job-ingestion or notification events;
- a single consumer per queue;
- explicit acknowledgement only after durable processing;
- bounded retries and a dead-letter queue;
- idempotency keys and deduplication for at-least-once delivery;
- monitoring and a documented DLQ replay procedure.

Do not add D1, R2, or extra queues until a real data model, ingestion source, and retention policy are defined.

## Operational verification

After a production deployment:
1. Confirm the Pages project still exposes the four production secret names and `AUTH_KV` binding (secret values must remain hidden).
2. Confirm preview has no production secrets or production KV binding.
3. Confirm the login page loads and Turnstile completes on the production hostname.
4. Confirm a valid login creates the `__Host-jobpulse_session` cookie.
5. Confirm `GET /api/auth/session` reports authenticated while signed in.
6. Confirm logout clears the cookie and the same session token is rejected afterward.
7. Confirm repeated invalid credentials eventually return HTTP 429 with `Retry-After`.
8. Confirm the browser console has no CSP violations affecting Turnstile or the app.

Never log passwords, Turnstile tokens, session cookies, or secret values.
