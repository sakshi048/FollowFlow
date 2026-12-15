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

test('demo charts reconcile stage totals, priorities and approval progress',()=>{
  const {breakdown} = load('../frontend/app/demo/workspace.ts', __filename)
  const state = structuredClone(initial)
  const start = breakdown(state)
  assert.deepEqual(start.pipeline.map(x=>x.value),[60000,190000,210000,150000,180000])
  assert.deepEqual(start.outcomes.map(x=>x.value),[7,2,1])
  assert.deepEqual(start.priority.map(x=>x.value),[1,1,1])
  state.won = true
  state.tasks[2] = 'Done'
  state.tickets[0] = 'Resolved'
  const after = breakdown(state)
  assert.equal(after.pipeline.reduce((sum,x)=>sum+x.value,0),snapshot(state).pipeline)
  assert.deepEqual(after.outcomes.map(x=>x.value),[6,3,1])
  assert.deepEqual(after.projects.map(x=>x.value),[2,1])
  assert.deepEqual(after.taskStatus.map(x=>x.value),[1,0,1,3])
  assert.deepEqual(after.priority.map(x=>x.value),[1,0,1])
  state.tickets.fill('Resolved')
  assert.ok(breakdown(state).priority.every(x=>x.value===0))
})
