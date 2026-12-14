'use client'
import {useState} from 'react'
import {useQuery,useMutation,useQueryClient} from '@tanstack/react-query'
import {Area,AreaChart,Bar,BarChart,CartesianGrid,ResponsiveContainer,Tooltip,XAxis,YAxis} from 'recharts'
import {Layers,Users,CalendarClock,TriangleAlert,Ticket,ShieldCheck,ChartNoAxesCombined,ChartBar,CalendarDays,ChevronLeft,ChevronRight,Zap,History,X,ArrowUpRight} from 'lucide-react'
import {api} from '../lib/api'

type Item={id:string,type:'lead'|'ticket',title:string,owner:string,action:string,stage:string,value:number,due:string,late:boolean}
type Data={
 asOf:string
 metrics:{pipeline:number,active:number,overdue:number,risk:number,tickets:number,compliance:number|null}
 pipeline:{stage:string,count:number,value:number}[]
 bookings:{month:string,value:number}[]
 queue:Item[]
 sla:{met:number,total:number}
 activity:{id:string,action:string,created:string,entityId:string}[]
}
const money=(n:number)=>'₹'+n.toLocaleString('en-IN',{maximumFractionDigits:2})
const short=(n:number)=>n>=100000?'₹'+Number((n/100000).toFixed(2))+'L':money(n)
const ist=(s:string)=>new Date(s).toLocaleString('en-IN',{timeZone:'Asia/Kolkata',month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})
const key=(d:Date)=>d.toISOString().slice(0,10)
const day=(s:string)=>key(new Date(Date.parse(s)+19800000))
const monthName=(d:Date)=>d.toLocaleDateString('en-IN',{timeZone:'UTC',month:'short',year:'numeric'})
function Calendar({data,show}:{data:Data,show:(title:string,items:Item[])=>void}){
 const today=day(data.asOf)
 const [offset,move]=useState(0)
 const first=new Date(today.slice(0,7)+'-01T00:00:00Z')
 first.setUTCMonth(first.getUTCMonth()+offset)
 const length=new Date(Date.UTC(first.getUTCFullYear(),first.getUTCMonth()+1,0)).getUTCDate()
 return <section className="mini"><div className="between"><h2><CalendarDays/>Calendar</h2><div className="flex items-center">
 <button aria-label="Previous month" onClick={()=>move(offset-1)}><ChevronLeft/></button>
 <button title="Return to current month" onClick={()=>move(0)}>{monthName(first)}</button>
 <button aria-label="Next month" onClick={()=>move(offset+1)}><ChevronRight/></button></div></div>
 <div className="dates">{['Mo','Tu','We','Th','Fr','Sa','Su'].map(d=><small key={d}>{d}</small>)}
 {Array.from({length:(first.getUTCDay()+6)%7},(_,i)=><span key={'gap'+i}/>)}
 {Array.from({length},(_,i)=>{
  const date=key(first).slice(0,8)+String(i+1).padStart(2,'0')
  const events=data.queue.filter(q=>day(q.due)===date)
  return <button key={date} aria-label={date+', '+events.length+' deadlines'} className={date===today?'today':''} onClick={()=>show('Agenda · '+(i+1)+' '+monthName(first),events)}>{i+1}{!!events.length&&<i/>}</button>
 })}</div><small>Dots show pending deadlines · IST</small></section>
}
function ActionForm({item,close}:{item:Item,close:()=>void}){
 const client=useQueryClient()
 const save=useMutation({mutationFn:(body:unknown)=>api('dashboard/admin/follow-up',body),onSuccess:async()=>{
  await client.invalidateQueries({queryKey:['admin-overview']});close()
 }})
 return <form onSubmit={e=>{
  e.preventDefault()
  const form=new FormData(e.currentTarget)
  save.mutate({id:item.id,outcome:form.get('outcome'),action:form.get('action'),due:new Date(form.get('due')+':00+05:30').toISOString()})
 }}>
 <p>{item.action} · {item.owner} · {ist(item.due)} IST</p>
 <label>Outcome<select name="outcome" required defaultValue=""><option value="">Select outcome</option>
 {['Interested','No Response','Meeting Scheduled','Proposal Requested','Call Back Later','Not Interested'].map(o=><option key={o}>{o}</option>)}</select></label>
 <label>Next action<input required name="action" maxLength={160} pattern=".*[^ ]+.*"/></label>
 <label>Next deadline (IST)<input required type="datetime-local" name="due" step={60}/></label>
 {save.error&&<p role="alert">{save.error.message}</p>}
 <button className="primary" disabled={save.isPending}>{save.isPending?'Saving…':'Complete and schedule next'}</button>
 </form>
}
export default function AdminDashboard({id}:{id:string}){
 const {data:d,error,refetch}=useQuery({queryKey:['admin-overview',id],queryFn:()=>api<Data>('dashboard/admin'),refetchInterval:60000})
 const [period,setPeriod]=useState(12)
 const [panel,set]=useState<{title:string,items?:Item[],edit?:Item}|null>(null)
 if(error)return <section role="alert">{error.message}<button onClick={()=>refetch()}>Retry</button></section>
 if(!d)return <section aria-busy="true" className="animate-pulse">Loading business overview…</section>
 const m=d.metrics
 const leads=d.queue.filter(i=>i.type==='lead'),late=leads.filter(i=>i.late)
 const cards=[
  {title:'Pipeline Value',icon:Layers,label:short(m.pipeline),items:leads},
  {title:'Active Leads',icon:Users,label:m.active,items:leads},
  {title:'Overdue Follow-ups',icon:CalendarClock,label:m.overdue,items:late,warn:!!late.length},
  {title:'At-Risk Value',icon:TriangleAlert,label:short(m.risk),items:late,warn:m.risk>0},
  {title:'Open Tickets',icon:Ticket,label:m.tickets,items:d.queue.filter(i=>i.type==='ticket')},
  {title:'SLA Compliance',icon:ShieldCheck,label:m.compliance===null?'—':m.compliance+'%'}
 ]
 const series=Array.from({length:period},(_,i)=>{
  const date=new Date(day(d.asOf).slice(0,7)+'-01T00:00:00Z')
  date.setUTCMonth(date.getUTCMonth()+i-period+1)
  const month=key(date).slice(0,7)
  return {month,label:monthName(date).split(' ')[0],value:d.bookings.find(b=>b.month===month)?.value??0}
 })
 const show=(title:string,items:Item[])=>set({title,items})
 const row=(item:Item)=><button key={item.type+item.id} className="actionLine" onClick={()=>item.type==='lead'?set({title:item.title,edit:item}):show('Ticket · '+item.id,[item])}>
 <span>{item.title}<small>{item.action}</small></span><time className={item.late?'late':''}>{item.late?'Overdue · ':''}{ist(item.due)}</time></button>
 const logs=d.activity.map(a=><div className="logEntry" key={a.id}>{a.action}<small>{ist(a.created)} IST</small></div>)
 return <div className="business">
 <div className="between"><p>Business overview · Updated {ist(d.asOf)} IST</p><button onClick={()=>refetch()}>Refresh</button></div>
 <div className="stats">{cards.map(({title,icon:Icon,label,items,warn})=><button className={warn?'stat risk':'stat'} key={title} onClick={()=>set({title,items})}>
 <Icon/><span>{title}</span><strong>{label}</strong></button>)}</div>
 <section className="trend">
 <div className="between"><h2><ChartNoAxesCombined/>Monthly Booked Deal Value</h2>
 <select aria-label="Booked deal period" value={period} onChange={e=>setPeriod(Number(e.target.value))}>{[3,6,12].map(n=><option value={n} key={n}>{n} months</option>)}</select></div>
 <p>{money(series.reduce((n,s)=>n+s.value,0))} booked · {series[0].month} to {series[series.length-1].month} (current month partial)</p>
 {d.bookings.some(b=>b.month>=series[0].month)?<ResponsiveContainer width="100%" height={214}>
 <AreaChart data={series} margin={{top:15,right:14,left:0,bottom:0}}>
 <defs><linearGradient id="evergreen" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="var(--chart-3)" stopOpacity=".8"/><stop offset="100%" stopColor="var(--chart-2)" stopOpacity=".04"/></linearGradient></defs>
 <CartesianGrid vertical={false} stroke="var(--border)"/><XAxis dataKey="label" tickLine={false}/><YAxis tickFormatter={short} width={68} axisLine={false} tickLine={false}/>
 <Tooltip labelFormatter={(_,p)=>p[0]?.payload?.month} formatter={v=>[money(Number(v)),'Booked']}/>
 <Area dataKey="value" stroke="var(--primary)" strokeWidth={2.5} fill="url(#evergreen)" dot={{r:3,fill:'var(--primary)'}} animationDuration={180}/>
 </AreaChart></ResponsiveContainer>:<p>No booked deals in this period.</p>}</section>
 <section className="pipeline"><h2><ChartBar/>Open Sales Pipeline</h2><p>{m.active} leads · {money(m.pipeline)}</p>
 {m.active?<ResponsiveContainer width="100%" height={214}><BarChart layout="vertical" data={d.pipeline} margin={{right:28,top:10}}>
 <XAxis type="number" domain={[0,'dataMax']} hide/><YAxis dataKey="stage" type="category" axisLine={false} tickLine={false} width={100}/>
 <Tooltip formatter={(v,_,item)=>[money(Number(v)),item.payload.count+' leads']}/>
 <Bar dataKey="value" fill="var(--primary)" radius={[0,5,5,0]} barSize={18} animationDuration={180}/>
 </BarChart></ResponsiveContainer>:<p>No open leads.</p>}</section>
 <Calendar data={d} show={show}/>
 <section className="work"><div className="between"><h2><Zap/>Priority Actions</h2><button onClick={()=>show('Priority Actions',d.queue)}>View all <ArrowUpRight/></button></div>
 {d.queue.length?d.queue.slice(0,5).map(row):<p>No pending actions.</p>}</section>
 <section className="recent"><div className="between"><h2><History/>Recent Activity</h2><button onClick={()=>set({title:'Recent Activity'})}>View all</button></div>{logs.length?logs.slice(0,5):<p>No activity yet.</p>}</section>
 {panel&&<dialog className="details" ref={el=>{if(el&&!el.open)el.showModal()}} onCancel={()=>set(null)}>
 <div className="between"><h2>{panel.title}</h2><button aria-label="Close" onClick={()=>set(null)}><X/></button></div>
 {panel.edit?<ActionForm item={panel.edit} close={()=>set(null)}/>:panel.items?
 <>{panel.title==='At-Risk Value'&&<p>Potential value of overdue open leads. This amount is still in the pipeline.</p>}
 {!panel.items.length&&<p>No matching deadlines.</p>}
 {panel.items.map(i=><div className="notice" key={i.type+i.id}><div><b>{i.title}</b><small>{i.owner} · {i.stage} {i.type==='lead'&&money(i.value)}</small>{i.action}<small className={i.late?'late':''}>{ist(i.due)} IST</small></div>
 {i.type==='lead'&&<button onClick={()=>set({title:i.title,edit:i})}>Log follow-up</button>}</div>)}</>
 :panel.title==='Recent Activity'?logs:<p>{d.sla.met} of {d.sla.total} resolved tickets met both response and resolution deadlines. All time.</p>}
 </dialog>}
 </div>
}
