# Deployment Guide

Complete deployment instructions for **JobPulse** covering **GitHub Actions CI**, **Cloudflare Pages** (recommended), **Wrangler CLI**, and **Node.js / Express** hosting.

> For Cloudflare-specific secrets, KV bindings, and dashboard steps, see [`CLOUDFLARE_DEPLOYMENT.md`](./CLOUDFLARE_DEPLOYMENT.md).  
> For every environment variable, config file, and header rule, see [`CONFIGURATION.md`](./CONFIGURATION.md).  
> For security controls and verification checks, see [`CLOUDFLARE_SECURITY.md`](./CLOUDFLARE_SECURITY.md).

---

## Architecture overview

| Layer | Technology | Output / Location |
| --- | --- | --- |
| Frontend | React 18, TypeScript, Vite 6, Tailwind CSS | Built into `dist/` |
| Static assets | Brand marks, 23 platform SVG logos, 33 UI SVG icons | `public/` → `dist/` |
| Edge routing & headers | `_headers` + `_routes.json` | `public/` → `dist/` |
| Serverless API | Cloudflare Pages Functions (Web Standards) | `functions/` |
| Local / Node server | Express 5 + Vite middleware running the same handlers | `server.ts` |
| CI pipeline | GitHub Actions | `.github/workflows/ci.yml` |

`public/_routes.json` sends only `/api/*` requests through Pages Functions, so all static files (`index.html`, `/assets/*`, `/brand/*`, `/logos/*`, `/icons/*`, `/favicon.svg`) are served directly from Cloudflare's edge CDN with `public/_headers`.

---

## 1. Pre-deployment checks (local)

Requirements: **Node.js 20+** (CI uses Node.js 22) and either **Bun** or **npm**.

```bash
# Install dependencies (matches your lockfile)
bun install --frozen-lockfile   # when bun.lock is present
# or: npm ci                    # when package-lock.json is present

# Static checks and production build
npm run typecheck
npm run lint
npm run build
```

Verify that `dist/` contains:
- `dist/index.html`
- `dist/_headers`
- `dist/_routes.json`
- `dist/favicon.svg`
- `dist/brand/jobpulse-mark.svg`
- `dist/logos/` (23 SVG platform logos)
- `dist/icons/` (33 SVG UI icons)

---

## 2. GitHub Actions CI

Every push and pull request targeting `main` runs `.github/workflows/ci.yml`:

1. Checks out the repository (`permissions: contents: read`).
2. Cancels superseded runs on the same branch (`concurrency`).
3. Sets up **Node.js 22**.
4. Automatically detects the lockfile:
   - `package-lock.json` → `npm ci`
   - `bun.lock` / `bun.lockb` → installs Bun + `bun install --frozen-lockfile`
   - neither present → `npm install --no-audit --no-fund`
5. Runs `npx tsc -b` (typecheck).
6. Runs `npm run build` (Vite production bundle).
7. Verifies required Cloudflare Pages artifacts inside `dist/`.

> Do **not** commit `.env`, `.dev.vars`, `node_modules/`, `dist/`, API keys, or session secrets. All runtime secrets live in Cloudflare Pages settings (never in GitHub files or `VITE_*` variables).

---

## 3. Deploy to Cloudflare Pages (GitHub integration)

1. Push your changes to `main` on GitHub (`jobpulse-marinel/alerts`).
2. In **Cloudflare Dashboard → Workers & Pages → Create → Pages → Connect to Git**, select the repository.
3. Confirm the build settings:

   | Setting | Value |
   | --- | --- |
   | Project name | `alerts` |
   | Production branch | `main` |
   | Framework preset | `Vite` |
   | Build command | `npm run build` |
   | Build output directory | `dist` |
   | Root directory | `/` |

4. Configure **Production** runtime secrets and KV bindings as detailed in [`CONFIGURATION.md`](./CONFIGURATION.md) and [`CLOUDFLARE_DEPLOYMENT.md`](./CLOUDFLARE_DEPLOYMENT.md).
5. Trigger or wait for deployment to `https://alerts-dzx.pages.dev` (or your custom domain).

---

## 4. Deploy via Wrangler CLI (manual / alternative)

```bash
npx wrangler login
npm run cf:deploy
```

This runs `npm run build` and deploys `dist/` to the `alerts` project on branch `main`.

To test Cloudflare Pages Functions locally with Wrangler before deploying:

