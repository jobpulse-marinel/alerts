# JobPulse - Digital Marketing Job Notification Dashboard

API powered job notification dashboard for online jobs related to Digital Marketing, Affiliate Marketing, Email Marketing, SEO, Paid Ads, Social Media, CRM Automation, Content Marketing, Content Strategist, Tiktok Marketing, Tiktok Affiliate Marketing, Tiktok Strategist, Tiktok Content Strategist, Tiktok Affiliate Management, Discord Management, Community Management and Influencer Marketing.

Live sources concept: LinkedIn, Indeed, Remote OK, We Work Remotely, Upwork, Glassdoor, Wellfound, and JobStreet.

> Note: Some platforms do not offer a public job search API. Use only official APIs, approved partner APIs, RSS feeds, or licensed job data providers. Do not scrape a platform if its Terms of Service prohibit scraping.

---

## Table of Contents

1. Project Overview
2. Features
3. Tech Stack
4. Project Structure
5. Local Development
6. Environment Variables
7. API Providers and Integration Plan
8. Database Plan
9. GitHub Plan - Step by Step
10. Cloudflare Plan - Step by Step
11. Cloudflare Workers API Plan
12. Cloudflare Cron Jobs for Job Fetching
13. Notifications Plan
14. Security Checklist
15. Deployment Checklist
16. Branching and Release Workflow
17. Troubleshooting
18. Roadmap
19. License

---

## 1. Project Overview

JobPulse collects, normalizes, filters, and notifies users about new marketing jobs from multiple platforms in one clean dashboard.

Core goals:

- One feed for all digital marketing related jobs
- Fast filtering by category, platform, remote, type, and salary
- Saved jobs and custom keyword alerts
- Instant notifications for new matching jobs
- Minimalist, premium, Apple style UI
- Low cost hosting using GitHub and Cloudflare

Target categories:

- Digital Marketing
- Affiliate Marketing
- Email Marketing
- SEO
- Paid Ads and PPC
- Social Media Marketing
- CRM and Automation
- Content Marketing
- Influencer Marketing
- Growth Marketing
- E-commerce Marketing

---

## 2. Features

### Current Dashboard Theme

- Dashboard stats: New Today, Matching Jobs, Saved, Active Alerts, API Sources Online
- Live job feed with match score
- Search by title, company, and skill
- Filters: category, platform, remote only, job type
- Sort: newest, highest salary, best match
- Save and unsave jobs
- Job detail modal
- Notification drawer and toast alerts
- Create, pause, and delete job alerts
- API sources page with connected status and on or off toggles
- Simulated live API fetch

### Planned Production Features

- Real API integrations
- User accounts and login
- Email notifications
- Telegram notifications
- Web push notifications
- Duplicate job detection
- Salary normalization
- AI match scoring based on resume and skills
- One click apply tracking
- Application status tracker: Saved, Applied, Interview, Offer, Rejected

---

## 3. Tech Stack

### Frontend

- React
- Vite
- TypeScript
- Tailwind CSS
- React Router

### Backend

- Cloudflare Workers
- Hono framework for Workers API routing
- Cloudflare D1 for SQL database
- Cloudflare KV for cache and rate limit data
- Cloudflare R2 for file storage if needed
- Cloudflare Cron Triggers for scheduled job fetching
- Cloudflare Queues for notification jobs if needed

### Hosting and DevOps

- GitHub for source code, issues, pull requests, and Actions
- Cloudflare Pages for frontend hosting
- Cloudflare Workers for backend API
- Cloudflare DNS and custom domain
- Wrangler CLI for Cloudflare deployment

### Optional Services

- Resend or SendGrid for email alerts
- Telegram Bot API for Telegram alerts
- Sentry for error tracking
- Cloudflare Web Analytics

---

## 4. Project Structure

