# Deploy JobPulse to Cloudflare Pages

This guide deploys the dashboard and its Cloudflare Pages Functions to Cloudflare Pages using GitHub integration.

## What this deployment includes

- The React/Vite dashboard, built into `dist/`
- Same-origin login, session-check, and logout endpoints in `functions/api/auth/`
- Automatic production deployments from the `main` branch
- Preview deployments for pull requests
- An optional connection to a separately deployed API

The Pages Functions include an authenticated live-jobs endpoint that reads public feeds from Remote OK, Jobicy, and We Work Remotely, normalizes listings, validates original source links, and caches results in KV for 15 minutes. The dashboard also links to external job-search destinations. Saved jobs, alerts, and preferences still require a separate compatible records API for durable persistence.

## Prerequisites

- A GitHub account with this repository pushed to GitHub
- A Cloudflare account
- Permission to authorize Cloudflare Pages to access the GitHub repository
- Node.js 20 or later for local build checks

## 1. Check the project locally

From the repository root, run:

```bash
npm ci
npm run build
```

Confirm that the build completes and creates the `dist/` directory. Do not commit `node_modules/`, `dist/`, `.env`, or API credentials.

## 2. Create the Pages project

1. Sign in to the [Cloudflare dashboard](https://dash.cloudflare.com/).
2. Select **Workers & Pages**.
3. Select **Create application** (or **Create**) and choose **Pages**.
4. Choose **Connect to Git**.
5. Connect or authorize the GitHub account that owns the repository.
6. Select the `jobpulse-marinel/alerts` repository and choose **Begin setup**.
7. Enter the following build settings:

   | Setting | Value |
   | --- | --- |
   | Project name | `alerts` |
   | Production branch | `main` |
   | Framework preset | `Vite` |
   | Build command | `npm run build` |
   | Build output directory | `dist` |
   | Root directory | `/` (repository root; leave the field blank if the dashboard treats blank as root) |

8. Leave the build watch paths at their defaults.
9. Select **Save and Deploy**.
10. Wait for the first deployment to finish. Cloudflare shows a `https://alerts-dzx.pages.dev` address (the exact hostname can differ if that project name is unavailable).
11. Open the deployment URL. The login form will appear after you configure the runtime secrets in the next section.

Cloudflare builds the project when commits reach `main`. Pull requests receive preview deployments when enabled for the Pages project.

## 3. Configure the login secrets

The login is implemented by same-origin Cloudflare Pages Functions. `ADMIN_EMAIL` and `ADMIN_PASSWORD` stored in GitHub Actions are **not** automatically available to a deployed Pages Function. Add them as runtime secrets in Cloudflare:

1. In Cloudflare, open **Workers & Pages** → **alerts** → **Settings** → **Variables and Secrets**.
2. Under **Production**, confirm these four entries exist as **Secret** values. The existing production values are already configured; do not replace them unless rotating credentials.

   | Name | Value |
   | --- | --- |
   | `ADMIN_EMAIL` | The admin email address |
   | `ADMIN_PASSWORD` | The admin password |
   | `SESSION_SECRET` | A unique random signing secret (at least 32 characters) |
   | `TURNSTILE_SECRET_KEY` | The secret for the JobPulse Turnstile widget |

3. Do not paste these values into `VITE_*` variables, source files, or committed `.env` files. Use strong, unique values; `SESSION_SECRET` must be a separate random secret and must not be the admin password.
4. Save the settings and trigger a new production deployment so the Pages Functions receive the secrets.
5. Visit the Pages URL, sign in with the configured admin email and password, and confirm the dashboard opens. Use **Settings** → **Sign out** to verify logout.

The app uses an `HttpOnly`, `Secure`, `SameSite=Strict` `__Host-` session cookie signed by `SESSION_SECRET`; the cookie expires after eight hours and its server-side session record is stored in the `AUTH_KV` binding so logout can revoke it. Login attempts are throttled per hashed IP and admin identifier for 15 minutes after ten failures. Turnstile is verified server-side, including hostname and action. Passwords and secrets are never embedded in the client bundle.

### Configure the production KV bindings

Under **Production** → **Functions** → **KV namespace bindings**, confirm both bindings are present:

| Variable name | KV namespace |
| --- | --- |
| `AUTH_KV` | `JobPulse Auth Security` |
| `JOBS_CACHE_KV` | `JobPulse Public Jobs Cache` |

These are already configured on the production Pages project. Keep both bindings out of Preview; do not attach the production authentication or cache namespaces to untrusted preview builds.

The authenticated `GET /api/jobs` Pages Function fetches Remote OK, Jobicy, and We Work Remotely public feeds. It validates source hostnames, deduplicates and normalizes listings, and caches the response in `JOBS_CACHE_KV` for 15 minutes. Manual refresh is rate-limited to avoid re-fetching within 60 seconds. Each listing's Apply now action opens its original provider listing; JobPulse does not submit applications. See [CLOUDFLARE_SECURITY.md](CLOUDFLARE_SECURITY.md) for provider attribution and data handling details.

For pull-request previews, either leave authentication secrets unset (the preview login remains unavailable) or create a separate set of non-production credentials and a separate `SESSION_SECRET` under **Preview**. Do not reuse the production password in preview environments.

**Brute-force protection:** JobPulse uses the `AUTH_KV` Pages Functions binding for application-level login throttling. The current `pages.dev` hostname is not attached to a customer-managed DNS zone, so zone-level WAF rate-limiting rules are not available for this hostname. If a custom domain is added later, add a WAF rate-limit rule for `POST /api/auth/login` as an additional edge layer.

**Access limitation:** This login gates the dashboard UI. Pages still serves its static HTML, JavaScript, and CSS publicly, and a separate records API is not protected by this login. Do not embed private data in frontend code. If all site assets must be private, put the site behind Cloudflare Access; independently require authentication on any API that stores or returns private data.

### Local Pages Functions development

Cloudflare Pages Functions are not run by `npm run dev`. To test the actual login functions locally:

```bash
cp .dev.vars.example .dev.vars
# Edit .dev.vars and replace all three example values with local-only secrets.
npm ci
npm run build
npx wrangler pages dev dist
```

Open the local URL printed by Wrangler and use the local email/password from `.dev.vars`. `.dev.vars` is gitignored; do not commit it. The Vite dev server alone does not provide the authentication endpoints.

## 4. Configure the optional API URL

The frontend sends persistence requests to `POST <API base URL>/actions`. The value must be the API origin/base URL only; do not add `/actions` to the value.

If you have deployed a compatible API:

1. Open **Workers & Pages** → **alerts** → **Settings** → **Environment variables**.
2. Under **Production**, add:

   | Variable name | Value |
   | --- | --- |
   | `VITE_API_BASE_URL` | `https://api.example.com` |

3. If you also want the API connected in pull-request previews, add the same variable under **Preview**. Use a staging API URL there if available.
4. Save the changes.
5. Open **Deployments**, then retry the latest production deployment so Vite rebuilds the frontend with the new variable.
6. Test the API independently: it must accept `POST https://api.example.com/actions`, support the actions used by the app (`records.list`, `records.create`, `records.replace`, and `records.delete`), and allow browser requests from the Pages domain via CORS.

`VITE_` variables are included in the public frontend bundle at build time. Never put API keys, passwords, admin secrets, or other private credentials in this variable or in any `VITE_*` variable.

The live job feed is provided by the same-origin `/api/jobs` Pages Function and does not use `VITE_API_BASE_URL`. The optional records API URL is only for persistence of saved jobs, alerts, and preferences. Leave it unset until a real, authenticated records API is deployed; the live listings continue to work without it.

## 5. Add a custom domain (optional)

For a domain already active in the same Cloudflare account:

1. Open **Workers & Pages** → **alerts** → **Custom domains**.
2. Select **Set up a custom domain**.
3. Enter the hostname you want, for example `jobs.example.com`, and select **Continue**.
4. Follow the dashboard prompts to add/confirm the DNS record.
5. Wait until Cloudflare marks the domain active and the TLS certificate is ready.
6. Open `https://jobs.example.com` and confirm the dashboard loads over HTTPS.

If the domain is not managed by this Cloudflare account, first add the domain to Cloudflare and complete its nameserver/DNS setup, or follow the dashboard's instructions for the domain's current DNS provider.

## 6. Confirm deployment and subsequent updates

1. In the Pages project, open **Deployments** and confirm the latest production deployment is marked **Success**.
2. Visit the `pages.dev` address or custom domain and check that the dashboard renders.
3. In **Deployments**, use the deployment's **Visit** action to check a preview build when testing a pull request.
4. After merging a change into `main`, confirm Cloudflare creates a new production deployment and verify the site again.

To roll back, open **Deployments**, find a previously successful production deployment, open its actions menu, and choose **Rollback to this deployment**.

## Troubleshooting

- **Build fails:** Open the failed deployment's build log. Confirm the repository root contains `package.json` and `package-lock.json`; set the build command to `npm run build` and output directory to `dist`.
- **Blank page or missing assets:** Confirm the output directory is exactly `dist` and the deploy used the repository root.
- **Login says it is not configured:** Confirm `ADMIN_EMAIL`, `ADMIN_PASSWORD`, and `SESSION_SECRET` are set as **Production secrets** in Pages, then trigger a new deployment.
- **Login form cannot reach the service:** Confirm the deployment includes the `functions/api/auth/` files and is running on Cloudflare Pages (not a static-only host or Vite dev server).
- **Data changes do not persist:** Check that `VITE_API_BASE_URL` is set to the API base URL, that the API implements `POST /actions`, and that its CORS policy allows the exact Pages/custom domain origin. Redeploy after changing the variable because it is read at build time.
- **Custom domain is pending:** Confirm the domain is active in Cloudflare, the DNS record is correct, and the certificate has finished provisioning.
- **Need to undo a deployment:** Roll back to a prior successful deployment from the Pages **Deployments** screen.

## Wrangler CLI alternative

Use this only after creating the Pages project in Cloudflare. From the repository root, authenticate Wrangler, build, and deploy:

```bash
npx wrangler login
npm ci
npm run build
npx wrangler pages deploy dist --project-name alerts --branch main
```

The deploy command prints the deployed URL. For Git-connected Pages projects, prefer pushing to GitHub so Cloudflare retains automatic production and pull-request deployments.
