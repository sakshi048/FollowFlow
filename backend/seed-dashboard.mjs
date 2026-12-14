import 'dotenv/config'
import {PrismaClient} from '@prisma/client'
if(!process.argv.includes('--include-sample-records')) throw Error('Sample data disabled. Use the application to enter records.')
const url=new URL(process.env.DATABASE_URL)
if(process.env.LOCAL_DEMO!=='true'||process.env.NODE_ENV==='production'||url.hostname!=='localhost'||url.pathname!=='/FollowFlow'||(url.searchParams.get('schema')||'public')!=='public') throw Error('Local demo only')
const db=new PrismaClient()
const now=Date.now(),hour=3600000,at=h=>new Date(now+h*hour)
const companies=['Orbit Labs','Fern Studio','Northstar Foods','Cedar Health','Indigo Mills','Nova Textiles','Lime Design','Harbor Works','Delta Systems','Pine Robotics','River Media','Cloudline','Elm Works','Vista Labs','Sunrise Retail','Horizon Tech']
const leads=[],actions=[],tickets=[],events=[]
try{
 await db.$transaction(async tx=>{
  const owner=async name=>(await tx.user.findUniqueOrThrow({where:{email:name+'@followflow.test'}})).id
  const sales=await owner('sales'),support=await owner('support')
  const stages=['New','Contacted','Qualified','Proposal Sent','Negotiation']
  for(let i=0;i<48;i++){
   const id='DEMO-L'+(101+i),company=companies[i%16]+['',' East',' West'][Math.floor(i/16)]
   const won=i>=36
   const value=25000+(i*37%31)*5000
   const wonAt=won?at(-((i-36)*24*29+6)):null
   const created=won?new Date(wonAt.getTime()-240*hour):at(-200-i*9)
   const stage=won?'Won':stages[(i*7%15)<5?0:(i*7%15)<9?1:(i*7%15)<12?2:(i*7%15)<14?3:4]
   leads.push({id,company,name:'Demo contact '+(i+1),ownerId:sales,stage,value,created,wonAt,booked:won?value:null})
   if(!won)actions.push({id:'F'+id,leadId:id,ownerId:sales,action:['Call buyer','Review quote','Schedule demo','Confirm requirements'][i%4],due:at(i<6?-2-i*26:i<10?(i-6)*2+1:9+(i-10)*18)})
   if(won||i<4)events.push({id:'A'+id,actor:sales,entityId:id,action:(won?'Deal won · ':'Follow-up scheduled · ')+company,created:wonAt||at(-1-i*3)})
  }
  const policies=await tx.slaPolicy.findMany({orderBy:{resolutionMinutes:'asc'}})
  for(let i=0;i<24;i++){
   const p=policies[i%4],id='DEMO-T'+(201+i),closed=i>=8
   const created=at(closed?-96-(i-8)*20:-1-i*1.5)
   const minutes=n=>new Date(created.getTime()+n*60000)
   const subject=['Portal access','Invoice download','Sync failure','Export request'][i%4]+' · '+companies[i%16]
   const resolved=closed?minutes(p.resolutionMinutes*(i===9||i===15?1.15:0.65)):null
   tickets.push({id,subject,ownerId:support,priority:p.priority,created,responseDue:minutes(p.responseMinutes),resolutionDue:minutes(p.resolutionMinutes),responded:minutes(20),resolved,status:closed?'Resolved':'In Progress',summary:closed?'Verified with requester':null,nextAction:closed?null:'Confirm fix with customer'})
   events.push({id:'A'+id,actor:support,entityId:id,action:(closed?'Resolved · ':'Assigned · ')+subject,created:resolved||created})
  }
  await tx.lead.createMany({data:leads,skipDuplicates:true})
  await tx.followUp.createMany({data:actions,skipDuplicates:true})
  await tx.ticket.createMany({data:tickets,skipDuplicates:true})
  await tx.audit.createMany({data:events,skipDuplicates:true})
 },{timeout:20000})
 console.log('Dashboard demo records loaded')
}finally{await db.$disconnect()}
