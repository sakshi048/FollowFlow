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
const origin='http://localhost:3000'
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
 child=spawn(process.execPath,['--import','tsx','src/server.ts'],{env:{...process.env,MAIL_ENABLED:"false",SMTP_URL:"",PORT:String(port),DATABASE_URL:url.href,JWT_SECRET:randomUUID(),APP_ORIGIN:origin},windowsHide:true,stdio:'inherit'})
 for(let i=0;i<600;i++){
  if(i===599)throw Error("Test API startup timed out")
  await new Promise(r=>setTimeout(r,150))
  if(child.exitCode!==null)throw Error('test server failed')
  if(await fetch(root+'health').then(r=>r.ok).catch(()=>false))break
 }
 await request('dashboard',null,'',401)
 const account={email:'fixture@example.test',password:randomUUID()}
 await request('auth/signup',{name:'Test User',...account},'',403)
 const setup=execFileSync(process.execPath,['--import','tsx','src/admin.ts',account.email,'Test User'],{env:{...process.env,DATABASE_URL:url.href,NODE_ENV:'test',APP_ORIGIN:origin},windowsHide:true,encoding:'utf8'})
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
  if(role==='Admin'){
   const empty=(await request('dashboard/admin',null,cookie)).data
   assert.deepEqual(empty.metrics,{pipeline:0,active:0,overdue:0,risk:0,tickets:0,compliance:null})
   assert.equal(await db.lead.count(),0)
   assert.equal(empty.queue.length,0)
   assert.deepEqual(empty.bookings,[])
   for(const path of ['manage/roles','manage/managers','audit-logs','notifications','customers','leads?mode=board','leads?mode=export','schedule?personal=1','schedule','reports'])await request(path,null,cookie)
   console.log('Empty Admin dashboard and read endpoints passed')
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
   const csv='company,name,email,value,action,due\nTest,A,a@example.test,100,Call,2099-01-10 10:00\nTest,B,a@example.test,200,Call,2099-01-10 10:00\nTest,X,invalid,200,Call,2099-01-10 10:00'
   for(const commit of [false,true]){
    const preview=await request('imports/leads',{csv,commit,ownerId},cookie)
    assert.equal(preview.data.valid,1)
    assert.equal(preview.data.errors.length,2)
   }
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
