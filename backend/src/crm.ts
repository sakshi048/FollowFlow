import {Router} from 'express'
import {Prisma,PrismaClient} from '@prisma/client'
import {z} from 'zod'
import {stages,proposalSteps} from '@followflow/shared'

const label=z.string().trim().min(1).max(150)
const id=z.string().uuid()
const revision=z.number().int().nonnegative()
const contact=z.object({name:label,job:z.string().trim().max(100),email:z.union([z.literal(''),z.string().trim().email().max(254).toLowerCase()]),phone:z.string().trim().max(24)})
 .strict().refine(d=>!!(d.email||d.phone),'Add a phone number or email.')
const line=z.object({description:label,quantity:z.number().int().positive().max(10000),price:z.number().min(0).max(99999999).multipleOf(0.01)})
const quote=z.object({title:label,lines:z.array(line).min(1).max(50)}).strict()
const steps:Record<string,string[]>=proposalSteps
type User={role:string,id:string,rights:string[]}
function reject(message:string,http=400):never{throw Object.assign(Error(message),{http})}
export function crmScope(me:User,ids:string[]){
 const owner=me.role==='Admin'?{}:{ownerId:{in:ids}}
 const customer=me.rights.includes('Read customers')?owner:{id:{in:[] as string[]}}
 const lead=me.rights.includes('Read leads')?owner:{id:{in:[] as string[]}}
 const proposals:Prisma.ProposalWhereInput={OR:[{lead:{is:lead},leadId:{not:null}},{customer:{is:customer},customerId:{not:null}}]}
 return {customer,lead,proposals}
}
const links={customer:{select:{company:true,ownerId:true,state:true}},lead:{select:{company:true,ownerId:true,stage:true,archivedAt:true}},lines:{orderBy:{position:'asc' as const}}}
const lines=(items:z.infer<typeof quote>['lines'])=>items.map((item,position)=>({...item,position}))
export function crm(db:PrismaClient){
 const api=Router()
 api.get('/:kind',async(req,res)=>{
  const kind=z.enum(['contacts','proposals']).parse(req.params.kind)
  const {me,ids,need}=res.locals
  need('Read '+kind)
  const {customer,lead,proposals}=crmScope(me,ids)
  const customers=await db.customer.findMany({where:{...customer,state:'Active'},select:{id:true,company:true},orderBy:{company:'asc'}})
  if(kind==='contacts'){
   const rows=await db.customerContact.findMany({where:{customer:{is:customer}},include:{customer:{select:{company:true,state:true}}},orderBy:{name:'asc'}})
   return res.json({customers,rows})
  }
  const leads=await db.lead.findMany({where:{...lead,archivedAt:null,stage:{in:stages}},select:{id:true,company:true},orderBy:{company:'asc'}})
  const rows=await db.proposal.findMany({where:proposals,include:links,orderBy:{created:'desc'}})
  res.json({customers,leads,rows})
 })
 api.post('/contacts',async(req,res)=>{
  const {me,ids,need}=res.locals
  const data=z.union([z.object({customerId:id,fields:contact}).strict(),z.object({id,revision,fields:contact}).strict(),z.object({id,revision,archived:z.boolean()}).strict()]).parse(req.body)
  need(('archived' in data?'Archive':'id' in data?'Update':'Create')+' contacts')
  const {customer}=crmScope(me,ids)
  const result=await db.$transaction(async tx=>{
   let entityId:string
   if('id' in data){
    entityId=data.id
    const result=await tx.customerContact.updateMany({where:{id:data.id,revision:data.revision,customer:{is:{...customer,state:'Active'}},archived:'archived' in data?!data.archived:false},
     data:{...('fields' in data?data.fields:{archived:data.archived}),revision:{increment:1}}})
    if(!result.count)reject('Contact unavailable or changed. Refresh and retry.',409)
   }else{
    if(!await tx.customer.count({where:{AND:[customer,{id:data.customerId,state:'Active'}]}}))reject('Choose an active customer.',403)
    entityId=(await tx.customerContact.create({data:{customerId:data.customerId,...data.fields}})).id
   }
   const action='archived' in data?(data.archived?'Contact archived':'Contact restored'):'id' in data?'Contact updated':'Contact created'
   await tx.audit.create({data:{entityId,action,actor:me.id,module:'CRM'}})
   return {id:entityId}
  },{isolationLevel:'Serializable'})
  res.json(result)
 })
 api.post('/proposals',async(req,res)=>{
  const {me,ids,need}=res.locals
  const data=z.union([z.object({parent:z.enum(['lead','customer']),parentId:id,fields:quote}).strict(),z.object({id,revision,fields:quote}).strict(),z.object({id,revision,status:label,feedback:z.string().trim().max(500).default('')}).strict()]).parse(req.body)
  const {customer,lead,proposals}=crmScope(me,ids)
  const result=await db.$transaction(async tx=>{
   if(!('id' in data)){
    need('Create proposals')
    const allowed=data.parent==='lead'?await tx.lead.count({where:{AND:[lead,{id:data.parentId,archivedAt:null,stage:{in:stages}}]}}):await tx.customer.count({where:{AND:[customer,{id:data.parentId,state:'Active'}]}})
    if(!allowed)reject('Choose an accessible lead or active customer.',403)
    const row=await tx.proposal.create({data:{...(data.parent==='lead'?{leadId:data.parentId}:{customerId:data.parentId}),title:data.fields.title,lines:{create:lines(data.fields.lines)}}})
    await tx.audit.create({data:{actor:me.id,module:'CRM',entityId:row.id,action:'Proposal created'}})
    return {id:row.id}
   }
   need('Read proposals')
   const old=await tx.proposal.findFirst({where:{...proposals,id:data.id,revision:data.revision},include:links})
   if(!old)reject('Proposal unavailable or changed. Refresh and retry.',409)
   const ownerId=old.customer?.ownerId||old.lead?.ownerId
   const status='fields' in data?'Draft':data.status
   const approval=['Approved','Returned'].includes(status)
   need((approval?'Approve':'Update')+' proposals')
   if(approval&&me.role!=='Admin'&&ownerId===me.id)reject('An administrator must review your proposal.',403)
   if('fields' in data){
    if(!['Draft','Returned'].includes(old.status))reject('Only drafts and returned proposals can be edited.')
   }else{
    if(!steps[old.status]?.includes(status))reject('Invalid proposal transition.')
    if(status==='Returned'&&!data.feedback)reject('Add a reason for returning this proposal.')
   }
   if(status!=='Withdrawn'&&(old.customer&&old.customer.state!=='Active'||old.lead&&(old.lead.archivedAt||old.lead.stage==='Lost')))reject('The linked record is no longer active.')
   await tx.proposal.update({where:{id:data.id,revision:data.revision},data:{status,revision:{increment:1},feedback:'feedback' in data?data.feedback:'',
    ...('fields' in data?{title:data.fields.title,lines:{deleteMany:{},create:lines(data.fields.lines)}}:{})}})
   await tx.audit.create({data:{actor:me.id,module:'CRM',entityId:data.id,action:'Proposal · '+status,before:{status:old.status},after:{status}}})
   const owner=ownerId?await tx.user.findUnique({where:{id:ownerId},select:{managerId:true}}):null
   if(status==='Review'||approval){
    const recipients=status==='Review'?await tx.user.findMany({where:{status:'Active',OR:[{role:'Admin'},...(owner?.managerId?[{role:'Manager' as const,id:owner.managerId}]:[])]},select:{id:true}}):ownerId?[{id:ownerId}]:[]
    for(const user of recipients)if(user.id!==me.id)await tx.alert.create({data:{userId:user.id,eventKey:'proposal/'+old.id+'/'+old.revision,message:'Proposal · '+status+' · '+old.title,path:'proposals'}})
   }
   return {id:data.id}
  },{isolationLevel:'Serializable'})
  res.json(result)
 })
 return api
}
