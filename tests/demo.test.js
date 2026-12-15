const test = require('node:test')
const assert = require('node:assert/strict')

const roles = ['Admin', 'Manager', 'Sales', 'Support', 'Project']
const owners = Object.fromEntries(roles.map(role => [role, role]))
const policies = ['High', 'Medium', 'Low'].map(priority => ({
  priority, responseMinutes: 60, resolutionMinutes: 480,
}))

test('showcase has six previous IST booking months and a current win', async () => {
  const { demoData } = await import('../backend/demo-data.mjs')
  const { istMonth } = await import('../shared/index.mjs')
  for (const date of ['2026-12-31T18:30:00Z', '2028-02-29T15:00:00Z', '2026-12-15T06:00:00Z']) {
    const now = new Date(date)
    const data = demoData(now, owners, policies)
    const wins = data.lead.filter(l => l.stage === 'Won')
    assert.equal(data.lead.length, 10)
    assert.equal(wins.length, 7)
    const cursor = new Date(istMonth(now) + '-01T00:00:00Z')
    for (const lead of wins.reverse()) {
      assert.equal(istMonth(lead.wonAt), cursor.toISOString().slice(0, 7))
      assert.ok(lead.created <= lead.wonAt && lead.wonAt <= now)
      cursor.setUTCMonth(cursor.getUTCMonth() - 1)
    }
  }
})

test('showcase links sales, delivery, support and all five calendars', async () => {
  const { demoData } = await import('../backend/demo-data.mjs')
  const data = demoData(new Date(), owners, policies)
  for (const lead of data.lead) {
    const pending = data.followUp.filter(a => a.leadId === lead.id && !a.completed)
    assert.equal(pending.length, lead.wonAt ? 0 : 1)
    assert.equal(data.customer.some(c => c.leadId === lead.id), Boolean(lead.wonAt))
  }
  for (const ticket of data.ticket) assert.ok(data.customer.some(c => c.id === ticket.customerId))
  for (const task of data.work.filter(w => w.projectId)) {
    assert.ok(data.work.some(p => p.id === task.projectId && p.customerId === task.customerId))
  }
  assert.equal(data.work.filter(w => w.kind === 'tasks').length, 8)
  assert.equal(data.work.filter(w => w.status === 'Review').length, 1)
  assert.deepEqual(new Set(data.plannerItem.map(e => e.ownerId)), new Set(roles))
})
