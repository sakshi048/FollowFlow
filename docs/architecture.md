# System architecture

[FollowFlow 360](../README.md) · [Setup](setup.md) · [Architecture](architecture.md) · [API](api.md)

## Request flow

<p align="center"><a href="images/architecture.png"><img src="images/architecture.png" width="560" alt="Role dashboards use Next.js to reach Express, which coordinates PostgreSQL, Python workers and notifications"></a></p>

- **Request flow.** Next.js forwards `/api/v1` to Express. The API checks the session, permissions and record scope before reading or writing business data through Prisma.
- **Data processing.** Express passes CSV or JSON to local Python workers and receives structured results. The API controls database writes and import confirmation.
- **Background jobs.** While Express runs, the scheduler checks deadlines every minute. If an owner has no assigned manager, administrators receive the escalation.

## What happens when a deal closes?

A sales executive moves a lead from **Negotiation** to **Won**. The [lead handler](../backend/src/workspace.ts) validates the transition and applies the following changes in one serializable transaction.

1. Record the win time and copy the agreed value into the booking.
2. Create a customer linked to the original lead and move its proposals to that customer.
3. Cancel the pending follow-up and update the lead using the revision the client submitted.
4. Write the before and after values to the audit log.

If another edit has changed the revision, the write fails and the transaction rolls back. This keeps the customer, booking and follow-up consistent. The [integration verifier](../backend/verify.mjs) exercises the conversion and proposal workflow.

## How the dashboards count work

| Question | Calculation | Implementation |
| --- | --- | --- |
| How much is still open? | Sum the current values of active deals. A win moves value into bookings by win month. | [Admin](../backend/src/dashboard.ts) |
| How much new business entered the pipeline? | Group lead values by creation month, including deals that later closed. | [Manager](../backend/src/manager.ts) |
| Did Sales meet the monthly target? | Compare bookings and wins with the selected month's targets. | [Sales](../backend/src/sales.ts) |
| Did Support meet both deadlines? | Check response and resolution times for each resolved cycle. Reopening starts another cycle. | [Support](../backend/src/support.ts) |
| What needs review? | Separate completed tasks from work still in progress or awaiting approval. | [Project](../backend/src/project.ts) |

Calendar boundaries use [Indian Standard Time](../shared/india.mjs). The [calendar tests](../tests/india.test.js) cover leap day and the December to January transition.

## Access control

Public registration is disabled. Administrators issue invitations and manage permissions. The API checks role grants alongside ownership and team scope. A signed-in user can only search records within their permitted modules and scope.

## Database design

| Domain | Prisma models | Relationship |
| --- | --- | --- |
| Identity | `User`, `Session`, `Alert`, `Audit` | Users sign in through sessions, receive alerts and leave an audit history |
| Sales | `Lead`, `FollowUp`, `Customer`, `CustomerContact` | Leads accumulate follow-ups and can convert into customers with multiple contacts |
| Quotes | `Proposal`, `QuoteLine` | A proposal belongs to a lead or customer and contains priced line items |
| Operations | `Work`, `PlannerItem` | Business assignments and personal calendar entries are stored separately |
| Support | `Ticket`, `SlaPolicy` | Priority policies determine ticket deadlines |
| Reporting | `ImportJob`, `SalesTarget`, `DailyReport` | Import history, sales goals and daily snapshots support reporting |

See the [Prisma schema](../backend/prisma/schema.prisma) for fields and constraints.

## Analytics

<p align="center"><a href="images/analytics.png"><img src="images/analytics.png" width="480" alt="Lead CSV validation, preview, confirmed import and analytics"></a></p>

| Capability | How it works |
| --- | --- |
| Lead import | [Python and pandas](../backend/etl.py) normalize whitespace and email addresses, flag duplicates and report invalid rows before import |
| Customer quality | Groups potential duplicates by normalized email or phone for manual review |
| Sales risk | Flags overdue and unscheduled work and tracks lost opportunities separately from booked revenue |
| Lead scoring | Applies a rule-based score from 0 to 100 to prioritize follow-ups |
| Employee performance | Attributes work to its current owner |
| Sales trends | Shows 12 complete months of bookings and estimates the current month using the last three months once six consecutive complete months have positive bookings |

The [analytics worker](../backend/insights.py) computes the reports. Set `DAILY_REPORTS=true` to save a daily administrator snapshot after 08:00 IST while the API is running.

The local analytics demo includes six completed months. Its last three monthly booking totals are ₹1,65,000, ₹1,35,000 and ₹2,10,000. Their mean is **₹1,70,000**. The current partial month stays outside the calculation.

## Deployment boundary

The [production launcher](../serve.mjs) starts Next.js on the public port and Express on loopback port 4100. The API runs the scheduler in-process. Keep one API instance until scheduled work has a single coordinator across replicas. See the [deployment guide](deployment.md).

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

## Repository structure

| Path | Contents |
| --- | --- |
| [frontend/](../frontend/) | Next.js pages, workspace components and rendering checks |
| [backend/src/](../backend/src/) | Express routes, authorization and business workflows |
| [backend/prisma/](../backend/prisma/) | PostgreSQL schema and migrations |
| [shared/](../shared/) | Definitions shared by frontend and backend |
| [tests/](../tests/) | Automated checks and [CSV import fixtures](../tests/fixtures/imports/) |
| [docs/](./) | Requirements, design references and deployment instructions |
| [serve.mjs](../serve.mjs) | Production launcher for Next.js and Express |
