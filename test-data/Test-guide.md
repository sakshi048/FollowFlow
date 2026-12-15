# FollowFlow 360 | Manual acceptance test

Use a local demo workspace only. No real mail delivery. Use the existing five demo logins. Leave real accounts and existing business records untouched. Record starting counts and compare changes. Dates are IST for testing on 14 December 2026. If testing later, move all valid deadlines forward before import. Leave the 2025 error date unchanged.

## 1. Access and reporting lines

- Sign in separately as Admin, Manager, Sales Executive, Support Executive and Project Member. Check the name, role, dashboard and available menu items. Refresh, sign out and use Back. Private records should require sign-in again.
- In Admin → Administration → Users check that Sales, Support and Project Member report to Manager in this demo workspace. If not, assign them before testing team views. Leave Admin separate.
- Check Admin can access Users, Sales can access Leads, Support can access Tickets and Project Member can access assigned work. Non-admin roles should not see administrator-only actions.

## 2. Import once

Admin → Analytics → Data Import. Choose Sales Executive as owner.

1. Preview preview-only.csv. Expect 6 rows, 1 valid and 5 errors. File lines 3–7 test duplicate email, invalid email, negative value, past deadline and empty action respectively. Do NOT confirm. Counts stay unchanged.
2. Preview leads.csv. Expect 10 valid rows and zero errors on first use. The preview may show only the first five. If any fail, stop and check dates and existing records.
3. Confirm leads.csv once. Expect 10 new leads, 10 pending follow-ups and ₹11,50,000 additional open value. Check Sales notifications and Admin audit history. Preview the same file again before changing records. Expect 10 duplicates. Do not confirm again.

## 3. Sales pipeline and proposals

Use Sales → CRM → Leads or Sales Pipeline. Advance one stage per save, in order.

New → Contacted → Qualified → Proposal Sent → Negotiation → Won

| Company | Stop at | Value |
| --- | --- | ---: |
| Cedarline Textiles | Qualified first, then finish the proposal below and advance to Won | ₹2,40,000 |
| Orbitlane Logistics | Contacted, then Lost | ₹90,000 |
| Juniper Bay Foods | Negotiation | ₹1,80,000 |
| Solspire Energy | Proposal Sent | ₹1,50,000 |
| Meadowark Retail | Qualified | ₹1,20,000 |
| Lakefold Labs | Qualified | ₹1,10,000 |
| Amberdock Studio | Contacted | ₹80,000 |
| Northfern Works | Contacted | ₹70,000 |
| Lumenpath Systems | New | ₹60,000 |
| Birchtrail Design | New | ₹50,000 |

- First try skipping from New to Qualified. It should be unavailable or rejected. For Orbitlane, try Lost without a reason. Then enter "Budget deferred to next financial year".
- Sales → CRM → Proposals. Link to Cedarline Textiles while still Qualified. Title "Cedarline | CRM rollout". Line 1 "Team licences" quantity 20, price 9000. Line 2 "Implementation workshop" quantity 2, price 30000. Expect ₹2,40,000.
- Sales submits for Review. Manager returns with "Clarify workshop scope". Sales revises line 2 to "On-site training workshop", resubmits and Manager approves. Sales marks Sent and moves the lead to Proposal Sent, then Negotiation. Mark the proposal Accepted. Advance the lead to Won if still open. Confirm one booking only.
- CRM → Customers → Cedarline Textiles. Verify one linked customer. CRM → Contacts → add Tara Menon, Procurement Lead, tara.cedarline@example.com, phone blank. Search for Tara and Cedarline. Refresh and verify persistence.
- Checkpoint before extra tests. Open stage counts in order are 2 / 2 / 2 / 1 / 1. Active leads +8, open pipeline +₹8,20,000, booked +₹2,40,000, lost +₹90,000, pending follow-ups +8. The won and lost leads should have no pending follow-up. Check Admin, Manager and Sales with matching filters. Do not expect historical trends or a forecast from one day of data.

## 4. Service desk

Admin creates all three tickets with customer Cedarline Textiles, owner Support Executive and status Open. Use the default priority policies.

