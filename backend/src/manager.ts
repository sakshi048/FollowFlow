import {Router} from 'express'
import {PrismaClient} from '@prisma/client'
import {stages,workflows} from '@followflow/shared'
import {z} from 'zod'

const istMonth=(date:Date)=>new Date(+date+19800000).toISOString().slice(0,7)
export function managerDashboard(db:PrismaClient){
 const router=Router()
 router.use((_,res,next)=>{
  if(res.locals.me.role!=='Manager')return res.status(403).json({error:'Manager access required.'})
  next()
 })
 router.get('/',async(req,res)=>{
  const {me,scope,ids}=res.locals
  const can=(kind:string)=>me.rights.includes('Read '+kind)
  const months=z.enum(['3','6','12']).default('6').parse(req.query.months)
  const now=new Date()
  const month=istMonth(now)
  const trend=Array.from({length:Number(months)},(_,i)=>{
   const date=new Date(month+'-01T00:00:00Z')
   date.setUTCMonth(date.getUTCMonth()+1+i-Number(months))
   return {month:date.toISOString().slice(0,7),value:0}
  })
  const [members,leads,tickets,tasks,follow]=await Promise.all([
   db.user.findMany({where:{id:{in:ids}},select:{id:true,name:true,status:true},orderBy:{name:'asc'}}),
   can('leads')?db.lead.findMany({where:{...scope,archivedAt:null},select:{ownerId:true,stage:true,value:true,created:true}}):[],
   can('tickets')?db.ticket.findMany({where:{...scope,resolved:null},select:{subject:true,ownerId:true,responseDue:true,resolutionDue:true,responded:true}}):[],
   can('tasks')?db.work.findMany({where:{...scope,kind:'tasks',archived:false},select:{id:true,title:true,status:true,ownerId:true,due:true},orderBy:{due:'asc'}}):[],
   can('leads')?db.followUp.findMany({where:{...scope,completed:null,cancelled:false,lead:{...scope,archivedAt:null,stage:{in:stages}}},select:{due:true,ownerId:true,action:true,lead:{select:{company:true}}}}):[]
  ])
  const people=new Map(members.map(m=>[m.id,m]))
  const stats=new Map(members.map(m=>[m.id,{...m,leads:0,won:0}]))
  let pipeline=0
  for(const lead of leads){
   const row=stats.get(lead.ownerId)!
   row.leads++
   if(lead.stage==='Won')row.won++
   if(stages.includes(lead.stage))pipeline+=Number(lead.value)
   const point=trend.find(p=>p.month===istMonth(lead.created))
   if(point)point.value+=Number(lead.value)
  }
  const byStage=stages.map(stage=>({stage,count:leads.filter(l=>l.stage===stage).length}))
  const byStatus=workflows.tasks.map(status=>({status,count:tasks.filter(t=>t.status===status).length}))
  const item=(path:string,title:string,q:string,due:Date,owner:string)=>({path,title,q,due,owner:people.get(owner)?.name,late:due<now})
  const queue=[
   ...follow.map(f=>item('leads',f.action+' · '+f.lead.company,f.lead.company,f.due,f.ownerId)),
   ...tickets.map(t=>item('service-desk',t.subject,t.subject,!t.responded&&t.responseDue<t.resolutionDue?t.responseDue:t.resolutionDue,t.ownerId)),
   ...tasks.filter(t=>t.status!=='Done').map(t=>item('tasks',t.title,t.title,t.due,t.ownerId))
  ].sort((a,b)=>+a.due-+b.due)
  res.set('Cache-Control','private, no-store').json({
   sales:can('leads')?{total:leads.length,pipeline:Number(pipeline.toFixed(2)),byStage,trend,
    members:[...stats.values()].filter(m=>m.status==='Active'||m.leads).sort((a,b)=>b.leads-a.leads)}:null,
   tickets:can('tickets')?tickets.length:null,
   tasks:can('tasks')?{total:tasks.length,byStatus,review:tasks.filter(t=>t.status==='Review').map(t=>({...t,owner:people.get(t.ownerId)?.name}))}:null,
   queue,late:queue.filter(i=>i.late).length
  })
 })
 router.post('/review',async(req,res)=>{
  const {me,need}=res.locals
  need('Update tasks')
  const {id,status}=z.object({id:z.string().uuid(),status:z.enum(['Done','In Progress'])}).parse(req.body)
  const updated=await db.$transaction(async tx=>{
   const where={id,kind:'tasks',archived:false,status:'Review',owner:{managerId:me.id,status:'Active' as const}}
   const task=await tx.work.findFirst({where})
   if(!task)return false
   const result=await tx.work.updateMany({where:{...where,ownerId:task.ownerId},data:{status}})
   if(!result.count)return false
   const action=status==='Done'?'Task approved':'Task returned for changes'
   await tx.audit.create({data:{actor:me.id,entityId:id,module:'Operations',action,before:{status:'Review'},after:{status}}})
   await tx.alert.create({data:{userId:task.ownerId,eventKey:crypto.randomUUID(),message:action+' · '+task.title,path:'tasks'}})
   return true
  })
  if(!updated)return res.status(409).json({error:'Task is no longer available for review. Refresh the dashboard.'})
  res.json({ok:true})
 })
 return router
}
