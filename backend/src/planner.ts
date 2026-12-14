import {Router} from 'express'
import {PrismaClient} from '@prisma/client'
import {z} from 'zod'
import {stages} from '@followflow/shared'

const edit=z.object({
 kind:z.enum(['Event','Task','Note']),title:z.string().trim().min(1).max(140),
 details:z.string().trim().max(2000),due:z.string().datetime().transform(v=>new Date(v)),
 minutes:z.number().int().min(0).max(1440),high:z.boolean()
}).strict().refine(v=>v.kind==='Event'?v.minutes>0:v.minutes===0)
const revision=z.number().int().nonnegative()
const change=z.union([edit,z.object({done:z.boolean()}).strict()])

export function planner(db:PrismaClient){
 const api=Router()
 api.get('/',async(_,res)=>{
  const {me}=res.locals
  const ownerId=me.id
  const read=(kind:string)=>me.rights.includes('Read '+kind)
  const [personal,follow,tickets,work]=await Promise.all([
   db.plannerItem.findMany({where:{ownerId},select:{id:true,title:true,details:true,kind:true,due:true,minutes:true,high:true,done:true,revision:true}}),
   read('leads')?db.followUp.findMany({where:{ownerId,cancelled:false,completed:null,lead:{ownerId,archivedAt:null,stage:{in:stages}}},
    select:{id:true,due:true,action:true,lead:{select:{company:true,priority:true}}}}):[],
   read('tickets')?db.ticket.findMany({where:{ownerId,resolved:null},select:{id:true,subject:true,priority:true,responded:true,responseDue:true,resolutionDue:true}}):[],
   db.work.findMany({where:{ownerId,archived:false,kind:{in:['projects','tasks','orders'].filter(read)},status:{notIn:['Completed','Cancelled']}},
    select:{id:true,title:true,status:true,kind:true,due:true}})
  ])
  const entries=[
   ...personal,
   ...follow.map(f=>({id:f.id,kind:'Follow-up',title:f.lead.company,details:f.action,due:f.due,high:f.lead.priority==='High',href:'/leads?q='+encodeURIComponent(f.lead.company)})),
   ...tickets.map(t=>({id:t.id,kind:'Ticket',title:t.subject,details:t.responded?'Resolution due':'First response due',due:t.responded?t.resolutionDue:t.responseDue,high:['High','Critical'].includes(t.priority),href:'/service-desk?q='+t.id})),
   ...work.map(w=>({id:w.id,kind:w.kind==='tasks'?'Task':w.kind==='projects'?'Project':'Order',title:w.title,details:w.status,due:w.due,done:w.status==='Done',href:'/'+w.kind+'?q='+w.id}))
  ].sort((a,b)=>+a.due-+b.due)
  res.set('Cache-Control','private, no-store').json(entries)
 })
 api.post('/',async(req,res)=>{
  const item=await db.plannerItem.create({data:{ownerId:res.locals.me.id,...edit.parse(req.body)}})
  res.status(201).json(item)
 })
 api.patch('/:id',async(req,res)=>{
  const {version,fields}=z.object({version:revision,fields:change}).strict().parse(req.body)
  const result=await db.plannerItem.updateMany({where:{id:String(req.params.id),ownerId:res.locals.me.id,revision:version,...('done' in fields?{kind:'Task'}:{kind:fields.kind})},
   data:{...fields,revision:{increment:1}}})
  if(!result.count)return res.status(409).json({error:'Item changed or unavailable. Refresh and try again.'})
  res.json({ok:true})
 })
 api.delete('/:id',async(req,res)=>{
  const result=await db.plannerItem.deleteMany({where:{id:String(req.params.id),ownerId:res.locals.me.id,revision:revision.parse(req.body.version)}})
  if(!result.count)return res.status(409).json({error:'Item changed or unavailable. Refresh and try again.'})
  res.json({ok:true})
 })
 return api
}
