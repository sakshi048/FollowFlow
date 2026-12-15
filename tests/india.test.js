const test = require('node:test')
const assert = require('node:assert/strict')
const shared = import('../shared/index.mjs')

test('IST day and month roll over at 18:30 UTC', async () => {
  const { istDay, istMonth, istDateTime } = await shared
  const before = new Date('2026-12-31T18:29:59.999Z')
  const after = new Date('2026-12-31T18:30:00Z')
  assert.equal(istDay(before), '2026-12-31')
  assert.equal(istMonth(before), '2026-12')
  assert.equal(istDateTime(after), '2027-01-01T00:00:00')
  assert.equal(istMonth(after), '2027-01')
})

test('ticket reporting includes leap day and excludes next month', async () => {
  const { istMonthBounds, istDay } = await shared
  const { start, end } = istMonthBounds('2024-02')
  assert.equal(start.toISOString(), '2024-01-31T18:30:00.000Z')
  assert.equal(istDay(new Date(+end - 1)), '2024-02-29')
  assert.equal(istDay(end), '2024-03-01')
  assert.equal(+end - +start, 29 * 86400000)
})

test('rupee labels use Indian grouping and switch to lakhs at 100000', async () => {
  const { formatRupees, compactRupees } = await shared
  assert.equal(formatRupees(1234567.89), '₹12,34,567.89')
  assert.equal(compactRupees(99999.99), '₹99,999.99')
  assert.equal(compactRupees(100000), '₹1L')
  assert.equal(compactRupees(790000), '₹7.9L')
})
