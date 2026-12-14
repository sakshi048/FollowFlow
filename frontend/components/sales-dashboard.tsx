'use client'
import {useState} from 'react'
import {useQuery,useMutation,useQueryClient} from '@tanstack/react-query'
import {Area,AreaChart,CartesianGrid,ResponsiveContainer,Tooltip,XAxis,YAxis} from 'recharts'
import {Users,Layers,Handshake,CalendarClock,CircleCheck,Filter,ChartNoAxesCombined,ChartPie,Phone,ClipboardCheck,Target,ArrowRight,RefreshCw} from 'lucide-react'
import {api} from '../lib/api'
import {date,type Account} from './users'
import {Dialog} from './workspace'

const current=()=>new Date(Date.now()+19800000).toISOString().slice(0,7)
const label=(key:string)=>new Date(key+'-01T00:00:00Z').toLocaleString('en-IN',{month:'short',year:'numeric',timeZone:'Asia/Kolkata'})
const money=(n:number)=>'₹'+n.toLocaleString('en-IN',{maximumFractionDigits:2})
const short=(n:number)=>n>=100000?'₹'+Number((n/100000).toFixed(2))+'L':money(n)
const colors=['#075438','#27874e','#79bc46','#b1db47','#dcf678']
type Plan={amount:number,deals:number}
type Staff={id:string,name:string,target:Plan|null}
type Item={id:string,due:string}
type Data={month:string,tasks:null|(Item&{title:string,status:string})[],sales:null|{
 total:number,pipeline:number,due:number,won:number,target:Plan|null,
 follow:(Item&{action:string,company:string,late:boolean})[],byStage:{stage:string,count:number}[],
 sources:{name:string,count:number}[],trend:{month:string,value:number}[]
}}

