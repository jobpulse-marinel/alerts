# Deploy JobPulse to Cloudflare Pages

This guide deploys the JobPulse dashboard and its Cloudflare Pages Functions to Cloudflare Pages using GitHub integration.

> Related guides: [`DEPLOYMENT.md`](./DEPLOYMENT.md) · [`CONFIGURATION.md`](./CONFIGURATION.md) · [`CLOUDFLARE_SECURITY.md`](./CLOUDFLARE_SECURITY.md)

## What this deployment includes

- The React/Vite dashboard built into `dist/`
- Same-origin authentication endpoints in `functions/api/auth/` (`login`, `logout`, `session`)
- Live remote-only job feed endpoint (`GET /api/jobs`) aggregating 8 public job APIs and RSS feeds with 15-minute KV caching
- Health endpoint (`GET /api/health`) reporting non-sensitive readiness flags (source count, auth/email/KV status)
- HTML + plain-text alert email preview endpoint (`POST /api/notifications/preview`) aligned with the dashboard design
- Alert email, OTP verification, and test email delivery endpoints powered by encrypted SMTP (`SMTP_SERVER`, `SMTP_USERNAME`, `SMTP_PASSWORD`) with per-posting and digest modes and 7-day KV deduplication
- `public/_routes.json` routing only `/api/*` through Functions so static assets serve directly from the edge with `public/_headers`
- `wrangler.toml.example` (optional template; no root `wrangler.toml` so Cloudflare Pages preserves Dashboard-managed KV bindings) and `.github/workflows/ci.yml` for GitHub Actions CI checks

Saved jobs, alerts, and preferences persist locally in browser storage (`localStorage`) by default, and optionally sync to a separately deployed compatible records API via `VITE_API_BASE_URL`.

## Prerequisites

- A GitHub account with this repository pushed to GitHub
- A Cloudflare account
- Permission to authorize Cloudflare Pages to access the GitHub repository
- Node.js 22 (or 20+) for local build checks
- Optional: An SMTP mailbox/relay account supporting port **587 (STARTTLS)** or **465 (implicit TLS)** for live alert emails, OTP verification codes, and test emails

## 1. Check the project locally

From the repository root, run:

```bash
bun install --frozen-lockfile   # or: npm ci (if package-lock.json is present)
npm run typecheck
npm run build
```

Confirm that the typecheck and build complete cleanly and create the `dist/` directory (including `dist/_headers` and `dist/_routes.json`). GitHub Actions (`.github/workflows/ci.yml`) automatically detects `package-lock.json` or `bun.lock`, runs typecheck and build checks, and verifies required Cloudflare Pages artifacts on every push and pull request to `main`. Do not commit `node_modules/`, `dist/`, `.env`, `.dev.vars`, or API credentials.

## 2. Create the Pages project