```bash
cp .dev.vars.example .dev.vars
# Fill in local-only test values inside .dev.vars
npm run cf:dev
```

---

## 5. Node.js / Express hosting (alternative)

If you run JobPulse on a standard Node.js host instead of Cloudflare Pages:

```bash
npm run build
npm start
```

`server.ts` serves the built `dist/` bundle on `PORT` (default `3000`, host `0.0.0.0`) and runs the exact same Web-Standard handlers from `functions/api/`. Note that in-memory caches and sessions reset on server restart; use Cloudflare Pages + KV for durable multi-region production deployments.

---

## 6. Post-deployment verification checklist

1. **CI green**: `.github/workflows/ci.yml` passes on `main`.
2. **Health check**: `GET /api/health` returns `ok: true`, `remoteOnly: true`, `sourcesCount: 8`, plus accurate `authConfigured`, `emailConfigured`, and `kvBound` booleans.
3. **Typography & headers**: Verify `Plus Jakarta Sans` and `IBM Plex Mono` load cleanly with no CSP errors in browser DevTools.
4. **Authentication & profile**:
   - Sign-in screen renders with the light responsive Turnstile widget.
   - Sign in creates the `__Host-jobpulse_session` cookie and loads the dashboard.
   - **Settings** shows your account email, session expiry, editable profile fields, and **Sign out**.
   - **Sign out** revokes the session in `AUTH_KV` and returns cleanly to the sign-in screen.
5. **Feed & alerts**: Confirm live remote listings load from `/api/jobs` and external links open the original platform over HTTPS.
6. **Email & OTP (optional)**: Open **Alerts → mail icon** to verify the sandboxed HTML + plain-text preview renders. If `SMTP_SERVER`, `SMTP_USERNAME`, and `SMTP_PASSWORD` are configured, send a test email (`POST /api/notifications/test` or from the preview modal) to verify delivery.

---

## 7. Rollback & troubleshooting

### Roll back a Cloudflare Pages deployment
In **Cloudflare Dashboard → Workers & Pages → alerts → Deployments**, open the previous known-good production deployment and select **Rollback to this deployment**.

### Common issues

| Symptom | Cause | Fix |
| --- | --- | --- |
| Login shows "Sign-in isn't ready yet" | Missing or invalid auth secret (`ADMIN_EMAIL`, `ADMIN_PASSWORD`, 32+ char `SESSION_SECRET`, `TURNSTILE_SECRET_KEY`), missing `AUTH_KV` binding in that environment (**Production** and **Preview** are separate), or a conflicting root `wrangler.toml` overriding dashboard bindings | Open `<your-url>/api/health` to check `authConfigured` and `kvBound.auth`. Confirm no root `wrangler.toml` overrides dashboard bindings (use `wrangler.toml.example` for reference), add all 4 secrets and `AUTH_KV` under that environment, then trigger a **new deployment**. |
| Login shows "Sign-in is temporarily unavailable" | Transient KV or backend error on `/api/auth/session` | Wait a moment and click **Try again**. Check Cloudflare Pages **Functions** logs if it persists. |
| Login shows "Couldn't open JobPulse" | Network blocked, timeout, or Pages Functions not mounted on `/api/*` | Open `<your-url>/api/health` and verify it returns JSON (`ok: true`) rather than HTML or `404`. Confirm `dist/_routes.json` is deployed with `include: ["/api/*"]`. |
| Turnstile widget fails to load | Domain not allowed on Turnstile widget, wrong `VITE_TURNSTILE_SITE_KEY`, or browser content blocker | Confirm your hostname (`alerts-dzx.pages.dev`, preview domain, or custom domain) is allowlisted on the Turnstile widget and matches `TURNSTILE_SECRET_KEY`. |
| Fonts look like default system fonts | Stale CSP header missing Google Fonts origins | Confirm `dist/_headers` and `functions/_middleware.ts` allow `https://fonts.googleapis.com` (`style-src`) and `https://fonts.gstatic.com` (`font-src`). |
| Email preview works but Send is disabled | `SMTP_SERVER`, `SMTP_USERNAME`, or `SMTP_PASSWORD` unset | Set all three secrets in **Production** (use port `587` STARTTLS or `465` implicit TLS; Cloudflare blocks port `25`) and trigger a new deployment. |
| GitHub Actions fails on `npm ci` | Repo uses `bun.lock` instead of `package-lock.json` | Ensure the updated `.github/workflows/ci.yml` is pushed so CI auto-detects the lockfile. |
