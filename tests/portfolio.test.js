const {test} = require('node:test')
const assert = require('node:assert/strict')
const {require: load} = require('tsx/cjs/api')
const {initial, snapshot, roles} = load('../frontend/app/demo/workspace.ts', __filename)

test('demo reconciles the five views without changing the reset data',()=>{
  assert.equal(new Set(roles).size,5)
  const before = snapshot(initial)
  assert.deepEqual([before.pipeline,before.booked,before.risk,before.open.length],[790000,290000,180000,7])
  const sale = snapshot({...initial,won:true})
  assert.deepEqual([sale.pipeline,sale.booked,sale.risk,sale.wins.length],[610000,470000,0,3])
  assert.equal(before.pipeline+before.booked,sale.pipeline+sale.booked)
  const work = structuredClone(initial)
  work.tasks[2]='Review'
  assert.equal(snapshot(work).review,2)
  work.tasks[2]='Done'
  work.tickets[0]='Resolved'
  assert.equal(snapshot(work).done,3)
  assert.equal(snapshot(work).unresolved,2)
  assert.deepEqual(snapshot(initial),before)
})