```text
jobpulse/
  README.md
  .gitignore
  .env.example
  .dev.vars.example
  package.json
  vite.config.ts
  tsconfig.json
  index.html
  public/
    favicon.svg
    og-image.png
  functions/
    _shared/
      auth.ts
    api/
      auth/
        login.ts
        logout.ts
        session.ts
  src/
    main.tsx
    App.tsx
    index.css
    components/
      Sidebar.tsx
      TopBar.tsx
      StatsRow.tsx
      CategoryPills.tsx
      JobCard.tsx
      JobDetailModal.tsx
      NotificationDrawer.tsx
      AlertForm.tsx
      ApiSourceCard.tsx
      EmptyState.tsx
      Toast.tsx
    pages/
      Dashboard.tsx
      LiveFeed.tsx
      SavedJobs.tsx
      Alerts.tsx
      Platforms.tsx
      Settings.tsx
    lib/
      api.ts
      filters.ts
      format.ts
      constants.ts
    types/
      job.ts
      alert.ts
      platform.ts
  worker/
    src/
      index.ts
      routes/
        jobs.ts
        alerts.ts
        platforms.ts
        notifications.ts
      providers/
        remoteok.ts
        weworkremotely.ts
        indeed.ts
        linkedin.ts
        upwork.ts
        wellfound.ts
        jobstreet.ts
        glassdoor.ts
      lib/
        normalize.ts
        dedupe.ts
        matchScore.ts
        notify.ts
    wrangler.toml
    schema.sql
  .github/
    workflows/
      ci.yml
      deploy-pages.yml
      deploy-worker.yml
```

---

## 5. Local Development

### Requirements

- Node.js 20 or higher
- npm, pnpm, or yarn
- Git
- GitHub account
- Cloudflare account
- Wrangler CLI

### Install

```bash
git clone https://github.com/YOUR_USERNAME/jobpulse.git
cd jobpulse
npm install
```

### Run Frontend Locally

```bash
npm run dev
```

Open:

```text
http://localhost:5173
```

### Run Worker Locally

```bash
cd worker
npm install
npx wrangler dev
```

Worker local URL is usually:

```text
http://localhost:8787
```

### Build Frontend

```bash
npm run build
```

Build output folder:

```text
dist
```

---

## 6. Environment Variables

Never commit real secrets to GitHub or include them in frontend build variables. The dashboard login is handled by Cloudflare Pages Functions. Add `ADMIN_EMAIL`, `ADMIN_PASSWORD`, and a separate random `SESSION_SECRET` as **Production secrets** in the Cloudflare Pages project settings; GitHub Actions secrets are not automatically available at runtime. Follow [CLOUDFLARE_DEPLOYMENT.md](CLOUDFLARE_DEPLOYMENT.md) for exact setup steps.

The optional frontend API URL is public build configuration, not a secret:

```env
VITE_API_BASE_URL=http://localhost:8787
VITE_APP_NAME=JobPulse
```

Set it in local `.env` or Cloudflare Pages build variables only when a compatible API is deployed:

```env
VITE_API_BASE_URL=https://api.yourdomain.com
VITE_APP_NAME=JobPulse
```

Worker secrets are set in Cloudflare, not in GitHub code:

```bash
cd worker
npx wrangler secret put REMOTEOK_API_KEY
npx wrangler secret put INDEED_API_KEY
npx wrangler secret put LINKEDIN_API_KEY
npx wrangler secret put UPWORK_API_KEY
npx wrangler secret put RESEND_API_KEY
npx wrangler secret put TELEGRAM_BOT_TOKEN
npx wrangler secret put JWT_SECRET
```

Rules:

- `.env` must be in `.gitignore`
- `.dev.vars` must be in `.gitignore`
- Pages Function login secrets must be set in Cloudflare Pages runtime settings, not as `VITE_*` build variables
- Use a unique random `SESSION_SECRET`; never reuse the admin password
- Use separate credentials for production and preview deployments
- Rotate any secret immediately if it was shared in chat, screenshot, or public code
- Use different secrets for development and production

Recommended `.gitignore`:

```gitignore
node_modules
dist
.env
.env.*
!.env.example
.dev.vars
.wrangler
.DS_Store
*.log
```

---

## 7. API Providers and Integration Plan

### Important Rule

Check each platform API terms before integration. If there is no official public API, use a licensed job data provider or RSS feed, or keep that source as a manual link only.

### Provider Priority Plan

