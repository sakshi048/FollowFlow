# Run FollowFlow locally

[FollowFlow 360](../README.md) · [Setup](setup.md) · [Architecture](architecture.md) · [API](api.md)

<p align="center"><a href="images/quick-start.png"><img src="images/quick-start.png" width="480" alt="Local setup from cloning the repository to starting the workspace"></a></p>

Use PowerShell with Git, Node.js 22.17 or later, npm, PostgreSQL and Python 3.11. The commands assume the Windows Python launcher is available.

Choose a workspace after installing dependencies and configuring PostgreSQL. The default workspace starts with an administrator. The analytics demo creates five fictional accounts and sample records in its own schema.

## Prepare the workspace

### 1. Install dependencies

```powershell
git clone https://github.com/sakshi048/FollowFlow.git
Set-Location FollowFlow
npm ci
py -3.11 -m venv backend/.venv
.\backend\.venv\Scripts\python.exe -m pip install -r backend/requirements.txt
```

### 2. Configure a local database

Create an empty database named `FollowFlow` in pgAdmin or run this SQL once from a PostgreSQL maintenance database.

```sql
CREATE DATABASE "FollowFlow";
```

Copy the [environment template](../backend/.env.example) and generate a private signing key.

```powershell
if (!(Test-Path backend/.env)) { Copy-Item backend/.env.example backend/.env }
node -e "console.log(require('node:crypto').randomBytes(48).toString('hex'))"
notepad backend/.env
```

| Variable | Local configuration |
| --- | --- |
| `DATABASE_URL` | `postgresql://USER:PASSWORD@localhost:5432/FollowFlow` with your database credentials and a URL-encoded password |
| `JWT_SECRET` | The generated signing key |
| `APP_ORIGIN` | `http://localhost:3000` |
| `PYTHON_BIN` | Absolute path to `backend/.venv/Scripts/python.exe` using forward slashes |
| `LOCAL_DEMO` | `false` for first-admin setup |

Keep `backend/.env`, passwords and invitation links private.

### 3. Generate the database client

```powershell
npm run db:generate
```

For the [analytics demo](#local-analytics-demo), skip the default workspace steps below. The seed applies its own migrations.

## Default workspace

### Apply migrations

```powershell
Push-Location backend
npx --no-install prisma migrate deploy
Pop-Location
```

Use the [Prisma schema](../backend/prisma/schema.prisma) and [migration history](../backend/prisma/migrations/) as the database source of truth. The earlier `docs/schema.sql` is a design draft. Never apply it to the Prisma database. Stop if prompted to reset an existing database.

### Create the first administrator

On a fresh installation, replace the example email and name with your own. Run the admin command once and keep the generated link private.

```powershell
npm run admin -w backend -- person@example.org "Full Name"
npm run dev
```

Check [API health](http://localhost:3000/api/v1/health) for a connected database. Open the setup link within 24 hours, set a password and [sign in](http://localhost:3000/login). Invite teammates from **Administration → Users**.

<details>
<summary>Optional local demo accounts</summary>

Use a separate, empty local FollowFlow database. Set `LOCAL_DEMO=true` and a private `DEMO_PASSWORD` in `backend/.env`. Run `node demo.mjs` once from `backend/` instead of creating a first administrator. Add business records through the application.

Running the script again resets demo roles, passwords and sessions. Keep demo mode disabled in production.

</details>

## Local analytics demo

The [showcase seed](../backend/seed-dashboard.mjs) uses a separate PostgreSQL schema named `followflow_showcase`. It leaves the default workspace untouched. The README screenshots show a different sales pipeline. Set `LOCAL_DEMO=true` and a private `DEMO_PASSWORD` of at least 14 characters in the local backend environment. Use a local database named `FollowFlow` and a database role that can create schemas. Stop the regular dev servers first with **Ctrl+C** in their terminals.

From the repository root, start the showcase API in one terminal.

```powershell
cd backend
node seed-dashboard.mjs --include-sample-records
node --import tsx seed-dashboard.mjs --start
```

In a second terminal, run `npm run dev -w frontend` from the repository root. Sign in with the local demo password and one of the five accounts under `@followflow.test` using the prefix `admin`, `manager`, `sales`, `support` or `project`.

- **Sales** has three open deals worth ₹4,20,000 and one current-month win worth ₹2,40,000.
- **Admin** can inspect six completed booking months and a ₹1,70,000 forecast based on the last three months.
- **Manager** can review a migration sample submitted by **Project Member**. **Support** has three unresolved tickets and four completed cases.

Dates are relative to the first seed run in IST. Running the seed again preserves the existing showcase, including edits and dates. Email delivery and scheduled daily reports are disabled in this mode. Stop both terminals and use `npm run dev` to return to the default workspace.

Open [the sign-in page](http://localhost:3000/login). On the first run, look for **three open deals** on the Sales dashboard. The screenshot dataset has seven.

## Port conflicts

Both modes use the same frontend on port 3000 and API on port 4100. Run one mode at a time.

- **Another next dev server is already running** means the frontend is already open. Reuse it at [localhost:3000](http://localhost:3000) if the correct API is running.
- **EADDRINUSE on 4100** means another process owns the API port. Stop the previous FollowFlow command with **Ctrl+C** in its terminal before switching modes. If you started both services with `npm run dev`, that command manages both.
- When switching datasets, sign in again. Check [API health](http://localhost:3000/api/v1/health) if the dashboard does not load.

## Testing

The [CI workflow](../.github/workflows/ci.yml) runs on pushes and pull requests. It checks TypeScript, Node and Python tests, frontend rendering, the production build and smoke tests, then runs the API verifier in test and production modes. The SQL design checks use a separate database.

See the [manual acceptance guide](../docs/testing.md) to prepare dated CSV samples and verify workflows across all five roles.

Run from the repository root with the local database configured and port `14109` available. Stop the development server before building the frontend.

```powershell
npm run check
npm test
npm run build -w frontend

Push-Location backend
.\.venv\Scripts\python.exe -m unittest discover -p 'test_*.py'
node verify.mjs
node verify.mjs --production-check
Pop-Location

Push-Location frontend
node --require tsx/cjs leads-render.check.cjs
node --require tsx/cjs shell.check.cjs
node smoke.mjs
Pop-Location
```

The API verifier creates a temporary schema in the local FollowFlow database, applies migrations, checks workflows and removes the schema. The production configuration check also runs locally.

<details>
<summary>Manual acceptance checks</summary>

- Invite an employee, set a password and confirm the invitation cannot be reused. Check the dashboard and permitted navigation.
- Transfer open work during deactivation. Check the new owner, previous session expiry and audit history.
- Change role permissions, organization settings and profile details. Change a password and sign in again.
- Preview a CSV, import a valid lead, advance it through the pipeline and verify the customer and booked value after a win.
- Assign, resolve and reopen a ticket. Check the new SLA deadlines, search results and notifications.
- Create a project, task and order. Compare their status with the reports.

</details>
