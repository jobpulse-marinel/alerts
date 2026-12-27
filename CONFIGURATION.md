# Configuration Reference

Complete reference for all environment variables, Cloudflare bindings, routing/security headers, scripts, and browser storage keys used by **JobPulse**.

> Related guides: [`README.md`](./README.md) · [`DEPLOYMENT.md`](./DEPLOYMENT.md) · [`CLOUDFLARE_DEPLOYMENT.md`](./CLOUDFLARE_DEPLOYMENT.md) · [`CLOUDFLARE_SECURITY.md`](./CLOUDFLARE_SECURITY.md)

---

## 1. Runtime secrets (server-side only)

Set these in **Cloudflare Dashboard → Workers & Pages → alerts → Settings → Variables and Secrets** under **Production** (or via `npx wrangler pages secret put <NAME>`). For local Wrangler testing, copy `.dev.vars.example` to `.dev.vars` (gitignored).

**Never prefix secrets with `VITE_`** and never commit real values to Git or Wrangler config files.

### Required for authentication

| Variable | Required | Format / Constraint | Purpose |
| --- | --- | --- | --- |
| `ADMIN1_EMAIL` … `ADMIN10_EMAIL` | At least one pair | Valid email address | Individual administrator sign-in email (case-insensitive comparison) |
| `ADMIN1_PASSWORD` … `ADMIN10_PASSWORD` | Required for each configured email | Long random string | Independent administrator password (server-side constant-time comparison) |
| `SESSION_SECRET` | Yes | **32+ random characters** | HMAC-SHA-256 signing key for `__Host-jobpulse_session` cookies |
| `TURNSTILE_SECRET_KEY` | Yes | Cloudflare Turnstile secret | Server-side verification key for `/turnstile/v0/siteverify` |

Generate a strong `SESSION_SECRET`:

```bash
openssl rand -base64 32
```

At least one matching administrator email/password pair, plus `SESSION_SECRET`, `TURNSTILE_SECRET_KEY`, and the `AUTH_KV` binding, must be present for `hasAuthConfig()` to enable login enforcement. Configure up to ten independent accounts using matching `ADMIN1_*` through `ADMIN10_*` variables. Optional `ADMIN1_NAME` … `ADMIN10_NAME` values label the accounts. Legacy `ADMIN_EMAIL` / `ADMIN_PASSWORD` remain supported for migration. If any required value is missing or `SESSION_SECRET` is shorter than 32 characters, auth endpoints return HTTP `503`.

### Optional for SMTP email alerts, OTP verification codes, and test emails

| Variable | Required | Example | Purpose |
| --- | --- | --- | --- |
| `SMTP_SERVER` | Optional | `smtp.gmail.com:587` or `smtps://smtp.example.com:465` | SMTP server host (accepts `host`, `host:port`, `smtp://host:port`, or `smtps://host:port`) |
| `SMTP_USERNAME` | Optional | `alerts@yourdomain.com` | SMTP authentication username (also used as default `From` address) |
| `SMTP_PASSWORD` | Optional | App password / SMTP token | SMTP authentication password (never logged or returned) |
| `SMTP_PORT` | Optional | `587` or `465` | Optional port override when not included in `SMTP_SERVER` |
| `ALERT_FROM_EMAIL` | Optional | `JobPulse <alerts@yourdomain.com>` | Optional sender header override (defaults to `SMTP_USERNAME`) |
| `ALERT_TO_EMAIL` | Optional | `you@example.com` | Default recipient when omitted in send/test requests (falls back to the legacy `ADMIN_EMAIL` / sender) |

- Always use encrypted ports: **587** (`STARTTLS`) or **465** (implicit TLS). Cloudflare blocks outbound port `25`.
- On Cloudflare Pages Functions, SMTP uses native `cloudflare:sockets` with zero external packages. On Node.js (`server.ts`), it uses built-in `node:net` and `node:tls`.
- If `SMTP_SERVER`, `SMTP_USERNAME`, or `SMTP_PASSWORD` is unset, `POST /api/notifications/preview` still renders and lets users copy/download HTML and plain-text templates, while `POST /api/notifications/send`, `POST /api/notifications/test`, and `POST /api/auth/otp/request` return HTTP `503`.