| Priority | Platform | Integration Method | Notes |
| --- | --- | --- | --- |
| 1 | Remote OK | Official API or RSS if allowed | Good for remote jobs |
| 2 | We Work Remotely | RSS feed | Good for remote marketing jobs |
| 3 | Wellfound | Partner or licensed provider | Startup jobs |
| 4 | Indeed | Publisher or partner API if approved | Requires approval |
| 5 | LinkedIn | Official partner program only | No public job search API for general use |
| 6 | Upwork | Official Upwork API if approved | Freelance jobs |
| 7 | Glassdoor | Partner API if approved | Requires approval |
| 8 | JobStreet | Partner or licensed provider | Asia Pacific jobs |

Alternative licensed job data providers to evaluate:

- Adzuna API
- Jooble API
- Careerjet API
- JSearch API
- TheirStack
- Coresignal

### Normalized Job Format

Every provider must convert jobs into one format:

```ts
export type Job = {
  id: string
  externalId: string
  title: string
  company: string
  platform: string
  category: string
  location: string
  remote: boolean
  type: "Full-time" | "Part-time" | "Contract" | "Freelance"
  salaryMin?: number
  salaryMax?: number
  salaryCurrency?: string
  description: string
  skills: string[]
  applyUrl: string
  postedAt: string
  fetchedAt: string
  matchScore: number
}
```

### Fetching Flow

1. Cron trigger runs every 15 to 30 minutes
2. Worker calls each enabled provider
3. Provider response is normalized
4. Duplicate check using platform plus externalId, and title plus company plus applyUrl hash
5. New jobs are saved to D1
6. Match score is calculated
7. Alerts are checked
8. Notifications are sent for matching new jobs
9. API source last synced time and fetched count are updated

### API Endpoints Plan

```text
GET    /api/health
GET    /api/jobs?category=email-marketing&platform=remoteok&remote=true&search=klaviyo
GET    /api/jobs/:id
POST   /api/jobs/:id/save
DELETE /api/jobs/:id/save
GET    /api/saved-jobs
GET    /api/platforms
PATCH  /api/platforms/:id
GET    /api/alerts
POST   /api/alerts
PATCH  /api/alerts/:id
DELETE /api/alerts/:id
GET    /api/notifications
PATCH  /api/notifications/:id/read
POST   /api/sync
```

Protect `POST /api/sync` with an admin secret header.

---

## 8. Database Plan

Use Cloudflare D1.

### Tables

```sql
CREATE TABLE jobs (
  id TEXT PRIMARY KEY,
  external_id TEXT NOT NULL,
  title TEXT NOT NULL,
  company TEXT NOT NULL,
  platform TEXT NOT NULL,
  category TEXT NOT NULL,
  location TEXT,
  remote INTEGER DEFAULT 0,
  type TEXT,
  salary_min INTEGER,
  salary_max INTEGER,
  salary_currency TEXT,
  description TEXT,
  skills TEXT,
  apply_url TEXT NOT NULL,
  posted_at TEXT,
  fetched_at TEXT NOT NULL,
  match_score INTEGER DEFAULT 0,
  hash TEXT UNIQUE
);

CREATE TABLE saved_jobs (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  job_id TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE alerts (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  keyword TEXT NOT NULL,
  category TEXT,
  platform TEXT,
  frequency TEXT NOT NULL,
  active INTEGER DEFAULT 1,
  created_at TEXT NOT NULL
);

CREATE TABLE platforms (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  enabled INTEGER DEFAULT 1,
  last_synced_at TEXT,
  jobs_fetched INTEGER DEFAULT 0,
  status TEXT DEFAULT 'connected'
);

CREATE TABLE notifications (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  job_id TEXT,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  is_read INTEGER DEFAULT 0,
  created_at TEXT NOT NULL
);
```

### Create D1 Database

```bash
cd worker
npx wrangler d1 create jobpulse-db
```

Copy the database id into `worker/wrangler.toml`.

### Apply Schema

```bash
npx wrangler d1 execute jobpulse-db --remote --file=./schema.sql
```

---

## 9. GitHub Plan - Step by Step

### Step 1 - Create Repository

