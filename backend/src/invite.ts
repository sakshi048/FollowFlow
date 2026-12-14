import {randomBytes,createHash} from 'node:crypto'
import type {Prisma,Role} from '@prisma/client'
import {z} from 'zod'

export const digestInvite=(raw:string)=>createHash('sha256').update(raw).digest('hex')
export function inviteUrl(raw:string){
 const base=z.string().url().parse(process.env.APP_ORIGIN||'http://localhost:3000')
 if(process.env.NODE_ENV==='production'&&!base.startsWith('https://'))throw Error('HTTPS APP_ORIGIN required')
 return new URL('/accept-invite#'+raw,base).href
}
export async function invitation(tx:Prisma.TransactionClient,userId:string,actor:string|null){
 const raw=randomBytes(32).toString('hex')
 await tx.session.deleteMany({where:{userId,purpose:'invite'}})
 await tx.session.create({data:{userId,purpose:'invite',digest:digestInvite(raw),expires:new Date(Date.now()+86400000)}})
 await tx.audit.create({data:{actor,module:'Administration',action:'Invitation issued',entityId:userId}})
 return {link:inviteUrl(raw)}
}
export async function inviteUser(tx:Prisma.TransactionClient,fields:{name:string,email:string,role:Role,managerId:string|null},actor:string|null){
 const user=await tx.user.create({data:{...fields,passwordHash:'!',status:'Pending'}})
 return invitation(tx,user.id,actor)
}