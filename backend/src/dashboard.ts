import {PrismaClient} from '@prisma/client'
import {Router} from 'express'
import {z} from 'zod'
import {stages} from '@followflow/shared'

const pending={completed:null,cancelled:false}
export function adminDashboard(db:PrismaClient){
 const router=Router()
 router.use((_,res,next)=>res.locals.me.role==='Admin'?next():res.sendStatus(403))
 router.get('/',async(_,res)=>{
  const now=new Date()
  const [actions,tickets,bookings,closed,activity]=await db.$transaction([
   db.followUp.findMany({where:pending,select:{id:true,due:true,action:true,owner:{select:{name:true}},lead:{select:{company:true,value:true,stage:true}}},orderBy:{due:'asc'}}),
   db.ticket.findMany({where:{resolved:null},select:{id:true,subject:true,owner:{select:{name:true}},nextAction:true,responded:true,responseDue:true,resolutionDue:true,priority:true}}),
   db.$queryRaw<{month:string,value:number}[]>`
    SELECT to_char("wonAt" AT TIME ZONE 'Asia/Kolkata','YYYY-MM') AS month, sum(booked)::float8 AS value
    FROM leads WHERE stage='Won' AND "wonAt"<=now() GROUP BY 1 ORDER BY 1`,
   db.$queryRaw<{total:number,met:number}[]>`
    SELECT count(*)::int AS total, count(*) FILTER(WHERE responded<="responseDue" AND resolved<="resolutionDue")::int AS met
    FROM tickets WHERE resolved<=now()`,
   db.audit.findMany({where:{module:{not:'System'}},orderBy:{created:'desc'},take:12,select:{id:true,action:true,created:true,entityId:true}})
  ],{isolationLevel:'RepeatableRead'})
  const leads=actions.map(a=>({id:a.id,type:'lead',title:a.lead.company,stage:a.lead.stage,value:Number(a.lead.value),owner:a.owner.name,action:a.action,due:a.due,late:a.due<now}))
  const service=tickets.map(t=>{
   const due=t.responded?t.resolutionDue:t.responseDue
   return {id:t.id,type:'ticket',title:t.subject,owner:t.owner.name,stage:t.priority,action:t.nextAction,due,late:due<now,value:0}
  })
  const sum=(items:typeof leads)=>items.reduce((n,l)=>n+Math.round(l.value*100),0)/100
  const pipeline=stages.map(stage=>{
   const rows=leads.filter(l=>l.stage===stage)
   return {stage,count:rows.length,value:sum(rows)}
  })
  const late=leads.filter(l=>l.late)
  const sla=closed[0]
  res.json({asOf:now,pipeline,bookings,activity,sla,
   metrics:{pipeline:sum(leads),active:leads.length,overdue:late.length,risk:sum(late),tickets:service.length,compliance:sla.total?Math.round(sla.met*1000/sla.total)/10:null},
   queue:[...leads,...service].sort((a,b)=>a.due.getTime()-b.due.getTime())})
 })
 router.post('/follow-up',async(req,res)=>{
  const parsed=z.object({id:z.string().min(1),outcome:z.enum(['Interested','No Response','Meeting Scheduled','Proposal Requested','Call Back Later','Not Interested']),action:z.string().trim().min(1).max(160),due:z.string().datetime().transform(s=>new Date(s)).refine(d=>d.getTime()>Date.now())}).strict().safeParse(req.body)
  if(!parsed.success)return res.status(400).json({error:'Enter an outcome, next action and future deadline.'})
  const {id,outcome,action,due}=parsed.data
  const ok=await db.$transaction(async tx=>{
   const old=await tx.followUp.findFirst({where:{id,...pending},include:{lead:true}})
   if(!old)return false
   const changed=await tx.followUp.updateMany({where:{id,...pending},data:{completed:new Date(),outcome}})
   if(!changed.count)return false
   await tx.followUp.create({data:{leadId:old.leadId,ownerId:old.ownerId,action,due}})
   await tx.lead.update({where:{id:old.leadId},data:{revision:{increment:1}}})
   await tx.audit.create({data:{module:'CRM',actor:res.locals.me.id,entityId:old.leadId,action:'Follow-up completed · '+old.lead.company,before:{action:old.action,due:old.due.toISOString()},after:{outcome,action,due:due.toISOString()}}})
   return true
  })
  if(!ok)return res.status(409).json({error:'This follow-up has changed. Refresh and try again.'})
  res.json({ok})
 })
 return router
}
