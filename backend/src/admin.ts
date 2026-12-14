import 'dotenv/config'
import {PrismaClient} from '@prisma/client'
import {z} from 'zod'
import {invitation,inviteUser} from './invite.js'
const db=new PrismaClient()
const email=z.string().trim().email().toLowerCase().parse(process.argv[2])
if(email.endsWith('.test')&&process.env.NODE_ENV==='production')throw Error('Use a real organization email.')
try{
 const result=await db.$transaction(async tx=>{
  if(await tx.user.count({where:{role:'Admin',status:'Active',NOT:{email:{endsWith:'@followflow.test'}}}}))throw Error('An active administrator already exists')
  const pending=await tx.user.findFirst({where:{email,role:"Admin",status:"Pending",passwordHash:"!"}})
  if(pending)return invitation(tx,pending.id,null)
  return inviteUser(tx,{email,name:process.argv[3]||'Administrator',managerId:null,role:'Admin'},null)
 },{isolationLevel:'Serializable'})
 console.log('Private setup link, valid 24 hours. Do not publish or log.',result.link)
}finally{await db.$disconnect()}