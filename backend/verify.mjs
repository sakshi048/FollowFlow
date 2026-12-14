import {defaults} from '@followflow/shared'
import {PrismaClient} from '@prisma/client'
import {randomUUID} from 'node:crypto'
import {spawn} from 'node:child_process'
import {execFileSync} from 'node:child_process'
import assert from 'node:assert/strict'
import 'dotenv/config'
const url=new URL(process.env.DATABASE_URL)
assert.ok(['localhost','127.0.0.1'].includes(url.hostname)&&url.pathname==='/FollowFlow')
const schema='verify_'+randomUUID().replaceAll('-','')
const control=new PrismaClient()
url.searchParams.set('schema',schema)
const db=new PrismaClient({datasourceUrl:url.href})
const port=14109
const production=process.argv.includes('--production-check')
const origin=production?'https://staging.example.invalid':'http://localhost:3000'
const root='http://127.0.0.1:'+port+'/api/v1/'
let child
async function request(path,body,cookie='',status=200,method=body?'POST':'GET',retry=true){
 const res=await fetch(root+path,{method,headers:{connection:'close',origin,cookie,'content-type':'application/json'},body:body?JSON.stringify(body):undefined})
 if(res.status===429&&retry&&path.startsWith('auth/')){
  await new Promise(resolve=>setTimeout(resolve,1000*(Number(res.headers.get('retry-after')||60)+1)))
  return request(path,body,cookie,status,method,false)
 }
 assert.equal(res.status,status,path)
 return {data:await res.json().catch(()=>null),cookie:res.headers.getSetCookie().map(c=>c.split(';')[0]).join('; ')}
}
await control.$executeRawUnsafe('CREATE SCHEMA '+schema)
try{
 execFileSync(process.execPath,['../node_modules/prisma/build/index.js','migrate','deploy'],{
  env:{...process.env,DATABASE_URL:url.href,CHECKPOINT_DISABLE:'1'},windowsHide:true,stdio:'inherit'
 })
 child=spawn(process.execPath,['--import','tsx','src/server.ts'],{env:{...process.env,NODE_ENV:production?'production':'test',LOCAL_DEMO:'false',DAILY_REPORTS:"false",MAIL_ENABLED:"false",SMTP_URL:"",PORT:String(port),DATABASE_URL:url.href,JWT_SECRET:randomUUID(),APP_ORIGIN:origin},windowsHide:true,stdio:'inherit'})
 for(let i=0;i<600;i++){
  if(i===599)throw Error("Test API startup timed out")
  await new Promise(r=>setTimeout(r,150))
  if(child.exitCode!==null)throw Error('test server failed')
  if(await fetch(root+'health').then(r=>r.ok).catch(()=>false))break
 }
 await request('dashboard',null,'',401)
 const account={email:'fixture@example.invalid',password:randomUUID()}
 await request('auth/signup',{name:'Test User',...account},'',403)
 const setup=execFileSync(process.execPath,['--import','tsx','src/admin.ts',account.email,'Test User'],{env:{...process.env,DATABASE_URL:url.href,NODE_ENV:production?'production':'test',APP_ORIGIN:origin},windowsHide:true,encoding:'utf8'})
 const setupToken=setup.trim().split('#').at(-1)
 await request('auth/accept-invite',{token:setupToken,password:account.password})
 await request('auth/accept-invite',{token:setupToken,password:account.password},'',400)
 async function invite(person,cookie){
  const {password,status,...details}=person
  const {data}=await request('manage/users',details,cookie,201)
  const token=new URL(data.link).hash.slice(1)
  await request('auth/accept-invite',{password,token})
  await request('auth/accept-invite',{password,token},'',400)
 }

 for(const role of ['Admin','Manager','Sales','Support','Project']){
  await db.user.update({where:{email:account.email},data:{status:'Active',role}})
  const {cookie}=await request('auth/login',account)
  assert.equal((await request('dashboard',null,cookie)).data.role,role)
  await request('users',null,cookie,role==='Admin'?200:403)
  const planItem={kind:'Task',title:'Personal task',details:'Private',due:'2030-01-31T18:30:00.000Z',high:true,minutes:0}
  const entry=(await request('planner',planItem,cookie,201)).data
  const itemPath='planner/'+entry.id
  const patchItem=(version,fields,status=200)=>request(itemPath,{version,fields},cookie,status,'PATCH')
  await patchItem(0,{done:true})
  await patchItem(0,{done:false},409)
  assert.ok((await request('planner',null,cookie)).data.some(i=>i.id===entry.id&&i.done))
  await patchItem(1,{done:false})
  await patchItem(2,{...planItem,title:'Rescheduled',due:'2030-02-01T18:29:00.000Z'})
  await request(itemPath,{version:3},cookie,200,'DELETE')
  await request('planner',{...planItem,kind:'Event'},cookie,400)
  for(const kind of ['Event','Note']){
   const note=(await request('planner',{...planItem,kind,minutes:kind==='Event'?30:0},cookie,201)).data
   assert.ok((await request('planner',null,cookie)).data.some(i=>i.id===note.id))
   await request('planner/'+note.id,{version:0},cookie,200,'DELETE')
  }
  if(role==='Admin'){
   const empty=(await request('dashboard/admin',null,cookie)).data
   assert.deepEqual(empty.metrics,{pipeline:0,active:0,overdue:0,risk:0,tickets:0,compliance:null})
   assert.equal(await db.lead.count(),0)
   assert.equal(empty.queue.length,0)
   assert.deepEqual(empty.bookings,[])
   for(const path of ['manage/roles','manage/managers','audit-logs','notifications','customers','leads?mode=board','leads?mode=export','schedule?personal=1','schedule','reports'])await request(path,null,cookie)
   console.log('Empty Admin dashboard and read endpoints passed')
   const trial={name:'Pending test',email:'pending-test@example.test',role:'Sales',managerId:null}
   const firstLink=await request('manage/users',trial,cookie,201)
   const pendingId=(await db.user.findUniqueOrThrow({where:{email:trial.email}})).id
   const access='manage/users/'+pendingId
   await request(access,{...trial,status:'Inactive'},cookie,200,'PATCH')
   const reissued=await request(access,{...trial,status:'Active'},cookie,200,'PATCH')
   assert.ok(reissued.data.link&&firstLink.data.link!==reissued.data.link)
   assert.equal((await db.user.findUniqueOrThrow({where:{id:pendingId}})).status,'Pending')
   assert.equal((await request('preferences',null,cookie)).data.smtp,false)
   const ownerId=(await db.user.findUniqueOrThrow({where:{email:account.email}})).id
   const lead=await db.lead.create({data:{company:'Fixture',name:'Test',ownerId,value:1500,actions:{create:{ownerId,action:'Call',due:new Date(Date.now()-60000)}}}})
   const overview=async()=>(await request('dashboard/admin',null,cookie)).data
   const before=await overview()
   assert.equal(before.metrics.risk,1500)
   assert.equal(before.metrics.pipeline,1500)
   assert.equal(before.metrics.overdue,1)
   assert.equal(before.pipeline.reduce((n,s)=>n+s.value,0),1500)
   const next={id:before.queue[0].id,outcome:'Interested',action:'Send quote',due:new Date(Date.now()+86400000).toISOString()}
   await request('dashboard/admin/follow-up',{...next,action:''},cookie,400)
   await request('dashboard/admin/follow-up',next,cookie)
   await request('dashboard/admin/follow-up',next,cookie,409)
   const after=await overview()
   assert.equal(after.metrics.risk,0)
   assert.equal(after.metrics.overdue,0)
   assert.equal(after.metrics.pipeline,1500)
   assert.equal(after.queue.length,1)
   assert.equal(await db.audit.count({where:{entityId:lead.id}}),1)
   const employee={name:'Representative',email:'employee@example.test',password:randomUUID(),status:'Active',role:'Sales',managerId:null}
   await invite(employee,cookie)
   const rep=await db.user.findUniqueOrThrow({where:{email:employee.email}})
   const {cookie:sales}=await request('auth/login',{email:employee.email,password:employee.password})
   await request('manage/roles',null,sales,403)
   await request('audit-logs',null,sales,403)
   assert.equal((await request('leads',null,sales)).data.all,0)
   const draft={ownerId:rep.id,company:'North',name:'Test',email:'contact@example.test',phone:'',source:'Manual',priority:'Medium',value:1800,notes:'',action:'Review',due:next.due}
   await request('leads',{...draft,action:''},cookie,400)
   const added=(await request('leads',draft,cookie,201)).data
   await request('leads',draft,cookie,409)
   assert.equal((await request('leads',null,sales)).data.all,1)
   const personalNote=(await request('planner',{...planItem,kind:'Note'},sales,201)).data
   assert.equal((await request('planner',null,cookie)).data.some(i=>i.id===personalNote.id),false)
   await request('planner/'+personalNote.id,{version:0},cookie,409,'DELETE')
   assert.equal((await request('planner',null,sales)).data.filter(i=>i.kind==='Follow-up').length,1)
   const quoteFields={title:'Proposal Fixture',lines:[{description:'Setup',quantity:2,price:100.25},{description:'Training',quantity:1,price:0}]}
   const quoteInput={parent:'lead',parentId:added.id,fields:quoteFields}
   await request('crm/proposals',{...quoteInput,fields:{...quoteFields,lines:[]}},sales,400)
   const quoteId=(await request('crm/proposals',quoteInput,sales)).data.id
   const path='leads/'+added.id
   await request(path,{kind:'move',stage:'Lost',revision:0},cookie,400,'PATCH')
   await request(path,{kind:'move',stage:'Won',revision:0},sales,400,'PATCH')
   for(const [revision,stage] of ['Contacted','Qualified','Proposal Sent','Negotiation','Won'].entries())await request(path,{kind:'move',stage,revision},sales,200,'PATCH')
   await request(path,{kind:'move',stage:'Won',revision:4},sales,409,'PATCH')
   assert.equal((await request('customers',null,sales)).data.length,1)
   assert.equal((await overview()).metrics.pipeline,1500)
   assert.equal(await db.customer.count(),1)
   await request('manage/roles/Sales',{allowed:[]},cookie,200,'PUT')
   await request('leads',null,sales,403)
   assert.equal((await request('dashboard/sales',null,sales)).data.sales,null)
   const logs=await request('audit-logs?module=CRM',null,cookie)
   assert.ok(logs.data.total>=4)
   assert.ok(!JSON.stringify(logs.data).includes(employee.password))
   await request('auth/logout',{},sales)
   const manager={...employee,email:'manager@example.test',role:'Manager'}
   await invite(manager,cookie)
   const managerId=(await db.user.findUniqueOrThrow({where:{email:manager.email}})).id
   const {password,...changes}=employee
   await request('manage/users/'+rep.id,{...changes,managerId},cookie,200,'PATCH')
   const second=(await request('leads',{...draft,email:'second@example.test'},cookie,201)).data
   await db.followUp.updateMany({where:{leadId:second.id},data:{due:new Date(Date.now()-6*86400000)}})
   const scanScript="import {scan} from './src/workspace.ts';import {PrismaClient} from '@prisma/client';const db=new PrismaClient();await scan(db);await scan(db);await db.$disconnect()"
   execFileSync(process.execPath,['--import','tsx','--input-type=module','-e',scanScript],{env:{...process.env,DATABASE_URL:url.href},windowsHide:true})
   assert.equal(await db.alert.count({where:{userId:managerId,message:{startsWith:'Review reassignment'}}}),1)
   const {cookie:team}=await request('auth/login',{email:manager.email,password:manager.password})
   assert.equal((await request('leads',null,team)).data.all,2)
   await request('auth/logout',{},team)
   await request('leads/'+second.id,{kind:'archive',revision:0},cookie,200,'PATCH')
   assert.equal(await db.followUp.count({where:{leadId:second.id,cancelled:false}}),0)
   const replacement={...employee,email:'replacement@example.test',name:'New Owner',password:randomUUID()}
   await invite(replacement,cookie)
   const replacementId=(await db.user.findUniqueOrThrow({where:{email:replacement.email}})).id
   const credentials={email:employee.email,password:employee.password}
   const {cookie:activeSales}=await request('auth/login',credentials)
   const permissions=defaults('Sales')
   const changeRights=allowed=>request('manage/roles/Sales',{allowed},cookie,200,'PUT')
   await changeRights(permissions.filter(code=>code!=='Create leads'))
   assert.equal((await request('leads',null,activeSales)).data.all,1)
   const openDraft={...draft,email:'transfer@example.test',company:'Transfer fixture'}
   await request('leads',openDraft,activeSales,403)
   await changeRights(permissions)
   const reviewer=(await request('auth/login',{email:manager.email,password:manager.password})).cookie
   const advanceQuote=(revision,status,actor,code=200,feedback='')=>request('crm/proposals',{id:quoteId,revision,status,feedback},actor,code)
   await advanceQuote(1,'Review',activeSales)
   await advanceQuote(2,'Approved',activeSales,403)
   await advanceQuote(2,'Returned',reviewer,400)
   await advanceQuote(2,'Returned',reviewer,200,'Revise quantity')
   await request('crm/proposals',{id:quoteId,revision:3,fields:quoteFields},activeSales)
   await advanceQuote(4,'Review',activeSales)
   await advanceQuote(5,'Approved',reviewer)
   await advanceQuote(5,'Approved',reviewer,409)
   await advanceQuote(6,'Sent',activeSales)
   await advanceQuote(7,'Accepted',activeSales)
   const customerId=(await db.customer.findUniqueOrThrow({where:{leadId:added.id}})).id
   const crmRows=(await request('crm/proposals',null,activeSales)).data.rows
   assert.equal(crmRows[0].customerId,customerId)
   assert.equal(crmRows[0].status,'Accepted')
   assert.equal(crmRows[0].lines.length,2)
   const personFields={name:'Contact Fixture',job:'Buyer',email:'buyer@example.test',phone:''}
   const personId=(await request('crm/contacts',{customerId,fields:personFields},activeSales)).data.id
   await request('crm/contacts',{id:personId,revision:0,fields:{...personFields,job:'Procurement'}},activeSales)
   await request('crm/contacts',{id:personId,revision:1,archived:true},reviewer)
   await request('crm/contacts',{id:personId,revision:2,archived:false},reviewer)
   assert.ok((await request('search?q=Fixture',null,reviewer)).data.some(r=>r.path==='contacts'))
   await request('auth/logout',{},reviewer)
   const openLead=(await request('leads',openDraft,activeSales,201)).data
   const history=await db.audit.findMany({where:{entityId:openLead.id}})
   assert.ok(history.some(entry=>entry.actor===rep.id))
   const follow=await db.followUp.findFirstOrThrow({where:{leadId:openLead.id}})
   const deactivate={...changes,status:'Inactive',managerId}
   await request('manage/users/'+rep.id,deactivate,cookie,409,'PATCH')
   assert.equal((await db.lead.findUniqueOrThrow({where:{id:openLead.id}})).ownerId,rep.id)
   await request('manage/users/'+rep.id,{...deactivate,transferTo:replacementId},cookie,200,'PATCH')
   await request('auth/me',null,activeSales,401)
   await request('auth/login',credentials,'',403)
   assert.equal(await db.customer.count({where:{ownerId:replacementId}}),1)
   assert.equal((await db.lead.findUniqueOrThrow({where:{id:openLead.id}})).ownerId,replacementId)
   assert.deepEqual(await db.followUp.findUniqueOrThrow({where:{id:follow.id}}),{...follow,ownerId:replacementId})
   for(const entry of history)assert.deepEqual(await db.audit.findUniqueOrThrow({where:{id:entry.id}}),entry)
   assert.equal(await db.audit.count({where:{entityId:rep.id,action:'Work transferred'}}),1)
   const recipient=await request('auth/login',{email:replacement.email,password:replacement.password})
   assert.equal((await request('leads',null,recipient.cookie)).data.all,1)
   await request('manage/users/'+rep.id,{...changes,managerId},cookie,200,'PATCH')
   const restored=await request('auth/login',credentials)
   assert.equal((await request('leads',null,restored.cookie)).data.active,0)
   await request('auth/me',null,activeSales,401)
   console.log('Sales permissions, transfer, follow-up, history, deactivation and reactivation passed')
   const ticket={subject:'Test request',description:'',customerId:null,priority:'High',kind:'Incident',ownerId,status:'Open',nextAction:'Check logs',summary:''}
   const tid=(await request('records/tickets',ticket,cookie)).data.id
   await request('records/tickets',{...ticket,id:tid,status:'Resolved'},cookie,400)
   for(const status of ['Assigned','In Progress','Resolved','Closed','Open']){
    await request('records/tickets',{...ticket,id:tid,status,summary:'Verified fix'},cookie)
   }
   assert.equal((await db.ticket.findUniqueOrThrow({where:{id:tid}})).cycle,2)
   await request('manage/policies/High',{responseMinutes:30,resolutionMinutes:20},cookie,400,'PUT')
   await request('manage/policies/High',{responseMinutes:30,resolutionMinutes:90},cookie,200,'PUT')
   const project={title:'Test',ownerId,status:'Planning',amount:100,due:next.due,archived:false,projectId:null,customerId:null}
   const projectId=(await request('records/projects',project,cookie)).data.id
   await request('records/tasks',{...project,projectId,status:'To Do'},cookie)
   await request('records/orders',{...project,status:'Received'},cookie)
   await request('dashboard/manager',null,cookie,403)
   await request('dashboard/manager',null,restored.cookie,403)
   assert.equal((await request('crm/contacts',null,restored.cookie)).data.rows.length,0)
   assert.equal((await request('crm/proposals',null,restored.cookie)).data.rows.length,0)
   assert.equal((await request('crm/contacts',null,recipient.cookie)).data.rows[0].job,'Procurement')
   assert.equal((await request('crm/proposals',null,recipient.cookie)).data.rows[0].id,quoteId)
   console.log('Contact lifecycle, proposal review, conversion and transfer passed')
   const boss=(await request('auth/login',{email:manager.email,password:manager.password})).cookie
   const overviewTeam=async()=> (await request('dashboard/manager?months=3',null,boss)).data
   const initial=await overviewTeam()
   assert.equal(initial.sales.total,1)
   assert.equal(initial.sales.pipeline,0)
   assert.equal(initial.sales.trend.length,3)
   assert.equal(initial.sales.members.find(m=>m.id===rep.id).won,1)
   assert.equal(initial.tickets,0)
   assert.equal(initial.tasks.total,0)
   await request('dashboard/manager?months=99',null,boss,400)
   await request('manage/roles/Manager',{allowed:defaults('Manager').filter(x=>x!=='Read leads')},cookie,200,'PUT')
   assert.equal((await overviewTeam()).sales,null)
   await request('manage/roles/Manager',{allowed:defaults('Manager')},cookie,200,'PUT')
   const staff=await db.user.create({data:{name:'Reviewer fixture',email:'project-member@example.test',managerId,role:'Project',status:'Active',passwordHash:'!'}})
   const groupProject=(await request('records/projects',{...project,ownerId:managerId},boss)).data.id
   const submitTask={...project,projectId:groupProject,ownerId:staff.id,status:'Review'}
   const reviewId=(await request('records/tasks',submitTask,boss)).data.id
   const decide=(id,status,actor=boss,code=200)=>request('dashboard/manager/review',{id,status},actor,code)
   assert.equal((await overviewTeam()).tasks.review[0].id,reviewId)
   await decide(reviewId,'Done',restored.cookie,403)
   await decide(reviewId,'In Progress')
   await decide(reviewId,'Done',boss,409)
   await request('records/tasks',{...submitTask,id:reviewId},boss)
   await decide(reviewId,'Done')
   await decide(reviewId,'Done',boss,409)
   assert.equal((await overviewTeam()).tasks.byStatus.find(s=>s.status==='Done').count,1)
   assert.equal(await db.audit.count({where:{entityId:reviewId,action:'Task approved'}}),1)
   assert.equal(await db.alert.count({where:{userId:staff.id,message:{startsWith:'Task approved'}}}),1)
   const month=new Date(Date.now()+19800000).toISOString().slice(0,7)
   const salesHome=async user=>(await request('dashboard/sales?month='+month,null,user)).data
   await request('dashboard/sales',null,boss,403)
   await request('dashboard/sales?month=invalid',null,restored.cookie,400)
   const plan={ownerId:rep.id,month,amount:3600,deals:2}
   const assignPlan=(input,actor,code)=>request('sales-targets',input,actor,code,'PUT')
   await assignPlan(plan,restored.cookie,403)
   await assignPlan({...plan,ownerId:replacementId},boss,403)
   await assignPlan({...plan,amount:0},boss,400)
   await assignPlan(plan,boss,200)
   await assignPlan(plan,boss,200)
   assert.equal((await request('sales-targets?month='+month,null,boss)).data.length,1)
   assert.equal(await db.audit.count({where:{action:'Sales target updated',entityId:rep.id}}),1)
   const own=(await salesHome(restored.cookie)).sales
   assert.equal(own.total,1)
   assert.equal(own.won,1)
   assert.equal(own.trend.at(-1).value,1800)
   assert.equal(own.pipeline,0)
   assert.equal(own.target.amount,3600)
   const other=(await salesHome(recipient.cookie)).sales
   assert.equal(other.target,null)
   assert.equal(other.pipeline,1800)
   assert.equal(other.follow.length,1)
   assert.equal(other.sources[0].name,'Manual')
   const salesTask={...submitTask,status:'To Do',ownerId:rep.id}
   const assigned=(await request('records/tasks',salesTask,boss)).data
   assert.equal((await salesHome(restored.cookie)).tasks[0].id,assigned.id)
   await request('records/tasks',{...salesTask,id:assigned.id,status:'Done'},restored.cookie,403)
   await request('records/tasks',{...salesTask,id:assigned.id,status:'Review'},restored.cookie)
   await decide(assigned.id,'Done')
   assert.equal((await salesHome(restored.cookie)).tasks.length,0)
   console.log('Personal sales metrics, monthly targets, assignment and review passed')
   const member={...employee,name:'Project Member',email:'member@example.test',role:'Project',managerId}
   await invite(member,cookie)
   const memberId=(await db.user.findUniqueOrThrow({where:{email:member.email}})).id
   const memberCookie=(await request('auth/login',{email:member.email,password:member.password})).cookie
   const projectHome=async()=> (await request('dashboard/project',null,memberCookie)).data
   await request('dashboard/project',null,boss,403)
   assert.equal((await projectHome()).projects.length,0)
   const assignedTask=(await request('records/tasks',{...submitTask,ownerId:memberId,status:'To Do',title:'Member task'},boss)).data
   const noon=new Date(new Date(Date.now()+19800000).toISOString().slice(0,10)+'T12:00:00+05:30')
   await db.work.update({where:{id:assignedTask.id},data:{due:noon}})
   const personal=await projectHome()
   assert.equal(personal.tasks.week,1)
   assert.ok((await request('planner',null,memberCookie)).data.some(i=>i.id===assignedTask.id&&i.kind==='Task'))
   assert.equal(personal.tasks.total,1)
   assert.equal(personal.schedule.filter(r=>r.id===assignedTask.id).length,1)
   assert.equal(personal.projects.length,1)
   assert.equal(personal.projects[0].id,groupProject)
   assert.equal(personal.projects[0].total,1)
   assert.equal(personal.projects[0].completed,0)
   const linked=(await request('records/projects',null,memberCookie)).data.rows[0]
   assert.equal(linked.amount,undefined)
   assert.equal(linked.tasks.length,1)
   assert.equal((await request('records/tasks',null,memberCookie)).data.projects[0].id,groupProject)
   const advanceTask=(id,status,code=200)=>request('dashboard/project/status',{id,status},memberCookie,code)
   await advanceTask(reviewId,'In Progress',409)
   await advanceTask(assignedTask.id,'Review',409)
   await advanceTask(assignedTask.id,'Done',400)
   await advanceTask(assignedTask.id,'In Progress')
   await advanceTask(assignedTask.id,'Review')
   await advanceTask(assignedTask.id,'Review',409)
   assert.equal(await db.alert.count({where:{userId:managerId,message:{endsWith:'Member task'}}}),1)
   await decide(assignedTask.id,'In Progress')
   assert.equal((await projectHome()).tasks.items[0].status,'In Progress')
   await advanceTask(assignedTask.id,'Review')
   await decide(assignedTask.id,'Done')
   const finishedProject=await projectHome()
   assert.equal(finishedProject.tasks.done,1)
   assert.equal(finishedProject.tasks.week,0)
   assert.equal(finishedProject.projects[0].completed,1)
   assert.ok(finishedProject.activity.some(a=>a.action==='Task approved'))
   await request('manage/roles/Project',{allowed:['Read projects']},cookie,200,'PUT')
   assert.equal((await projectHome()).tasks,null)
   assert.equal((await projectHome()).projects.length,0)
   await advanceTask(assignedTask.id,'Review',403)
   await request('manage/roles/Project',{allowed:defaults('Project')},cookie,200,'PUT')
   await request('auth/logout',{},memberCookie)
   console.log('Project scope, schedule, task progress, manager review and rights passed')
   await request('auth/logout',{},boss)
   console.log('Manager team scope, rights, trend, task assignment, return and approval passed')
   const found=await request('search?q=Test',null,cookie)
   assert.ok(found.data.some(r=>r.path==='projects'))
   await db.ticket.update({where:{id:tid},data:{created:new Date(Date.now()-100000),responseDue:new Date(Date.now()-50000)}})
   const checkAlerts="import {alerts} from './src/business.ts';import {PrismaClient} from '@prisma/client';const db=new PrismaClient();await alerts(db);await alerts(db);await db.$disconnect()"
   execFileSync(process.execPath,['--import','tsx','--input-type=module','-e',checkAlerts],{env:{...process.env,DATABASE_URL:url.href,MAIL_ENABLED:'false'},windowsHide:true})
   assert.equal(await db.alert.count({where:{eventKey:tid+'/2/response/true'}}),1)
   const report=await request('reports?export=1&from=2000-01-01',null,cookie)
   assert.ok(report.data.rows.some(r=>r[0]==='Bookings'))
   await request('reports?from=2026-01-01&to=2025-01-01',null,cookie,400)
   const manual=(await request('records/customers',{name:'Test Contact',company:'North',email:'',phone:'',ownerId,status:'Active'},cookie)).data
   await request('records/customers',{name:'Test Contact',company:'North',email:'',phone:'',ownerId,id:manual.id,status:'Archived'},cookie)
   console.log('Admin bootstrap, SLA breach deduplication, search, reports and customers passed')
   const insight=(await request('insights',null,cookie)).data
   assert.ok(insight.booked>=1800)
   assert.equal(insight.forecast,null)
   assert.ok(insight.scores.length>0)
   assert.equal((await request('insights',null,restored.cookie)).data.performance.length,1)
   const daily="import {dailyReport} from './src/insights.ts';import {PrismaClient} from '@prisma/client';const db=new PrismaClient();for(let i=0;i<2;i++)await dailyReport(db,new Date('2030-06-15T06:00:00Z'));await db.$disconnect()"
   execFileSync(process.execPath,['--import','tsx','--input-type=module','-e',daily],{env:{...process.env,DATABASE_URL:url.href},windowsHide:true})
   assert.equal(await db.dailyReport.count(),1)
   assert.equal((await request('insights',null,recipient.cookie)).data.history.length,0)
   console.log('Scoped Python metrics, forecast guard and scheduled snapshot passed')
   const csv='company,name,email,value,action,due\nTest,A,a@example.test,100,Call,2099-01-10 10:00\nTest,B,a@example.test,200,Call,2099-01-10 10:00\nTest,X,invalid,200,Call,2099-01-10 10:00'
   for(const commit of [false,true]){
    const preview=await request('imports/leads',{csv,commit,ownerId},cookie)
    assert.equal(preview.data.valid,1)
    assert.equal(preview.data.errors.length,2)
   }
   await request('dashboard/support',null,cookie,403)
   const agent={...employee,role:'Support',email:'desk@example.test',name:'Support Agent'}
   await invite(agent,cookie)
   const deskId=(await db.user.findUniqueOrThrow({where:{email:agent.email}})).id
   const desk=(await request('auth/login',{email:agent.email,password:agent.password})).cookie
   const deskHome=async()=> (await request('dashboard/support',null,desk)).data
   assert.equal((await deskHome()).assigned,0)
   await request('dashboard/support?month=2026-14',null,desk,400)
   const issue={...ticket,ownerId:deskId,subject:'Support queue fixture'}
   const issueId=(await request('records/tickets',issue,desk)).data.id
   const notes='tickets/'+issueId+'/notes'
   await request(notes,{text:'  '},desk,400)
   await request(notes,{text:'Reviewed with customer'},desk,201)
   assert.equal((await request(notes,null,desk)).data[0].text,'Reviewed with customer')
   await request(notes,null,restored.cookie,403)
   const fresh=await deskHome()
   assert.equal(fresh.queue.length,1)
   assert.ok((await request('planner',null,desk)).data.some(i=>i.id===issueId&&i.kind==='Ticket'))
   assert.equal(fresh.queue[0].deadline,'Response')
   assert.equal(fresh.priorities.find(p=>p.name==='High').count,1)
   assert.equal(fresh.compliance,null)
   assert.ok(fresh.activity.every(a=>a.entityId===issueId))
   const advance=async status=>request('records/tickets',{...issue,id:issueId,status,summary:'Resolved after review'},desk)
   for(const status of ['Assigned','In Progress','Resolved','Closed','Open'])await advance(status)
   const again=await deskHome()
   assert.equal(again.resolved,1)
   assert.equal(again.compliance,100)
   assert.equal(again.queue.length,1)
   await db.ticket.update({where:{id:issueId},data:{responseDue:new Date(Date.now()+150)}})
   await new Promise(resolve=>setTimeout(resolve,200))
   assert.equal((await deskHome()).queue[0].late,true)
   for(const status of ['Assigned','In Progress','Resolved'])await advance(status)
   const finished=await deskHome()
   assert.equal(finished.resolved,2)
   assert.equal(finished.compliance,50)
   assert.equal(finished.queue.length,0)
   assert.equal(finished.days.reduce((n,d)=>n+d.created,0),1)
   assert.equal(finished.days.reduce((n,d)=>n+d.resolved,0),2)
   await request('manage/roles/Support',{allowed:[]},cookie,200,'PUT')
   await request('dashboard/support',null,desk,403)
   await request('manage/roles/Support',{allowed:defaults('Support')},cookie,200,'PUT')
   await request('auth/logout',{},desk)
   console.log('Support ownership, notes, SLA, reopening, trend and permissions passed')
   await request('preferences',{name:'Test Admin',emailAlerts:false},cookie,200,'PATCH')
   await request('manage/organization',{name:'Test organization'},cookie,200,'PUT')
   const session2=await request('auth/login',account)
   const changed=randomUUID()
   await request('password',{current:account.password,password:changed},session2.cookie)
   await request('auth/me',null,session2.cookie,401)
   account.password=changed
   console.log('Service, operations, transfer, CSV and settings passed')

   console.log('Team, deactivation, archive and escalation retries passed')
   console.log('Account, lead, conversion, role and audit tests passed')
  }else{
   await request('dashboard/admin',null,cookie,403)
   await request('dashboard/admin/follow-up',{},cookie,403)
  }
  await request('auth/logout',{},cookie)
  await request('auth/me',null,cookie,401)
  console.log(role,'passed')
 }
}finally{
 child?.kill()
 await db.$disconnect()
 await control.$executeRawUnsafe('DROP SCHEMA "'+schema+'" CASCADE')
 await control.$disconnect()
}
