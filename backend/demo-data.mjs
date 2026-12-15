import { randomUUID } from 'node:crypto'
import { istDay, istMonth, istMonthBounds } from '../shared/index.mjs'

const minute = 60_000
const day = 1440 * minute
const accounts = [
  ['Kaveri Mills', 'Aditi Rao', 'Pune', 85000, 'Invoice export'],
  ['Briar Harbour', 'James Ellis', 'London', 120000, 'Partner portal'],
  ['Sahyadri Foods', 'Rohan Shah', 'Nashik', 95000, 'Retail onboarding'],
  ['Elmbach Studio', 'Lena Weiss', 'Berlin', 165000, 'Design review'],
  ['Lotus Freight', 'Priya Nair', 'Chennai', 135000, 'Dispatch tracking'],
  ['Birchtrail Design', 'Mei Tan', 'Singapore', 210000, 'Client portal'],
  ['Cedarline Textiles', 'Aanya Shah', 'Mumbai', 240000, 'CRM rollout'],
  ['Orbitlane Logistics', 'Omar Ali', 'Dubai', 90000, 'Shipment tracking'],
  ['Solspire Energy', 'Arjun Rao', 'Jaipur', 150000, 'Field sales'],
  ['Juniper Bay Foods', 'Sofia Cruz', 'Madrid', 180000, 'Distributor onboarding'],
]

