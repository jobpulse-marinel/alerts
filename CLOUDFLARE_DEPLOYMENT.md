# Deploy JobPulse to Cloudflare Pages

This guide deploys the current repository as a static frontend to Cloudflare Pages using GitHub integration. It does not deploy a backend.

## What this deployment includes

- The React/Vite dashboard, built into `dist/`
- Automatic production deployments from the `main` branch
- Preview deployments for pull requests
- An optional connection to a separately deployed API

This repository does not currently contain a Cloudflare Worker, D1 schema, authentication service, or real job-source integrations. Without an API, the dashboard displays sample jobs, and save/alert/preferences changes are only available in the current browser session. The “Simulate Live API Fetch” control adds sample data; it does not fetch jobs from job boards.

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
   | Project name | `jobpulse-alerts` |
   | Production branch | `main` |
   | Framework preset | `Vite` |
   | Build command | `npm run build` |
   | Build output directory | `dist` |
   | Root directory | `/` (repository root; leave the field blank if the dashboard treats blank as root) |

8. Leave the build watch paths at their defaults.
9. Select **Save and Deploy**.
10. Wait for the first deployment to finish. Cloudflare shows a `https://jobpulse-alerts.pages.dev` address (the exact hostname can differ if that project name is unavailable).
11. Open the deployment URL and confirm that the JobPulse dashboard loads.

Cloudflare builds the project when commits reach `main`. Pull requests receive preview deployments when enabled for the Pages project.

## 3. Configure the optional API URL

The frontend sends persistence requests to `POST <API base URL>/actions`. The value must be the API origin/base URL only; do not add `/actions` to the value.

If you have deployed a compatible API:

1. Open **Workers & Pages** → **jobpulse-alerts** → **Settings** → **Environment variables**.
2. Under **Production**, add:

   | Variable name | Value |
   | --- | --- |
   | `VITE_API_BASE_URL` | `https://api.example.com` |

3. If you also want the API connected in pull-request previews, add the same variable under **Preview**. Use a staging API URL there if available.
4. Save the changes.
5. Open **Deployments**, then retry the latest production deployment so Vite rebuilds the frontend with the new variable.
6. Test the API independently: it must accept `POST https://api.example.com/actions`, support the actions used by the app (`records.list`, `records.create`, `records.replace`, and `records.delete`), and allow browser requests from the Pages domain via CORS.

`VITE_` variables are included in the public frontend bundle at build time. Never put API keys, passwords, admin secrets, or other private credentials in this variable or in any `VITE_*` variable.

If no compatible API exists yet, leave `VITE_API_BASE_URL` unset or empty. The UI will continue to show sample content; persistent records will not be available.

## 4. Add a custom domain (optional)

For a domain already active in the same Cloudflare account:

1. Open **Workers & Pages** → **jobpulse-alerts** → **Custom domains**.
2. Select **Set up a custom domain**.
3. Enter the hostname you want, for example `jobs.example.com`, and select **Continue**.
4. Follow the dashboard prompts to add/confirm the DNS record.
5. Wait until Cloudflare marks the domain active and the TLS certificate is ready.
6. Open `https://jobs.example.com` and confirm the dashboard loads over HTTPS.

If the domain is not managed by this Cloudflare account, first add the domain to Cloudflare and complete its nameserver/DNS setup, or follow the dashboard's instructions for the domain's current DNS provider.

## 5. Confirm deployment and subsequent updates

1. In the Pages project, open **Deployments** and confirm the latest production deployment is marked **Success**.
2. Visit the `pages.dev` address or custom domain and check that the dashboard renders.
3. In **Deployments**, use the deployment's **Visit** action to check a preview build when testing a pull request.
4. After merging a change into `main`, confirm Cloudflare creates a new production deployment and verify the site again.

To roll back, open **Deployments**, find a previously successful production deployment, open its actions menu, and choose **Rollback to this deployment**.

## Troubleshooting

- **Build fails:** Open the failed deployment's build log. Confirm the repository root contains `package.json` and `package-lock.json`; set the build command to `npm run build` and output directory to `dist`.
- **Blank page or missing assets:** Confirm the output directory is exactly `dist` and the deploy used the repository root.
- **Dashboard loads but data changes do not persist:** Check that `VITE_API_BASE_URL` is set to the API base URL, that the API implements `POST /actions`, and that its CORS policy allows the exact Pages/custom domain origin. Redeploy after changing the variable because it is read at build time.
- **Custom domain is pending:** Confirm the domain is active in Cloudflare, the DNS record is correct, and the certificate has finished provisioning.
- **Need to undo a deployment:** Roll back to a prior successful deployment from the Pages **Deployments** screen.

## Wrangler CLI alternative

Use this only after creating the Pages project in Cloudflare. From the repository root, authenticate Wrangler, build, and deploy:

```bash
npx wrangler login
npm ci
npm run build
npx wrangler pages deploy dist --project-name jobpulse-alerts --branch main
```

The deploy command prints the deployed URL. For Git-connected Pages projects, prefer pushing to GitHub so Cloudflare retains automatic production and pull-request deployments.