1. Go to GitHub
2. Click New repository
3. Repository name: `jobpulse`
4. Description: `API powered digital marketing job notification dashboard`
5. Visibility: Private while building, Public when ready
6. Add README: No, because this file will be pushed
7. Add .gitignore: Node
8. License: MIT or Private, choose one

### Step 2 - Push Existing Project

```bash
git init
git add .
git commit -m "feat: initial job notification dashboard"
git branch -M main
git remote add origin https://github.com/YOUR_USERNAME/jobpulse.git
git push -u origin main
```

### Step 3 - Branch Strategy

- `main` - production only
- `develop` - integration branch if team grows
- `feature/job-filters` - new feature
- `feature/email-alerts` - new feature
- `fix/notification-badge` - bug fix
- `chore/update-readme` - documentation

Rules:

- Never push directly to `main` after launch
- Create a branch for every change
- Open a Pull Request for every merge
- Delete branch after merge

### Step 4 - Protect Main Branch

GitHub repo Settings, then Branches, then Add branch protection rule:

- Branch name pattern: `main`
- Require a pull request before merging
- Require status checks to pass
- Require branches to be up to date
- Do not allow force pushes

### Step 5 - GitHub Issues and Labels

Create labels:

- `feature`
- `bug`
- `api`
- `ui`
- `notifications`
- `cloudflare`
- `priority-high`
- `priority-medium`
- `priority-low`

Create first issues:

1. Connect Remote OK provider
2. Connect We Work Remotely RSS
3. Add D1 database schema
4. Add email alerts with Resend
5. Add Telegram alerts
6. Add user login
7. Add application tracker

### Step 6 - GitHub Actions CI

Create `.github/workflows/ci.yml`:

```yaml
name: CI

on:
  pull_request:
    branches: [main]
  push:
    branches: [main]

jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 20
          cache: npm
      - run: npm ci
      - run: npm run build
```

### Step 7 - GitHub Secrets

GitHub repo Settings, then Secrets and variables, then Actions.

Add only if using GitHub Actions to deploy:

```text
CLOUDFLARE_API_TOKEN
CLOUDFLARE_ACCOUNT_ID
```

Create the Cloudflare API token with minimum permissions:

- Account, Cloudflare Pages, Edit
- Account, Workers Scripts, Edit
- Account, D1, Edit if needed
- Zone, DNS, Edit only if managing DNS by Actions

Never add provider API keys to frontend code.

### Commit Message Format

```text
feat: add email marketing filter
fix: fix saved jobs count
docs: update cloudflare deployment guide
chore: update dependencies
refactor: normalize job provider response
```

---

## 10. Cloudflare Plan - Step by Step

### Architecture

```text
User Browser
  |
  v
Cloudflare Pages - Frontend
  |
  v
Cloudflare Workers - API
  |
  +-- Cloudflare D1 - Jobs, alerts, saved jobs
  +-- Cloudflare KV - Cache
  +-- Cron Triggers - Scheduled job fetching
  +-- External Job APIs
  +-- Email and Telegram notification APIs
```

### Step 1 - Create Cloudflare Account

1. Create account at cloudflare.com
2. Add your domain if you have one
3. Update nameservers at your domain registrar to Cloudflare nameservers
4. Wait for DNS activation

Suggested domains:

```text
jobpulse.yourdomain.com
api.yourdomain.com
```

### Step 2 - Deploy Frontend to Cloudflare Pages

Follow [CLOUDFLARE_DEPLOYMENT.md](CLOUDFLARE_DEPLOYMENT.md) for the exact Cloudflare Pages setup, build settings, optional API configuration, custom domain, verification, and Wrangler alternative. The current repository contains the frontend only; it does not include the planned Worker API.

### Step 3 - Add Custom Domain to Pages

1. Cloudflare Dashboard, Workers and Pages, jobpulse
2. Custom domains
3. Set up a custom domain
4. Enter `jobpulse.yourdomain.com`
5. Activate domain
6. Confirm HTTPS is active

### Step 4 - SPA Routing Fix

For React Router, add `public/_redirects`:

```text
/* /index.html 200
```

