# API reference

[FollowFlow 360](../README.md) · [Setup](setup.md) · [Architecture](architecture.md) · [API](api.md)

All paths below are relative to `/api/v1`. The tables cover common workflows. Authenticated requests use session cookies, and permission checks apply to the requested records.

| Method | Path | Purpose | Access |
| --- | --- | --- | --- |
| GET | `/ping` | Check API liveness without querying PostgreSQL | Public |
| GET | `/health` | Check PostgreSQL connectivity | Public |
| POST | `/auth/accept-invite` | Set the first password | Valid invitation |
| POST | `/auth/login` | Start a session | Active account |
| GET | `/auth/me` | Return the current user and unread alert count | Signed in |
| GET | `/dashboard/admin` | Load the business overview | Admin |
| GET | `/search?q=Acme` | Find matching records | Scoped by module |
| GET | `/leads?mode=board` | Load the sales pipeline | Read leads |
| POST | `/leads` | Create a lead and its first action | Create leads |
| GET | `/insights` | Calculate analytics for accessible records | Read reports |

## Additional endpoints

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

## Check the connection

With the development server running, check the database connection through the same origin as the frontend.

```powershell
Invoke-RestMethod http://localhost:3000/api/v1/health
```

A successful request returns HTTP 200 with the following JSON.

```json
{ "database": "connected" }
```

## CSV import format

Use UTF-8, up to 400 KB and 1–500 data rows. Replace the example deadline with a future date and time in IST (`YYYY-MM-DD HH:mm`).

```csv
company,name,email,value,action,due
Example Industries,Alex Rao,alex@example.org,75000,Schedule demo,2030-01-15 14:30
```

Previewing the file leaves the database unchanged. Review the row errors before confirming the import.

[CSV samples and validation cases](testing.md#prepare-csv-samples)
