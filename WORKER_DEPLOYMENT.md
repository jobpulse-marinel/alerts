# JobPulse deployment architecture

## Single production runtime

JobPulse is deployed as one Cloudflare Worker named `jobpulse-alerts`. That Worker serves the Vite frontend through the Workers Assets binding and dispatches all application API handlers directly in the same Worker. There is no secrets bridge, service binding, second API Worker, or separate Pages Functions runtime.

## Runtime resources (preserved)

- Existing Cloudflare Secrets Store: `default_secrets_store`
- Existing `AUTH_KV` namespace: `21c0d7985cbd4ec08300cd00ff9ba856`
- Existing `JOBS_CACHE_KV` namespace: `4c088514fe4c4c359fd3227ae5509b41`
- Existing secrets are referenced by name from `worker/wrangler.toml`; secret values are never committed.
- SES password binding intentionally references the existing secret name `AWS_SES_SMTP_PASSPWORD` (preserving its current spelling in Secrets Store).

## Deployment

GitHub Actions workflow `.github/workflows/deploy-worker.yml` builds the frontend and deploys `worker/wrangler.toml` on pushes to `main`. It requires the repository Actions secret `CLOUDFLARE_API_TOKEN` with Workers Scripts edit and account read permissions. The account ID is configured in the workflow.

## Verification

After a successful Worker deployment, verify:

- `GET /api/health`: `ok: true`, `authConfigured: true`, `emailConfigured: true`, `kvBound.auth: true`, `kvBound.jobsCache: true`.
- Login page loads from the Worker Assets binding.
- Administrator sign-in uses password verification followed by a rate-limited email OTP; no CAPTCHA or third-party challenge is required.
- Admin login sends the one-time email code through SES.
- OTP verification creates a session in the existing AUTH_KV namespace.
- Jobs API returns the feed and uses the existing JOBS_CACHE_KV namespace.

## Pages project retirement

The old Pages project `alerts` is a legacy deployment surface. It must not be deleted until the unified Worker is deployed and all production hostname traffic is verified on the Worker. Once verified, disable Pages production deployments and remove its obsolete `JOBPULSE_SECRETS` service binding. Do not delete either KV namespace or the Secrets Store.
