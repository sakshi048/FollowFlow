import {crm} from './crm.js'
import {planner} from './planner.js'
import {projectDashboard} from './project.js'
import {supportDashboard} from './support.js'
import {salesDashboard} from './sales.js'
import {managerDashboard} from './manager.js'
import {inviteUser,invitation} from './invite.js'
import {Router} from 'express'
import {Prisma, PrismaClient, Role} from '@prisma/client'
import {z} from 'zod'
import bcrypt from 'bcrypt'
import {defaults,stages,roles,rights,transitions} from '@followflow/shared'
type Tx=Prisma.TransactionClient
const text=z.string().trim().min(1).max(150)
const future=z.string().datetime().transform(s=>new Date(s)).refine(d=>d.getTime()>Date.now())
const task=z.object({action:text,due:future})
const lead=z.object({name:text,company:text,source:text,priority:z.enum(['High','Medium','Low']),
 email:z.union([z.literal(''),z.string().trim().email().max(254)]).transform(s=>s.toLowerCase()||null),
 phone:z.string().trim().transform(s=>s.replace(/[ ()+-]/g,'')).refine(s=>!s||/^\d{7,15}$/.test(s)).transform(s=>s||null),
 notes:z.string().trim().max(2000),value:z.number().finite().nonnegative().max(999999999999.99),ownerId:text})
