import {Router} from 'express'
import {PrismaClient} from '@prisma/client'
import {z} from 'zod'
import {stages} from '@followflow/shared'

const monthKey=(date:Date)=>new Date(+date+19800000).toISOString().slice(0,7)
const monthInput=z.string().regex(/^20\d\d-(0[1-9]|1[0-2])$/)
const key=(ownerId:string,month:string)=>({ownerId_month:{ownerId,month}})

export function salesDashboard(db:PrismaClient){
 const api=Router()
 api.get('/dashboard/sales',async(req,res)=>{
  const {me}=res.locals
  if(me.role!=='Sales')return res.sendStatus(403)
  const now=new Date()
  const month=monthInput.default(monthKey(now)).parse(req.query.month)
  const trend=Array.from({length:6},(_,i)=>{
   const d=new Date(month+'-01T00:00:00Z')
   d.setUTCMonth(d.getUTCMonth()-5+i)
   return {month:d.toISOString().slice(0,7),value:0}
  })
  const ownerId=me.id
  const tasks=me.rights.includes('Read tasks')?await db.work.findMany({
   where:{ownerId,kind:'tasks',archived:false,status:{not:'Done'}},
   select:{id:true,title:true,due:true,status:true},orderBy:{due:'asc'}
  }):null
  res.set('Cache-Control','private, no-store')
  if(!me.rights.includes('Read leads'))return res.json({month,tasks,sales:null})
  const where={ownerId,archivedAt:null}
  const [rows,follow,target]=await db.$transaction([
   db.lead.findMany({where,select:{source:true,value:true,stage:true,wonAt:true,booked:true}}),
   db.followUp.findMany({where:{ownerId,cancelled:false,completed:null,lead:{...where,stage:{in:stages}}},
    select:{id:true,due:true,action:true,lead:{select:{company:true}}},orderBy:{due:'asc'}}),
   db.salesTarget.findUnique({where:key(ownerId,month),select:{amount:true,deals:true}})
  ],{isolationLevel:'RepeatableRead'})
  const sources=new Map<string,number>()
  const byStage=stages.map(stage=>({stage,count:0}))
  let won=0,paise=0
  for(const row of rows){
   sources.set(row.source,(sources.get(row.source)||0)+1)
   const bucket=byStage.find(b=>b.stage===row.stage)
   if(bucket){bucket.count++;paise+=Math.round(Number(row.value)*100)}
   if(row.stage==='Won'&&row.wonAt){
    const booked=monthKey(row.wonAt)
    if(booked===month)won++
    const point=trend.find(p=>p.month===booked)
    if(point)point.value+=Math.round(Number(row.booked)*100)
   }
  }
  for(const point of trend)point.value/=100
  const today=new Date(+now+19800000).toISOString().slice(0,10)
  const tomorrow=+new Date(today+'T00:00:00+05:30')+86400000
  res.json({tasks,month,sales:{total:rows.length,pipeline:paise/100,byStage,won,trend,
   sources:[...sources].map(([name,count])=>({name,count})).sort((a,b)=>b.count-a.count),
   due:follow.filter(f=>+f.due<tomorrow).length,
   follow:follow.map(f=>({id:f.id,company:f.lead.company,action:f.action,due:f.due,late:f.due<now})),
   target:target&&{amount:Number(target.amount),deals:target.deals}}})
 })

 api.use('/sales-targets',(_,res,next)=>{
  if(!['Admin','Manager'].includes(res.locals.me.role))return res.sendStatus(403)
  res.locals.need('Assign leads')
  next()
 })
 api.get('/sales-targets',async(req,res)=>{
  const {me}=res.locals
  const month=monthInput.parse(req.query.month)
  const staff=await db.user.findMany({
   where:{role:'Sales',status:'Active',managerId:me.role==='Manager'?me.id:undefined},
   select:{id:true,name:true,salesTargets:{where:{month},select:{amount:true,deals:true}}},orderBy:{name:'asc'}
  })
  res.json(staff.map(({id,name,salesTargets})=>({id,name,target:salesTargets[0]??null})))
 })
 api.put('/sales-targets',async(req,res)=>{
  const {me}=res.locals
  const {ownerId,month,amount,deals}=z.object({ownerId:z.string().uuid(),month:monthInput,
   amount:z.number().positive().max(999999999999).multipleOf(0.01),deals:z.number().int().min(1).max(1000000)}).strict().parse(req.body)
  if(month<monthKey(new Date()))return res.status(400).json({error:'Choose the current or a future month.'})
  const saved=await db.$transaction(async tx=>{
   const member=await tx.user.findFirst({where:{id:ownerId,role:'Sales',status:'Active',managerId:me.role==='Manager'?me.id:undefined}})
   if(!member)return false
   const where=key(ownerId,month)
   const old=await tx.salesTarget.findUnique({where})
   if(old&&old.deals===deals&&Number(old.amount)===amount)return true
   await tx.salesTarget.upsert({where,create:{ownerId,month,amount,deals},update:{amount,deals}})
   await tx.audit.create({data:{module:'CRM',actor:me.id,entityId:ownerId,action:'Sales target updated',before:old?{month,amount:Number(old.amount),deals:old.deals}:undefined,after:{month,amount,deals}}})
   await tx.alert.create({data:{userId:ownerId,message:'Sales targets updated for '+month,path:'dashboard',eventKey:crypto.randomUUID()}})
   return true
  },{isolationLevel:'Serializable'})
  if(!saved)return res.sendStatus(403)
  res.json({ok:true})
 })
 return api
}
