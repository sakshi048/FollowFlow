import {crmScope} from './crm.js'
import {projectList,projectScope,memberUpdate} from './project.js'
import {Router} from 'express'
import {PrismaClient,Prisma,Role} from '@prisma/client'
import {z} from 'zod'
import {workflows,workKinds,defaults} from '@followflow/shared'
import nodemailer from 'nodemailer'

const name=z.string().trim().min(1).max(150)
const member={id:true,name:true,role:true}
const kindSchema=z.enum(['tickets','customers','tasks','projects','orders'])
const fields=z.object({ownerId:name,status:name})
const customer=fields.extend({name,company:name,email:z.union([z.literal(''),z.string().email()]),phone:z.string().trim().max(24)})
const ticket=fields.extend({subject:name,kind:z.enum(['Incident','Service Request','Complaint','Technical Support','Access Request']),description:z.string().trim().max(2500),priority:z.enum(['Critical','High','Medium','Low']),nextAction:z.string().trim().max(250),summary:z.string().trim().max(2000),customerId:z.string().nullable()})
const work=fields.extend({title:name,due:z.string().datetime().transform(s=>new Date(s)),amount:z.coerce.number().nonnegative().max(999999999999),projectId:z.string().nullable(),customerId:z.string().nullable(),archived:z.boolean()})
function stop(message:string,status=400):never{throw Object.assign(new Error(message),{http:status})}
const steps:Record<string,string[]>={
 Open:['Assigned'],Assigned:['In Progress'],'In Progress':['Waiting for Response','Resolved'],
 'Waiting for Response':['In Progress','Resolved'],Resolved:['Closed','Open'],Closed:['Open']
}
type Tx=Prisma.TransactionClient
const snap=(value:unknown)=>JSON.parse(JSON.stringify(value))
function access(me:any,kind:string){
 if(!me.rights.includes('Read '+kind))stop('Access denied',403)
}
export function business(db:PrismaClient){
 const router=Router()
 router.get('/manage/policies',async(_,res)=>{
  if(res.locals.me.role!=='Admin')return res.sendStatus(403)
  res.json(await db.slaPolicy.findMany({orderBy:{responseMinutes:'asc'}}))
 })
 router.put('/manage/policies/:priority',async(req,res)=>{
  if(res.locals.me.role!=='Admin')return res.sendStatus(403)
  const priority=String(req.params.priority)
  const mins=z.coerce.number().int().min(1).max(525600)
  const data=z.object({responseMinutes:mins,resolutionMinutes:mins}).parse(req.body)
  if(data.responseMinutes>data.resolutionMinutes)stop('Response must be before resolution.')
  await db.$transaction(async tx=>{
   const before=await tx.slaPolicy.findUniqueOrThrow({where:{priority}})
   await tx.slaPolicy.update({where:{priority},data})
   await tx.audit.create({data:{actor:res.locals.me.id,action:'SLA updated',entityId:priority,module:'Service Desk',before,after:data}})
  })
  res.json({ok:true})
 })
 router.get('/records/:kind',async(req,res)=>{
  const kind=kindSchema.parse(req.params.kind)
  const {me,ids,scope}=res.locals
  access(me,kind)
  if(me.role==='Project'&&kind==='projects'){
   const rows=await projectList(db,me)
   return res.json({rows:rows.map(row=>({...row,tasks:row.tasks??[]})),owners:[],projects:[],customers:[]})
  }
  const canAssign=me.rights.includes('Assign '+kind)
  const owners=await db.user.findMany({where:{status:'Active',id:canAssign?(me.role==='Admin'?undefined:{in:ids}):me.id},select:member})
  const rows=kind==='customers'?await db.customer.findMany({where:scope,include:{owner:{select:member}},orderBy:{created:'desc'}}):
   kind==='tickets'?await db.ticket.findMany({where:scope,include:{owner:{select:member}},orderBy:{created:'desc'}}):
   await db.work.findMany({where:{...scope,kind},include:{owner:{select:member},tasks:{where:{...scope,archived:false},select:{status:true}}},orderBy:{due:'asc'}})
  const customers=me.rights.includes('Read customers')?await db.customer.findMany({where:{...scope,state:'Active'},select:{id:true,company:true}}):[]
  const projects=kind==='tasks'&&me.rights.includes('Read projects')?await db.work.findMany({where:me.role==='Project'?projectScope(me):{...scope,kind:'projects',archived:false},select:{id:true,title:true}}):[]
  res.json({rows,owners:owners.filter(u=>u.role&&defaults(u.role).includes('Read '+kind)),customers,projects})
 })
 router.post('/records/:kind',async(req,res)=>{
  const kind=kindSchema.parse(req.params.kind)
  const {me,scope,need,ids}=res.locals
  access(me,kind)
  const id=z.string().min(1).optional().parse(req.body.id)
  need((id?'Update ':'Create ')+kind)
  const {status,ownerId}=fields.parse(req.body)
  if(!workflows[kind].includes(status))stop('Invalid status.')
  const result=await db.$transaction(async tx=>{
   const before=id?kind==='tickets'?await tx.ticket.findFirstOrThrow({where:{...scope,id}}):kind==='customers'?await tx.customer.findFirstOrThrow({where:{...scope,id}}):await tx.work.findFirstOrThrow({where:{...scope,id,kind}}):null
   if(ownerId!==(before?.ownerId??me.id)){
    need('Assign '+kind)
    if(me.role!=='Admin'&&!ids.includes(ownerId))stop('Outside your team',403)
   }
   const user=await tx.user.findUniqueOrThrow({where:{id:ownerId,status:'Active'}})
   if(!user.role||!defaults(user.role).includes('Read '+kind)||await tx.restriction.count({where:{role:user.role,code:'Read '+kind}}))stop('Owner lacks access.')
   const customerId=req.body.customerId
   if(customerId&&(!before||!('customerId' in before)||before.customerId!==customerId)){
    need('Read customers')
    await tx.customer.findFirstOrThrow({where:{...scope,id:name.parse(customerId),state:'Active'}})
   }
   let after
   if(kind==='customers'){
    const {status:state,...rest}=customer.parse(req.body)
    if(state==='Archived'||before&&'state' in before&&before.state==='Archived')need('Archive customers')
    const data={...rest,state}
    after=id?await tx.customer.update({where:{id},data}):await tx.customer.create({data})
   }else if(kind==='tickets'){
    const old=before&&'subject' in before?before:null
    const input=ticket.parse(req.body)
    if(!old&&status!=='Open')stop('Start with an open ticket.')
    if(old&&status!==old.status&&!steps[old.status]?.includes(status))stop('Invalid ticket transition.')
    const reopened=!!old&&!!old.resolved&&status==='Open'
    const closed=['Resolved','Closed'].includes(status)
    if(closed&&!input.summary)stop('Enter a resolution summary.')
    if(!closed&&!input.nextAction)stop('Enter the next action.')
    const policy=await tx.slaPolicy.findUniqueOrThrow({where:{priority:input.priority}})
    const now=new Date()
    const start=old&&!reopened?old.created:now
    if(old&&!reopened&&old.priority!==input.priority)stop('Priority is locked for this SLA cycle.')
    const data={...input,summary:closed?input.summary:null,cycle:(old?.cycle??1)+Number(reopened),
     responseDue:old&&!reopened?old.responseDue:new Date(+start+policy.responseMinutes*60000),
     resolutionDue:old&&!reopened?old.resolutionDue:new Date(+start+policy.resolutionMinutes*60000),
     responded:reopened?null:old?.responded??(status==='In Progress'?now:null),
     resolved:closed?old?.resolved??now:null}
    after=id?await tx.ticket.update({where:{id},data}):await tx.ticket.create({data})
   }else{
    const input=work.parse(req.body)
    if(input.archived||before&&'archived' in before&&before.archived)need('Archive '+kind)
    if(input.projectId&&kind!=='tasks')stop('Only tasks can link to a project.')
    if(input.projectId&&(!before||!('projectId' in before)||input.projectId!==before.projectId)){
     need('Read projects')
     await tx.work.findFirstOrThrow({where:{...scope,id:input.projectId,kind:'projects',archived:false}})
    }
    if(kind==='tasks'&&!input.projectId)stop('Choose a project.')
    if(id&&kind==='projects'&&(input.archived||status==='Completed')&&await tx.work.count({where:{projectId:id,archived:false,status:{not:'Done'}}}))stop('Complete outstanding tasks first.')
    if((me.role==='Project'||(me.role==='Sales'&&kind==='tasks'))&&before&&'title' in before){
     if(kind==='tasks'&&(status==='Done'||before.status==='Done'))stop('Completed tasks require manager approval.',403)
     if(me.role==='Project')return memberUpdate(tx,me,before.id,status)
     after=await tx.work.update({where:{id:before.id},data:{status}})
    }else{
     after=id?await tx.work.update({where:{id},data:input}):await tx.work.create({data:{...input,kind}})
    }
   }
   await tx.audit.create({data:{actor:me.id,module:kind==='customers'?'CRM':kind==='tickets'?'Service Desk':'Operations',entityId:after.id,action:kind+' · '+status,before:before?snap(before):undefined,after:snap(after)}})
   if(before?.ownerId!==ownerId)await tx.alert.create({data:{eventKey:crypto.randomUUID(),userId:ownerId,message:'Assigned '+kind+' · '+(req.body.title||req.body.subject||req.body.company),path:kind==='tickets'?'service-desk':kind}})
   return after
  },{isolationLevel:'Serializable'})
  res.json(result)
 })
 router.get('/search',async(req,res)=>{
  const q=name.parse(req.query.q)
  const {me,scope}=res.locals
  const contains={contains:q,mode:'insensitive' as const}
  const rows:{path:string,label:string}[]=[]
  const can=(k:string)=>me.rights.includes('Read '+k)
  const crm=crmScope(me,res.locals.ids)
  if(can('contacts'))for(const c of await db.customerContact.findMany({where:{archived:false,customer:{is:crm.customer},OR:[{name:contains},{email:contains},{phone:contains}]},select:{name:true},take:5}))rows.push({path:'contacts',label:c.name})
  if(can('proposals'))for(const p of await db.proposal.findMany({where:{...crm.proposals,title:contains},select:{title:true},take:5}))rows.push({path:'proposals',label:p.title})
  if(can('leads'))for(const l of await db.lead.findMany({where:{...scope,archivedAt:null,OR:[{company:contains},{name:contains},{email:contains}]},take:6}))rows.push({path:'leads',label:l.company})
  if(can('customers'))for(const l of await db.customer.findMany({where:{...scope,OR:[{company:contains},{name:contains}]},take:6}))rows.push({path:'customers',label:l.company||l.id})
  if(can('tickets'))for(const t of await db.ticket.findMany({where:{...scope,OR:[{subject:contains},{id:contains}]},take:6}))rows.push({path:'service-desk',label:t.subject})
  for(const kind of workKinds.filter(can))for(const t of await db.work.findMany({where:{...(me.role==='Project'&&kind==='projects'?projectScope(me):scope),kind,title:contains},take:4}))rows.push({path:kind,label:t.title})
  res.json(rows)
 })
 return router
}

