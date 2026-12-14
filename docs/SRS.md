# Software requirements specification · v0.1
## Outcome and boundaries
An employee opening My Day can see the next commitment for each assigned enquiry. A manager can identify stalled opportunities, reassign work and trace the outcome. Support owns incident resolution. One organisation per installation. All demonstration data must be synthetic.

## Access contract
Apply grants on every API request, including lists, totals, exports, nested data and mutations. Deny unspecified actions. The UI hides inaccessible pages. Admin has all grants. Manager has team-wide business access and read-only business audit access. Only Admin manages accounts and grants.

| Resource | Sales | Support | Project |
|---|---|---|---|
| Leads, follow-ups, quotations | Own, no reassignment | None | None |
| Customers | Own | Linked ticket context | Linked project context |
| Tickets | None | Manage support queue | None |
| Projects | None | None | Assigned |
| Tasks, reports, notifications | Own | Own | Own |

## P0 acceptance contract
| ID | Scenario and observable result | Business rules |
|---|---|---|
| A1 | Valid active account receives short-lived JWT and rotating refresh session. Reuse of a consumed refresh token fails. Logout and deactivation revoke access. Failed login gives a generic error and repeated attempts are throttled. Reset links expire after one use. | BR-14 |
| A2 | Sales A cannot retrieve, modify or count Sales B's leads by direct URL or API. An unauthenticated request returns 401. A forbidden operation returns 403 or concealed 404. | BR-05 |
| L1 | Create or edit name, company, email, phone, source, value in INR, priority, stage, owner and next action. Reject negative value, missing active owner, blank action or missing deadline. Flag duplicate normalized email or phone for review. Public enquiries receive a configured owner and deadline or fail without a partial insert. | BR-01,02 |
| L2 | Search by name/company, filter by owner/stage, sort and page on server. Detail shows notes and chronological changes. Manager bulk assignment moves pending work atomically. Archive removes work from active views while retaining history. | BR-01,11 |
| L3 | Board and detail accept New, Contacted, Qualified, Proposal Sent, Negotiation, Won or Lost. Require a reason for Lost. Won converts once. Concurrent attempts yield one customer. Close cancels pending work. A failed move restores the card. | BR-03,04 |
| F1 | Completing a follow-up requires an outcome and, if still open, a replacement action and deadline in the same transaction. Preserve the original due time and completion time. | BR-02,07 |
| F2 | My Day shows assigned items due today plus earlier unfinished items. A scheduled scan upserts alerts according to the table below. Retries cannot duplicate a recipient's alert. Suppress stale reminders on completion, closure or transfer. | BR-06,15 |
| D1 | Overview and stage totals reflect authorized database records after each committed change. With ₹100 overdue, ₹200 future and ₹400 won, pipeline is ₹300 and exposure ₹100. | BR-05 |
| T1 | Create an incident or request with subject, priority, owner, next action and deadline. Record comments and transitions from Open through Assigned, In Progress or Waiting for Response to Resolved and Closed. Require a summary to resolve. Reopen retains prior history. | BR-10 |
| U1 | Store actor, time, entity ID, action and before/after business changes in the same transaction. Never log secrets, password hashes or tokens. No application edit/delete access to audit history. | BR-11 |

### Time and escalation
Proposed defaults for review are Asia/Kolkata business dates, continuous elapsed SLA hours and a high-value threshold of ₹1,00,000 inclusive. Store UTC instants. A due time strictly before now is overdue. Use the highest applicable escalation tier, including after downtime.

| When | Recipient and action |
|---|---|
| Due today | Owner sees My Day entry |
| Overdue and high value | Additional priority alert to owner |
| 24 to under 48 hours late | Notify owner |
| 48 to under 120 hours late | Escalate to manager |
| 120 hours or more | Recommend reassignment to manager, retain current owner |

Outcomes are Interested, Not Interested, No Response, Meeting Scheduled, Proposal Requested, Call Back Later and Deal Closed. Deal Closed follows conversion. A negative response alone does not close a lead.

### Metric definitions
Exclude archived leads. Pipeline sums open value. Exposure sums its overdue subset and represents potential business at risk. Conversion is won divided by won plus lost. Completion uses completed due actions over non-cancelled actions due in the period. Report empty denominators as unavailable. Measure first response from enquiry to first recorded outward response. Count and sum lost deals separately.

## P1 acceptance gates
- **S1 / BR-13,15** Snapshot response/resolution targets at ticket creation. Critical 30 min/4 h, High 1 h/8 h, Medium 4 h/24 h, Low 8 h/48 h. Warn before deadline and alert manager once per breached target. Measure both targets independently. Track first response and resolution timestamps.
- **I1 / BR-12** FastAPI and Pandas preview CSV row numbers, missing fields, invalid emails and duplicates against file and database. Trim fields, normalize contact keys, revalidate at commit and import approved valid rows only. Reconcile totals by mutually exclusive row outcome.
- **Q1 / BR-09** Server rejects negative prices and nonpositive quantities. Apply discount before tax, round each line to paise and sum. Two ₹100 units at 10% discount and 18% tax total ₹212.40. Track draft, sent, accepted, rejected and expired quotations with PDF and email.
- **O1 / BR-08** Verify order HMAC-SHA256 before processing. Unique event and external order IDs protect retries. Commit customer match, order, scheduled action and notification together.
- **C1** Customer history links contacts, quotes, orders, documents, projects and support activity. Reports and CSV downloads respect the same grants. Score valid email/phone +10 each, high value and response +20 each, meeting +25, proposal request +15 and repeated nonresponse −20. Clamp 0–100. Cold below 40, Warm 40–69, Hot from 70.

## Quality and release checks
Validate at the API boundary with Zod and Pydantic. Use bcrypt, hashed refresh/reset tokens, protected cookies, origin restrictions and environment secrets. Restrict uploads by size and type. Test keyboard operation, mobile layouts, both themes, loading, empty, error and retry states. Use Jest/Supertest for business and access rules, Pytest for ETL and Playwright for the walkthrough. A release needs passing CI, migrations tested on a clean database, synthetic demo access and a verified deployed walkthrough.

P2 covers projects, advanced tasks, knowledge articles and caching after measurement. Angular, Azure Pipelines and predictive models remain optional. Confirm the high-value threshold, assigned manager fallback and whether weekends count before implementing automation.
