import {PrismaClient,Prisma} from '@prisma/client'
import {Router} from 'express'
import {execFile} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import {defaults} from '@followflow/shared'

const ist=(now:Date)=>new Date(+now+19800000).toISOString()
function worker(data:unknown){
 return new Promise<Record<string,any>>((resolve,reject)=>{
  const child=execFile(process.env.PYTHON_BIN||'python',['-I',fileURLToPath(new URL('../insights.py',import.meta.url))],
   {timeout:45000,maxBuffer:16*1024*1024,windowsHide:true,env:{PATH:process.env.PATH,SystemRoot:process.env.SystemRoot,TEMP:process.env.TEMP}},(err,out)=>{
    try{if(err)throw err;resolve(JSON.parse(out))}
    catch{reject(Object.assign(Error('Analytics unavailable. Check the Python worker.'),{http:503}))}
   })
  child.stdin?.on('error',()=>{}).end(JSON.stringify(data))
 })
}
async function analyze(db:PrismaClient,rights:string[],ids?:string[]){
 const scope=ids?{ownerId:{in:ids}}:{}
 const can=(kind:string)=>rights.includes('Read '+kind)
 const now=new Date()
 const input=await db.$transaction(async tx=>{
  const staff=await tx.user.findMany({where:{id:ids?{in:ids}:undefined},select:{id:true,name:true}})
  const customers=can('customers')?await tx.customer.findMany({where:{...scope,state:{not:'Archived'}},select:{id:true,company:true,name:true,email:true,phone:true}}):[]
  const leads=can('leads')?await tx.lead.findMany({where:{...scope,archivedAt:null},select:{ownerId:true,company:true,phone:true,email:true,stage:true,value:true,booked:true,wonAt:true,actions:{select:{completed:true,outcome:true,cancelled:true,due:true}}}}):[]
  const tasks=can('tasks')?await tx.work.findMany({where:{...scope,kind:'tasks',archived:false},select:{ownerId:true,status:true}}):[]
  const tickets=can('tickets')?await tx.ticket.findMany({where:scope,select:{ownerId:true,resolved:true}}):[]
  return {staff,customers,leads,tasks,tickets,now}
 },{isolationLevel:'RepeatableRead',timeout:20000})
 return worker(input)
}
let active=false
export async function dailyReport(db:PrismaClient,now=new Date()){
 const date=ist(now)
 if(active||date.slice(11,13)<'08')return
 active=true
 try{
  const day=date.slice(0,10)
  if(await db.dailyReport.findUnique({where:{day}}))return
  const report=await analyze(db,defaults('Admin'))
  const summary={booked:report.booked,overdue:report.overdue,missing:report.missing,lost:report.lost,duplicates:report.matches.length,forecast:report.forecast}
  await db.dailyReport.upsert({where:{day},create:{day,summary},update:{}})
 }finally{active=false}
}
export function insights(db:PrismaClient){
 const router=Router()
 router.get('/insights',async(_,res)=>{
  const {me,need,ids}=res.locals
  need('Read reports')
  const admin=me.role==='Admin'
  const data=await analyze(db,me.rights,admin?undefined:ids)
  const history=admin?await db.dailyReport.findMany({take:30,orderBy:{day:'desc'}}):[]
  res.json({...data,history})
 })
 return router
}