| Subject | Type | Priority | Description | Next action |
| --- | --- | --- | --- | --- |
| Invoice export stops at 80% | Technical Support | High | December invoice export stalls on the final step. | Collect export timestamps |
| Add finance viewer | Access Request | Medium | Finance needs read-only access to monthly invoices. | Confirm approver |
| Incorrect billing address | Complaint | Low | The invoice still shows the previous branch address. | Request corrected address |

Support moves the first ticket to Assigned → In Progress. Add note "Reproduced with December invoices". Try resolving without a summary, then resolve with "Regenerated the export and verified totals". Reopen with next action "Verify the next scheduled export". Check fresh SLA deadlines and the new cycle. Move it to Assigned → In Progress again. Leave the second Assigned and third Open. Expect three unresolved tickets, one in each status. Check the SLA view against configured policy times. A real breach requires elapsed time.

## 5. Operations

Use Admin for assignment. Select Cedarline Textiles where a customer is requested. Use 0 for optional amounts on tasks and projects.

- Project "Cedarline CRM rollout" • Project Member • Planning → In Progress • 24 Dec 2026 17:00.
- Link both tasks to this project. Owner Project Member, initial status To Do. "Map customer fields" due 17 Dec 2026 15:00. "Validate imported contacts" due 18 Dec 2026 16:00.
- Project Member starts the first task and sends it to Review. Manager returns it with "Include the billing contact". Resubmit for approval. Manager approves to Done. Start the second task. Verify one Done and one In Progress. Completing the project should be blocked until all tasks are Done.
- Order "Cedarline onboarding package" • Admin as owner • ₹2,40,000 • 22 Dec 2026 12:00 • Received → Confirmed. Verify the order is listed separately from the sales booking.

## 6. Planner, reports and screenshots

- Sales → My Day. Create an Event "Cedarline onboarding call" 15 Dec 2026 15:00, 30 minutes, high priority. Add Task "Prepare rollout checklist" 15 Dec 2026 16:00 and Note "Finance contact confirmed" 15 Dec 2026 16:30. Select 15 Dec in My Day and Calendar. Toggle the task, refresh and verify its state.
- Check Sales search, one notification read/unread change, filters and clear filters. Export leads where permitted. Compare the exported rows with the applied filters. Admin → Analytics → Reports. Select December 2026 including the actual booking date. Compare with the checkpoint. Distinguish orders from bookings.
- Capture at 100% zoom, consistent window size, sidebar expanded. Check a narrow window separately for clipped actions and horizontal scrolling. Use app content only. Suggested PNG names below.

01-login.png (empty fields), 02-admin.png, 03-manager.png, 04-sales.png, 05-pipeline.png, 06-proposal.png, 07-support.png, 08-project.png, 09-my-day.png, 10-analytics.png.

Use fictional data only. Exclude browser tabs, personal email addresses, password autofill, invitation URLs, tokens, local paths and private notifications. Mark the gallery as demo data. Keep failure screenshots private for troubleshooting.

## 7. Additional tests after screenshots

- Manual lead creation as Sales. Name Lina Bose, company Driftleaf Media, lina.driftleaf@example.com, phone blank, source Website, priority High, value 35000, notes "Two-branch pilot", action "Confirm pilot dates". Try yesterday first. Then use 5 minutes from now. Check that only the valid submission creates a lead. After the deadline, refresh after the next scheduler cycles. Verify overdue status and check escalation recipients under your configured rules. Complete the follow-up with Interested, action "Send pilot outline", due tomorrow at 15:00 IST. The previous action should be complete.
- Optional disposable employee in local demo only. Admin invites Maya Rao, maya.qa@example.com, Sales Executive, reports to Manager. Use the private invitation once, set a unique test password, then check link reuse fails. Assign Driftleaf to Maya. Deactivate only Maya and transfer open work to Sales Executive. Verify new ownership, disabled access and audit entry. Never deactivate the five demo users.
- For each failure record the role, page, steps, expected result, actual result and a cropped screenshot. Mark untested steps as pending.