This prevents 404 errors on page refresh for routes like `/saved` and `/alerts`.

---

## 11. Cloudflare Workers API Plan

### Install Wrangler

```bash
npm install -D wrangler
npx wrangler login
```

### Worker Config

Create `worker/wrangler.toml`:

```toml
name = "jobpulse-api"
main = "src/index.ts"
compatibility_date = "2026-12-18"
workers_dev = true

[vars]
APP_NAME = "JobPulse"
ENVIRONMENT = "production"

[[d1_databases]]
binding = "DB"
database_name = "jobpulse-db"
database_id = "PASTE_DATABASE_ID_HERE"

[[kv_namespaces]]
binding = "CACHE"
id = "PASTE_KV_NAMESPACE_ID_HERE"

[triggers]
crons = ["*/30 * * * *"]
```

### Create KV Namespace

```bash
npx wrangler kv namespace create CACHE
```

Copy the id into `wrangler.toml`.

### Deploy Worker

```bash
cd worker
npx wrangler deploy
```

### Add Custom Domain to Worker

1. Cloudflare Dashboard, Workers and Pages, jobpulse-api
2. Settings, Domains and Routes
3. Add custom domain: `api.yourdomain.com`
4. Confirm route is active

### CORS Rule

Worker must allow only your frontend domain:

```text
Access-Control-Allow-Origin: https://jobpulse.yourdomain.com
Access-Control-Allow-Methods: GET, POST, PATCH, DELETE, OPTIONS
Access-Control-Allow-Headers: Content-Type, Authorization
```

Do not use wildcard CORS in production if login is added.

---

## 12. Cloudflare Cron Jobs for Job Fetching

Cron schedule examples:

```text
*/15 * * * *   Every 15 minutes
*/30 * * * *   Every 30 minutes, recommended start
0 * * * *      Every hour
0 0 * * *      Daily at midnight UTC
```

Start with every 30 minutes to avoid API rate limits and cost.

Cron tasks:

1. Fetch jobs from enabled providers
2. Normalize and deduplicate
3. Save new jobs to D1
4. Delete jobs older than 60 days
5. Check alerts
6. Send notifications
7. Update platform sync status
8. Log errors

Manual sync endpoint for admin testing:

```bash
curl -X POST https://api.yourdomain.com/api/sync \
  -H "x-admin-secret: YOUR_ADMIN_SECRET"
```

---

## 13. Notifications Plan

### In App Notifications

- Save notification record in D1
- Show unread badge count
- Mark as read on open

### Email Notifications

Provider options: Resend, SendGrid, Mailgun.

Flow:

1. User creates alert with keyword and frequency
2. Instant: send when matching job is found
3. Daily: send digest at chosen time
4. Weekly: send weekly digest
5. Every email includes unsubscribe link

### Telegram Notifications

1. Create bot with BotFather
2. Save bot token as Worker secret
3. User connects Telegram chat id
4. Worker sends message with job title, company, salary, and apply link

### Web Push Notifications

Phase 2 feature. Requires service worker, VAPID keys, and user permission.

---

## 14. Security Checklist

- [ ] No secrets committed to the repository
- [ ] `ADMIN_EMAIL`, `ADMIN_PASSWORD`, and `SESSION_SECRET` set as Cloudflare Pages production secrets
- [ ] Login endpoint rate limited
- [ ] `.env` and `.dev.vars` in `.gitignore`
- [ ] Worker secrets set with Wrangler secret
- [ ] Cloudflare API token has minimum permissions
- [ ] Main branch protection enabled
- [ ] CORS restricted to production domain
- [ ] Admin sync endpoint protected
- [ ] Rate limiting on API routes
- [ ] Input validation on alerts and search
- [ ] Apply URLs validated before saving
- [ ] HTTPS enabled on Pages and Worker domains
- [ ] Rotate secrets if exposed
- [ ] Dependabot enabled in GitHub
- [ ] Code scanning enabled if repository is public

Enable Dependabot:

GitHub repo, Settings, Code security, Dependabot alerts and security updates.

---

## 15. Deployment Checklist

### Before First Deploy

