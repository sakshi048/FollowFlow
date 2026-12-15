# FollowFlow 360

![Next.js](https://img.shields.io/badge/Next.js-16-161616?logo=nextdotjs)
![React](https://img.shields.io/badge/React-19-15354A?logo=react)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white)
![Node.js](https://img.shields.io/badge/Node.js-286331?logo=nodedotjs&logoColor=white)
![Express](https://img.shields.io/badge/Express-5-303030?logo=express)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-336791?logo=postgresql&logoColor=white)
![Prisma](https://img.shields.io/badge/Prisma-6-263B50?logo=prisma)
![Python](https://img.shields.io/badge/Python-306998?logo=python&logoColor=white)
![pandas](https://img.shields.io/badge/pandas-150458?logo=pandas)
![Docker](https://img.shields.io/badge/Docker-086AD8?logo=docker&logoColor=white)

FollowFlow 360 is a full-stack CRM that helps teams track **who owns each opportunity, what happens next and when it is due**. Five role-based dashboards connect sales follow-ups, customer support, project delivery and reporting.

[Overview](#problem-statement) · [Screenshots](#screenshots) · [Workflows](#business-workflows) · [Architecture](#system-architecture) · [Analytics](#analytics) · [API](#api-reference) · [Quick start](#quick-start) · [Deployment](#deployment)

## Problem statement

When leads, reminders and proposals live in separate spreadsheets and inboxes, a missed callback can go unnoticed until a deal goes cold. Managers also need to distinguish pipeline value at risk from revenue already booked.

## Proposed solution

Each lead starts with an owner and a dated action. The workspace flags overdue work, routes approvals and records the outcome so the team can trace a booking back to the original lead.

<p align="center"><a href="docs/images/solution.png"><img src="docs/images/solution.png" width="480" alt="Six steps from lead capture and assignment through follow-up, proposal review, closure and reporting"></a></p>

## Screenshots

Five roles share the same fictional records. Select any screenshot to open it at full size.

**Admin · Monitor bookings, overdue follow-ups and support deadlines**

[![Admin dashboard showing seven active leads and ₹1.8 lakh at risk from one overdue follow-up](docs/screenshots/admin-dashboard.png)](docs/screenshots/admin-dashboard.png)

| Manager · Review team workload and approve tasks | Sales Executive · Track deals and targets |
| --- | --- |
| [![Manager dashboard showing six team tasks and a migration sample awaiting approval](docs/screenshots/manager-dashboard.png)](docs/screenshots/manager-dashboard.png) | [![Sales dashboard showing two wins and 58% of the monthly booking target reached](docs/screenshots/sales-dashboard.png)](docs/screenshots/sales-dashboard.png) |
| **Support Executive · Prioritize tickets by deadline** | **Project Member · Track delivery and submit work for review** |
| [![Support dashboard with three open tickets and two resolved within SLA](docs/screenshots/support-dashboard.png)](docs/screenshots/support-dashboard.png) | [![Project dashboard showing two of five tasks complete across Mumbai and Singapore projects](docs/screenshots/project-dashboard.png)](docs/screenshots/project-dashboard.png) |

### Sales pipeline

Of ten leads, seven remain open with a combined value of ₹7,90,000. The team won two deals worth ₹2,90,000 and lost one worth ₹70,000.

[![Sales pipeline showing ten fictional leads across seven stages, including two wins and one loss](docs/screenshots/sales-pipeline.jpeg)](docs/screenshots/sales-pipeline.jpeg)

<details>
<summary>Explore proposals, project delivery, support and permissions</summary>

| Sales · Review quotes before sending | Projects · Track work awaiting approval |
| --- | --- |
| [![Five proposals with one in review, two sent and two accepted](docs/screenshots/proposals.jpeg)](docs/screenshots/proposals.jpeg) | [![Five assigned tasks across Mumbai and Singapore projects](docs/screenshots/tasks.jpeg)](docs/screenshots/tasks.jpeg) |
| **Support · Prioritize the ticket queue** | **SLA · Check the next deadline** |
| [![Tickets showing priority, status and the next action](docs/screenshots/tickets.jpeg)](docs/screenshots/tickets.jpeg) | [![Three unresolved tickets in deadline order and two resolved within SLA](docs/screenshots/sla.jpeg)](docs/screenshots/sla.jpeg) |

**Administration · Configure manager permissions**

[![Manager permissions for sales, support, operations and reporting](docs/screenshots/permissions.jpeg)](docs/screenshots/permissions.jpeg)

</details>

## Application tour

| Screen | What you can do |
| --- | --- |
| My Day & Calendar | Plan personal events and review assigned deadlines in IST |
| Leads & Sales Pipeline | Filter the list by owner or stage, then switch to the board to track deals |
| Customers, Contacts & Proposals | Maintain customer records, add contacts and review itemized quotes |
| Service Desk | Assign tickets, add notes and monitor response and resolution deadlines |
| Operations | Track project progress, review tasks and manage orders |
| Reports | Compare booked sales, pipeline exposure and employee performance |
| Administration | Invite employees, adjust permissions and inspect audit history |

### Five role-based dashboards


| Role | Primary responsibilities |
| --- | --- |
| Admin | Invite employees, configure permissions and SLA policies, transfer work and review audit logs |
| Manager | Assign work, review proposals and tasks, set targets and handle team escalations |
| Sales Executive | Manage leads, follow-ups, customers, contacts and proposals |
| Support Executive | Handle tickets, track response and resolution deadlines, reopen cases and consult the knowledge base |
| Project Member | Track assigned projects, update tasks and submit completed work for review |

Access is invitation-only. The API applies role permissions and ownership or team boundaries. Employees can use global search, notifications, My Day and Calendar to find records and plan work.

## Business workflows

| Workflow | Rules and outcomes |
| --- | --- |
| Lead conversion | New → Contacted → Qualified → Proposal Sent → Negotiation → Won. A win creates a linked customer and booking, then cancels pending follow-ups. A loss requires a reason. |
| Proposal review | Submit a draft for review. A reviewer can return it for changes or approve it. Marking it sent logs the action without sending an email. |
| Employee access | An administrator issues a single-use invitation. The employee sets a password. When deactivating an account, transfer its open work and revoke active sessions. |
| Ticket resolution | Priority determines response and resolution deadlines. Reopening a resolved ticket starts a new SLA cycle. |
| Task delivery | A project member starts an assigned task and submits it for review. The manager approves it or returns it for changes. |

## System architecture

<p align="center"><a href="docs/images/architecture.png"><img src="docs/images/architecture.png" width="560" alt="Role dashboards use Next.js to reach Express, which coordinates PostgreSQL, Python workers and notifications"></a></p>

- **Request flow.** Next.js forwards `/api/v1` to Express. The API checks the session, permissions and record scope before reading or writing business data through Prisma.
- **Data processing.** Express passes CSV or JSON to local Python workers and receives structured results. The API controls database writes and import confirmation.
- **Background jobs.** While Express runs, the scheduler checks deadlines every minute. If an owner has no assigned manager, administrators receive the escalation.

## Tech stack

| Layer | Technology | Purpose |
| --- | --- | --- |
| Web | Next.js 16 App Router, React 19, TypeScript | Routing, dashboards and forms |
| Interface | Tailwind CSS 4, Lucide, Recharts | Responsive layouts, icons and interactive charts |
| Server state | TanStack Query | Fetching and refreshing API data |
| Backend | Node.js, Express 5, Zod | REST endpoints, business rules and validation |
| Authentication | JWT, HTTP-only cookies, bcrypt | Session handling and password hashing |
| Persistence | PostgreSQL, Prisma ORM 6 | Relational storage, transactions and migrations |
| Analytics | Python, pandas | CSV preparation, scoring and reporting |
| Delivery | Docker, npm workspaces, Nodemailer | Application packaging, shared scripts and optional email |

## Database design

| Domain | Prisma models | Relationship |
| --- | --- | --- |
| Identity | `User`, `Session`, `Alert`, `Audit` | Users sign in through sessions, receive alerts and leave an audit history |
| Sales | `Lead`, `FollowUp`, `Customer`, `CustomerContact` | Leads accumulate follow-ups and can convert into customers with multiple contacts |
| Quotes | `Proposal`, `QuoteLine` | A proposal belongs to a lead or customer and contains priced line items |
| Operations | `Work`, `PlannerItem` | Business assignments and personal calendar entries are stored separately |
| Support | `Ticket`, `SlaPolicy` | Priority policies determine ticket deadlines |
| Reporting | `ImportJob`, `SalesTarget`, `DailyReport` | Import history, sales goals and daily snapshots support reporting |

See the [Prisma schema](backend/prisma/schema.prisma) for fields and constraints.

## Analytics

<p align="center"><a href="docs/images/analytics.png"><img src="docs/images/analytics.png" width="480" alt="Lead CSV validation, preview, confirmed import and analytics"></a></p>

| Capability | How it works |
| --- | --- |
| Lead import | [Python and pandas](backend/etl.py) normalize whitespace and email addresses, flag duplicates and report invalid rows before import |
| Customer quality | Groups potential duplicates by normalized email or phone for manual review |
| Sales risk | Flags overdue and unscheduled work and tracks lost opportunities separately from booked revenue |
| Lead scoring | Applies a rule-based score from 0 to 100 to prioritize follow-ups |
| Employee performance | Attributes work to its current owner |
| Sales trends | Shows 12 complete months of bookings and estimates the current month using the last three months once six consecutive complete months have positive bookings |

The [analytics worker](backend/insights.py) computes the reports. Set `DAILY_REPORTS=true` to save a daily administrator snapshot after 08:00 IST while the API is running.

### CSV import format

Use UTF-8, up to 400 KB and 1–500 data rows. Replace the example deadline with a future date and time in IST (`YYYY-MM-DD HH:mm`).

```csv
company,name,email,value,action,due
Example Industries,Alex Rao,alex@example.org,75000,Schedule demo,2030-01-15 14:30
```

Previewing the file leaves the database unchanged. Review the row errors before confirming the import.

## API reference

All paths below are relative to `/api/v1`. The tables cover common workflows. Authenticated requests use session cookies, and permission checks apply to the requested records.

| Method | Path | Purpose | Access |
| --- | --- | --- | --- |
| GET | `/health` | Check PostgreSQL connectivity | Public |
| POST | `/auth/accept-invite` | Set the first password | Valid invitation |
| POST | `/auth/login` | Start a session | Active account |
| GET | `/auth/me` | Return the current user and unread alert count | Signed in |
| GET | `/dashboard/admin` | Load the business overview | Admin |
| GET | `/search?q=Acme` | Find matching records | Scoped by module |
| GET | `/leads?mode=board` | Load the sales pipeline | Read leads |
| POST | `/leads` | Create a lead and its first action | Create leads |
| GET | `/insights` | Calculate analytics for accessible records | Read reports |

<details>
<summary>More endpoints by module</summary>

| Method | Path | Purpose | Access |
| --- | --- | --- | --- |
| POST | `/auth/refresh` | Renew a session | Valid refresh session |
| POST | `/auth/logout` | End the session | Signed in |
| POST | `/manage/users` | Invite an employee | Admin |
| GET | `/audit-logs` | Review activity history | Read audit |
| PUT | `/manage/policies/:priority` | Configure SLA deadlines | Admin |
| PATCH | `/leads/:id` | Update a lead or change its stage | Action-specific grants |
| GET | `/crm/contacts` | List customer contacts | Contact read access |
| POST | `/crm/proposals` | Create, revise or review a proposal | Action-specific grants |
| GET | `/records/:kind` | List records such as tickets, tasks or orders | Module read access |
| POST | `/records/:kind` | Create or update a record | Module write access |
| GET | `/tickets/:id/notes` | Read notes for a ticket | Ticket access |
| POST | `/imports/leads` | Preview CSV data with `commit: false` or import with `commit: true` | Admin |
| GET | `/imports/jobs` | Review recent imports | Admin |
| GET | `/reports` | Load scoped business reports | Read reports |

</details>

<details>
<summary>Example request and response</summary>

With the development server running, check the database connection through the same origin as the frontend.

```powershell
Invoke-RestMethod http://localhost:3000/api/v1/health
```

A successful request returns HTTP 200 with the following JSON.

```json
{ "database": "connected" }
```

</details>

## Access control

Public registration is disabled. Administrators issue invitations and manage permissions. The API checks role grants alongside ownership and team scope. A signed-in user can only search records within their permitted modules and scope.

## Repository structure

| Path | Contents |
| --- | --- |
| [frontend/](frontend/) | Next.js pages, workspace components and rendering checks |
| [backend/src/](backend/src/) | Express routes, authorization and business workflows |
| [backend/prisma/](backend/prisma/) | PostgreSQL schema and migrations |
| [shared/](shared/) | Definitions shared by frontend and backend |
| [tests/](tests/) | Automated checks and [CSV import fixtures](tests/fixtures/imports/) |
| [docs/](docs/) | Requirements, design references and deployment instructions |
| [serve.mjs](serve.mjs) | Production launcher for Next.js and Express |

## Quick start

<p align="center"><a href="docs/images/quick-start.png"><img src="docs/images/quick-start.png" width="480" alt="Local setup from cloning the repository to starting the workspace"></a></p>

Use PowerShell with Git, Node.js 22.17 or later, npm, PostgreSQL and Python 3.11. The commands assume the Windows Python launcher is available.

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

Copy the [environment template](backend/.env.example) and generate a private signing key.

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

### 3. Apply migrations

```powershell
npm run db:generate
Push-Location backend
npx --no-install prisma migrate deploy
Pop-Location
```

Use the [Prisma schema](backend/prisma/schema.prisma) and [migration history](backend/prisma/migrations/) as the database source of truth. The earlier `docs/schema.sql` is a design draft. Never apply it to the Prisma database. Stop if prompted to reset an existing database.

### 4. Create the first administrator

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

### Local analytics demo

The [showcase seed](backend/seed-dashboard.mjs) uses a separate PostgreSQL schema named `followflow_showcase`. It keeps the default workspace and the screenshot dataset separate. Set `LOCAL_DEMO=true` and a private `DEMO_PASSWORD` of at least 14 characters in the local backend environment. Use a local database named `FollowFlow` and a database role that can create schemas. Stop the regular dev servers first.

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

## Testing

The [CI workflow](.github/workflows/ci.yml) runs on pushes and pull requests. It checks TypeScript, Node and Python tests, frontend rendering, the production build and smoke tests, then runs the API verifier in test and production modes. The SQL design checks use a separate database.

See the [manual acceptance guide](docs/testing.md) to prepare dated CSV samples and verify workflows across all five roles.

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

## Deployment

The proposed Render setup uses a single Docker web service and a managed PostgreSQL database. The [Dockerfile](Dockerfile) packages both JavaScript applications and the Python workers. Keep a single instance while scheduled jobs run inside Express.

Follow the [deployment guide](docs/deployment.md) for the Docker build, database migrations, first administrator and staging checks. Use a separate production database, an HTTPS application origin and fresh secrets.

Password recovery requires `SMTP_URL` and `MAIL_FROM`. Email notifications also require `MAIL_ENABLED=true` and individual opt-in. Verify delivery with a controlled inbox before rollout.

## Project documentation

[Requirements](docs/SRS.md) · [Design notes](docs/design.md) · [Screen specifications](docs/screens.md) · [Deployment guide](docs/deployment.md)

## Author

Maintained by [Sakshi Gharat](https://github.com/sakshi048).
