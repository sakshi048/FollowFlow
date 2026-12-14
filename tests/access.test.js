const test=require('node:test')
const assert=require('node:assert/strict')
test('access boundaries',async()=>{
 const {roles,scope,pages}=await import('../shared/index.mjs')
 for(const role of roles){
  assert.equal(Boolean(scope(role,'users')),role==='Admin')
  assert.equal(scope(role,'settings'),'own')
  assert.equal(scope(role,'notifications'),'own')
 }
 for(const page of pages)assert.equal(scope('unknown',page.path),null)
 assert.equal(scope('Manager','audit-logs'),'team')
 assert.equal(scope('Sales','projects'),null)
 assert.equal(scope('Support','customers'),'linked')
 assert.equal(scope('Project','leads'),null)
})
test('pipeline excludes closed stages',async()=>{
 const {pipeline}=await import('../shared/index.mjs')
 const result=pipeline(['New','Contacted','Won','Lost'].map(stage=>({stage,paise:100})))
 assert.equal(result.length,5)
 assert.equal(result.reduce((a,b)=>a+b.paise,0),200)
})
