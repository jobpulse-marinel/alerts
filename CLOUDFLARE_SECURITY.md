# JobPulse Cloudflare Security and Live Job Feed

## Production scope

- Cloudflare account: `1ddc3d5349ac245a6c4bbb5614affa12`
- Pages project: `alerts`
- Production branch: `main`
- Production host: `https://alerts-dzx.pages.dev`
- GitHub source: `jobpulse-marinel/alerts`
- CI checks: `.github/workflows/ci.yml` (lockfile-aware Bun install or `npm install --no-audit --no-fund`, `npx tsc -b`, `npm run build`, and `dist/` artifact verification on Node 22)
- Edge routing: `public/_routes.json` sends only `/api/*` through Pages Functions; static assets serve directly with `public/_headers`

## Production secrets and bindings

Secret values are never stored in Git, `wrangler.toml.example`, or client bundles.

| Secret name | Required | Purpose |
| --- | --- | --- |
| `ADMIN_EMAIL` | For auth | Admin login email |
| `ADMIN_PASSWORD` | For auth | Admin login password |
| `SESSION_SECRET` | For auth | HMAC-SHA-256 cookie signing secret (32+ random chars) |
| `TURNSTILE_SECRET_KEY` | For auth | Server-side Cloudflare Turnstile verification |
| `SMTP_SERVER` | Optional | SMTP server hostname and optional port (`host:587` or `smtps://host:465`) |
| `SMTP_USERNAME` | Optional | SMTP login username (also default sender address) |
| `SMTP_PASSWORD` | Optional | SMTP password or app password (stored strictly as encrypted Secret) |
| `SMTP_PORT` | Optional | Optional SMTP port override |
| `ALERT_FROM_EMAIL` | Optional | Optional sender header override (defaults to `SMTP_USERNAME`) |
| `ALERT_TO_EMAIL` | Optional | Default recipient address when omitted from send/test requests |

Optional public build-time variable: `VITE_TURNSTILE_SITE_KEY` overrides the public Turnstile widget site key rendered on the login page (never a secret). The current production login widget is **JobPulse Admin Login** with sitekey `0x4AAAAAAG2MZ2lo10nKXmnQ`, and its allowed hostname is `alerts-dzx.pages.dev`. The frontend default matches this sitekey, so no override is required unless the widget is deliberately replaced.

### Exact production auth setup

In **Workers & Pages → alerts → Settings → Variables and Secrets → Production**, create these as encrypted **Secret** values (not plaintext variables):

- `ADMIN_EMAIL`: the administrator login email.
- `ADMIN_PASSWORD`: the administrator login password.
- `SESSION_SECRET`: a unique random value of at least 32 characters. Generate one locally with `openssl rand -base64 48`; do not commit it or paste it into chat.
- `TURNSTILE_SECRET_KEY`: the secret key belonging to the **JobPulse Admin Login** widget above. Do not use the public sitekey as the secret, and do not use a secret from another Turnstile widget.

The Turnstile widget must allow `alerts-dzx.pages.dev`; the backend additionally requires Siteverify `success: true`, hostname equality with the request hostname, and action `login`. After saving any secret, trigger a new production deployment: Pages applies changed environment variables and secrets on the next deployment. Verify `/api/health` reports `adminEmail`, `adminPassword`, `sessionSecret`, `turnstileSecret`, and `authKv` as `true` before testing the login flow.

| Binding | Cloudflare resource | Purpose |
| --- | --- | --- |
| `AUTH_KV` | `JobPulse Auth Security` | Revocable session records and hashed login-failure counters |
| `JOBS_CACHE_KV` | `JobPulse Public Jobs Cache` | 15-minute feed cache and 7-day email alert deduplication |

The preview environment intentionally has no production secrets or production KV bindings.

### Production binding integrity

The `alerts` Pages project's **Production** deployment configuration must retain both Dashboard-managed KV bindings:

- `AUTH_KV` → `JobPulse Auth Security` (session records and login throttling).
- `JOBS_CACHE_KV` → `JobPulse Public Jobs Cache` (job-feed cache and alert-email deduplication).

After changing Pages bindings, trigger a fresh production deployment so the generated Pages Worker receives them. Verify `GET /api/health` reports both `kvBound.auth` and `kvBound.jobsCache` as `true`, then test login, session lookup, logout, and the authenticated jobs endpoint. Do not add a root `wrangler.toml` to this repository: Cloudflare Dashboard-managed bindings are intentional.

## Authentication controls

- Turnstile server-side verification checks success, case-insensitive hostname match, and the `login` action. Blank email or password inputs are rejected before calling Turnstile or KV.
- Login and email-send requests require same-origin `Origin` and reject cross-site Fetch Metadata.
- Login JSON request bodies are bounded to 4 KiB; notification preview/send bodies are bounded to 64 KiB; malformed UTF-8 and invalid JSON are rejected.
- Login failures are counted against SHA-256 hashes of the IP address and normalized account identifier. Ten failures trigger a 15-minute cooldown.
- Session cookies use the `__Host-` prefix, `Secure`, `HttpOnly`, `SameSite=Strict`, and `Path=/`.
- HMAC-SHA-256 signs random session identifiers; KV stores the session record for an eight-hour TTL.
- `GET /api/auth/session` and successful `POST /api/auth/login` return only non-sensitive profile metadata (`email`, `sessionExpiresAt`) after verifying authentication.
- Logout deletes the server-side session record and clears the cookie.
- Authentication, health, and notification responses use `no-store` (where applicable).
- Pages Functions middleware (`functions/_middleware.ts`) and static asset headers (`public/_headers`) apply matching CSP (including Google Fonts and Turnstile origins), HSTS, frame protection, MIME sniffing protection, referrer policy, and restrictive Permissions Policy.

