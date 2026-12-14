import 'dotenv/config'
import {PrismaClient} from '@prisma/client'
import bcrypt from 'bcrypt'

const url=new URL(process.env.DATABASE_URL)
const password=process.env.DEMO_PASSWORD
if(process.env.NODE_ENV==='production'||process.env.LOCAL_DEMO!=='true'||
 !['localhost','127.0.0.1'].includes(url.hostname)||url.pathname!=='/FollowFlow'||
 (url.searchParams.get('schema')||'public')!=='public'||!password||password.length<14)
 throw Error('Requires local FollowFlow, LOCAL_DEMO=true and a private DEMO_PASSWORD of 14+ characters.')

const db=new PrismaClient()
const names={Admin:'Admin',Manager:'Manager',Sales:'Sales Executive',Support:'Support Executive',Project:'Project Member'}
const rows=await Promise.all(Object.entries(names).map(async ([role,name])=>({
 role,name,email:role.toLowerCase()+'@followflow.test',passwordHash:await bcrypt.hash(password,12)
})))
try{
 await db.$transaction(async tx=>{
  const existing=await tx.user.findMany({select:{email:true}})
  const replace=process.argv.includes('--replace-single-admin')
  if(replace){
   const email=process.env.REPLACE_ACCOUNT
   if(!email||existing.length!==1||existing[0].email!==email)throw Error('Expected exactly the specified account.')
   const old=await tx.user.findUniqueOrThrow({where:{email,role:'Admin'}})
   await tx.session.deleteMany({where:{userId:old.id}})
   await tx.alert.deleteMany({where:{userId:old.id}})
   await tx.user.delete({where:{id:old.id}})
   await tx.audit.create({data:{action:'Local account removed',entityId:old.id}})
  }else if(existing.some(u=>!rows.some(r=>r.email===u.email))){
   throw Error('Database contains non-demo accounts. No changes made.')
  }
  let managerId=null
  for(const row of rows){
   const data={...row,status:'Active',managerId}
   const user=await tx.user.upsert({where:{email:row.email},create:data,update:data})
   if(row.role==='Manager')managerId=user.id
   await tx.session.deleteMany({where:{userId:user.id}})
   await tx.audit.create({data:{entityId:user.id,action:'Demo account configured'}})
  }
 },{isolationLevel:'Serializable',timeout:15000})
 console.log('Five local accounts ready.')
}finally{await db.$disconnect()}
