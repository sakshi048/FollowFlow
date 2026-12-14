'use client'
import {useState} from 'react'
import Link from 'next/link'
import {useQuery,useMutation,useQueryClient} from '@tanstack/react-query'
import {defaults,roles,rights,stages,transitions} from '@followflow/shared'
import {api} from '../lib/api'
import {date,Account} from './users'
import {RoleIcon} from './brand'
import {ChevronLeft,ChevronRight,X,CalendarDays} from 'lucide-react'

export function Dialog({title,close,children}:{title:string,close:()=>void,children:React.ReactNode}){
 return <dialog className="drawer" aria-label={title} onCancel={close} ref={el=>{if(el&&!el.open)el.showModal()}}>
 <div className="flex justify-between"><h2>{title}</h2><button aria-label="Close" onClick={close}><X/></button></div>{children}</dialog>
}
function csv(name:string,rows:unknown[][]){
 const text=rows.map(row=>row.map(x=>{
  const s=String(x??'')
  return '"'+(/^[\s]*[=+@-]/.test(s)?"'":'')+s.replaceAll('"','""')+'"'
 }).join(',')).join('\r\n')
 const a=document.createElement('a')
 a.href=URL.createObjectURL(new Blob(['\uFEFF'+text],{type:'text/csv'}));a.download=name+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)
}
function Pager({page,total,size,set}:{page:number,total:number,size:number,set:(p:number)=>void}){
 return <div className="toolbar">{total} records · Page {page}<button disabled={page<=1} onClick={()=>set(page-1)}>Previous</button><button disabled={page*size>=total} onClick={()=>set(page+1)}>Next</button></div>
}
function State({error}:{error:Error|null}){return error?<p role="alert">{error.message}</p>:<p>Loading…</p>}
function useSave(){
 const client=useQueryClient()
 return useMutation({mutationFn:({path,data,method}:{path:string,data:unknown,method:string})=>api(path,data,method),onSuccess:()=>client.invalidateQueries()})
}
export function Permissions(){
 const {data,error}=useQuery({queryKey:['permissions'],queryFn:()=>api<Record<string,string[]>>('manage/roles')})
 const [role,choose]=useState('Sales'),[draft,change]=useState<string[]|null>(null)
 const save=useSave()
 if(!data)return <State error={error}/>
 const list=draft??data[role]
 return <><div className="toolbar">{roles.map(r=><button key={r} className={r===role?'choice':''} onClick={()=>{choose(r);change(null);save.reset()}}><RoleIcon role={r}/></button>)}</div>
 <section><h2>Access for {role}</h2><p>Grants apply within assigned records or the manager’s team. Administrator access is protected.</p>
 <div className="grantGrid">{rights.map(c=><label key={c}><input type="checkbox" checked={list.includes(c)} disabled={role==='Admin'||!defaults(role).includes(c)||(!c.startsWith('Read ')&&!list.includes('Read '+c.split(' ')[1]))}
 onChange={e=>change(e.target.checked?[...list,c]:list.filter(x=>x!==c&&!(c.startsWith('Read ')&&x.endsWith(' '+c.split(' ')[1]))))}/>{c}</label>)}</div>
 <button className="primary" disabled={!draft||save.isPending} onClick={()=>{if(confirm('Update access for all '+role+' accounts?'))save.mutate({path:'manage/roles/'+role,data:{allowed:list},method:'PUT'},{onSuccess:()=>change(null)})}}>Save changes</button>
 {save.isSuccess&&!draft&&<p role="status">Permissions saved.</p>}{save.error&&<p role="alert">{save.error.message}</p>}</section></>
}
type Log={id:string,actor:string,created:string,action:string,module:string,entityId:string,before?:unknown,after?:unknown}
export function Audit(){
 const [filter,set]=useState<Record<string,string>>({}),[page,go]=useState(1),[entry,open]=useState<Log|null>(null)
 const query=new URLSearchParams({page:String(page)})
 for(const [key,value] of Object.entries(filter))if(value)query.set(key,value)
 const {data,error}=useQuery({queryKey:['audit',query.toString()],queryFn:()=>api<{actors:Account[],items:Log[],total:number}>('audit-logs?'+query)})
 const field=(key:string)=>({value:filter[key]||'',onChange:(e:React.ChangeEvent<HTMLInputElement|HTMLSelectElement>)=>{set({...filter,[key]:e.target.value});go(1)}})
 return <><div className="toolbar"><input aria-label="Search logs" placeholder="Action or record ID" {...field('search')}/>
 <select aria-label="Actor" {...field('actor')}><option value="">All actors</option>{data?.actors.map(a=><option key={a.id} value={a.id}>{a.name}</option>)}</select>
 <select aria-label="Module" {...field('module')}><option value="">All modules</option><option>Administration</option><option>CRM</option><option>Service Desk</option><option>Operations</option><option>Analytics</option><option>System</option></select>
 <label>From<input type="date" {...field('from')}/></label><label>To<input type="date" {...field('to')}/></label></div>
 {!data?<State error={error}/>:<><section className="overflow-auto"><table><thead><tr><th>Date (IST)</th><th>Actor</th><th>Module</th><th>Action</th><th>Record</th></tr></thead><tbody>
 {data.items.map(x=><tr key={x.id}><td>{date(x.created)}</td><td>{data.actors.find(a=>a.id===x.actor)?.name||'System'}</td><td>{x.module}</td><td>{x.action}</td><td><button onClick={()=>open(x)}>Details</button></td></tr>)}</tbody></table>{!data.total&&'No matching events.'}</section>
 <Pager page={page} total={data.total} size={20} set={go}/></>}
 {entry&&<Dialog title={entry.action} close={()=>open(null)}><p>{entry.entityId}</p>{entry.before!==undefined&&<pre className="whitespace-pre-wrap break-all">{JSON.stringify({before:entry.before,after:entry.after},null,2)}</pre>}</Dialog>}</>
}
type Lead={id:string,company:string,name:string,email:string,phone:string,source:string,stage:string,priority:string,value:string,ownerId:string,owner:Account,revision:number,notes:string,lostReason:string,actions:{id:string,due:string,action:string}[]}
type Result={items:Lead[],total:number,all:number,active:number,late:number,won:number}
const money=(n:string|number)=>'₹'+Number(n).toLocaleString('en-IN')
const lanes=[...stages,'Won','Lost']
const overdue=(l:Lead)=>l.actions.length>0&&Date.parse(l.actions[0].due)<Date.now()
type Mode={kind:'new'|'edit'|'complete'|'move'|'archive'|'detail',lead?:Lead,stage?:string}
export function Leads({me,board}:{me:Account,board:boolean}){
 const can=(r:string)=>me.rights.includes(r+' leads')
 const [filters,set]=useState<Record<string,string>>(()=>({search:typeof window==='undefined'?'':new URLSearchParams(location.search).get('q')||''})),[page,go]=useState(1)
 const [modal,show]=useState<Mode|null>(()=>typeof window!=='undefined'&&can('Create')&&new URLSearchParams(location.search).get('create')==='1'?{kind:'new'}:null),[message,notify]=useState('')
 const query=new URLSearchParams({mode:board?'board':'list',page:String(page)})
 for(const [key,val] of Object.entries(filters))if(val)query.set(key,val)
 const {data,error}=useQuery({queryKey:['leads',query.toString()],queryFn:()=>api<Result>('leads?'+query)})
 const owners=useQuery({queryKey:['owners'],queryFn:()=>api<Account[]>('owners')})
 const save=useSave()
 const open=(m:Mode)=>{save.reset();show(m);notify('')}
 const l=modal?.lead,k=modal?.kind
 const update=(key:string,val:string)=>{set({...filters,[key]:val});go(1)}
 const select=(key:string,title:string,opts:string[])=><select aria-label={title} value={filters[key]||''} onChange={e=>update(key,e.target.value)}><option value="">{title}</option>{opts.map(x=><option key={x}>{x}</option>)}</select>
 const move=(lead:Lead,stage:string)=>{if(!transitions(lead.stage).includes(stage)){notify('Move one stage at a time or record a loss.');return}if(lead.stage!==stage&&lead.actions.length&&can('Update'))open({kind:'move',lead,stage})}
 function submit(e:React.FormEvent<HTMLFormElement>){
  e.preventDefault()
  const input:Record<string,unknown>=Object.fromEntries(new FormData(e.currentTarget))
  if(k==='new'||k==='edit')input.value=Number(input.value)
  if(input.due)input.due=new Date(input.due+':00+05:30').toISOString()
  if(l)Object.assign(input,{revision:l.revision,kind:k})
  if(k==='complete')input.actionId=l?.actions[0].id
  save.mutate({path:l?'leads/'+l.id:'leads',data:input,method:l?'PATCH':'POST'},{onSuccess:()=>{show(null);go(1);notify(input.stage==='Won'?'Deal won. Customer created.':'Changes saved.') }})
 }
 const detail=(row:Lead)=><button onClick={()=>open({lead:row,kind:'detail'})}>{row.company}</button>
 return <>
 <div className="toolbar"><input aria-label="Search leads" value={filters.search||""} placeholder="Name, company, email or phone" onChange={e=>update('search',e.target.value)}/>
 {!board&&select('stage','All stages',['Active','Overdue',...lanes])}
 {select('priority','All priorities',['High','Medium','Low'])}
 <select aria-label="Owner" onChange={e=>update('owner',e.target.value)}><option value="">All owners</option>{owners.data?.map(o=><option key={o.id} value={o.id}>{o.name}</option>)}</select>
 <input aria-label="Source" placeholder="Source" onChange={e=>update('source',e.target.value)}/>
 {!board&&select('sort','Newest first',['value','company'])}
 {can('Export')&&<button onClick={async()=>{try{query.set('mode','export');const result=await api<Result>('leads?'+query);csv('leads',[['Company','Name','Stage','Value INR','Owner','Source'],...result.items.map(r=>[r.company,r.name,r.stage,r.value,r.owner.name,r.source])])}catch{notify('Export failed.')}}}>Export CSV</button>}
 {can('Create')&&<button className="primary" onClick={()=>open({kind:'new'})}>＋ Add lead</button>}</div>
 {message&&<p role="status">{message}</p>}
 {!data?<State error={error}/>:board?<div className="kanban">{lanes.map(stage=>{
 const rows=data.items.filter(r=>r.stage===stage)
 return <div className="lane" key={stage} onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();const row=data.items.find(i=>i.id===e.dataTransfer.getData('text/plain'));if(row)move(row,stage)}}>
 <b>{stage} · {rows.length}</b><p>{money(rows.reduce((a,r)=>a+Number(r.value),0))}</p>
 {rows.map(r=><section key={r.id} draggable={!!r.actions.length&&can('Update')} onDragStart={e=>e.dataTransfer.setData('text/plain',r.id)}>{detail(r)}<p>{r.name} · {money(r.value)}</p><small>{r.owner.name}</small>
 {r.actions.length>0&&<p className={overdue(r)?'danger':''}>{date(r.actions[0].due)}</p>}</section>)}</div>
 })}</div>:<>
 <div className="toolbar">{[['All',data.all],['Active',data.active],['Overdue',data.late],['Won',data.won]].map(([label,n])=><button className={(filters.stage||'All')===label?'choice':''} key={label} onClick={()=>update('stage',label==='All'?'':String(label))}>{label} · {n}</button>)}</div>
 <section className="overflow-auto"><table><thead><tr>{['Company','Contact','Stage','Value','Owner','Next action','Due (IST)'].map(t=><th key={t}>{t}</th>)}</tr></thead><tbody>
 {data.items.map(r=><tr key={r.id}><td>{detail(r)}</td><td>{r.name}</td><td>{r.stage}</td><td>{money(r.value)}</td><td>{r.owner.name}</td><td>{r.actions[0]?.action||'—'}</td><td className={overdue(r)?'danger':''}>{r.actions[0]?date(r.actions[0].due):'—'}</td></tr>)}</tbody></table>
 {!data.total&&'No matching leads.'}</section><Pager page={page} total={data.total} size={12} set={go}/></>}
 {modal&&<Dialog title={l?.company||'New lead'} close={()=>show(null)}>
 {l&&k==='detail'?<>
 <p>{l.name} · {l.email} {l.phone}</p><p>{l.stage} · {money(l.value)} · {l.priority} priority</p><p>{l.owner.name} · {l.source}</p><p>{l.notes||l.lostReason}</p>
 {l.actions[0]&&<><section>{l.actions[0].action} · {date(l.actions[0].due)} IST</section><div className="toolbar">
 {can('Update')&&<><button onClick={()=>open({kind:'edit',lead:l})}>Edit</button><button onClick={()=>open({kind:'move',lead:l})}>Change stage</button><button className="primary" onClick={()=>open({kind:'complete',lead:l})}>Log follow-up</button></>}
 {can('Archive')&&<button onClick={()=>open({kind:'archive',lead:l})}>Archive</button>}</div></>}</>:<form onSubmit={submit}>
 {(k==='new'||k==='edit')&&<>
 <label>Company<input required name="company" defaultValue={l?.company}/></label>
 <label>Contact name<input required name="name" defaultValue={l?.name}/></label>
 <label>Email<input type="email" name="email" defaultValue={l?.email||''}/></label>
 <label>Phone<input name="phone" type="tel" defaultValue={l?.phone||''}/></label>
 <label>Deal value (₹)<input required type="number" min="0" step=".01" name="value" defaultValue={l?.value}/></label>
 <label>Source<input name="source" required defaultValue={l?.source||'Manual'}/></label>
 <label>Priority<select name="priority" defaultValue={l?.priority||'Medium'}><option>Low</option><option>Medium</option><option>High</option></select></label>
 <label>Owner<select required name="ownerId" defaultValue={l?.ownerId||me.id}>{(owners.data||[me]).filter(o=>can('Assign')||o.id===me.id).map(o=><option key={o.id} value={o.id}>{o.name}</option>)}</select></label>
 <label>Notes<textarea name="notes" maxLength={2000} defaultValue={l?.notes}/></label></>}
 {k==='move'&&<MoveFields current={l!.stage} target={modal.stage}/>}
 {k==='archive'&&<p>Archive this lead and cancel its pending action?</p>}
 {k==='complete'&&<label>Outcome<select name="outcome" required defaultValue=""><option value="">Choose an outcome</option>{['Interested','No Response','Meeting Scheduled','Proposal Requested','Call Back Later','Not Interested'].map(o=><option key={o}>{o}</option>)}</select></label>}
 {(k==='complete'||k==='new')&&<><label>Next action<input name="action" required/></label><label>Deadline (IST)<input type="datetime-local" name="due" required/></label></>}
 {save.error&&<p role="alert">{save.error.message}</p>}
 <button className="primary" disabled={save.isPending}>{k==='archive'?'Confirm archive':'Save'}</button></form>}</Dialog>}</>
}
function MoveFields({current,target}:{current:string,target?:string}){
 const [stage,set]=useState(target&&transitions(current).includes(target)?target:'')
 return <><label>Move from {current} to<select name="stage" required value={stage} onChange={e=>set(e.target.value)}><option value="">Choose stage</option>{transitions(current).map(x=><option key={x}>{x}</option>)}</select></label>
 {stage==='Lost'&&<label>Lost reason<input required name="reason"/></label>}{stage==='Won'&&<p>This closes the deal and creates a customer.</p>}</>
}

