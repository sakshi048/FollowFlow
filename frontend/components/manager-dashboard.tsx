'use client'
import {useState} from 'react'
import {useMutation,useQuery,useQueryClient} from '@tanstack/react-query'
import {AreaChart,Area,ResponsiveContainer,Tooltip,XAxis,YAxis,CartesianGrid} from 'recharts'
import {Users,Layers,Handshake,Headphones,CircleCheck,ChartNoAxesCombined,Filter,CalendarDays,Zap,UserPlus,FolderPlus,ListPlus,ChartColumn,ClipboardCheck,RefreshCw} from 'lucide-react'
import {type Account,date} from './users'
import {api} from '../lib/api'

type Summary={
 sales:null|{total:number,pipeline:number,byStage:{stage:string,count:number}[],trend:{month:string,value:number}[],members:{id:string,name:string,leads:number,won:number}[]}
 tickets:number|null
 tasks:null|{total:number,byStatus:{status:string,count:number}[],review:{id:string,title:string,owner:string,ownerId:string,due:string}[]}
 queue:{path:string,title:string,q:string,due:string,owner:string,late:boolean}[]
 late:number
}
const colors=['#075438','#27874e','#79bc46','#bcdf58','#e3f89b']
const money=(n:number)=>'₹'+(n>=100000?Number((n/100000).toFixed(2))+'L':n.toLocaleString('en-IN'))
const pct=(n:number,total:number)=>total?Math.round(n*100/total)+'%':'—'
const actions=[
 ['Create leads','/leads?create=1','New lead',UserPlus],
 ['Create tasks','/tasks?create=1','New task',ListPlus],
 ['Create projects','/projects?create=1','New project',FolderPlus],
 ['Read reports','/reports','Reports',ChartColumn]
] as const