---

## 2. Build-time variables (`VITE_*`, public)

Only non-sensitive public configuration belongs in `VITE_*` variables. Set these under **Build environment variables** in Cloudflare Pages or in local `.env` (see `.env.example`).

| Variable | Required | Default | Purpose |
| --- | --- | --- | --- |
| `VITE_TURNSTILE_SITE_KEY` | Optional | Project default site key | Overrides the public Cloudflare Turnstile site key rendered on the login page |
| `VITE_API_BASE_URL` | Optional | Unset (local-only storage) | Base URL/origin of an optional compatible external records API (`POST <url>/actions`); omit `/actions` |

> Remember: every `VITE_*` value is embedded into the public client bundle at build time. Rebuild after changing them.

---

## 3. Cloudflare KV namespace bindings

Configure under **Cloudflare Dashboard → Workers & Pages → alerts → Settings → Functions → KV namespace bindings** (**Production** only):

| Binding name | Recommended namespace | Required | Purpose |
| --- | --- | --- | --- |
| `AUTH_KV` | `JobPulse Auth Security` | Yes (for auth) | Stores revocable session records (`session:<sid>`, 8h TTL) and SHA-256-hashed login failure counters (15m window) |
| `JOBS_CACHE_KV` | `JobPulse Public Jobs Cache` | Recommended | Caches normalized remote job feed (`public-jobs-feed:v2`, 15m TTL) and email deduplication keys (`email-sent:<hash>`, 7d TTL) |

Keep production KV bindings out of **Preview** so untrusted pull-request previews cannot read or mutate production auth or cache state.

---

## 4. Configuration files overview

| File | Purpose |
| --- | --- |
| `wrangler.toml.example` | Optional Wrangler template (intentionally not named `wrangler.toml` so Cloudflare Pages keeps Dashboard-managed KV bindings and secrets instead of overriding them) |
| `public/_routes.json` | Limits Pages Functions invocation to `["/api/*"]` so static files serve straight from the edge CDN |
| `public/_headers` | Security headers (CSP, HSTS, X-Frame-Options, COOP/CORP, Permissions-Policy) and cache policies for static assets |
| `functions/_middleware.ts` | Applies the exact same security headers to all `/api/*` Function responses |
| `.github/workflows/ci.yml` | Lockfile-aware GitHub Actions CI (`typecheck`, `build`, and `dist/` artifact checks) |
| `.env.example` | Uncommented placeholder template for local/build variables |
| `.dev.vars.example` | Template for local Wrangler Pages Functions secrets (`.dev.vars` is gitignored) |
| `tsconfig.json` | Strict TypeScript config covering `src/`, `functions/`, and `App.tsx` |
| `vite.config.ts` | Vite React plugin and dev server config (port `3000`, `host: "0.0.0.0"`) |
| `tailwind.config.js` | Tailwind CSS content globs and `Plus Jakarta Sans` / `IBM Plex Mono` font families |
| `postcss.config.js` | Tailwind + Autoprefixer pipeline |

---

## 5. Content Security Policy (CSP) & cache headers

Both `public/_headers` (static assets) and `functions/_middleware.ts` (`/api/*` responses) enforce the same policy:

- `default-src 'self'`
- `script-src 'self' https://challenges.cloudflare.com`
- `style-src 'self' 'unsafe-inline' https://fonts.googleapis.com`
- `font-src 'self' data: https://fonts.gstatic.com`
- `img-src 'self' data: https:`
- `connect-src 'self' https://challenges.cloudflare.com`
- `frame-src https://challenges.cloudflare.com`
- `frame-ancestors 'none'`, `object-src 'none'`, `base-uri 'self'`, `form-action 'self'`, `upgrade-insecure-requests`

Static cache lifetimes (`public/_headers`):
- `/` and `/index.html`: `no-cache`
- `/assets/*`: `public, max-age=31536000, immutable`
- `/brand/*`, `/logos/*`, `/icons/*`: `public, max-age=604800`

