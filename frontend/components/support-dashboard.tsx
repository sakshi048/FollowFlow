'use client'
import {Status} from './status'
import {useState} from 'react'
import {useQuery,useQueryClient,useMutation} from '@tanstack/react-query'
import {AreaChart,Area,CartesianGrid,Tooltip,ResponsiveContainer,XAxis,YAxis} from 'recharts'
import {Ticket,Layers,CircleCheck,Clock,ShieldCheck,ChartColumn,ChartPie,ClipboardList,Zap,Plus,NotebookPen,Search,BookOpen,History,ArrowRight,RefreshCw} from 'lucide-react'
import {type Account,date} from './users'
import {Dialog} from './workspace'
import {api} from '../lib/api'

type Slice={name:string,count:number}
type Issue={id:string,subject:string,priority:string,status:string,due:string,late:boolean,deadline:string}
type Summary={
 assigned:number,resolved:number,minutes:number|null,compliance:number|null,queue:Issue[],
 priorities:Slice[],statuses:Slice[],days:{day:number,created:number,resolved:number}[],
 activity:{id:string,entityId:string,subject:string,action:string,created:string}[]
}
const current=()=>new Date(Date.now()+19800000).toISOString().slice(0,7)
const palette=['#9e1844','#e44e42','#f4b631','#67b548']
const guides=[
 ['Respond to a new ticket','Open Tickets and select Manage. Confirm the owner and next action. Move Open to Assigned, then In Progress when you respond. This records the first response time.'],
 ['Resolve or reopen a ticket','From In Progress or Waiting for Response, select Resolved and enter a resolution summary. To reopen a resolved or closed ticket, choose Open and add a next action. A new SLA cycle starts.'],
 ['Understand SLA deadlines','The queue shows the response deadline until the first response, then the resolution deadline. Waiting for Response does not pause the SLA. Both deadlines must be met for a compliant resolution.'],
 ['Record an internal note','Use Add note on the dashboard to capture a handoff or troubleshooting step. Notes stay in ticket history and are visible to staff with access. Keep passwords and private credentials out of notes.']
]
function Articles({items}:{items:string[][]}){
 return <>{items.map(([title,body],i)=><details key={title+i}><summary>{title}</summary><p>{body}</p></details>)}</>
}
export function KnowledgeBase({me}:{me:Account}){
 const [search,set]=useState('')
 const {data,error}=useQuery({queryKey:['knowledge',me.id],queryFn:()=>api<{rows:{subject:string,summary:string|null,resolved:string|null}[]}>('records/tickets')})
 const matches=(a:string[])=>a.join(' ').toLowerCase().includes(search.trim().toLowerCase())
 const results=data?.rows.filter(t=>t.resolved&&t.summary).map(t=>[t.subject,t.summary!]).filter(matches)
 const entries=guides.filter(matches)
 return <div className="supportView grid gap-4">
 <input type="search" aria-label="Search knowledge base" placeholder="Search guides and resolutions" value={search} onChange={e=>set(e.target.value)}/>
 <section><h2>Service desk guides</h2><Articles items={entries}/>{!entries.length&&<p>No matching guides.</p>}</section>
 <section><h2>Resolution summaries</h2><p>From resolved and closed tickets you can access.</p>
 {error?<p role="alert">{error.message}</p>:results?.length?<Articles items={results}/>:<p>{data?'No matching resolutions.':'Loading…'}</p>}</section></div>
}
export function Notes({me,issues,close}:{me:Account,issues:Pick<Issue,"id"|"subject">[],close:()=>void}){
 const [id,pick]=useState(issues[0].id)
 const [text,edit]=useState('')
 const client=useQueryClient()
 const path='tickets/'+id+'/notes'
 const {data,error}=useQuery({queryKey:['notes',me.id,id],queryFn:()=>api<{id:string,text:string,created:string}[]>(path)})
 const save=useMutation({mutationFn:()=>api(path,{text}),onSuccess:()=>{edit('');client.invalidateQueries()}})
 return <Dialog title="Internal notes" close={close}>
 <form onSubmit={e=>{e.preventDefault();save.mutate()}}>
 <label>Ticket<select disabled={save.isPending} value={id} onChange={e=>{pick(e.target.value);edit('');save.reset()}}>
 {issues.map(t=><option key={t.id} value={t.id}>{t.subject} · {t.id.slice(0,8)}</option>)}</select></label>
 {me.rights.includes("Update tickets")&&<><label>Note<textarea required maxLength={1500} disabled={save.isPending} value={text} onChange={e=>edit(e.target.value)}/></label>
 <small>Visible to staff with ticket access. Saved in the audit log.</small>
 <button className="primary" disabled={!text.trim()||save.isPending}>Save note</button></>}
 {data?.length===0&&<p>No internal notes yet.</p>}
 {(error||save.error)&&<p role="alert">{error?.message||save.error?.message}</p>}
 {data?.map(n=><div key={n.id}><small>{date(n.created)} IST</small><p className="whitespace-pre-wrap break-words">{n.text}</p></div>)}
 </form></Dialog>
}
export default function SupportDashboard({me}:{me:Account}){
 const [period,select]=useState('')
 const [notes,open]=useState<Issue[]|null>(null)
 const [all,expand]=useState(false)
 const today=current(),month=period||today
 const read=me.rights.includes('Read tickets'),update=me.rights.includes('Update tickets')
 const {data:d,error,refetch,isFetching}=useQuery({queryKey:['support',me.id,month],enabled:read,queryFn:()=>api<Summary>('dashboard/support?month='+month),refetchInterval:60000})
 if(!read)return <p>Ticket access is disabled for your role.</p>
 if(!d||error)return <p role="status">{error?.message||'Loading ticket queue…'}{error&&<button onClick={()=>refetch()}>Retry</button>}</p>
 const queue=d.queue
 let end=0
 const stops=d.priorities.map(({count},i)=>{const start=end;end+=count*360/(queue.length||1);return palette[i]+' '+start+'deg '+end+'deg'})
 const duration=d.minutes===null?'—':d.minutes<60?d.minutes+' min':Number((d.minutes/60).toFixed(1))+' hrs'
 const monthLabel=new Date(month+'-01T00:00:00Z').toLocaleString('en-IN',{month:'short',year:'numeric',timeZone:'Asia/Kolkata'})
 return <div className="managerView supportView">
 <div className="mgrLine"><p>Live queue · Monthly resolutions, SLA and ticket trends in IST</p>
 <input type="month" aria-label="Reporting month" min="2000-01" max={today} value={month} onChange={e=>{const v=e.target.value;if(v>='2000-01'&&v<=today)select(v)}}/>
 <button disabled={isFetching} onClick={()=>refetch()}><RefreshCw size={16}/>Refresh</button></div>
 <div className="mgrStats">
 <a href="#queue"><Ticket/>My open tickets<strong>{queue.length}</strong></a>
 <a href="/service-desk"><Layers/>All assigned<strong>{d.assigned}</strong></a>
 <div><CircleCheck/>Resolved · {monthLabel}<strong>{d.resolved}</strong></div>
 <div><Clock/>Avg. resolution<strong>{duration}</strong></div>
 <a href="/sla"><ShieldCheck/>SLA compliance<strong>{d.compliance===null?'—':d.compliance+'%'}</strong></a>
 </div>
 <div className="mgrGrid">
 <section><h2><ChartColumn/>Ticket trend</h2>
 <p>{monthLabel} · <span className="createdKey">Created</span> · <b>Resolved cycles</b></p>
 {d.days.some(day=>day.created||day.resolved)?<ResponsiveContainer width="100%" height={185}><AreaChart data={d.days} margin={{top:14,right:10}}>
 <defs><linearGradient id="deskShade" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#a1dc64"/><stop offset="100%" stopColor="#fff"/></linearGradient></defs>
 <CartesianGrid vertical={false} stroke="#e7ede7"/><XAxis dataKey="day" minTickGap={16}/><YAxis width={30} allowDecimals={false}/><Tooltip labelFormatter={v=>v+' '+monthLabel}/>
 <Area type="linear" dataKey="created" name="Created" stroke="#81c43a" strokeWidth={2} fill="url(#deskShade)" dot={{r:2}}/>
 <Area dataKey="resolved" name="Resolved" stroke="#09603d" strokeWidth={2} fill="#156f3d18" dot={{r:2}}/></AreaChart></ResponsiveContainer>:<p className="mgrEmpty">No ticket activity this month.</p>}</section>
 <section><h2><ChartPie/>Open by priority</h2><div className="mgrStages">
 <div className="mgrRing" style={{background:queue.length?'conic-gradient('+stops.join(',')+')':'#edf2ec'}}><strong>{queue.length}</strong></div>
 <div>{d.priorities.map((p,i)=><div key={p.name} className="mgrLine"><i style={{background:palette[i]}}/>{p.name}<b>{p.count}</b></div>)}</div></div></section>
 <section><h2><ClipboardList/>Ticket status</h2>{d.statuses.map(s=><div key={s.name} className="deskStatus">{s.name}<progress aria-label={s.name} max={d.assigned||1} value={s.count}/><b>{s.count}</b></div>)}</section>
 </div>
 <div className="mgrGrid">
 <section id="queue"><div className="mgrLine"><h2><Ticket/>My ticket queue ({queue.length})</h2>
 {queue.length>5&&<button onClick={()=>expand(!all)}>{all?'Show less':'View all'}</button>}</div>
 <p>Next SLA deadline first · IST</p>
 {queue.slice(0,all?queue.length:5).map(t=><a key={t.id} className={'mgrDue '+(t.late?'mgrLate':'')} href={'/service-desk?q='+t.id}>
 <span className="mgrLine">{t.subject}<Status value={t.priority}/></span><small>{t.status} · {t.deadline} {t.late?'overdue':'due'} · {date(t.due)}</small></a>)}
 {!queue.length&&<p className="mgrEmpty">No open tickets.</p>}</section>
 <div className="deskStack"><section><h2><Zap/>Quick actions</h2><div className="mgrActions">
 {me.rights.includes('Create tickets')&&<a href="/service-desk?create=1"><Plus/>Create ticket</a>}
 <a href="/service-desk"><Ticket/>{update?'Update ticket':'View tickets'}</a>
 {update&&<button disabled={!queue.length} onClick={()=>open(queue)}><NotebookPen/>Add note</button>}
 <a href="/knowledge-base"><Search/>Search guides</a></div></section>
 <section><h2><BookOpen/>Knowledge base<a href="/knowledge-base" aria-label="All guides"><ArrowRight size={17}/></a></h2>
 <Articles items={guides.slice(0,3)}/></section></div>
 <section><h2><History/>Recent ticket activity</h2>
 {d.activity.length?<div className="deskEvents">{d.activity.map(event=><a className="mgrDue" key={event.id} href={'/service-desk?q='+event.entityId}>{event.subject}<small>{event.action.replace(/^tickets · /,'')} · {date(event.created)}</small></a>)}</div>:<p className="mgrEmpty">No recent updates.</p>}</section>
 </div>
 {notes&&update&&<Notes me={me} issues={notes} close={()=>open(null)}/>}
 </div>
}