export default function ManagerDashboard({me}:{me:Account}){
 const [months,range]=useState('6')
 const [all,expand]=useState(false)
 const client=useQueryClient()
 const query=useQuery({queryKey:['manager',me.id,months],queryFn:()=>api<Summary>('dashboard/manager?months='+months),refetchInterval:60000})
 const review=useMutation({mutationFn:(body:{id:string,status:string})=>api('dashboard/manager/review',body),onSettled:()=>client.invalidateQueries()})
 const data=query.data
 if(!data||query.error)return <p role="status">{query.error?.message||'Loading team dashboard…'}{query.error&&<button onClick={()=>query.refetch()}>Retry</button>}</p>
 const {sales,tickets,tasks,queue,late}=data
 const deals=sales?.byStage.reduce((n,s)=>n+s.count,0)||0
 const done=tasks?.byStatus.find(s=>s.status==='Done')?.count||0
 let angle=0
 const stops=sales?.byStage.map((s,i)=>{
  const start=angle
  angle+=s.count*360/(deals||1)
  return colors[i]+' '+start+'deg '+angle+'deg'
 })
 const links=actions.filter(([right])=>me.rights.includes(right))
 const reviews=tasks?.review.filter(t=>t.ownerId!==me.id)||[]
 return <div className="managerView">
 <div className="mgrLine"><p>Live overview · You and your direct reports</p><button disabled={query.isFetching} onClick={()=>query.refetch()}><RefreshCw size={15}/> Refresh</button></div>
 <div className="mgrStats">
 {sales&&<>
 <a href="/leads"><Users/>Team leads<strong>{sales.total}</strong></a>
 <a href="/pipeline"><Layers/>Pipeline value<strong>{money(sales.pipeline)}</strong></a>
 <a href="/pipeline"><Handshake/>Open deals<strong>{deals}</strong></a>
 </>}
 {tickets!==null&&<a href="/service-desk"><Headphones/>Open tickets<strong>{tickets}</strong></a>}
 {tasks&&<a href="/tasks"><CircleCheck/>Task completion<strong>{pct(done,tasks.total)}</strong></a>}
 </div>
 {sales&&<div className="mgrGrid">
 <section><div className="mgrLine"><h2><ChartNoAxesCombined/>New pipeline value</h2>
 <select aria-label="Trend period" value={months} onChange={e=>range(e.target.value)}>{['3','6','12'].map(m=><option key={m} value={m}>{m} months</option>)}</select></div>
 <p>Lead value by creation month · IST</p>
 {sales.trend.some(p=>p.value)?<ResponsiveContainer width="100%" height={190}><AreaChart data={sales.trend} margin={{top:15,right:14,left:0,bottom:0}}>
 <defs><linearGradient id="growth" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#b4e558"/><stop offset="100%" stopColor="#f9fff6"/></linearGradient></defs>
 <CartesianGrid vertical={false} stroke="#e4eae5"/><XAxis dataKey="month" tickFormatter={v=>new Date(v+'-01').toLocaleString('en-IN',{month:'short',timeZone:'Asia/Kolkata'})}/><YAxis tickFormatter={money}/><Tooltip formatter={v=>money(Number(v))}/>
 <Area name="Lead value" dataKey="value" stroke="#16743d" strokeWidth={3} fill="url(#growth)" dot={{fill:'white',r:4}}/></AreaChart></ResponsiveContainer>:<p className="mgrEmpty">No lead value in this period.</p>}</section>
 <section><h2><Filter/>Deals by stage</h2>
 <div className="mgrStages"><div className="mgrRing" style={{background:deals?'conic-gradient('+stops?.join(',')+')':'#edf2ec'}}><strong>{deals}</strong></div>
 <div>{sales.byStage.map(({stage,count},i)=><div className="mgrLine" key={stage}><i style={{background:colors[i]}}/>{stage}<b>{count}</b></div>)}</div></div></section>
 <section><h2><Users/>Team performance</h2>
 <div className="mgrScroll"><table><thead><tr><th>Member</th><th>Leads</th><th>Won</th><th>Win %</th></tr></thead>
 <tbody>{sales.members.map(m=><tr key={m.id}><td>{m.id===me.id?'You':m.name}</td><td>{m.leads}</td><td>{m.won}</td><td><b>{pct(m.won,m.leads)}</b></td></tr>)}</tbody></table></div>
 {sales.members.length===1&&<p>No direct reports yet.</p>}</section></div>}
 <div className="mgrGrid">
 <section><div className="mgrLine"><h2><CalendarDays/>Upcoming & overdue</h2>{queue.length>4&&<button onClick={()=>expand(!all)}>{all?'Show less':'View all'}</button>}</div>
 <p>{late} overdue · Deadlines in IST</p>
 {queue.slice(0,all?queue.length:4).map((r,i)=><a key={i} className={'mgrDue '+(r.late?'mgrLate':'')} href={'/'+r.path+'?q='+encodeURIComponent(r.q)}>{r.title}<small>{r.owner} · {r.late?'Overdue · ':''}{date(r.due)}</small></a>)}
 {!queue.length&&<p className="mgrEmpty">No pending deadlines.</p>}</section>
 {tasks&&<section><h2><ClipboardCheck/>Team tasks · {tasks.total}</h2>
 <div className="mgrTrack">{tasks.byStatus.map((s,i)=><div key={s.status} style={{width:pct(s.count,tasks.total),background:colors[3-i]}}/>)}</div>
 {tasks.byStatus.map((s,i)=><div key={s.status} className="mgrLine"><i style={{background:colors[3-i]}}/>{s.status}<b>{s.count}</b></div>)}</section>}
 {!!links.length&&<section><h2><Zap/>Quick actions</h2><div className="mgrActions">{links.map(([,href,label,Icon])=><a href={href} key={href}><Icon/>{label}</a>)}</div></section>}
 </div>
 {tasks&&<section><h2><CircleCheck/>Team review · {reviews.length}</h2>
 {review.error&&<p role="alert">{review.error.message}</p>}
 {review.isSuccess&&<p role="status">Decision saved. Assignee notified.</p>}
 {!reviews.length&&<p>No team tasks awaiting approval.</p>}
 {reviews.map(t=><div className="mgrLine" key={t.id}><a className="mgrDue" href={'/tasks?q='+t.id}>{t.title}<small>{t.owner} · {date(t.due)}</small></a>
 {me.rights.includes('Update tasks')&&<><button disabled={review.isPending} onClick={()=>review.mutate({id:t.id,status:'In Progress'})}>Return for changes</button><button className="primary" disabled={review.isPending} onClick={()=>review.mutate({id:t.id,status:'Done'})}>Approve</button></>}</div>)}</section>}
 </div>
}