## Notification & HTML email security controls

- `GET /api/health` returns only non-sensitive boolean flags (`ok`, `remoteOnly`, `sourcesCount`, `authConfigured`, `authReadiness`, `emailConfigured`, `emailReadiness`, `otpConfigured`, `kvBound`, `timestamp`) and never exposes secrets, hostnames, or addresses.
- `POST /api/notifications/preview`, `POST /api/notifications/send`, and `POST /api/notifications/test` require a valid session when authentication is configured, enforce JSON `Content-Type` plus bounded request sizes (64 KiB preview/send, 8 KiB test), and report `emailConfigured` consistently (`SMTP_SERVER`, `SMTP_USERNAME`, `SMTP_PASSWORD`, and valid sender address).
- `functions/_shared/smtp.ts` enforces TLS (implicit TLS on port `465` or required `STARTTLS` before sending credentials on port `587`, failing closed if TLS is unavailable), blocks loopback/private/metadata SMTP targets, strips CR/LF/NUL characters and RFC 2047-encodes non-ASCII headers to prevent header injection, dot-stuffs message bodies, and applies a 15-second per-operation timeout.
- `POST /api/auth/otp/request` and `POST /api/auth/otp/verify` enforce same-origin checks, generate unbiased 6-digit codes via Web Crypto CSPRNG, store only HMAC-SHA256 digests in `AUTH_KV` with a 10-minute TTL, verify codes in constant time, enforce 5 requests per 15 minutes and 5 verification attempts per challenge, delete challenges immediately on use (single-use), and never return raw codes in responses. Unauthenticated `purpose: "login"` requests only deliver to `ADMIN_EMAIL` with generic responses to prevent enumeration and open relaying.
- `POST /api/notifications/send` additionally enforces same-origin requests, validates recipient email format, caps `per_posting` sends at 5 emails per request and `digest` emails at 20 listings, and safely deduplicates sent postings per alert in `JOBS_CACHE_KV` (falling back to `AUTH_KV` if bound) for 7 days unless `force: true`.
- `functions/_shared/emailTemplate.ts` strictly escapes every interpolated job, company, tag, location, description, OTP, and alert field before rendering HTML, and validates every clickable URL to require `https:` plus per-provider hostname allowlists.
- The frontend previews rendered HTML strictly inside a sandboxed `<iframe sandbox="" srcDoc={html} />` so previewed email content cannot run scripts or access the parent page.

## Live job discovery (8 remote-only feeds)

The authenticated same-origin endpoint `GET /api/jobs` fetches and normalizes strictly remote listings from 8 verified public sources:

| Source | Format | Endpoint |
| --- | --- | --- |
| Remote OK | JSON | `https://remoteok.com/api` |
| Jobicy | JSON | `https://jobicy.com/api/jobs?count=100` |
| We Work Remotely | RSS | `https://weworkremotely.com/remote-jobs.rss` |
| Remotive | JSON | `https://remotive.com/api/remote-jobs?limit=100` |
| Arbeitnow | JSON | `https://www.arbeitnow.com/api/job-board-api` (filtered to `remote === true`) |
| Working Nomads | JSON | `https://www.workingnomads.com/api/exposed_jobs/` |
| Himalayas | JSON | `https://himalayas.app/jobs/api?limit=50` |
| NoDesk | RSS | `https://nodesk.co/remote-jobs/index.xml` |

Every listing URL is validated to use `https:` and match the provider's allowlisted hostname before being returned to the client or placed into email templates. Listings are deduplicated and cached in `JOBS_CACHE_KV` (`public-jobs-feed:v2`) for 15 minutes; manual refresh is throttled to 60 seconds.

## External job-board discovery

The dashboard also provides direct search shortcuts to LinkedIn, Indeed Philippines, JobStreet Philippines, Glassdoor, Wellfound, Upwork, OnlineJobs.ph, Kalibrr, Bossjob Philippines, Google Jobs, Remote OK, Jobicy, We Work Remotely, PhilJobNet, WorkAbroad.ph, Jora Philippines, Careerjet Philippines, and Monster. No scraping is performed against these external sites.

## Verification checklist

1. Confirm production secret names and KV bindings exist without exposing values.
2. Confirm preview has no production secrets or KV bindings.
3. Confirm `GET /api/health` returns `ok: true`, `remoteOnly: true`, `sourcesCount: 8`.
4. Confirm login creates `__Host-jobpulse_session`, `/api/auth/session` reports authenticated, and logout revokes the KV session.
5. Confirm `GET /api/jobs` requires auth when configured and returns attributed HTTPS URLs.
6. Confirm `POST /api/notifications/preview` escapes HTML tags in job fields and renders inside `sandbox=""`.
7. Confirm `POST /api/notifications/send`, `POST /api/notifications/test`, and `POST /api/auth/otp/request` reject cross-origin requests and return HTTP `503` if SMTP secrets are unset.
8. Confirm GitHub Actions CI passes on `main`.

Never log passwords, Turnstile tokens, session cookies, SMTP credentials, OTP codes, or secret values.