function TargetForm({close,success}:{close:()=>void,success:()=>void}){
 const [month,change]=useState(current)
 const [selected,pick]=useState('')
 const client=useQueryClient()
 const {data,error}=useQuery({queryKey:['target-staff',month],queryFn:()=>api<Staff[]>('sales-targets?month='+month),enabled:/^20\d\d-\d\d$/.test(month)})
 const person=data?.find(r=>r.id===selected)
 const save=useMutation({mutationFn:(plan:Plan)=>api('sales-targets',{...plan,month,ownerId:selected},'PUT'),onSuccess:()=>{client.invalidateQueries();success()}})
 return <Dialog close={close} title="Set sales targets">
 <form onSubmit={e=>{e.preventDefault();const f=new FormData(e.currentTarget);save.mutate({amount:Number(f.get('amount')),deals:Number(f.get('deals'))})}}>
 <label>Month (IST)<input type="month" required min={current()} max="2099-12" value={month} onChange={e=>change(e.target.value)}/></label>
 <label>Sales executive<select required value={selected} onChange={e=>pick(e.target.value)}><option value="">Select employee</option>
 {data?.map(s=><option value={s.id} key={s.id}>{s.name}</option>)}</select></label>
 {data?.length===0&&<p>No active sales executives assigned.</p>}
 {person&&<fieldset key={person.id+month} className="grid gap-3">
 <label>Booked value target (₹)<input name="amount" type="number" required min="0.01" step="0.01" max="999999999999" defaultValue={person.target?.amount}/></label>
 <label>Deals to win<input name="deals" type="number" required min="1" max="1000000" defaultValue={person.target?.deals}/></label></fieldset>}
 {(error||save.error)&&<p role="alert">{error?.message||save.error?.message}</p>}
 <button className="primary" disabled={!person||save.isPending}>Save targets</button>
 </form></Dialog>
}
export function TargetButton(){
 const [open,set]=useState(false)
 const [saved,notify]=useState(false)
 return <div className="mgrLine"><button onClick={()=>{set(true);notify(false)}}><Target size={18}/>Set sales targets</button>
 {saved&&<small role="status">Targets saved</small>}
 {open&&<TargetForm success={()=>{notify(true);set(false)}} close={()=>{set(false)}}/>}</div>
}
function Progress({name,value,goal,currency=false}:{name:string,value:number,goal:number,currency?:boolean}){
 const percent=Math.round(value/goal*100)
 const format=currency?money:String
 return <div className="salesProgress"><div className="mgrLine">{name}<b>{percent}%</b></div>
 <progress aria-label={name} max={goal} value={Math.min(value,goal)}/><small>{format(value)} of {format(goal)}</small></div>
}
export default function SalesDashboard({me}:{me:Account}){
 const today=current()
 const [period,select]=useState('')
 const [all,expand]=useState(false)
 const month=period||today
 const query=useQuery({queryKey:['sales',me.id,month],queryFn:()=>api<Data>('dashboard/sales?month='+month),refetchInterval:60000})
 if(!query.data||query.error)return <p role="status">{query.error?.message||'Loading sales dashboard…'}{query.error&&<button onClick={()=>query.refetch()}>Retry</button>}</p>
 const {sales:s,tasks}=query.data
 const deals=s?.byStage.reduce((n,r)=>n+r.count,0)||0
 const sources=s?.sources.slice(0,4)||[]
 if(s&&s.sources.length>4)sources.push({name:'Remaining sources',count:s.sources.slice(4).reduce((n,r)=>n+r.count,0)})
 let angle=0
 const stops=sources.map((r,i)=>{const start=angle;angle+=360*r.count/(s?.total||1);return colors[i]+' '+start+'deg '+angle+'deg'})
 const booked=s?.trend.at(-1)?.value||0
 return <div className="managerView salesView">
 <div className="mgrLine"><p>Live pipeline and deadlines · Bookings and targets by month (IST)</p>
 {s&&<input aria-label="Booking and target month" type="month" min="2000-01" max={today} value={month} onChange={e=>{const v=e.target.value;if(v>='2000-01'&&v<=today)select(v)}}/>}
 <button aria-label="Refresh sales dashboard" disabled={query.isFetching} onClick={()=>query.refetch()}><RefreshCw size={16}/>Refresh</button></div>
 {s?<><div className="mgrStats">
 <a href="/leads"><Users/>My leads<strong>{s.total}</strong></a>
 <a href="/pipeline" title={money(s.pipeline)}><Layers/>Pipeline value<strong>{short(s.pipeline)}</strong></a>
 <a href="/pipeline"><Handshake/>Open deals<strong>{deals}</strong></a>
 <a href="#follow-ups" className={s.due?'salesRisk':''}><CalendarClock/>Follow-ups due<strong>{s.due}</strong></a>
 <div className="salesWon"><CircleCheck/>Won · {label(month)}<strong>{s.won}</strong></div>
 </div>
 <div className="mgrGrid salesCharts">
 <section><h2><Filter/>My sales pipeline</h2>
 <div className="salesFunnel">{s.byStage.map(({stage,count},i)=><div key={stage}>
 <span style={{background:count?colors[i]:'#e6ede7',width:(100-i*14)+'%'}}/>
 <div className="mgrLine">{stage}<b>{count}</b></div></div>)}</div></section>
 <section><h2><ChartNoAxesCombined/>Monthly bookings</h2><p>{money(booked)} · {label(month)}</p>
 {s.trend.some(p=>p.value)?<ResponsiveContainer width="100%" height={180}><AreaChart data={s.trend} margin={{top:15,right:16,bottom:0,left:0}}>
 <defs><linearGradient id="salesFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#a5dc63"/><stop offset="100%" stopColor="#f8fff4"/></linearGradient></defs>
 <CartesianGrid vertical={false} stroke="#e5ebe6"/><XAxis dataKey="month" tickFormatter={v=>label(v).split(' ')[0]}/><YAxis tickFormatter={short}/><Tooltip formatter={n=>money(Number(n))}/>
 <Area name="Booked" dataKey="value" stroke="#14703d" fill="url(#salesFill)" strokeWidth={3} dot={{fill:'white',r:4}}/></AreaChart></ResponsiveContainer>:<p className="mgrEmpty">No bookings in these six months.</p>}</section>
 <section><h2><ChartPie/>Leads by source</h2>
 {s.total?<div className="mgrStages"><div className="mgrRing" style={{background:'conic-gradient('+stops.join(',')+')'}}><strong>{s.total}</strong></div>
 <div>{sources.map((row,i)=><div key={i} className="mgrLine" title={row.count+' leads'}><i style={{background:colors[i]}}/>{row.name}<b>{Math.round(row.count*100/s.total)}%</b></div>)}</div></div>:<p className="mgrEmpty">No leads assigned yet.</p>}</section>
 </div></>:<p>Lead access is disabled for your role.</p>}
 <div className="mgrGrid">
 {s&&<section id="follow-ups"><div className="mgrLine"><h2><Phone/>My follow-ups ({s.follow.length})</h2>
 {s.follow.length>4&&<button onClick={()=>expand(!all)}>{all?'Show less':'View all'}</button>}</div>
 {s.follow.slice(0,all?s.follow.length:4).map(f=><a key={f.id} className={'mgrDue '+(f.late?'mgrLate':'')} href={'/leads?q='+encodeURIComponent(f.company)}>{f.company} · {f.action}<small>{f.late?'Overdue · ':''}{date(f.due)}</small></a>)}
 {!s.follow.length&&<p className="mgrEmpty">No pending follow-ups.</p>}</section>}
 {tasks&&<section><div className="mgrLine"><h2><ClipboardCheck/>My tasks ({tasks.length})</h2><a href="/tasks" aria-label="View all tasks"><ArrowRight size={18}/></a></div>
 {tasks.slice(0,5).map(t=><a className={'mgrDue '+(Date.parse(t.due)<Date.now()?'mgrLate':'')} key={t.id} href={'/tasks?q='+t.id}>{t.title}<small>{t.status} · {date(t.due)}</small></a>)}
 {!tasks.length&&<p className="mgrEmpty">No open tasks.</p>}</section>}
 {s&&<section><h2><Target/>My targets</h2><p>{label(month)}</p>
 {s.target?<><Progress name="Booked value" value={booked} goal={s.target.amount} currency/><Progress name="Deals won" value={s.won} goal={s.target.deals}/></>:<p className="mgrEmpty">No targets set for this month.</p>}</section>}
 </div></div>
}