- [x] README complete
- [x] `.env.example` complete
- [x] Build passes locally with `npm run build`
- [x] No console errors
- [x] Mobile layout checked
- [ ] D1 database created
- [ ] Schema applied
- [ ] KV namespace created
- [ ] Worker secrets added
- [ ] Pages environment variables added

### Production Deploy Order

1. Deploy Worker API
2. Test `GET /api/health`
3. Run manual sync
4. Test `GET /api/jobs`
5. Deploy Pages frontend
6. Test custom domain
7. Test filters, saved jobs, and alerts
8. Test notification flow
9. Check Cloudflare Analytics and Worker logs

### After Deploy

- [ ] Add domain to uptime monitor
- [ ] Check Cron trigger logs after 30 minutes
- [ ] Create GitHub Release tag `v1.0.0`
- [ ] Update README live URL

---

## 16. Branching and Release Workflow

Daily workflow:

```bash
git checkout main
git pull origin main
git checkout -b feature/new-provider
# make changes
git add .
git commit -m "feat: add new job provider"
git push origin feature/new-provider
```

Then open Pull Request on GitHub, review preview deployment, merge to main.

Release tagging:

```bash
git tag v1.0.0
git push origin v1.0.0
```

Version guide:

- `v1.0.0` first production release
- `v1.1.0` new feature
- `v1.1.1` bug fix

---

## 17. Troubleshooting

### Pages build fails

- Check build command is `npm run build`
- Check output directory is `dist`
- Check Node version is 20
- Run build locally first

### Page refresh gives 404

- Add `public/_redirects` with `/* /index.html 200`
- Redeploy Pages

### API CORS error

- Confirm `VITE_API_BASE_URL` is correct
- Confirm Worker CORS allows your Pages domain
- Redeploy Worker after CORS change

### Worker secret not found

```bash
cd worker
npx wrangler secret list
npx wrangler secret put SECRET_NAME
npx wrangler deploy
```

### D1 table not found

```bash
npx wrangler d1 execute jobpulse-db --remote --file=./schema.sql
npx wrangler d1 execute jobpulse-db --remote --command "SELECT name FROM sqlite_master WHERE type='table';"
```

### Cron not running

- Check `[triggers]` in `wrangler.toml`
- Redeploy Worker
- Check Cloudflare Dashboard, Worker, Logs and Cron events

### Jobs are duplicated

- Check hash generation
- Hash should use normalized title, company, and apply URL
- Add unique index on hash

---

## 18. Roadmap

### Phase 1 - Theme and MVP

- [x] Dashboard UI theme
- [x] Filters and search
- [x] Saved jobs UI
- [x] Alerts UI
- [x] API sources UI
- [ ] Deploy to Cloudflare Pages

### Phase 2 - Real Data

- [ ] Worker API
- [ ] D1 database
- [ ] Remote OK integration
- [ ] We Work Remotely RSS integration
- [ ] Licensed provider integration for LinkedIn and Indeed style listings
- [ ] Cron fetching every 30 minutes

### Phase 3 - Users and Notifications

- [ ] Login with email or Google
- [ ] Email alerts
- [ ] Telegram alerts
- [ ] Web push alerts
- [ ] Resume skill matching

### Phase 4 - Career Tools

- [ ] Application tracker
- [ ] AI cover letter helper
- [ ] Interview preparation notes
- [ ] Salary insights by category
- [ ] Company following

---

## 19. License

Choose one before making the repository public.

Private project: All rights reserved.

Open source project: MIT License.

---

## Quick Start Summary

```bash
# 1. Clone and install
git clone https://github.com/YOUR_USERNAME/jobpulse.git
cd jobpulse
npm install
npm run dev

# 2. Push to GitHub
git add .
git commit -m "feat: initial dashboard"
git push origin main

# 3. Cloudflare Pages
# Connect GitHub repo, build command npm run build, output dist

# 4. Cloudflare Worker
cd worker
npx wrangler login
npx wrangler d1 create jobpulse-db
npx wrangler deploy
```

Live URL: `https://jobpulse.yourdomain.com`

API URL: `https://api.yourdomain.com`

Repository: `https://github.com/YOUR_USERNAME/jobpulse`
