# FollowFlow 360
Connect. Automate. Analyze. Resolve.

A CRM and service desk for teams that need to know who owns the next action, when it is due, and how much open business needs attention.

**Day 1 · Design baseline** | [Requirements](docs/SRS.md) · [Architecture and data model](docs/design.md) · [PostgreSQL draft](docs/schema.sql)

## Walk through the prototype
Download or clone this repository and open [wireframes.html](docs/wireframes.html) in a browser. No installation or account required. The example records live in memory. Reload to start over.

1. Compare pipeline value with overdue exposure. Open My Day and reschedule the oldest lead.
2. Add a lead, move it through Pipeline and mark it Won. Check Customers and Audit logs.
3. Resolve a ticket and check the required summary.

## Build sequence
Use a feature branch for each change. Link the pull request to a requirement and include test evidence. Run `node --test` with Node 22 for design checks. PostgreSQL checks run separately in GitHub Actions.

| Target | Deliverable | Exit check |
|---|---|---|
| Days 2–3 | Next.js, Express, Prisma, PostgreSQL, synthetic seed | Health check and reproducible migrations on an empty DB |
| Days 4–6 | Sessions, permissions, overview | Two sales accounts see different records and totals |
| Days 7–10 | Leads and pipeline | Invalid edits leave data unchanged |
| Days 11–14 | Escalation, conversion, audit and first deployment | Retry a job and a conversion without duplicates |
| Days 15–18 | Customer history, tickets and SLA | Resolve and reopen with history intact |
| Days 19–25 | Python import, analytics, quotations, order intake | Review rejected rows and replay an order |
| Days 26–30 | Performance, CI, deployment and demo | Test clean install and record the five-minute walkthrough |

The first deployment is a CRM milestone. The P0 release also requires basic ticket management. No production backend or credentials are included.
See the [screen map](docs/screens.md) for additional layouts and error states.