type Schedule={work:{title:string,kind:string,status:string,due:string}[],leads:{id:string,action:string,due:string,lead:{company:string}}[],tickets:{id:string,subject:string,status:string,owner:Account,priority:string,responseDue:string,resolutionDue:string,resolved:string|null,responded:string|null,nextAction:string}[]}
const key=(s:string)=>new Date(Date.parse(s)+19800000).toISOString().slice(0,10)
export function Records({page,me}:{page:string,me:Account}){
 const [search,set]=useState(()=>typeof window==='undefined'?'':new URLSearchParams(location.search).get('q')||''),[selected,pick]=useState(key(new Date().toISOString()))
 const personal=['my-day','calendar'].includes(page)
 const report=['analytics','reports'].includes(page)
 const [from,start]=useState(''),[to,end]=useState('')
 const schedule=useQuery({queryKey:['schedule',personal,me.id],queryFn:()=>api<Schedule>('schedule?personal='+Number(personal)),enabled:!report,refetchInterval:60000})
 const query=new URLSearchParams()
 if(from)query.set('from',from)
 if(to)query.set('to',to)
 type Summary={rows:(string|number)[][]}
 const stats=useQuery({queryKey:['reports',me.id,from,to],queryFn:()=>api<Summary>('reports?'+query),enabled:report})
 const download=useMutation({mutationFn:()=>api<Summary>('reports?export=1&'+query),onSuccess:d=>csv('summary',[['Area','Status','Count','INR'],...d.rows])})
 if(report){
  const rows=stats.data?.rows||[]
  const max=Math.max(...rows.map(r=>Number(r[2])),1)
  return <section><h2>Performance summary</h2>
  <div className="toolbar"><label>From<input type="date" value={from} onChange={e=>start(e.target.value)}/></label>
  <label>To<input type="date" value={to} onChange={e=>end(e.target.value)}/></label></div>
  <small>IST · Leads and tickets by creation date, bookings by win date, follow-ups and operations by deadline.</small>
  {!stats.data?<State error={stats.error}/>:!rows.length&&<p>No report data available.</p>}
  {rows.map(([group,status,count,value])=><div className="notice" key={group+':'+status}><span>{group} · {status}</span><progress max={max} value={count}/><b>{count} {value!==''?' · '+money(value):''}</b></div>)}
  {page==='reports'&&me.rights.includes('Export reports')&&rows.length>0&&<button disabled={download.isPending} onClick={()=>download.mutate()}>Export CSV</button>}
  {download.error?.message}</section>
 }
 const filter=<input placeholder="Search records" aria-label="Search records" value={search} onChange={e=>set(e.target.value)}/>
 const matches=(s:string)=>s.toLowerCase().includes(search.toLowerCase())
 if(!schedule.data)return <State error={schedule.error}/>
 const {tickets,leads}=schedule.data
 const finished=tickets.filter(t=>t.resolved)
 const met=finished.filter(t=>t.responded&&t.responded<=t.responseDue&&t.resolved!<=t.resolutionDue)
 const events=[...schedule.data.work.map(w=>({name:w.title,due:w.due,task:w.status,path:w.kind})),...leads.map(l=>({name:l.lead.company,due:l.due,task:l.action,path:'leads'})),...tickets.filter(t=>!t.resolved).map(t=>({name:t.subject,due:t.responded?t.resolutionDue:t.responseDue,task:t.nextAction,path:'service-desk'}))].sort((a,b)=>a.due.localeCompare(b.due))
 const today=key(new Date().toISOString())
 const list=(rows:typeof events)=>rows.length?rows.map((e,i)=><div key={i} className="notice"><div><Link href={'/'+e.path+'?q='+encodeURIComponent(e.name)}>{e.name}</Link><p>{e.task}</p></div><small className={Date.parse(e.due)<Date.now()?'danger':''}>{date(e.due)} IST</small></div>):<p>No deadlines.</p>
 if(personal){
  const first=new Date(selected.slice(0,7)+'-01T00:00Z')
  const days=new Date(Date.UTC(first.getUTCFullYear(),first.getUTCMonth()+1,0)).getUTCDate()
  function shift(n:number){const d=new Date(selected);if(page==='calendar'){d.setUTCDate(1);d.setUTCMonth(d.getUTCMonth()+n)}else d.setUTCDate(d.getUTCDate()+n);pick(d.toISOString().slice(0,10))}
  return <><div className="toolbar"><button aria-label="Previous" onClick={()=>shift(-1)}><ChevronLeft/></button><input aria-label="Selected date" type="date" value={selected} onChange={e=>{if(e.target.value)pick(e.target.value)}}/><button aria-label="Next" onClick={()=>shift(1)}><ChevronRight/></button><button onClick={()=>pick(today)}>Today</button></div>
  {page==='calendar'&&<section className="dates">{['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].map(x=><b key={x}>{x}</b>)}{Array.from({length:(first.getUTCDay()+6)%7},(_,i)=><span key={'blank'+i}/>)}{Array.from({length:days},(_,i)=>{
   const day=selected.slice(0,8)+String(i+1).padStart(2,'0')
   return <button key={day} className={day===selected?'today':''} onClick={()=>pick(day)}>{i+1}{events.some(e=>key(e.due)===day)&&<i/>}</button>
  })}</section>}
  <section><h2><CalendarDays/>My deadlines · {selected}</h2>{list(events.filter(e=>key(e.due)===selected))}</section>
  {page==='my-day'&&<><section><h2>Earlier pending work</h2>{list(events.filter(e=>key(e.due)<selected))}</section><section><h2>Coming up</h2>{list(events.filter(e=>key(e.due)>selected).slice(0,8))}</section></>}</>
 }
 return <>{filter}{page==='sla'&&<section><h2>SLA compliance · {finished.length?Math.round(met.length/finished.length*1000)/10+'%':'—'}</h2>{met.length} of {finished.length} resolved tickets met both deadlines.</section>}
 <section><h2>Unresolved tickets · Next SLA deadline</h2>{list(events.filter(e=>matches(e.name)))}</section>
 {page==='service-desk'&&<section><h2>Ticket history</h2>{tickets.filter(t=>matches(t.subject+' '+t.id)).map(t=><div className="notice" key={t.id}><b>{t.subject}</b><span>{t.priority} · {t.owner.name} · {t.status}</span></div>)}</section>}</>
}
