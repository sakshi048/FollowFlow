# FollowFlow 360

## Administration and business workflows

Next.js uses the Express API with Prisma and PostgreSQL. Public registration is disabled. Admins issue single-use invitations.

### Workspace checks

- Run `npm run check`, `npm test` and `npm run build -w frontend` from the root.
- Run `node verify.mjs` from backend with PostgreSQL running and port 14109 free. It applies migrations to a temporary schema in local FollowFlow, tests role boundaries, lead conversion and escalation deduplication, then removes that schema.
- On Windows stop the local dev server before regenerating Prisma Client if the query engine DLL is locked. Apply existing migrations with `npx prisma migrate deploy` from backend. Use migrate dev only when authoring migrations.
- Demo mode requires LOCAL_DEMO=true and a private DEMO_PASSWORD in backend/.env. On an empty local FollowFlow database, run node demo.mjs from backend once. Keep business tables empty. Create leads, follow-ups and customer conversions through the application. Run integration tests in the isolated verify schema only. Re-running demo.mjs resets demo passwords, roles and sessions. Do not run it during routine startup.
- Sign in as Admin. Add a lead with a future IST deadline, check the dashboard totals, move through each successive stage and mark it Won. Check the linked customer and booked value.
- Background checks run every minute while Express runs. The scheduler creates in-app alerts. Admins receive escalations for owners without an assigned manager. Permissions can narrow default grants within team and ownership limits.
 The earlier HTML wireframes and SQL draft are design references. **Do not apply docs/schema.sql to the Prisma database.**

### Setup in PowerShell

Use Node 22.17+, npm and a fresh local PostgreSQL database named FollowFlow. Run from the repository root. The install and Prisma engine download require network access.

```powershell
npm install
if (!(Test-Path backend/.env)) { Copy-Item backend/.env.example backend/.env }
notepad backend/.env
```

Set DATABASE_URL using a local PostgreSQL development role with permission to create the migration shadow database. URL-encode special characters in the password. Generate JWT_SECRET locally with `node -e "console.log(require('node:crypto').randomBytes(48).toString('hex'))"`. Keep both values private. SMTP_URL and MAIL_FROM are optional for local development. Recovery requires both.

```powershell
npm run db:generate
Set-Location backend
npx --no-install prisma migrate deploy
Set-Location ..
npm run check
npm run dev
```

Stop if asked to reset an existing database. Open http://localhost:3000/api/v1/health and expect a connected database. Use localhost on port 3000 to match APP_ORIGIN.

### First administrator

On a fresh installation configure APP_ORIGIN (HTTPS for production), disable LOCAL_DEMO and run the following once with a real company email.

    npm run admin -w backend -- person@example.org "Full Name"

Open the private link within 24 hours and set a password. Never publish the link. Existing demo users need no bootstrap.

### Manual checks

1. From Admin > Users invite an employee. Share the link privately. Open it in a private window, set a password, confirm reuse fails and sign in. Check role navigation and access.
2. Assign a lead and follow-up. Transfer the open work when deactivating the employee. Verify ownership, previous session expiry and audit history.
3. Check role permissions, organization and profile settings. Test a password change and sign in again.
4. Create and assign a ticket. Resolve and reopen it. Check SLA deadlines and notifications. Test search and alerts with your own records.
5. Create a project, task and order. Compare their status with reports. Preview a CSV before importing. Use company,name,email,value,action,due with a future IST deadline in YYYY-MM-DD HH:mm format (1 to 500 rows). Preview does not create leads.

### Optional services

Lead imports use a local Python worker with pandas (see backend/requirements.txt). Set PYTHON_BIN if python is not on PATH. Notification email requires MAIL_ENABLED=true, SMTP_URL, MAIL_FROM and user opt-in. Password recovery uses SMTP settings separately. Use a controlled inbox to verify delivery before deployment.
