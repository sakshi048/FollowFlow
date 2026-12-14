'use client'
import {useQuery} from '@tanstack/react-query'
import {ChartNoAxesCombined,Users,Flag,CopyCheck,History,RefreshCw} from 'lucide-react'
import {api} from '../lib/api'
import {type Account,date} from './users'
import {Status} from './status'

type Summary={booked:number,overdue:number,lost:number,missing:number,forecast:number|null,duplicates:number}
type Data=Summary&{generated:string,history:{day:string,summary:Summary}[],series:{month:string,amount:number}[],
 matches:{field:string,records:{id:string,name:string}[]}[],scores:{company:string,score:number,value:number,flag:string}[],
 performance:{name:string,leads:number,won:number,booked:number,overdue:number,completed:number,tasks:number,resolved:number,tickets:number}[]}
const money=(n:number)=>'₹'+n.toLocaleString('en-IN',{maximumFractionDigits:2})
export default function Insights({me}:{me:Account}){
 const {data:d,error,refetch,isFetching}=useQuery({queryKey:['insights',me.id,me.rights],queryFn:()=>api<Data>('insights'),staleTime:60000})
 if(error||!d)return <p role="status">{error?.message||'Preparing analytics…'}{error&&<button onClick={()=>refetch()}>Retry</button>}</p>
 const can=(k:string)=>me.rights.includes('Read '+k)
 const peak=Math.max(1,...d.series.map(s=>s.amount))
 return <div className="ffInsights">
 <div className="mgrLine"><p>Current assignments · Updated {date(d.generated)} IST</p><button disabled={isFetching} onClick={()=>refetch()}><RefreshCw size={16}/>Refresh</button></div>
 {can('leads')&&<>
 <div className="ffNumbers">{[['Booked value',d.booked],['Overdue pipeline',d.overdue],['No follow-up',d.missing],['Lost pipeline',d.lost]].map(([label,n])=><section key={label}>{label}<strong>{money(Number(n))}</strong></section>)}</div>
 <small>All-time, excluding archived leads. Overdue and unscheduled amounts indicate exposure. Lost deals are potential sales, not realized losses.</small>
 <section><h2><ChartNoAxesCombined/>Monthly bookings</h2><div className="ffTrend">{d.series.map(s=><div key={s.month} title={s.month+' · '+money(s.amount)}><small>{money(s.amount)}</small><div><i style={{height:s.amount/peak*100+'%'}}/></div>{s.month}</div>)}</div>
 <p>{d.forecast===null?'Forecast available after six consecutive complete months with positive bookings.':'Current month estimate · '+money(d.forecast)+' based on the last three full months.'}</p></section>
 <section><h2><Flag/>Lead scoring</h2>
 <details><summary>How scores work</summary>Valid phone and email add 10 each. Value from ₹1 lakh and a positive response add 20 each. A scheduled meeting adds 25 and a proposal request adds 15. Two or more unanswered attempts subtract 20. Scores range from 0 to 100.</details>
 {d.scores.length?<div className="ffScroll"><table><thead><tr><th>Lead</th><th>Score</th><th>Interest</th><th>Value</th><th>Next action</th></tr></thead>
 <tbody>{d.scores.map((s,i)=><tr key={i}><td><a href={'/leads?q='+encodeURIComponent(s.company)}>{s.company}</a></td><td>{s.score}/100</td><td>{s.score>=70?'Hot':s.score>=40?'Warm':'Cold'}</td><td>{money(s.value)}</td><td><Status value={s.flag}/></td></tr>)}</tbody></table></div>:<p>No open leads to score.</p>}</section>
 </>}
 {can('customers')&&<section><h2><CopyCheck/>Potential duplicate customers</h2>
 <p>{d.matches.length} matching groups · Review shared contact details before changing records.</p>
 {d.matches.map((m,i)=><div className="notice" key={i}><b>{m.field}</b>{m.records.map(r=><a key={r.id} href={'/customers?q='+r.id}>{r.name}</a>)}</div>)}</section>}
 <section><h2><Users/>Performance by current owner</h2><div className="ffScroll"><table><thead><tr><th>Employee</th>{can('leads')&&<><th>Won / Leads</th><th>Booked</th><th>Overdue</th></>}{can('tasks')&&<th>Done / Tasks</th>}{can('tickets')&&<th>Resolved / Tickets</th>}</tr></thead>
 <tbody>{d.performance.map((p,i)=><tr key={i}><td>{p.name}</td>{can('leads')&&<><td>{p.won} / {p.leads}</td><td>{money(p.booked)}</td><td>{p.overdue}</td></>}{can('tasks')&&<td>{p.completed} / {p.tasks}</td>}{can('tickets')&&<td>{p.resolved} / {p.tickets}</td>}</tr>)}</tbody></table></div></section>
 {me.role==='Admin'&&<section><h2><History/>Daily snapshots</h2>
 {d.history.length?d.history.map(h=><div className="notice" key={h.day}><b>{h.day}</b><span>Booked {money(h.summary.booked)}</span><span>Overdue {money(h.summary.overdue)}</span><span>Duplicate groups {h.summary.duplicates}</span></div>):<p>No daily snapshots stored yet.</p>}</section>}
 </div>
}