export function demoData(now, owners, policies) {
  const { Admin, Sales, Support, Project, Manager } = owners
  const month = istMonth(now)
  const { start } = istMonthBounds(month)
  const today = new Date(istDay(now) + 'T00:00:00+05:30')
  const at = (days, hour) => new Date(+today + days * day + hour * 60 * minute)
  const ago = minutes => new Date(+now - minutes * minute)
  const data = {
    lead: [], followUp: [], customer: [], customerContact: [], proposal: [], quoteLine: [],
    ticket: [], work: [], plannerItem: [], audit: [], alert: [],
    salesTarget: [{ ownerId: Sales, month, amount: 500000, deals: 3 }],
  }

  // Use calendar months so February and year changes never leave a gap.
  const [year, number] = month.split('-').map(Number)
  const open = [
    ['Qualified', 'Confirm warehouse integration', 1, 'Interested'],
    ['Proposal Sent', 'Review the solar rollout quote', 0, 'Proposal Requested'],
    ['Negotiation', 'Review distributor pricing', -1, 'Meeting Scheduled'],
  ]
  for (const [i, [company, name, city, value, service]] of accounts.entries()) {
    const leadId = randomUUID()
    const wonAt = i < 6 ? new Date(Date.UTC(year, number - 1 + i - 6, 18, 6))
      : i === 6 ? new Date(Math.max(+start, +ago(120))) : null
    const created = wonAt ? new Date(+wonAt - 8 * day) : at(-i, 10)
    const email = name.toLowerCase().replace(' ', '.') + '@example.test'
    const title = city + ' · ' + service
    const stage = wonAt ? 'Won' : open[i - 7][0]
    data.lead.push({
      id: leadId, company, name, email, value, created, stage, ownerId: Sales,
      wonAt, booked: wonAt ? value : null, notes: title,
      source: ['Website', 'Referral', 'Webinar', 'CSV'][i % 4],
      priority: i >= 8 ? 'High' : 'Medium',
    })
    if (wonAt) {
      const customerId = randomUUID()
      data.customer.push({ id: customerId, leadId, company, name, email, ownerId: Sales, created: wonAt })
      data.customerContact.push({ customerId, name, email, phone: '', job: 'Operations lead' })
      data.work.push({
        id: randomUUID(), kind: 'orders', title, amount: value, customerId, ownerId: Manager,
        status: i < 5 ? 'Completed' : 'Confirmed', due: i < 5 ? new Date(+wonAt + 5 * day) : at(6, 17),
      })
    } else {
      const [, action, days, outcome] = open[i - 7]
      const link = { leadId, ownerId: Sales }
      data.followUp.push(
        { ...link, action: 'Discuss rollout scope', due: at(-4, 10), completed: at(-4, 10), outcome },
        { ...link, action, due: at(days, 15) },
      )
    }
    const proposalId = randomUUID()
    const status = wonAt ? 'Accepted' : i === 7 ? 'Review' : 'Sent'
    data.proposal.push({ id: proposalId, leadId, title, status, created: new Date(+created + 3 * day) })
    data.quoteLine.push({ proposalId, position: 0, description: service, quantity: 1, price: value })
  }

  const cases = [
    [0, 'Invoice export stalls', 'High', 'Closed', 13, 'Verified the exported totals'],
    [1, 'Billing contact update', 'Medium', 'Resolved', 9, 'Confirmed the new billing contact'],
    [3, 'Design preview is blank', 'High', 'Resolved', 6, 'Rebuilt the preview'],
    [4, 'Dispatch report missing', 'Low', 'Closed', 3, 'Restored the saved filter'],
    [5, 'Portal invitation expired', 'High', 'In Progress', 0, 'Confirm access with Mei'],
    [2, 'Retail training request', 'Medium', 'Assigned', 0, 'Check available training dates'],
    [1, 'Add a finance viewer', 'Low', 'Open', 0, 'Confirm the approver'],
  ]
  for (const [i, [index, subject, priority, status, days, detail]] of cases.entries()) {
    const policy = policies.find(p => p.priority === priority)
    const created = days ? at(-days, 9 + i) : ago(35 - 10 * (i - 4))
    const after = n => new Date(+created + n * minute)
    const responded = days || status === 'In Progress' ? after(10) : null
    const resolved = days ? after(55 + 25 * i) : null
    const id = randomUUID()
    data.ticket.push({
      id, customerId: data.customer[index].id, ownerId: Support, priority, status,
      subject: accounts[index][2] + ' · ' + subject, description: subject, created,
      responseDue: after(policy.responseMinutes), resolutionDue: after(policy.resolutionMinutes),
      responded, resolved, summary: resolved ? detail : null, nextAction: resolved ? null : detail,
    })
    data.audit.push({ module: 'Service Desk', entityId: id, actor: Support,
      action: subject + ' · ' + status, created: resolved || responded || created, after: { ownerId: Support, status } })
  }

  for (const [i, tasks] of [
    [['Map customer fields', 'Done'], ['Review migration sample', 'Review'], ['Validate duplicate contacts', 'In Progress']],
    [['Confirm portal branding', 'Done'], ['Test mobile layout', 'To Do']],
    [['Verify dispatch totals', 'Done'], ['Document rollout steps', 'Done']],
  ].entries()) {
    const customerId = data.customer[6 - i].id
    const projectId = randomUUID()
    data.work.push({ id: projectId, kind: 'projects', ownerId: Project, customerId,
      title: data.proposal[6 - i].title, status: i === 2 ? 'Completed' : 'In Progress',
      due: at(i === 2 ? -2 : 7 + i, 17) })
    for (const [title, status] of tasks) {
      const id = randomUUID()
      const done = status === 'Done'
      const created = done && i ? at(-3, 10 + i) : ago(15 + data.audit.length * 3)
      data.work.push({ id, title, status, kind: 'tasks', ownerId: Project, customerId, projectId,
        due: done ? (i ? at(-3, 16) : at(0, 16)) : at(status === 'Review' ? 0 : i + 1, 16) })
      data.audit.push({ module: 'Operations', actor: Project, entityId: id,
        action: title + ' · ' + status, created, after: { ownerId: Project, status } })
    }
  }
  data.work.push({ kind: 'tasks', title: 'Confirm training seats with Sofia', ownerId: Sales,
    due: at(0, 17), status: 'In Progress' })
  for (const [ownerId, title, hour, path, message] of [
    [Admin, 'Quarterly bookings review', 10, '/dashboard', 'Review current bookings'],
    [Manager, 'Review migration sample', 11, '/tasks', 'Migration sample ready for review'],
    [Sales, 'Juniper pricing review', 14, '/pipeline', 'Review pricing with Sofia'],
    [Support, 'Portal access follow-up', 15, '/tickets', 'Check the Singapore portal invitation'],
    [Project, 'Customer migration walkthrough', 16, '/projects', 'Review Mumbai rollout milestones'],
  ]) {
    data.plannerItem.push({ ownerId, kind: 'Event', title, due: at(0, hour), minutes: 30,
      high: true, details: message })
    data.alert.push({ userId: ownerId, eventKey: 'showcase-' + ownerId, message, path, created: ago(hour) })
  }
  return data
}
