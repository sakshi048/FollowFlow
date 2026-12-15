# FollowFlow 360

A full-stack CRM for sales, delivery and support teams. Follow a deal from its first callback to a booked sale, then track the customer’s rollout and support tickets.

**Next.js 16 · React 19 · TypeScript · Express 5 · PostgreSQL · Prisma · Python**

[**Try the interactive demo**](https://followflow360.onrender.com/demo) · [Workspace sign-in](https://followflow360.onrender.com/login)

[![Launch the guided demo from the Admin dashboard showing seven open deals and the overdue Juniper Bay Foods review](docs/screenshots/demo-dashboard.png)](https://followflow360.onrender.com/demo)

## Try a workflow

The demo opens with fictional records and five role views. No account is required. Changes stay in the browser until you refresh or select **Reset demo**. The signed-in workspace uses PostgreSQL and requires an invitation.

Select **Next role** in the guided tour to follow the steps below. You can also switch roles directly from the sidebar.

1. **Admin** — Find the overdue Juniper Bay Foods deal worth ₹1,80,000.
2. **Sales Executive** — Mark it won and watch the booking target move from 58% to 94%.
3. **Project Member** — Submit *Validate duplicate contacts* for review.
4. **Manager** — Approve the same task and check Cedarline’s progress.
5. **Support Executive** — Resolve *Singapore portal access*. Select **Back to Admin** to see two open tickets and ₹4,70,000 booked.

[Dashboards](#screenshots) · [Engineering decisions](#engineering-decisions) · [Run locally](#quick-start) · [Architecture](docs/architecture.md) · [API](docs/api.md) · [CI workflow](.github/workflows/ci.yml)

## Screenshots

<details>
<summary>View the five signed-in dashboards and sales pipeline</summary>

**Admin · Which deals need attention today?**

[![Admin dashboard showing seven active leads and ₹1.8 lakh at risk from one overdue follow-up](docs/screenshots/admin-dashboard.png)](docs/screenshots/admin-dashboard.png)

In this fictional workspace, seven open deals are worth **₹7,90,000**. One overdue follow-up puts **₹1,80,000** of that pipeline at risk. The two won deals account for **₹2,90,000** in bookings.

### Four views of the same work

| Manager · Review team workload and approve tasks | Sales Executive · Track deals and targets |
| --- | --- |
| [![Manager dashboard showing six team tasks and a migration sample awaiting approval](docs/screenshots/manager-dashboard.png)](docs/screenshots/manager-dashboard.png) | [![Sales dashboard showing two wins and 58% of the monthly booking target reached](docs/screenshots/sales-dashboard.png)](docs/screenshots/sales-dashboard.png) |
| **Support Executive · Prioritize tickets by deadline** | **Project Member · Track delivery and submit work for review** |
| [![Support dashboard with three open tickets and two resolved within SLA](docs/screenshots/support-dashboard.png)](docs/screenshots/support-dashboard.png) | [![Project dashboard showing two of five tasks complete across Mumbai and Singapore projects](docs/screenshots/project-dashboard.png)](docs/screenshots/project-dashboard.png) |

Select a screenshot to view it at full size.

- **Sales to management.** Juniper Bay Foods has an overdue pricing review. Sales sees the next action, the manager sees the owner and Admin sees the value at risk.
- **Project delivery to management.** The project member has submitted *Review migration sample*. The same task appears in the manager’s review queue with options to approve or return it.

### Sales pipeline

[![Sales pipeline showing ten fictional leads across seven stages, including two wins and one loss](docs/screenshots/sales-pipeline.jpeg)](docs/screenshots/sales-pipeline.jpeg)

</details>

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

## Engineering decisions

| Challenge | Implementation |
| --- | --- |
| Keep a sale and its customer in sync | [Lead conversion](backend/src/workspace.ts) records the booking, creates the customer, transfers proposals and cancels the pending follow-up in one transaction. |
| Handle two edits to the same lead | The update checks the submitted revision. A stale write rolls back the transaction. |
| Give each role the right view | [Shared role definitions](shared/index.mjs) drive navigation. The API checks permissions and ownership or team scope for each request. |
| Preserve support history | [Ticket reporting](backend/src/support.ts) tracks response and resolution deadlines across reopened cases. |
| Preview imports before writing | [Python and pandas](backend/etl.py) normalize CSV rows and report validation errors. The [API](backend/src/analytics.ts) handles confirmation. |

## System architecture

<p align="center"><a href="docs/images/architecture.png"><img src="docs/images/architecture.png" width="560" alt="Role dashboards use Next.js to reach Express, which coordinates PostgreSQL, Python workers and notifications"></a></p>

Next.js forwards requests under `/api/v1` to Express. Prisma handles PostgreSQL transactions. Express calls Python workers for CSV processing and analytics.

[Explore the data model and dashboard calculations](docs/architecture.md) · [Browse endpoints and CSV examples](docs/api.md)

## Quick start

Use Node.js 22.17 or later, npm, PostgreSQL and Python 3.11. Follow the [setup guide](docs/setup.md) to install dependencies, configure the database and generate the Prisma client.

| Workspace | What to expect |
| --- | --- |
| [Default workspace](docs/setup.md#default-workspace) | Create the first administrator, invite employees and manage your own records. |
| [Analytics demo](docs/setup.md#local-analytics-demo) | Explore five roles with ten fictional leads, seven customers and six completed months of bookings. |

The screenshots show a pipeline with all seven stages. The separate analytics demo has three open deals and seven wins so you can inspect a **₹1,70,000 forecast**. It uses the average of the last three complete months once six consecutive months have positive bookings.

Run one workspace at a time. Both use ports 3000 and 4100. [Resolve a port conflict](docs/setup.md#port-conflicts).

## Testing

After setup, run these checks from the repository root.

```powershell
npm run check
npm test
npm run build -w frontend
```

The [CI workflow](.github/workflows/ci.yml) also runs Python tests, renders role-specific screens, checks production routes and exercises API workflows against PostgreSQL.

[Integration and smoke tests](docs/setup.md#testing) · [Manual acceptance tests](docs/testing.md) · [Demo data tests](tests/demo.test.js)

## Deployment

One [Docker image](Dockerfile) runs Next.js, Express and Python analytics on Render. Supabase hosts PostgreSQL in Singapore. The [deployment guide](docs/deployment.md) covers migrations, first sign-in, health checks and rollback.

<details>
<summary>Product documentation</summary>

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

[Requirements](docs/SRS.md) · [Original design](docs/design.md) · [Screen specifications](docs/screens.md)

</details>

## Author

Maintained by [Sakshi Gharat](https://github.com/sakshi048).
