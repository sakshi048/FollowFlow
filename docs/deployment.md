# Deploy FollowFlow 360

The [public demo](https://followflow360.onrender.com/demo) uses fictional data held in browser memory. The [invitation-only workspace](https://followflow360.onrender.com/login) stores records in Supabase PostgreSQL. Both use the same Render web service in Singapore.

## Configure the service

Use the Docker runtime on Render Free. Select the `main` branch and Singapore region. Leave the root directory blank, set the build context to `.` and use the repository [Dockerfile](../Dockerfile). Leave the Docker command empty so [serve.mjs](../serve.mjs) starts Next.js on the public port and Express on loopback port 4100. Next.js forwards requests under `/api/v1` to Express.

Set the health check path to `/api/v1/health`. For automatic releases, select **After CI Checks Pass** and verify the [CI workflow](../.github/workflows/ci.yml) runs on pushes to `main`. Keep one instance while the daily report scheduler runs inside the API.

### Environment

Set these values in Render. Keep credentials out of Git, screenshots and build logs.

| Variable | Value |
| --- | --- |
| `DATABASE_URL` | Supabase session pooler URI on port 5432 with `sslmode=require`. Percent-encode special characters in the password. |
| `APP_ORIGIN` | Exact public HTTPS origin without a trailing slash, such as `https://followflow360.onrender.com` |
| `JWT_SECRET` | A unique random secret per environment. Generate 48 random bytes and encode them as hex. |
| `LOCAL_DEMO` | `false`. The public tour works independently of local seed data. |
| `DAILY_REPORTS` | `true` to enable scheduled reports while the service is running |
| `MAIL_ENABLED` | `false` until outbound mail has been tested |
| `SMTP_URL`, `MAIL_FROM` | Configure both for password recovery, even when notification mail is disabled. |

The image sets `NODE_ENV` and `PYTHON_BIN`. Use Render’s default public port. See the [Supabase connection guide](https://supabase.com/docs/guides/database/connecting-to-postgres) for pooler details.

## Apply migrations

Run migrations from a trusted workstation with dependencies installed. Use a private terminal session with the target `DATABASE_URL` set. Confirm the host and database before applying changes. Keep local development settings separate.

For schema changes, test on a disposable database first and prepare a backup. Apply backward-compatible migrations before the new code deploys. Pause automatic deployment if the migration needs a coordinated release.

From the repository root, run the following commands one at a time. Stop on any error.

```sh
cd backend
node ../node_modules/prisma/build/index.js migrate deploy
node ../node_modules/prisma/build/index.js migrate status
cd ..
```

Proceed when Prisma reports the schema is up to date. Keep development seeds, resets and test fixtures off the deployed database.

## Invite the first administrator

For a new workspace only, use the same private session with the production database, `APP_ORIGIN` and `NODE_ENV=production`. From the repository root, replace the example identity with the owner’s email and name.

```sh
npm run admin -w backend -- owner@example.org "Full Name"
```

Open the private setup link within 24 hours. Reissuing a pending invitation replaces the previous link. Once the first administrator is active, invite colleagues from **Users**.

## Verify a release

1. Match the deployed commit in Render to the intended commit on `main`.
2. Check that `GET /api/v1/ping` returns HTTP 200 with `{"status":"ok"}`. Check `GET /api/v1/health` separately for database readiness.
3. Open `/demo` signed out. Follow the [five-role tour](../README.md#try-a-workflow). After the sale, expect ₹6,10,000 open and ₹4,70,000 booked. After approval, Cedarline should show 67% completion. After ticket resolution, Admin should see two open tickets.
4. Select **Reset demo** and confirm bookings return to ₹2,90,000 with three open tickets.
5. Verify a provisioned user can sign in at `/login`, reach their dashboard and sign out. The demo alone cannot verify database access.

## Monitor and recover

Use one external monitor. The private repository setup uses [cron-job.org](https://cron-job.org/) to request `/api/v1/ping` every ten minutes. The optional [GitHub workflow](../.github/workflows/render-health.yml) skips private repositories. Before making the repository public, leave `RENDER_ORIGIN` unset or disable that workflow if the external monitor remains active.

A successful ping only confirms that the API responded. Check [Render Free limits](https://render.com/docs/free) when investigating cold starts or missed scheduled reports.

If a release fails, inspect the Render logs and check database readiness. Redeploy the last working commit if it supports the current schema. Rolling back code leaves database migrations in place. For incompatible schema changes, prepare a corrective migration and test it on a copy first. Repeat the release checks after recovery.