export async function alerts(db:PrismaClient){
 const now=new Date()
 const admins=await db.user.findMany({where:{role:'Admin',status:'Active'},select:{id:true}})
 const list:Prisma.AlertCreateManyInput[]=[]
 for(const t of await db.ticket.findMany({where:{resolved:null},include:{owner:true}})){
  for(const [type,due] of [['response',t.responded?null:t.responseDue],['resolution',t.resolutionDue]] as const){
   if(!due||+due>+now+3600000)continue
   const late=due<=now
   const recipients=[t.ownerId,...(late?(t.owner.managerId?[t.owner.managerId]:admins.map(a=>a.id)):[])]
   for(const userId of recipients)list.push({userId,eventKey:[t.id,t.cycle,type,late].join('/'),path:'service-desk',message:'SLA '+type+(late?' breached':' due soon')+' · '+t.subject})
  }
 }
 for(const task of await db.work.findMany({where:{kind:'tasks',status:{not:'Done'},archived:false,due:{lte:now}}}))list.push({userId:task.ownerId,eventKey:task.id+'/'+task.due.toISOString(),path:'tasks',message:'Task overdue · '+task.title})
 if(list.length)await db.alert.createMany({data:list,skipDuplicates:true})
 if(process.env.MAIL_ENABLED!=='true'||!process.env.SMTP_URL||!process.env.MAIL_FROM)return
 const transport=nodemailer.createTransport(process.env.SMTP_URL)
 const queue=await db.alert.findMany({where:{read:false,dismissed:false,sentAt:null,user:{status:'Active',emailAlerts:true}},include:{user:true},take:30})
 for(const a of queue){
  if(a.user.email.endsWith('.test'))continue
  if(!(await db.alert.updateMany({where:{id:a.id,sentAt:null},data:{sentAt:now}})).count)continue
  try{await transport.sendMail({from:process.env.MAIL_FROM,to:a.user.email,subject:'FollowFlow 360 notification',text:'You have a workspace notification. Open FollowFlow to review it.'})}
  catch{await db.alert.update({where:{id:a.id},data:{sentAt:null}})}
 }
}
