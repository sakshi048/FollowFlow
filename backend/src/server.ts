import {dailyReport,insights} from './insights.js'
import {analytics} from './analytics.js'
import {business,alerts} from './business.js'
import {workspace,scan} from './workspace.js'
import {adminDashboard} from './dashboard.js'
import 'dotenv/config'
import express,{type Response} from 'express'
import cookieParser from 'cookie-parser'
import {rateLimit} from 'express-rate-limit'
import {PrismaClient,Role,Status} from '@prisma/client'
import {z} from 'zod'
import bcrypt from 'bcrypt'
import jwt from 'jsonwebtoken'
import {createHash,randomBytes} from 'node:crypto'
import nodemailer from 'nodemailer'
import {scope} from '@followflow/shared'

const db=new PrismaClient()
const demoAllowed=process.env.NODE_ENV!=='production' &&
 process.env.LOCAL_DEMO==='true' &&
 ['localhost','127.0.0.1'].includes(new URL(process.env.DATABASE_URL!).hostname)
const blockedDemo=(email:string)=>email.endsWith('@followflow.test')&&!demoAllowed
const app=express(), api=express.Router()
// Next.js forwards /api/v1 over loopback on Render.
if(process.env.RENDER==='true')app.set('trust proxy','127.0.0.1')
const origin=process.env.APP_ORIGIN||'http://localhost:3000'
const secret=process.env.JWT_SECRET||''
if(process.env.NODE_ENV==='production'&&(!origin.startsWith('https://')||process.env.LOCAL_DEMO==='true'))throw Error('Set HTTPS APP_ORIGIN and disable demo mode')
if(secret.length<32) throw Error('Set JWT_SECRET to a random secret of at least 32 characters')
const cookies={httpOnly:true,secure:origin.startsWith('https:'),sameSite:'lax' as const,path:'/api/v1'}
const digest=(s:string)=>createHash('sha256').update(s).digest('hex')
const token=()=>randomBytes(32).toString('hex')
const fields={id:true,email:true,name:true,role:true,status:true,lastLogin:true}
const email=z.string().trim().toLowerCase().email().max(254)
const password=z.string().min(10).refine(s=>Buffer.byteLength(s)<=72)
const credentials=z.object({email,password}).strict()
const deny=(res:Response)=>res.status(401).json({error:'Sign in again to continue.'})
const invalid=(res:Response)=>res.status(400).json({error:'Check your details and try again.'})
app.use('/api/v1',api)
api.use(express.json({limit:'1mb'}),cookieParser(),(req,res,next)=>{
 res.set('Cache-Control','no-store')
 if(req.method!=='GET' && req.headers.origin!==origin) return res.sendStatus(403)
 next()
})
api.get('/ping',(_,res)=>{res.json({status:'ok'})})
api.get('/health',async(_,res)=>{await db.$queryRaw`SELECT 1`;res.json({database:'connected'})})
api.use('/auth',rateLimit({skip:req=>req.method==='GET',windowMs:60000,limit:30,message:{error:'Wait a minute and retry.'}}))
api.post('/auth/signup',(_,res)=>res.status(403).json({error:'Invitation required.'}))
api.post('/auth/accept-invite',async(req,res)=>{
 const {token:raw,password:plain}=z.object({token:z.string().length(64),password}).strict().parse(req.body)
 const hash=await bcrypt.hash(plain,12)
 const ok=await db.$transaction(async tx=>{
  const where={digest:digest(raw),purpose:'invite',expires:{gt:new Date()}}
  const invite=await tx.session.findFirst({where,include:{user:true}})
  if(!invite||invite.user.status!=='Pending'||!invite.user.role||blockedDemo(invite.user.email))return false
  if(!(await tx.session.deleteMany({where})).count)return false
  await tx.user.update({where:{id:invite.userId,status:'Pending'},data:{passwordHash:hash,status:'Active'}})
  await tx.audit.create({data:{actor:invite.userId,entityId:invite.userId,module:'Administration',action:'Invitation accepted'}})
  return true
 })
 if(!ok)return res.status(400).json({error:'Invalid or expired invitation. Ask your admin for another link.'})
 res.json({message:'Account activated. Sign in with your new password.'})
})
function issue(res:Response,id:string,raw:string){
 const access=jwt.sign({sub:id,sid:digest(raw)},secret,{expiresIn:'15m'})
 res.cookie('access',access,{...cookies,maxAge:900000}).cookie('refresh',raw,{...cookies,maxAge:604800000}).json({ok:true})
}
const session=(userId:string,raw:string)=>({userId,digest:digest(raw),purpose:'refresh',expires:new Date(Date.now()+604800000)})
api.post('/auth/login',async(req,res)=>{
 const input=credentials.safeParse(req.body)
 if(!input.success) return invalid(res)
 const user=await db.user.findUnique({where:{email:input.data.email}})
 if(!user || blockedDemo(user.email) || !await bcrypt.compare(input.data.password,user.passwordHash) )
  return res.status(401).json({error:'Email or password is incorrect.'})
 if(user.status==='Pending')return res.status(403).json({error:'Finish setting up your password using the invitation link.'})
 if(user.status!=='Active'||!user.role)return res.status(403).json({error:'Access is disabled. Contact your administrator.'})
 const raw=token()
 await db.$transaction([
  db.user.update({where:{id:user.id,status:'Active',passwordHash:user.passwordHash},data:{lastLogin:new Date()}}),
  db.session.create({data:session(user.id,raw)})
 ])
 issue(res,user.id,raw)
})
api.post('/auth/refresh',async(req,res)=>{
 const raw=token()
 const id=await db.$transaction(async tx=>{
  const where={digest:digest(req.cookies.refresh||''),purpose:'refresh',expires:{gt:new Date()},user:{status:Status.Active}}
  const old=await tx.session.findFirst({where})
  if(!old||blockedDemo((await tx.user.findUniqueOrThrow({where:{id:old.userId}})).email)||!(await tx.session.deleteMany({where})).count) return
  await tx.session.create({data:session(old.userId,raw)})
  return old.userId
 })
 if(!id)return deny(res)
 issue(res,id,raw)
})
api.post('/auth/logout',async(req,res)=>{
 await db.session.deleteMany({where:{digest:digest(req.cookies.refresh||''),purpose:'refresh'}})
 res.clearCookie('access',cookies).clearCookie('refresh',cookies).json({ok:true})
})
api.post('/auth/forgot-password',async(req,res)=>{
 const input=z.object({email}).safeParse(req.body)
 if(!input.success)return invalid(res)
 if(!process.env.SMTP_URL||!process.env.MAIL_FROM)return res.status(503).json({error:'Recovery email is not configured.'})
 const user=await db.user.findFirst({where:{email:input.data.email,status:'Active'}})
 res.json({message:'If your account is eligible, check your inbox for a reset link.'})
 if(user&&!blockedDemo(user.email)){
  const raw=token()
  try{
   await db.session.create({data:{userId:user.id,digest:digest(raw),purpose:'reset',expires:new Date(Date.now()+1800000)}})
   await nodemailer.createTransport(process.env.SMTP_URL).sendMail({to:user.email,from:process.env.MAIL_FROM,subject:'Reset your FollowFlow 360 password',text:origin+'/reset-password#'+raw+'\nExpires in 30 minutes.'})
  }catch{console.error('Recovery email delivery failed')}
 }
})
api.post('/auth/reset-password',async(req,res)=>{
 const input=z.object({password,token:z.string().length(64)}).safeParse(req.body)
 if(!input.success)return invalid(res)
 const hash=await bcrypt.hash(input.data.password,12)
 const ok=await db.$transaction(async tx=>{
  const where={digest:digest(input.data.token),purpose:'reset',expires:{gt:new Date()}}
  const old=await tx.session.findFirst({where})
  if(!old||!(await tx.session.deleteMany({where})).count)return false
  await tx.user.update({where:{id:old.userId},data:{passwordHash:hash}})
  await tx.session.deleteMany({where:{userId:old.userId}})
  await tx.audit.create({data:{actor:old.userId,entityId:old.userId,action:'Password reset'}})
  return true
 })
 if(!ok)return res.status(400).json({error:'Invalid or expired link.'})
 res.json({message:'Password updated. Sign in again.'})
})
api.use(async(req,res,next)=>{
 let payload
 try{payload=jwt.verify(req.cookies.access,secret,{algorithms:['HS256']})}catch{return deny(res)}
 if(typeof payload==='string'||!payload.sub||!payload.sid)return deny(res)
 const active=await db.session.findFirst({where:{digest:payload.sid,userId:payload.sub,purpose:'refresh',expires:{gt:new Date()}},select:{user:{select:fields}}})
 if(!active?.user.role||blockedDemo(active.user.email)||active.user.status!=='Active')return deny(res)
 res.locals.me=active.user
 next()
})
api.use(workspace(db))
api.use(insights(db))
api.use(business(db))
api.use('/imports',analytics(db))
api.get('/auth/me',async(_,res)=>{
 const me=res.locals.me
 res.json({...me,unread:await db.alert.count({where:{userId:me.id,read:false,dismissed:false}})})
})
api.use('/dashboard/admin',adminDashboard(db))
api.get('/dashboard',async(_,res)=>{
 const {role,id}=res.locals.me
 const where=role==='Admin'?{}:{managerId:id}
 const counts=role==='Admin'||role==='Manager'
  ? await db.user.groupBy({by:['status'],orderBy:{status:'asc'},where,_count:true})
  : []
 const alerts=await db.alert.findMany({where:{userId:id,read:false},select:{path:true}})
 const inbox:Record<string,number>={}
 for(const {path} of alerts){
  if(scope(role,path))inbox[path]=(inbox[path]||0)+1
 }
 res.json({role,counts:Object.fromEntries(counts.map(c=>[c.status,c._count])),inbox})
})
api.get('/notifications',async(_,res)=>{
 res.json(await db.alert.findMany({where:{userId:res.locals.me.id,dismissed:false},orderBy:{created:'desc'}}))
})
api.patch('/notifications',async(req,res)=>{
 const data=z.object({id:z.string().optional(),read:z.boolean(),dismissed:z.boolean().optional()}).safeParse(req.body)
 if(!data.success)return invalid(res)
 await db.alert.updateMany({where:{id:data.data.id,userId:res.locals.me.id},data:{read:data.data.read,dismissed:data.data.dismissed}})
 res.json({ok:true})
})
api.use('/users',(_,res,next)=>scope(res.locals.me.role,'users')==='all'?next():res.sendStatus(403))
api.get('/users',async(req,res)=>{
 const q=z.object({search:z.string().max(100).default(''),role:z.nativeEnum(Role).optional(),status:z.nativeEnum(Status).optional(),page:z.coerce.number().int().min(1).max(100000).default(1)}).safeParse(req.query)
 if(!q.success)return invalid(res)
 const {search,role,status,page}=q.data
 const contains={contains:search,mode:'insensitive' as const}
 const where={role,status,OR:[{name:contains},{email:contains},{id:contains}]}
 const [items,total,counts]=await db.$transaction([
  db.user.findMany({where,select:{...fields,managerId:true},orderBy:{created:'desc'},take:10,skip:(page-1)*10}),
  db.user.count({where}),db.user.groupBy({by:['status'],orderBy:{status:'asc'},_count:true})
 ])
 res.json({items,total,counts:Object.fromEntries(counts.map(c=>[c.status,c._count]))})
})
const handleError:express.ErrorRequestHandler=(err,_req,res,_next)=>{
 if(err instanceof z.ZodError)return res.status(400).json({error:'Check all fields and use a future deadline.'})
 if(err.http)return res.status(err.http).json({error:err.message})
 if(err.code==='P2002')return res.status(409).json({error:'Duplicate email, phone or conversion.'})
 if(['P2034','P2025'].includes(err.code))return res.status(409).json({error:'Record changed. Refresh and retry.'})
 res.status(500).json({error:'Request failed. Please try again.'})
}
app.use(handleError)
function schedule(label:string,delay:number,job:()=>Promise<unknown>){
 let running=false
 async function tick(){
  if(running)return
  running=true
  try{
   for(let attempt=0;attempt<3;attempt++){
    try{await job();return}
    catch(error){
     const e=error as {code?:string,errorCode?:string,name?:string}
     const code=e.code||e.errorCode||e.name||'Unknown'
     const retry=attempt<2&&['P1001','P1002','P1008','P1017','P2024','P2034'].includes(code)
     console.error(label,code,retry?'retrying':'failed')
     if(!retry)return
     await new Promise(resolve=>setTimeout(resolve,2000*(attempt+1)))
    }
   }
  }finally{running=false}
 }
 setInterval(tick,delay).unref()
 void tick()
}
if(process.env.DAILY_REPORTS==='true')schedule('Daily reports',900000,()=>dailyReport(db))
schedule('Lead follow-ups',60000,()=>scan(db))
schedule('Ticket and task alerts',60000,()=>alerts(db))
app.listen(Number(process.env.PORT||4100),'127.0.0.1')

