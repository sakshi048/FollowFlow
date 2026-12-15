# FollowFlow 360 | Deployment and handover

## Render Free portfolio setup

Deploy the root Dockerfile as one free web service with an external PostgreSQL database. Use the environment table below with your public HTTPS origin and the database provider's connection URL. Free Render Postgres expires after 30 days. Free web services lack pre-deploy commands and shell access. Apply migrations from a trusted workstation with the deployment database URL set for that process before starting the service. Use the same deployment environment for the first admin command below. Keep LOCAL_DEMO=false. Test memory usage under load on the free instance.

### Optional external monitoring

1. Verify GET /api/v1/ping returns HTTP 200 and {"status":"ok"}. Use /api/v1/health separately for database readiness.
2. For a public GitHub repository, set Settings > Secrets and variables > Actions > Variables > RENDER_ORIGIN to the service origin, e.g. https://your-service.onrender.com without a trailing slash. The workflow skips private repositories to protect included minutes.
3. Once the workflow is on the default branch, run Render health check manually in Actions. Scheduled checks run every ten minutes and can be delayed. Public repo schedules can be disabled after 60 days of inactivity. Disable the workflow in Actions to stop it.
4. For a private repo, use a single external GET monitor at [cron-job.org](https://cron-job.org/) every ten minutes instead.

A continuously running service uses up to 744 of the 750 free monthly workspace hours. Other services share that allowance. Monitoring cannot guarantee uptime or prevent crashes. See [Render Free](https://render.com/docs/free) and [GitHub schedules](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#schedule).

## Public demo verification

Open /demo in a signed-out browser. The page uses in-memory fixtures and needs no migration. Keep LOCAL_DEMO=false on Render. The database seed script is for local development only.

- Mark Juniper Bay Foods won in Sales. Verify open pipeline falls to INR 610,000 and bookings rise to INR 470,000 in Admin.
- Submit Validate duplicate contacts in Project Member and approve it in Manager. Cedarline should show 67% complete.
- Resolve Singapore portal access in Support. Admin should show two open tickets.
- Reset the demo and check that all three changes disappear. Confirm /login still offers the invitation-only workspace.

## Paid Render alternative

Use one paid Render Docker web service and one Render PostgreSQL database in the same region. This is a proposed setup. No cloud account or service has been created. Budget for both services. Keep automatic deploys off until the first release is accepted.

The root Dockerfile builds Next.js, Express, Prisma and a Python environment with pandas. The Node launcher runs Next on the public PORT and Express on loopback port 4100. Next forwards /api/v1 to Express on that port. The browser uses a single HTTPS origin. Use one service instance while the scheduler runs inside the API.

## 1. Prepare the release on Windows

Run from C:\PROJECT\FollowFlow. Stop your local dev processes before generating the Prisma client if Windows has locked its DLL. Keep your real backend/.env private. No live customer records are needed.

```powershell
Set-Location C:\PROJECT\FollowFlow
git status --short
git diff --check
git check-ignore .idea/workspace.xml backend/.env "test data.md"
npm run db:generate
npm run check
npm test
Set-Location backend
python test_insights.py
node verify.mjs
Set-Location ../frontend
node --require tsx/cjs leads-render.check.cjs
node --require tsx/cjs shell.check.cjs
npm run build
node smoke.mjs
Set-Location ..
```

The integration suite requires local PostgreSQL, a database named FollowFlow and free port 14109. It creates and drops a temporary schema. Never point the suite at a hosted database. The smoke check uses a temporary local port. A browser review is separate.

Review every new file before your own commit and push. Include backend/prisma/migrations through 202612140008_analytics, the Python files, backend and frontend source, shared code, package files, serve.mjs, Dockerfile and .dockerignore. Do not include credentials, local test data, .idea or .env. frontend/tsconfig.tsbuildinfo is a generated file already tracked in this checkout. Leave it out of the feature commit.

## 2. Verify the Linux image

These are owner-run steps that require a running Docker engine and internet access for dependencies. They were not executed by Codex. Docker Desktop needs Linux containers.

```powershell
docker version
docker build --pull -t followflow:staging .
docker run --rm --entrypoint /opt/analytics/bin/python followflow:staging backend/test_insights.py
```

Stop if the image build or Python tests fail. The final deployment gate is a working staging instance using the same image and its own database.

## 3. Stage on Render

1. In Render create PostgreSQL in a region near your users. Select a plan with appropriate backup retention. Keep external access restricted. Copy its internal connection URL into the service secret settings only.
2. Create a Web Service from sakshi048/FollowFlow. Select the branch and commit you pushed. Choose the same region, Docker runtime, repository root, Dockerfile path ./Dockerfile, one paid instance, auto-deploy off. Leave Docker Command empty so the image CMD runs. Set the health check path to /api/v1/health.
3. Choose a unique service name and set APP_ORIGIN to its exact public HTTPS origin without a trailing slash. Verify the actual hostname in Render before signing in. If it differs, update APP_ORIGIN and redeploy.
4. Set the variables below in Render. Do not paste real values into Git or chat.
5. Set the pre-deploy command below. Launch the deployment. Check that all migrations were applied, the API stays running, and the health URL returns HTTP 200 with database connected. A crash or unhealthy deployment blocks release.

| Variable | Value |
| --- | --- |
| DATABASE_URL | Internal URL for this environment only |
| APP_ORIGIN | https://YOUR-SERVICE.onrender.com or the exact custom HTTPS origin |
| JWT_SECRET | Unique random value per environment generated locally with the command below |
| LOCAL_DEMO | false |
| DAILY_REPORTS | true |
| MAIL_ENABLED | false for initial staging. Set true only after testing authenticated SMTP |
| SMTP_URL and MAIL_FROM | Omit until a controlled inbox is ready. Password recovery needs both even if notification email is off |
| NODE_ENV | production, set by Dockerfile |
| PYTHON_BIN | /opt/analytics/bin/python, set by Dockerfile |
| PORT | Use the platform default 10000. Reserve 4100 for the internal API |

Generate a secret in a private terminal.

```powershell
node -e "console.log(require('node:crypto').randomBytes(48).toString('hex'))"
```

Pre-deploy command, executed at /app.

```sh
cd backend && node ../node_modules/prisma/build/index.js migrate deploy
```

## 4. First Admin

Open the paid web service Shell. Replace the sample address and name with your real administrator details. Use a fresh staging database first. Never run demo.mjs on Render.

```sh
cd /app
npm run admin -w backend -- owner@example.org "Full Name"
```

Use the private setup URL within 24 hours. Do not publish it in build logs or screenshots. For an unaccepted invitation, reissuing with the same email replaces the old link. Once an active administrator exists, use Users for further onboarding. Public signup stays disabled.

## 5. Go-live checklist

- Sign in, verify the HTTPS origin, refresh the page, sign out from the sidebar and confirm the login page returns. Test desktop, narrow mobile and keyboard navigation. Test search by clicking the magnifier, Enter, arrows, Clear and Escape.
- Use dedicated staging employees. Check the five role dashboards and confirm one employee cannot see another employee's private planner entries. Verify invite, deactivate, workload transfer and reactivation.
- Test a lead through conversion, contacts, proposal return and approval, then confirm the new owner sees linked records. Mark sent records an action only. It does not send an email.
- Assign a project task, submit, return and approve. Resolve and reopen a support ticket and verify the two SLA cycles. Check the notification bell and actual mail delivery to a controlled inbox if enabled.
- Upload a small CSV with a duplicate and an invalid row. Verify preview, commit, error download and Analytics. Confirm one Admin snapshot after the scheduled window. Confirm a database backup and rehearse restoring a copy.
- Test the staging service under expected concurrency. The API and scheduler run together. Before scaling to multiple replicas, separate scheduled work and coordinate delivery.
- Once all checks pass, create a separate production database and service with the same reviewed commit. Use new secret values and the production origin. Repeat migrations, first Admin and smoke checks. Never promote staging records.

## 6. Rollback

Record the previous good commit and take a database backup before migration. On an app-only failure, roll back the service to the last known compatible release and recheck health. A service rollback does not reverse SQL. For incompatible data changes, pause writes, restore the backup into a separate database, validate counts and relationships, and switch the compatible service to that database. Keep the original intact until verified.

## Python analytics for the internship portfolio

- PostgreSQL stores the business records. Express enforces role scope before passing selected fields to the local Python worker. No additional public Python server is required.
- Import accepts UTF-8 CSV up to 400 KB and 500 records. Columns are company,name,email,value,action,due. Due uses YYYY-MM-DD HH:mm in IST. Validate first and review the rejected rows. Import checks active lead and customer email matches again at commit.
- Duplicate customer groups use normalized email and phone. A shared phone can represent a family or team. Review groups manually. Nothing is auto-merged.
- Revenue leakage indicators separate lost opportunities, overdue open deals and work without a scheduled follow-up. They do not calculate accounting losses. Performance uses current ownership, not historic attribution.
- Lead scores are rules, not conversion probabilities. A value of ₹1 lakh earns the high-value points. The score and criteria are visible in Analytics.
- The last 12 complete IST months show bookings. The current-month baseline uses the mean of the last three full months only after six consecutive complete months with positive bookings. Validate against held-out months before using it for planning.
- DAILY_REPORTS=true enables an Admin-only aggregate snapshot on startup or the first 15-minute check after 08:00 IST. It runs while the service is up. There is no backfill for days offline. The interface shows the most recent 30 snapshots. These are stored reports, not scheduled emails.
- For a portfolio demo, demonstrate the dirty CSV, cleaned output, source-to-report reconciliation and a business decision supported by the report. Use anonymized data and show the tests. This is a suggested demonstration, not a claim about Dow's selection requirements.

## Platform references

[Render web services](https://render.com/docs/web-services) · [PostgreSQL setup](https://render.com/docs/postgresql-creating-connecting) · [Pre-deploy commands](https://render.com/docs/deploys) · [Shell access](https://render.com/docs/ssh)

