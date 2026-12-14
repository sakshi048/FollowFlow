import {Router} from 'express'
import {PrismaClient} from '@prisma/client'
import {workflows} from '@followflow/shared'
import {z} from 'zod'

const day=(d:Date)=>new Date(+d+19800000).toISOString().slice(0,10)
const priorities=['Critical','High','Medium','Low']

export function supportDashboard(db:PrismaClient){
 const api=Router()
 api.get('/dashboard/support',async(req,res)=>{
  const {me,need}=res.locals
  if(me.role!=='Support')return res.sendStatus(403)
  need('Read tickets')
  const now=new Date()
  const month=z.string().regex(/^20\d\d-(0[1-9]|1[0-2])$/).default(day(now).slice(0,7)).parse(req.query.month)
  if(month>day(now).slice(0,7))return res.status(400).json({error:'Select a past or current month.'})
  const start=new Date(month+'-01T00:00:00+05:30')
  const end=new Date(month+'-01T00:00:00Z')
  end.setUTCMonth(end.getUTCMonth()+1)
  end.setTime(+end-19800000)
  const days=Array.from({length:Math.min((+end-+start)/86400000,Math.floor((+now-+start)/86400000)+1)},(_,i)=>({day:i+1,created:0,resolved:0}))
  const ownerId=me.id
  const [tickets,history,recent]=await db.$transaction([
   db.ticket.findMany({where:{ownerId},select:{id:true,subject:true,created:true,status:true,cycle:true,priority:true,responseDue:true,resolutionDue:true,responded:true,resolved:true}}),
   db.$queryRaw<{id:string,cycle:number,started:Date|null,resolved:Date|null,met:boolean}[]>`
    SELECT a."entityId" AS id, (a.after->>'cycle')::int AS cycle,
     min(a.created) AS started, min((a.after->>'resolved')::timestamptz) AS resolved,
     bool_and((a.after->>'responded')::timestamptz <= (a.after->>'responseDue')::timestamptz
      AND (a.after->>'resolved')::timestamptz <= (a.after->>'resolutionDue')::timestamptz)
      FILTER (WHERE a.after->>'resolved' IS NOT NULL) AS met
    FROM audit_logs a JOIN tickets t ON t.id=a."entityId"
    WHERE t."ownerId"=${ownerId} AND a.module='Service Desk' AND a.after ? 'cycle'
    GROUP BY a."entityId",a.after->>'cycle'`,
   db.audit.findMany({where:{module:'Service Desk',after:{path:['ownerId'],equals:ownerId}},select:{id:true,entityId:true,action:true,created:true},orderBy:{created:'desc'},take:12})
  ],{isolationLevel:'RepeatableRead'})
  const events=new Map(history.map(h=>[h.id+'/'+h.cycle,h]))
  const index=new Map(tickets.map(t=>[t.id,t]))
  for(const t of tickets){
   if(t.created>=start&&t.created<end&&t.created<=now)days[Number(day(t.created).slice(-2))-1].created++
   const key=t.id+'/'+t.cycle
   if(t.resolved)events.set(key,{id:t.id,cycle:t.cycle,started:events.get(key)?.started??null,resolved:t.resolved,
    met:!!t.responded&&t.responded<=t.responseDue&&t.resolved<=t.resolutionDue})
  }
  let resolved=0,met=0,duration=0,timed=0
  for(const event of events.values()){
   const at=event.resolved
   if(!at||at<start||at>=end||at>now)continue
   resolved++
   if(event.met)met++
   days[Number(day(at).slice(-2))-1].resolved++
   const opened=event.cycle===1?index.get(event.id)?.created:event.started
   if(opened&&at>=opened){duration+=+at-+opened;timed++}
  }
  const queue=tickets.filter(t=>!t.resolved).map(t=>{
   const due=t.responded?t.resolutionDue:t.responseDue
   return {id:t.id,subject:t.subject,status:t.status,priority:t.priority,due,late:due<=now,deadline:t.responded?'Resolution':'Response'}
  }).sort((a,b)=>+a.due-+b.due)
  const activity=recent.filter(a=>index.has(a.entityId)).map(a=>({...a,subject:index.get(a.entityId)!.subject}))
  res.set('Cache-Control','private, no-store').json({month,days,queue,activity,resolved,
   assigned:tickets.length,minutes:timed?Math.round(duration/timed/60000):null,
   compliance:resolved?Math.round(1000*met/resolved)/10:null,
   priorities:priorities.map(name=>({name,count:queue.filter(t=>t.priority===name).length})),
   statuses:workflows.tickets.map(name=>({name,count:tickets.filter(t=>t.status===name).length}))})
 })
 api.get('/tickets/:id/notes',async(req,res)=>{
  const {scope,need}=res.locals
  need('Read tickets')
  const id=String(req.params.id)
  await db.ticket.findFirstOrThrow({where:{...scope,id},select:{id:true}})
  const notes=await db.audit.findMany({where:{module:'Service Desk',action:'Internal note added',entityId:id},orderBy:{created:'desc'},select:{id:true,created:true,after:true}})
  res.json(notes.map(n=>({id:n.id,created:n.created,text:(n.after as {text:string}).text})))
 })
 api.post('/tickets/:id/notes',async(req,res)=>{
  const {me,scope,need}=res.locals
  need('Update tickets')
  const id=String(req.params.id)
  const text=z.string().trim().min(1).max(1500).parse(req.body.text)
  await db.$transaction(async tx=>{
   const ticket=await tx.ticket.findFirstOrThrow({where:{...scope,id},select:{ownerId:true}})
   await tx.audit.create({data:{module:'Service Desk',actor:me.id,entityId:id,action:'Internal note added',after:{text,ownerId:ticket.ownerId}}})
  },{isolationLevel:'Serializable'})
  res.status(201).json({ok:true})
 })
 return api
}
