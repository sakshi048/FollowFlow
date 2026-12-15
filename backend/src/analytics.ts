import {PrismaClient} from '@prisma/client'
import {Router} from 'express'
import {execFile} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import {z} from 'zod'

const text=z.string().min(1).max(150)
const row=z.object({company:text,name:text,email:z.string().email().max(254),action:text,
 value:z.string().regex(/^\d{1,12}(\.\d{1,2})?$/).transform(Number),
 due:z.string().datetime().transform(v=>new Date(v)).refine(v=>+v>Date.now(),'Deadline must be in the future (IST)')})
function normalize(csv:string){
 return new Promise<unknown[]>((resolve,reject)=>{
  const child=execFile(process.env.PYTHON_BIN||'python',['-I',fileURLToPath(new URL('../etl.py',import.meta.url))],{timeout:30000,windowsHide:true,env:{PATH:process.env.PATH,SystemRoot:process.env.SystemRoot,TEMP:process.env.TEMP}},(e,out)=>{
   if(e)return reject(Object.assign(Error('Python worker unavailable. Check Python and pandas.'),{http:503}))
   try{resolve(z.array(z.unknown()).min(1).max(500).parse(JSON.parse(out)))}catch{reject(Object.assign(Error('Invalid CSV. Use the template with 1–500 rows.'),{http:400}))}
  })
  child.stdin?.on('error',()=>{}).end(csv)
 })
}
export function analytics(db:PrismaClient){
 const router=Router()
 router.use((_,res,next)=>res.locals.me.role==='Admin'?next():res.sendStatus(403))
 router.get('/jobs',async(_,res)=>res.json(await db.importJob.findMany({orderBy:{created:'desc'},take:30})))
 router.post('/leads',async(req,res)=>{
  const {csv,commit,ownerId}=z.object({csv:z.string().min(1).max(400000),commit:z.boolean(),ownerId:text}).parse(req.body)
  const rows=await normalize(csv)
  const actor=res.locals.me.id
  const result=await db.$transaction(async tx=>{
   await tx.user.findUniqueOrThrow({where:{id:ownerId,status:'Active',role:{in:['Admin','Sales','Manager']}}})
   const seen=new Set<string>(),errors:{row:number,reason:string}[]=[],valid:z.infer<typeof row>[]=[]
   const existing=await tx.lead.findMany({where:{archivedAt:null,email:{in:rows.map((r:any)=>r.email),mode:'insensitive'}},select:{email:true}})
   const customers=await tx.customer.findMany({where:{state:{not:'Archived'},email:{in:rows.map((r:any)=>r.email),mode:'insensitive'}},select:{email:true}})
   for(const l of [...existing,...customers])if(l.email)seen.add(l.email.toLowerCase())
   rows.forEach((r,i)=>{
    const parsed=row.safeParse(r)
    if(!parsed.success)errors.push({row:i+2,reason:parsed.error.issues.map(issue=>{
     if(issue.path[0]!=='due')return 'Invalid or missing '+String(issue.path[0])
     return issue.code==='custom'?issue.message:'Use YYYY-MM-DD HH:mm or DD-MM-YYYY HH:mm (IST)'
    }).join('; ')})
    else if(seen.has(parsed.data.email))errors.push({row:i+2,reason:'Duplicate email'})
    else {seen.add(parsed.data.email);valid.push(parsed.data)}
   })
   if(commit){
    const job=await tx.importJob.create({data:{actor,total:rows.length,imported:valid.length,errors}})
    const leads=valid.map(({action,due,...l})=>({...l,id:crypto.randomUUID(),ownerId,source:'CSV'}))
    await tx.lead.createMany({data:leads})
    await tx.followUp.createMany({data:valid.map(({action,due},i)=>({ownerId,leadId:leads[i].id,action,due}))})
    if(valid.length)await tx.alert.create({data:{eventKey:job.id,userId:ownerId,message:valid.length+' imported leads assigned',path:'leads'}})
    await tx.audit.create({data:{actor,module:'Analytics',entityId:job.id,action:'Imported '+valid.length+' leads',after:{ownerId,total:rows.length}}})
   }
   return {errors,valid:valid.length,total:rows.length,preview:valid.slice(0,5)}
  },{isolationLevel:'Serializable',timeout:20000})
  res.json(result)
 })
 return router
}