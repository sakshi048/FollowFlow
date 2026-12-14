import {Router} from 'express'
import {Prisma,PrismaClient} from '@prisma/client'
import {z} from 'zod'
import {workflows} from '@followflow/shared'

type Member={id:string,rights:string[]}
const ist=(d:Date)=>new Date(+d+19800000).toISOString().slice(0,10)
export function projectScope(me:Member):Prisma.WorkWhereInput{
 const owned={ownerId:me.id}
 return {kind:'projects',archived:false,OR:me.rights.includes('Read tasks')
  ?[owned,{tasks:{some:{...owned,kind:'tasks',archived:false}}}]:[owned]}
}
export async function projectList(tx:Prisma.TransactionClient,me:Member){
 return tx.work.findMany({where:projectScope(me),orderBy:{due:'asc'},select:{
  id:true,title:true,status:true,due:true,owner:{select:{name:true}},
  tasks:me.rights.includes('Read tasks')?{where:{kind:'tasks',ownerId:me.id,archived:false},select:{status:true}}:false
 }})
}

export async function memberUpdate(tx:Prisma.TransactionClient,me:Member,id:string,status:string){
 const previous=status==='Review'?'In Progress':'To Do'
 const task=await tx.work.findFirst({where:{id,kind:'tasks',archived:false,ownerId:me.id},select:{title:true,status:true,owner:{select:{managerId:true}}}})
 if(!task||!['Review','In Progress'].includes(status)||task.status!==previous)
  throw Object.assign(Error('Task is unavailable or its status changed. Refresh and retry.'),{http:409})
 const updated=await tx.work.updateMany({where:{id,ownerId:me.id,status:previous,archived:false},data:{status}})
 if(!updated.count)throw Object.assign(Error('Task changed. Refresh and retry.'),{http:409})
 await tx.audit.create({data:{module:'Operations',entityId:id,actor:me.id,action:status==='Review'?'Submitted for review':'Task started',before:{status:previous},after:{status,ownerId:me.id}}})
 if(status==='Review'){
  const supervisors=await tx.user.findMany({where:{status:'Active',...(task.owner.managerId?{role:'Manager' as const,id:task.owner.managerId}:{role:'Admin' as const})},select:{id:true}})
  for(const person of supervisors)await tx.alert.create({data:{userId:person.id,path:task.owner.managerId?'dashboard':'tasks',eventKey:crypto.randomUUID(),message:'Task ready for review · '+task.title}})
 }
 return {id,status}
}

export function projectDashboard(db:PrismaClient){
 const router=Router()
 router.use((_,res,next)=>{
  if(res.locals.me.role!=='Project')return res.sendStatus(403)
  next()
 })
 router.post('/status',async(req,res)=>{
  const {me,need}=res.locals
  need('Update tasks')
  const {id,status}=z.object({id:z.string().uuid(),status:z.enum(['In Progress','Review'])}).strict().parse(req.body)
  res.json(await db.$transaction(tx=>memberUpdate(tx,me,id,status)))
 })
 router.get('/',async(_,res)=>{
  const {me}=res.locals
  const now=new Date()
  const today=ist(now)
  const midnight=new Date(today+'T00:00:00+05:30')
  const monday=+midnight-((new Date(today).getUTCDay()+6)%7)*86400000
  const data=await db.$transaction(async tx=>{
   const projects=me.rights.includes('Read projects')?await projectList(tx,me):null
   const tasks=me.rights.includes('Read tasks')?await tx.work.findMany({
    where:{kind:'tasks',archived:false,ownerId:me.id},orderBy:{due:'asc'},
    select:{id:true,title:true,status:true,due:true,projectId:true}
   }):null
   const projectNames=new Map(projects?.map(p=>[p.id,p.title]))
   const rows=[
    ...(projects||[]).map(p=>({...p,path:'projects',done:p.status==='Completed'})),
    ...(tasks||[]).map(t=>({...t,path:'tasks',done:t.status==='Done'}))
   ]
   const records=new Map(rows.map(r=>[r.id,r]))
   const events=rows.length?await tx.audit.findMany({
    where:{module:'Operations',entityId:{in:[...records.keys()]},OR:[{actor:me.id},{after:{path:['ownerId'],equals:me.id}},{action:{in:['Task approved','Task returned for changes']}}]},
    orderBy:{created:'desc'},take:12,select:{id:true,entityId:true,action:true,created:true}
   }):[]
   const pending=tasks?.filter(t=>t.status!=='Done')||[]
   return {
    projects:projects?.map(p=>({id:p.id,title:p.title,due:p.due,status:p.status,
     total:p.tasks?.length||0,completed:p.tasks?.filter(t=>t.status==='Done').length||0,late:p.status!=='Completed'&&p.due<now}))??null,
    tasks:tasks?{total:tasks.length,done:tasks.length-pending.length,
     week:pending.filter(t=>+t.due>=monday&&+t.due<monday+7*86400000).length,
     byStatus:workflows.tasks.map(status=>({status,count:tasks.filter(t=>t.status===status).length})),
     items:tasks.map(t=>({id:t.id,title:t.title,status:t.status,due:t.due,project:projectNames.get(t.projectId||''),late:t.status!=='Done'&&t.due<now,week:+t.due>=monday&&+t.due<monday+7*86400000}))
    }:null,
    schedule:rows.filter(r=>!r.done&&ist(r.due)===today).sort((a,b)=>+a.due-+b.due).map(r=>({id:r.id,title:r.title,due:r.due,path:r.path})),
    activity:events.map(e=>({ ...e,title:records.get(e.entityId)!.title,path:records.get(e.entityId)!.path }))
   }
  },{isolationLevel:'RepeatableRead'})
  res.set('Cache-Control','private, no-store').json(data)
 })
 return router
}