const profile=z.object({name:text,email:z.string().trim().email().max(254).toLowerCase(),role:z.nativeEnum(Role),managerId:z.string().nullable(),status:z.enum(['Active','Inactive'])})
const contact={id:true,name:true,role:true}
const userFields={...contact,status:true,email:true,managerId:true,lastLogin:true}
const current={completed:null,cancelled:false}
const include={owner:{select:contact},actions:{where:current}}
const open={archivedAt:null,stage:{in:stages}}
function fail(message:string,status=400):never{throw Object.assign(new Error(message),{http:status})}
function permitted(role:Role,blocked:string[]){
 const list=defaults(role).filter(r=>!blocked.includes(r))
 return list.filter(r=>r.startsWith('Read ')||list.includes('Read '+r.split(' ')[1]))
}
export function workspace(db:PrismaClient){
 const api=Router()
 api.use(async(_req,res,next)=>{
  const me=res.locals.me
  const blocked=await db.restriction.findMany({where:{role:me.role}})
  me.rights=permitted(me.role,blocked.map(b=>b.code))
  const ids:string[]=me.role==='Manager'?(await db.user.findMany({where:{managerId:me.id},select:{id:true}})).map(u=>u.id):[]
  ids.push(me.id)
  res.locals.ids=ids
  res.locals.scope=me.role==='Admin'?{}:{ownerId:{in:ids}}
  res.locals.need=(right:string)=>{if(!me.rights.includes(right))fail('Access denied',403)}
  next()
 })
 api.use('/dashboard/project',projectDashboard(db))
 api.use('/crm',crm(db))
 api.use('/planner',planner(db))
 api.use(supportDashboard(db))
 api.use(salesDashboard(db))
 api.use('/dashboard/manager',managerDashboard(db))
 const admin=Router()
 api.use('/manage',admin)
 admin.use((_,res,next)=>res.locals.me.role==='Admin'?next():res.sendStatus(403))
 admin.get('/managers',async(_,res)=>res.json(await db.user.findMany({where:{status:'Active',role:'Manager'},select:contact})))
 admin.get('/roles',async(_,res)=>{
  const rules=await db.restriction.findMany()
  res.json(Object.fromEntries(roles.map(r=>[r,permitted(r as Role,rules.filter(x=>x.role===r).map(x=>x.code))])))
 })
 admin.put('/roles/:role',async(req,res)=>{
  const role=z.nativeEnum(Role).parse(req.params.role)
  const allowed=z.array(z.enum(rights as [string,...string[]])).parse(req.body.allowed)
  if(role==='Admin'||allowed.some(x=>!defaults(role).includes(x)))fail('Cannot grant that access',403)
  const denied=defaults(role).filter(c=>!allowed.includes(c))
  await db.$transaction(async tx=>{
   const before=await tx.restriction.findMany({where:{role}})
   await tx.restriction.deleteMany({where:{role}})
   await tx.restriction.createMany({data:denied.map(code=>({role,code}))})
   await tx.audit.create({data:{actor:res.locals.me.id,module:'Administration',action:'Permissions changed',entityId:role,before:permitted(role,before.map(b=>b.code)),after:permitted(role,denied)}})
  },{isolationLevel:'Serializable'})
  res.json({ok:true})
 })
 admin.post('/users',async(req,res)=>{
  const fields=profile.omit({status:true}).strict().parse(req.body)
  const result=await db.$transaction(async tx=>{
   await manager(tx,fields)
   return inviteUser(tx,fields,res.locals.me.id)
  },{isolationLevel:'Serializable'})
  res.status(201).json(result)
 })
 admin.post('/users/:id/reinvite',async(req,res)=>{
  res.json(await db.$transaction(async tx=>{
   const user=await tx.user.findUniqueOrThrow({where:{id:String(req.params.id),status:'Pending'}})
   return invitation(tx,user.id,res.locals.me.id)
  },{isolationLevel:'Serializable'}))
 })
 async function manager(tx:Tx,fields:{role:Role,managerId:string|null}){
  if(fields.managerId&&(['Admin','Manager'].includes(fields.role)||!await tx.user.count({where:{id:fields.managerId,status:'Active',role:'Manager'}})))fail('Choose an active manager for employees only.')
 }
 admin.get('/staff',async(_,res)=>res.json(await db.user.findMany({where:{status:'Active'},select:contact})))
 admin.patch('/users/:id',async(req,res)=>{
  const id=String(req.params.id),actor=res.locals.me.id
  const {transferTo,...fields}=profile.extend({transferTo:z.string().optional()}).strict().parse(req.body)
  if(id===actor)fail('Use your own profile for personal changes',403)
  const result=await db.$transaction(async tx=>{
   const before=await tx.user.findUniqueOrThrow({where:{id},select:userFields})
   if(before.status==='Pending'&&fields.status!=='Inactive')fail('Invitation acceptance required.')
   if(before.email!==fields.email)fail('Account email cannot be changed here.')
   if(id===fields.managerId)fail('Cannot self-assign')
   await manager(tx,fields)
   if(fields.status==='Inactive'||fields.role!==before.role){
    if(before.role==='Admin'&&before.status==='Active'&&await tx.user.count({where:{role:'Admin',status:'Active'}})<=1)fail('Keep one active administrator.',409)
    const leads=await tx.lead.findMany({where:{...open,ownerId:id},select:{id:true}})
    const tickets=await tx.ticket.count({where:{ownerId:id,resolved:null}})
    const reports=await tx.user.count({where:{managerId:id}})
    const customers=await tx.customer.count({where:{ownerId:id}})
    const work=await tx.work.count({where:{ownerId:id,archived:false}})
    if(leads.length||tickets||reports||customers||work){
     if(!transferTo||transferTo===id)fail('Select a replacement before changing access.',409)
     const target=await tx.user.findUniqueOrThrow({where:{id:transferTo,status:'Active'}})
     if(!target.role||!['Admin','Manager',before.role].includes(target.role)||reports&&target.role!=='Manager')fail('Choose an eligible replacement. Reports require a manager.')
     const blocked=await tx.restriction.findMany({where:{role:target.role}})
     const grants=permitted(target.role,blocked.map(r=>r.code))
     if(leads.length&&!grants.includes('Update leads')||tickets&&!grants.includes('Update tickets')||customers&&!grants.includes('Read customers'))fail('Replacement lacks required permissions.')
     const kinds=await tx.work.findMany({where:{ownerId:id,archived:false},select:{kind:true},distinct:['kind']})
     if(kinds.some(w=>!grants.includes('Read '+w.kind)||w.kind==='tasks'&&!grants.includes('Update tasks')))fail('Replacement cannot access assigned work.')
     const targetData={ownerId:transferTo}
     await tx.followUp.updateMany({where:{ownerId:id,...current},data:targetData})
     await tx.lead.updateMany({where:{...open,ownerId:id},data:{...targetData,revision:{increment:1}}})
     await tx.ticket.updateMany({where:{ownerId:id,resolved:null},data:targetData})
     await tx.customer.updateMany({where:{ownerId:id},data:targetData})
     await tx.user.updateMany({where:{managerId:id},data:{managerId:transferTo}})
     await tx.work.updateMany({where:{ownerId:id,archived:false},data:targetData})
     await tx.alert.create({data:{userId:transferTo,eventKey:crypto.randomUUID(),message:'Responsibilities transferred from '+before.name,path:'my-day'}})
     await tx.audit.create({data:{actor,module:'Administration',action:'Work transferred',entityId:id,after:{transferTo,leads:leads.length,tickets,customers,work,reports}}})
    }
   }
   const setup=before.status==='Inactive'&&fields.status==='Active'&&await tx.user.count({where:{id,passwordHash:'!'}})>0
   const after=await tx.user.update({where:{id},data:setup?{...fields,status:'Pending'}:fields,select:userFields})
   await tx.session.deleteMany({where:{userId:id}})
   await tx.audit.create({data:{actor,module:'Administration',entityId:id,action:'User updated',before:JSON.parse(JSON.stringify(before)),after:JSON.parse(JSON.stringify(after))}})
   return setup?invitation(tx,id,actor):{ok:true}
  },{isolationLevel:'Serializable'})
  res.json(result)
 })
 api.get('/preferences',async(_,res)=>{
  const user=await db.user.findUniqueOrThrow({where:{id:res.locals.me.id},select:{name:true,emailAlerts:true}})
  const org=await db.organization.findUnique({where:{id:1}})
  res.json({...user,organization:org?.name||'FollowFlow 360',smtp:!!(process.env.MAIL_ENABLED==='true'&&process.env.SMTP_URL&&process.env.MAIL_FROM)})
 })
 api.patch('/preferences',async(req,res)=>{
  const id=res.locals.me.id
  const data=z.object({name:text,emailAlerts:z.boolean()}).strict().parse(req.body)
  await db.$transaction([db.user.update({where:{id},data}),db.audit.create({data:{actor:id,entityId:id,action:'Profile updated',module:'Administration',after:data}})])
  res.json({ok:true})
 })
 api.post('/password',async(req,res)=>{
  const id=res.locals.me.id
  const data=z.object({current:z.string().min(1),password:z.string().min(10).refine(s=>Buffer.byteLength(s)<=72)}).parse(req.body)
  const u=await db.user.findUniqueOrThrow({where:{id}})
  if(!await bcrypt.compare(data.current,u.passwordHash))fail('Incorrect current password.')
  const passwordHash=await bcrypt.hash(data.password,12)
  await db.$transaction([db.user.update({where:{id,passwordHash:u.passwordHash},data:{passwordHash}}),db.session.deleteMany({where:{userId:id}}),db.audit.create({data:{actor:id,entityId:id,module:'Administration',action:'Password changed'}})])
  res.json({ok:true})
 })
 admin.put('/organization',async(req,res)=>{
  const name=text.parse(req.body.name)
  await db.$transaction([db.organization.upsert({where:{id:1},create:{id:1,name},update:{name}}),db.audit.create({data:{actor:res.locals.me.id,module:'Administration',action:'Organization renamed',entityId:'1',after:{name}}})])
  res.json({ok:true})
 })
 api.get('/audit-logs',async(req,res)=>{
  res.locals.need('Read audit')
  const {page,search,module,actor,action,from,to}=z.object({page:z.coerce.number().int().positive().max(100000).default(1),search:z.string().max(100).default(''),module:z.string().optional(),actor:z.string().optional(),action:z.string().optional(),from:z.string().date().optional(),to:z.string().date().optional()}).parse(req.query)
  const team=res.locals.me.role==='Manager'
  const actors=await db.user.findMany({where:team?{id:{in:res.locals.ids}}:{},select:contact})
  const where:Prisma.AuditWhereInput={AND:[team?{actor:{in:res.locals.ids},module:'CRM'}:{},{module,actor,action:{contains:action,mode:'insensitive'}}],
   created:{gte:from?new Date(from+'T00:00:00+05:30'):undefined,lt:to?new Date(Date.parse(to+'T00:00:00+05:30')+86400000):undefined},
   OR:[{action:{contains:search,mode:'insensitive'}},{entityId:{contains:search,mode:'insensitive'}}]}
  const items=await db.audit.findMany({where,take:20,skip:(page-1)*20,orderBy:[{created:'desc'},{id:'asc'}]})
  res.json({actors,items:team?items.map(({before,after,...rest})=>rest):items,total:await db.audit.count({where})})
 })
 api.get('/owners',async(_,res)=>{
  res.locals.need('Read leads')
  res.json(await db.user.findMany({where:{id:res.locals.me.role==='Admin'?undefined:{in:res.locals.ids},role:{in:['Sales','Manager','Admin']},status:'Active'},select:contact}))
 })
 api.get('/customers',async(_,res)=>{
  res.locals.need('Read customers')
  const customers=await db.customer.findMany({where:res.locals.scope,include:{owner:{select:contact}}})
  res.json(customers.map(c=>({...c,lead:{company:c.company,name:c.name,email:c.email,phone:c.phone,owner:c.owner}})))
 })
 api.get('/leads',async(req,res)=>{
  res.locals.need('Read leads')
  const q=z.object({search:z.string().max(100).default(''),stage:z.string().optional(),priority:z.string().optional(),owner:z.string().optional(),source:z.string().optional(),page:z.coerce.number().int().min(1).max(100000).default(1),mode:z.enum(['board','export','list']).default('list'),sort:z.enum(['created','value','company']).default('created')}).parse(req.query)
  if(q.mode==='export')res.locals.need('Export leads')
  const contains={contains:q.search,mode:'insensitive' as const}
  const base:Prisma.LeadWhereInput={...res.locals.scope,archivedAt:null}
  const overdue={actions:{some:{...current,due:{lt:new Date()}}}}
  const where:Prisma.LeadWhereInput={AND:[base,{ownerId:q.owner,priority:q.priority,source:q.source?{contains:q.source,mode:'insensitive'}:undefined},
    q.stage==='Active'?open:q.stage==='Overdue'?overdue:{stage:q.stage}],
   OR:[{name:contains},{company:contains},{email:contains},{phone:contains}]}
  const [items,total,all,active,late,won]=await db.$transaction([
   db.lead.findMany({where,include,orderBy:[{[q.sort]:q.sort==='company'?'asc':'desc'},{id:'asc'}],...(q.mode==='list'?{take:12,skip:(q.page-1)*12}:{})}),
   db.lead.count({where}),db.lead.count({where:base}),db.lead.count({where:{...base,...open}}),db.lead.count({where:{...base,...overdue}}),db.lead.count({where:{...base,stage:'Won'}})
  ])
  res.json({items,total,all,active,late,won})
 })
 async function owner(tx:Tx,id:string,ids:string[],me:any){
  if(me.role!=='Admin'&&!ids.includes(id))fail('Outside your team',403)
  if(!me.rights.includes('Assign leads')&&id!==me.id)fail('Cannot reassign',403)
  if(!await tx.user.count({where:{id,status:'Active',role:{in:['Admin','Manager','Sales']}}}))fail('Invalid owner')
 }
 api.post('/leads',async(req,res)=>{
  const {me,ids,need}=res.locals
  need('Create leads')
  const data=lead.merge(task).strict().parse(req.body)
  const {action,due,...details}=data
  const row=await db.$transaction(async tx=>{
   await owner(tx,data.ownerId,ids,me)
   const created=await tx.lead.create({data:{...details,actions:{create:{ownerId:data.ownerId,action,due}}}})
   await tx.audit.create({data:{actor:me.id,module:'CRM',entityId:created.id,action:'Lead created · '+created.company,after:{ownerId:data.ownerId,action,due:due.toISOString(),value:data.value}}})
   await tx.alert.create({data:{userId:data.ownerId,eventKey:'lead/'+created.id,message:'Lead assigned · '+data.company,path:'leads'}})
   return created
  },{isolationLevel:'Serializable'})
  res.status(201).json(row)
 })
 api.patch('/leads/:id',async(req,res)=>{
  const {me,ids,need,scope}=res.locals
  const data=z.discriminatedUnion('kind',[
   lead.extend({kind:z.literal('edit')}),
   task.extend({kind:z.literal('complete'),outcome:z.enum(['Interested','No Response','Meeting Scheduled','Proposal Requested','Call Back Later','Not Interested']),actionId:text}),
   z.object({kind:z.literal('move'),stage:z.enum(['Won','Lost',...stages]),reason:z.string().trim().max(500).optional()}),
   z.object({kind:z.literal('archive')})
  ]).parse(req.body)
  need(data.kind==='archive'?'Archive leads':'Update leads')
  const id=String(req.params.id),revision=z.number().int().nonnegative().parse(req.body.revision)
  await db.$transaction(async tx=>{
   const old=await tx.lead.findFirst({where:{...scope,...open,id,revision},include})
   if(!old||!old.actions.length)fail('Lead unavailable or changed. Refresh and retry.',409)
   const f=old.actions[0]
   let change:Prisma.LeadUncheckedUpdateInput={}
   let description='Lead updated'
   if(data.kind==='edit'){
    const {kind,...details}=data
    change=details
    if(details.ownerId!==old.ownerId){
     need('Assign leads')
     await owner(tx,details.ownerId,ids,me)
     await tx.followUp.update({where:{id:f.id},data:{ownerId:details.ownerId}})
     await tx.alert.create({data:{userId:details.ownerId,path:'leads',eventKey:'assigned/'+id+'/'+revision,message:'Lead assigned · '+old.company}})
    }
   }else if(data.kind==='complete'){
    if(f.id!==data.actionId)fail('Action already replaced',409)
    await tx.followUp.update({where:{id:f.id},data:{completed:new Date(),outcome:data.outcome}})
    await tx.followUp.create({data:{leadId:id,ownerId:old.ownerId,action:data.action,due:data.due}})
    description='Follow-up completed'
   }else{
    if(data.kind==='archive'){
     change={archivedAt:new Date()}
     description='Lead archived'
    }else{
     if(!transitions(old.stage).includes(data.stage))fail('Move one stage at a time or record a loss.')
     if(data.stage===old.stage)fail('Select a different stage')
     if(data.stage==='Lost'&&!data.reason)fail('Lost reason required')
     change={stage:data.stage,lostReason:data.stage==='Lost'?data.reason:null}
     if(data.stage==='Won'){
      change.wonAt=new Date()
      change.booked=old.value
      const converted=await tx.customer.create({data:{leadId:id,company:old.company,name:old.name,email:old.email,phone:old.phone,ownerId:old.ownerId}})
      await tx.proposal.updateMany({where:{leadId:id},data:{customerId:converted.id,leadId:null,revision:{increment:1}}})
     }
     description='Moved to '+data.stage
    }
    if(data.kind==='archive'||['Won','Lost'].includes(data.stage))await tx.followUp.update({where:{id:f.id},data:{cancelled:true}})
   }
   const next=await tx.lead.update({where:{id,revision},data:{...change,revision:{increment:1}},include})
   const snapshot=(l:typeof old)=>JSON.parse(JSON.stringify(l))
   await tx.audit.create({data:{actor:me.id,entityId:id,module:'CRM',action:description+' · '+old.company,before:snapshot(old),after:{...snapshot(next),outcome:data.kind==='complete'?data.outcome:null}}})
  },{isolationLevel:'Serializable'})
  res.json({ok:true})
 })
 api.get('/schedule',async(req,res)=>{
  const {me,scope,need}=res.locals
  const personal=req.query.personal==='1'
  if(!personal)need('Read tickets')
  const filter=personal?{ownerId:me.id}:scope
  const leads=personal&&me.rights.includes('Read leads')?await db.followUp.findMany({where:{...current,...filter},include:{lead:{select:{company:true}}}}):[]
  const tickets=me.rights.includes('Read tickets')?await db.ticket.findMany({where:filter,include:{owner:{select:contact}}}):[]
  const kinds=['projects','tasks','orders'].filter(k=>me.rights.includes('Read '+k))
  const work=personal?await db.work.findMany({where:{...filter,archived:false,kind:{in:kinds},status:{notIn:['Completed','Done','Cancelled']}},select:{kind:true,title:true,due:true,status:true}}):[]
  res.json({leads,tickets,work})
 })
 api.get('/reports',async(req,res)=>{
  const {me,scope,need}=res.locals
  need('Read reports')
  if(req.query.export==='1')need('Export reports')
  const {from,to}=z.object({from:z.string().date().optional(),to:z.string().date().optional()}).parse(req.query)
  if(from&&to&&from>to)fail('End date must follow start date.')
  const range={gte:from?new Date(from+'T00:00:00+05:30'):undefined,lt:to?new Date(Date.parse(to+'T00:00:00+05:30')+86400000):undefined}
  const leads=me.rights.includes('Read leads')?await db.lead.groupBy({by:['stage'],where:{...scope,created:range,archivedAt:null},_count:true,_sum:{value:true}}):[]
  const tickets=me.rights.includes('Read tickets')?await db.ticket.groupBy({by:['status'],where:{...scope,created:range},_count:true}):[]
  const rows:(string|number)[][]=[]
  for(const x of leads)rows.push(['Leads',x.stage,x._count,Number(x._sum.value)])
  for(const x of tickets)rows.push(['Tickets',x.status,x._count,''])
  if(me.rights.includes('Read leads')){
   const wins=await db.lead.aggregate({where:{...scope,stage:'Won',wonAt:{...range,not:null}},_sum:{booked:true},_count:true})
   if(wins._count)rows.push(['Bookings','Won',wins._count,Number(wins._sum.booked)])
   const actions=await db.followUp.findMany({where:{...scope,due:range,cancelled:false},select:{completed:true,due:true}})
   const done=actions.filter(a=>a.completed).length,late=actions.filter(a=>!a.completed&&a.due<new Date()).length
   if(actions.length)rows.push(['Follow-ups','Completed',done,''],['Follow-ups','Overdue',late,''],['Follow-ups','Upcoming',actions.length-done-late,''])
  }
  const work=await db.work.groupBy({by:['kind','status'],where:{...scope,due:range,archived:false,kind:{in:['projects','tasks','orders'].filter(k=>me.rights.includes('Read '+k))}},_count:true,_sum:{amount:true}})
  for(const x of work)rows.push([x.kind,x.status,x._count,x.kind==='tasks'?'':Number(x._sum.amount)])
  res.json({rows})
 })
 return api
}
export async function scan(db:PrismaClient){
 const now=Date.now()
 const rows=await db.followUp.findMany({where:{...current,due:{lt:new Date(now)}},include:{lead:{select:{company:true,value:true}},owner:{select:{managerId:true}}}})
 const alerts:Prisma.AlertCreateManyInput[]=[]
 const admins=await db.user.findMany({where:{role:'Admin',status:'Active'},select:{id:true}})
 for(const f of rows){
  const days=Math.floor((now-f.due.getTime())/86400000)
  const push=(userId:string,kind:string)=>alerts.push({userId,eventKey:f.id+'/'+kind,message:kind+' · '+f.lead.company,path:'leads'})
  if(f.lead.value.gte(100000))push(f.ownerId,'High-value overdue')
  if(days===1)push(f.ownerId,'Follow-up overdue')
  if(days>=2)for(const id of f.owner.managerId?[f.owner.managerId]:admins.map(a=>a.id))push(id,days>=5?'Review reassignment':'Manager escalation')
 }
 if(alerts.length)await db.alert.createMany({data:alerts,skipDuplicates:true})
}