1. Sign in to the [Cloudflare dashboard](https://dash.cloudflare.com/).
2. Select **Workers & Pages** → **Create** → **Pages** → **Connect to Git**.
3. Authorize GitHub and select the `jobpulse-marinel/alerts` repository.
4. Enter these build settings:

   | Setting | Value |
   | --- | --- |
   | Project name | `alerts` |
   | Production branch | `main` |
   | Framework preset | `Vite` |
   | Build command | `npm run build` |
   | Build output directory | `dist` |
   | Root directory | `/` (repository root) |

5. Select **Save and Deploy**. Cloudflare deploys to `https://alerts-dzx.pages.dev` (or your assigned `*.pages.dev` hostname).

## 3. Configure runtime secrets

Add runtime secrets in **Workers & Pages** → **alerts** → **Settings** → **Variables and Secrets** under **Production**. Never put secrets in `VITE_*` variables, GitHub files, or committed `.env` files.

> **Important (Production vs Preview):** Cloudflare Pages keeps **Production** and **Preview** secrets and KV bindings separate. If you open a `*.pages.dev` preview URL without configuring secrets and `AUTH_KV` under **Preview**, sign-in will show **"Sign-in isn't ready yet"**. After saving or editing any secret or KV binding, **trigger a new deployment** — changes do not apply to already-built deployments.

### Required for login authentication

| Name | Value |
| --- | --- |
| `ADMIN_EMAIL` | The admin email address |
| `ADMIN_PASSWORD` | The admin password |
| `SESSION_SECRET` | A unique random signing secret (at least 32 characters) |
| `TURNSTILE_SECRET_KEY` | The secret for the JobPulse Turnstile widget |

### Optional for SMTP email alerts, OTP verification codes, and test emails

| Name | Value |
| --- | --- |
| `SMTP_SERVER` | SMTP host/port, e.g. `smtp.gmail.com:587` or `smtps://smtp.example.com:465` |
| `SMTP_USERNAME` | SMTP username (also used as default sender address when `ALERT_FROM_EMAIL` is unset) |
| `SMTP_PASSWORD` | SMTP password or app password (stored strictly as a Secret) |
| `SMTP_PORT` | Optional port override if omitted from `SMTP_SERVER` |
| `ALERT_FROM_EMAIL` | Optional sender override, e.g. `JobPulse Alerts <alerts@yourdomain.com>` |
| `ALERT_TO_EMAIL` | Optional default recipient email when none is specified in send/test requests |

Cloudflare blocks outbound port `25`; always use port `587` (STARTTLS) or `465` (implicit TLS). If `SMTP_SERVER`, `SMTP_USERNAME`, or `SMTP_PASSWORD` is unset, `POST /api/notifications/preview` still renders and exports the HTML and plain-text email templates, while `POST /api/notifications/send`, `POST /api/notifications/test`, and `POST /api/auth/otp/request` cleanly return HTTP `503`.

### Optional build-time variables

| Name | Value |
| --- | --- |
| `VITE_TURNSTILE_SITE_KEY` | Public Cloudflare Turnstile site key override (defaults to the project's configured site key) |
| `VITE_API_BASE_URL` | Optional compatible external records API origin (leave unset for browser-local storage) |

## 4. Configure KV bindings

Under **Production** → **Functions** → **KV namespace bindings**, confirm both bindings are present:

| Variable name | KV namespace | Purpose |
| --- | --- | --- |
| `AUTH_KV` | `JobPulse Auth Security` | Revocable sessions and hashed login-failure throttling |
| `JOBS_CACHE_KV` | `JobPulse Public Jobs Cache` | 15-minute feed cache and 7-day alert email deduplication keys |

Keep both bindings out of **Preview** so untrusted pull-request builds cannot access production auth or cache state.

## 5. Live API endpoints

| Endpoint | Method | Purpose |
| --- | --- | --- |
| `/api/health` | `GET` | Non-sensitive health and configuration flags (`remoteOnly`, `sourcesCount`, `authConfigured`, `authReadiness`, `emailConfigured`, `emailReadiness`, `otpConfigured`, `kvBound`) |
| `/api/auth/session` | `GET` | Checks current session status and returns verified account email + session expiry when signed in |
| `/api/auth/login` | `POST` | Same-origin Turnstile-verified sign-in returning verified account email + session expiry |
| `/api/auth/logout` | `POST` | Clears session cookie and revokes KV session record |
| `/api/auth/otp/request` | `POST` | Sends a single-use 6-digit OTP code via SMTP (hashed in `AUTH_KV`, 10-minute TTL, rate-limited) |
| `/api/auth/otp/verify` | `POST` | Verifies 6-digit OTP code in constant time (single-use, max 5 attempts) |
| `/api/jobs` | `GET` | Aggregates 8 remote-only feeds: Remote OK, Jobicy, We Work Remotely, Remotive, Arbeitnow, Working Nomads, Himalayas, NoDesk |
| `/api/notifications/preview` | `POST` | Renders escaped HTML and plain-text alert email for `per_posting` or `digest` delivery |
| `/api/notifications/send` | `POST` | Sends per-posting (up to 5 per request) or digest (up to 20 postings) email via SMTP with KV deduplication |
| `/api/notifications/test` | `POST` | Sends a styled test email over SMTP to verify delivery |

### Local Pages Functions testing

To test the Cloudflare Pages Functions locally with Wrangler:

```bash
cp .dev.vars.example .dev.vars
# Edit .dev.vars with local-only values
bun install --frozen-lockfile   # or: npm ci (if package-lock.json is present)
npm run build
npx wrangler pages dev dist
```

## 6. Optional records API (`VITE_API_BASE_URL`)

If you deploy a separate compatible records API, set `VITE_API_BASE_URL` under **Environment variables** (origin/base URL only, without `/actions`). The frontend sends `records.list`, `records.create`, `records.replace`, and `records.delete` requests to `POST <VITE_API_BASE_URL>/actions`. Leave it unset to use browser-local persistence only.

## 7. Verify deployment

1. Confirm `.github/workflows/ci.yml` passes on `main`.
2. Confirm the Cloudflare Pages deployment reports **Success**.
3. Request `GET /api/health` and confirm `ok: true`, `remoteOnly: true`, `sourcesCount: 8`.
4. Sign in via Turnstile, load `/api/jobs`, and preview an alert email from **Alerts** → mail icon.
5. If SMTP secrets are set, send a test email (`POST /api/notifications/test` or from the preview modal) and confirm receipt.

## Wrangler CLI alternative

```bash
npx wrangler login
npm run cf:deploy
```
