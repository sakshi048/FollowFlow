# System and database design
## Target architecture
```mermaid
flowchart LR
  W[Next.js · React · TypeScript] -->|REST /api/v1| A[Express modular monolith]
  J[Node-cron] --> A
  A --> P[Prisma] --> D[(PostgreSQL)]
  A -->|Approved fields only| F[FastAPI · Pandas]
  A --> M[Nodemailer]
  A --> C[Cloudinary]
  S[Demo store] -->|Signed orders| A
```

Next.js owns presentation. TanStack Query caches server responses. Redux Toolkit holds shared UI state. Express checks identity, scope and payload before invoking domain operations. Only Express writes business data. Python returns previews and aggregates. Keep PostgreSQL authoritative if a later Redis cache expires or fails.

## Initial relationships
```mermaid
erDiagram
 USERS o|--o{ USERS : manages
 USERS ||--o{ USER_ROLES : holds
 ROLES ||--o{ USER_ROLES : grants
 ROLES ||--o{ ROLE_PERMISSIONS : includes
 PERMISSIONS ||--o{ ROLE_PERMISSIONS : defines
 USERS ||--o{ TOKENS : owns
 USERS ||--o{ LEADS : owns
 LEADS ||--o{ FOLLOW_UPS : schedules
 USERS ||--o{ FOLLOW_UPS : performs
 LEADS ||--o{ NOTES : has
 USERS ||--o{ NOTES : writes
 LEADS o|--o| CUSTOMERS : converts
 USERS ||--o{ CUSTOMERS : owns
 CUSTOMERS o|--o{ TICKETS : raises
 USERS ||--o{ TICKETS : handles
 TICKETS ||--o{ TICKET_COMMENTS : contains
 USERS ||--o{ TICKET_COMMENTS : writes
 USERS ||--o{ NOTIFICATIONS : receives
 USERS o|--o{ AUDIT_LOGS : acts
```

[SQL reference](schema.sql) defines names, keys, indexes and constraints. Use reviewed Prisma migrations per module, with custom SQL for deferred triggers and partial indexes. The draft combines reset and refresh metadata with a purpose discriminator. Always filter tokens by purpose. Stage checks and source text can move to lookup tables when editable. Audit records double as the activity timeline. A null actor means automation.

## Transaction boundaries
- **Create** — POST /api/v1/leads writes the lead, first pending follow-up and audit entry before commit. Reject inactive owners. The partial index limits pending actions to one and deferred checks require exactly one matching action for active leads.
- **Complete** — PATCH /api/v1/follow-ups/:id/complete locks the parent lead first, then verifies the pending ID and owner. Complete and replace in one transaction. Use the same lock order for reassignment, archive and scheduled scans. Return 409 for stale edits.
- **Convert** — POST /api/v1/leads/:id/convert checks scope, locks the lead, rejects closed records, sets Won, cancels pending work, inserts the customer and audit entry. Route all Won transitions through this operation. A unique converted lead ID prevents duplicate customers.
- **Alert** — Insert with ON CONFLICT DO NOTHING. Use recipient plus a stable key such as follow-up/42/manager-48h or ticket/9/cycle-2/response-breach. Recheck current state before dispatch. Start a new SLA cycle on reopening.
- **Resolve** — PATCH /api/v1/tickets/:id/status stores the summary, timestamp and redacted audit diff. Preserve previous summaries in history. Restrict audit writes to inserts for the runtime database role.

## Later migrations
| Module | Relationships and constraints |
|---|---|
| Customer and quote | Customer 1:N contacts. Proposal references lead or customer and owns line items with positive quantity and nonnegative price. |
| Service | Priority selects a versioned SLA policy. Each ticket has many cycles with frozen deadlines. Articles link to related resolutions. |
| Import | Job owns row errors keyed by job, row and code. Commit approved rows through the lead service. |
| Store | Unique external event and order IDs. Order owns items and links to customer or lead. |
| Operations | Customer owns projects, users join via project members, project owns tasks and tasks own comments. |
| Shared | Attachments reference an authorized parent. Preferences are unique per user. |

The 34 planned tables are a backlog. This first design uses 14 tables.
