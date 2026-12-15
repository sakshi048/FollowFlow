const {test}=require('node:test')
const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')
const vm=require('node:vm')
const html=readFileSync('docs/design/wireframes.html','utf8')
function preview(){
 const nodes={}
 const document={getElementById(id){
   return nodes[id]??={elements:{stage:{value:'New'},deadline:{selectedOptions:[]}},querySelectorAll:()=>[],showModal(){},close(){}}
 }}
 const ctx=vm.createContext({document,FormData:class extends Map{}})
 const run=source=>vm.runInContext(source,ctx)
 run(html.split('<script>')[1].split('</script>')[0])
 const save=fields=>nodes.form.onsubmit({preventDefault(){},target:Object.entries(fields)})
 return {nodes,run,save}
}
test('all pages render and dashboard reconciles',()=>{
 const {nodes,run}=preview()
 assert.match(nodes.view.innerHTML,/₹8,29,000/)
 assert.match(nodes.view.innerHTML,/₹4,02,000/)
 for(let i=0;i<7;i++){run('render('+i+')');assert.ok(nodes.view.innerHTML)}
})
test('rescheduling and conversion update exposure and customer directory',()=>{
 const {nodes,run,save}=preview()
 run('edit(0)')
 save({name:'Orbit Labs',value:'185000',deadline:'Tomorrow',stage:'Qualified',action:'Call'})
 assert.match(nodes.view.innerHTML,/₹2,17,000/)
 run('edit(0)')
 save({name:'Orbit Labs',value:'185000',stage:'Won'})
 assert.match(nodes.view.innerHTML,/₹6,44,000/)
 run('render(4)')
 assert.match(nodes.view.innerHTML,/Orbit Labs/)
})
test('new leads are escaped and ticket history survives reopening',()=>{
 const {nodes,run,save}=preview()
 run('render(2);edit()')
 save({name:'<Example>',value:'250',deadline:'Today',stage:'New',action:'Call'})
 assert.match(nodes.view.innerHTML,/&lt;Example&gt;/)
 run('render(5);ticket()')
 save({summary:'Restored invoice'})
 run('ticket();render(6)')
 assert.match(nodes.view.innerHTML,/Restored invoice/)
 assert.match(nodes.view.innerHTML,/Reopened/)
})