---

## 6. NPM scripts (`package.json`)

| Script | Command | Purpose |
| --- | --- | --- |
| `npm run dev` | `tsx server.ts` | Starts local Express + Vite dev server on port `3000` |
| `npm run typecheck` | `tsc -b` | Full project TypeScript check (including `functions/`) |
| `npm run lint` | `tsc --noEmit` | Zero-emit TypeScript validation |
| `npm run build` | `tsc -b && vite build` | Typechecks and builds production bundle into `dist/` |
| `npm start` | `NODE_ENV=production tsx server.ts` | Runs production Express server serving `dist/` + API handlers |
| `npm run preview` | `vite preview` | Previews static `dist/` build locally |
| `npm run cf:dev` | `npm run build && npx wrangler pages dev dist` | Builds and runs Cloudflare Pages Functions locally with Wrangler |
| `npm run cf:deploy` | `npm run build && npx wrangler pages deploy dist --project-name alerts --branch main` | Builds and deploys `dist/` directly to Cloudflare Pages |

---

## 7. API endpoints summary

| Endpoint | Method | Auth required | Key response fields |
| --- | --- | --- | --- |
| `/api/health` | `GET` | No | `ok`, `remoteOnly`, `sourcesCount`, `authConfigured`, `authReadiness`, `emailConfigured`, `emailReadiness`, `otpConfigured`, `kvBound`, `timestamp` |
| `/api/auth/session` | `GET` | No | `authenticated`, `authConfigured`, plus `email` & `sessionExpiresAt` only when signed in |
| `/api/auth/login` | `POST` | No (Turnstile + same-origin) | `authenticated`, `email`, `sessionExpiresAt` + `__Host-jobpulse_session` cookie |
| `/api/auth/logout` | `POST` | Same-origin | `authenticated: false` (revokes KV record & clears cookie) |
| `/api/auth/otp/request` | `POST` | Same-origin (session for `verify`) | Sends 6-digit OTP via SMTP (`ok`, `sent`, `expiresInSeconds`; never returns code) |
| `/api/auth/otp/verify` | `POST` | Same-origin (session for `verify`) | Constant-time HMAC OTP check (creates session for `login` or marks email verified for `verify`) |
| `/api/jobs` | `GET` | Yes (when auth configured) | `jobs`, `sources`, `updatedAt` (supports `?refresh=1`, throttled to 60s) |
| `/api/notifications/preview` | `POST` | Yes (when auth configured) | `subject`, `html`, `text`, `emailConfigured`, `defaultRecipientConfigured` |
| `/api/notifications/send` | `POST` | Yes + same-origin | `sent`, `jobsIncluded`, `skipped`, `failed`, `deliveryMode` (SMTP) |
| `/api/notifications/test` | `POST` | Yes + same-origin | Sends a styled test email over SMTP (`ok`, `sent`, `to`) |

---

## 8. Browser storage (`localStorage`)

JobPulse never stores passwords, session tokens, or API secrets in browser storage. Only user workspace preferences are stored locally:

| Key | Contents |
| --- | --- |
| `jobpulse:saved:v1` | Bookmarked jobs snapshot & timestamps |
| `jobpulse:alerts:v1` | Alert rules (keywords, categories, platforms, job type, min salary, channels, mode) |
| `jobpulse:prefs:v1` | Preferences (hidden platforms, read/dismissed/applied IDs, sound settings, sort order, profile display fields) |
| `jobpulse:seen-jobs:v1` | Capped list of previously seen job IDs for new-listing detection |

Users can export saved jobs (CSV) or full workspace backup (JSON), or reset all browser-local data, from **Settings**.

---

## 9. Static assets inventory (`public/`)

- `public/brand/` (4 files): `jobpulse-mark.svg`, `jobpulse-logo.svg`, `icon-192.png`, `icon-512.png`
- `public/logos/` (23 SVG files): 8 live source logos + 15 external job-board logos
- `public/icons/` (33 SVG files): uniform 1.6px stroke UI icons
- Root favicons: `favicon.svg`, `favicon-32.png`, `apple-touch-icon.png`
