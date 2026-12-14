'use client'
import {useState} from 'react'
import {useQuery,useMutation,useQueryClient} from '@tanstack/react-query'
import {CalendarDays,CalendarPlus,ChevronLeft,ChevronRight,ClipboardCheck,Phone,Flag,Zap,UserPlus,Ticket,Layers,NotebookPen,ArrowRight,Folder,Package,Plus,Clock} from 'lucide-react'
import {api} from '../lib/api'
import {Dialog} from './workspace'
import {type Account,date} from './users'

const icons={Event:CalendarDays,Task:ClipboardCheck,Note:NotebookPen,'Follow-up':Phone,Ticket,Project:Folder,Order:Package}
type Kind=keyof typeof icons
type Row={id:string,kind:Kind,title:string,due:string,details:string,high?:boolean,minutes?:number,done?:boolean,revision?:number,href?:string}
const iso=(d:Date)=>d.toISOString().slice(0,10)
const local=(s:string)=>new Date(Date.parse(s)+19800000).toISOString()
const key=(s:string)=>local(s).slice(0,10)
const today=()=>key(new Date().toISOString())
const time=(s:string)=>new Date(s).toLocaleTimeString('en-IN',{timeZone:'Asia/Kolkata',hour:'numeric',minute:'2-digit'})
const dayLabel=(s:string)=>new Date(s).toLocaleDateString('en-IN',{weekday:'short',day:'numeric',month:'short',year:'numeric',timeZone:'Asia/Kolkata'})
function initial(){
 const d=typeof window!=='undefined'?new URLSearchParams(window.location.search).get('date'):null
 return d&&/^20\d\d-\d\d-\d\d$/.test(d)&&Number.isFinite(Date.parse(d))&&iso(new Date(d))===d?d:today()
}
function blank(kind:Kind,day:string):Row{
 return {kind,id:'',title:'',details:'',due:day+'T09:00:00+05:30',minutes:kind==='Event'?30:0}
}
type Command={row:Row,method:string,body:unknown}
export default function Planner({me,calendar}:{me:Account,calendar:boolean}){
 const [day,pick]=useState(initial)
 const [editor,edit]=useState<Row|null>(null)
 const [filter,select]=useState('All')
 const [confirm,ask]=useState(false)
 const client=useQueryClient()
 const query=useQuery({queryKey:['planner',me.id],queryFn:()=>api<Row[]>('planner'),refetchInterval:60000})
 const save=useMutation({mutationFn:({row,method,body}:Command)=>api('planner'+(row.id?'/'+row.id:''),body,method),
  onSuccess:(_,{body,method})=>{
   if(method!=='DELETE'){
    const value=body as {due?:string,fields?:{due?:string}}
    const due=value.fields?.due||value.due
    if(due){pick(key(due));select('All')}
   }
   edit(null)
  },onSettled:()=>client.invalidateQueries({queryKey:['planner',me.id]})})
 if(!query.data||query.error)return <p role="status">{query.error?.message||'Loading schedule…'}{query.error&&<button onClick={()=>query.refetch()}>Retry</button>}</p>
 const rows=query.data
 const month=day.slice(0,7),first=new Date(month+'-01')
 const days=new Date(Date.UTC(first.getUTCFullYear(),first.getUTCMonth()+1,0)).getUTCDate()
 const here=today()
 const visible=rows.filter(r=>filter==='All'||(filter==='High'?r.high&&!r.done:r.kind===filter))
 const selected=rows.filter(r=>key(r.due)===day)
 const items=visible.filter(r=>key(r.due)===day)
 const tasks=selected.filter(r=>r.kind==='Task')
 const calls=selected.filter(r=>r.kind==='Follow-up')
 const isLate=(r:Row)=>!r.done&&!['Note','Event'].includes(r.kind)&&Date.parse(r.due)<Date.now()
 const overdue=rows.filter(r=>isLate(r)&&key(r.due)<day)
 const later=rows.filter(r=>!r.done&&key(r.due)>day).slice(0,6)
 function move(n:number){
  const d=new Date(calendar?month+'-01':day)
  if(calendar)d.setUTCMonth(d.getUTCMonth()+n)
  else d.setUTCDate(d.getUTCDate()+n)
  if(iso(d).startsWith('20'))pick(iso(d))
 }
 function open(r:Row){ask(false);save.reset();edit(r)}
 function list(group:Row[],empty:string,full=false){
  if(!group.length)return <p className="planEmpty">{empty}</p>
  return group.map(r=>{
   const Icon=icons[r.kind]
   const end=r.minutes?new Date(Date.parse(r.due)+r.minutes*60000).toISOString():null
   const label=<><Icon size={19}/><span><strong>{r.title}</strong><small>{r.kind}{r.high?' · High':''}{r.details?' · '+r.details:''}</small></span></>
   return <div key={r.id} data-kind={r.kind} className={'planRow'+(r.done?' checked':'')}>
    {r.kind==='Task'&&!r.href&&<input type="checkbox" aria-label={'Complete '+r.title} checked={!!r.done} disabled={save.isPending}
     onChange={()=>save.mutate({row:r,method:'PATCH',body:{version:r.revision,fields:{done:!r.done}}})}/>}
    {r.href?<a href={r.href}>{label}</a>:<button disabled={save.isPending} onClick={()=>open(r)}>{label}</button>}
    <time className={isLate(r)?'danger':''}>{isLate(r)&&'Overdue · '}{full?date(r.due):time(r.due)}{end&&' – '+(key(end)===key(r.due)?time(end):date(end))}</time>
   </div>
  })
 }
 const stats=[
  ['Event','Events',selected.filter(r=>r.kind==='Event').length,CalendarDays],
  ['Task','My tasks',tasks.length,ClipboardCheck],
  ['Follow-up','Follow-ups',calls.length,Phone],
  ['High','High priority',selected.filter(r=>r.high&&!r.done).length,Flag]
 ] as const
 const links=[
  ['leads','Create lead',UserPlus],['tickets','Create ticket',Ticket],['tasks','Assign task',ClipboardCheck],['projects','Create project',Layers]
 ] as const
 return <div className="planner">
 <div className="planBar">
 <div><strong>{calendar?first.toLocaleString('en-IN',{month:'long',year:'numeric',timeZone:'Asia/Kolkata'}):dayLabel(day)}</strong><small>Personal schedule · IST</small></div>
 <button aria-label="Previous" onClick={()=>move(-1)}><ChevronLeft/></button>
 <input type="date" aria-label="Selected date" value={day} min="2000-01-01" max="2099-12-31" onChange={e=>{if(e.target.value&&e.target.validity.valid)pick(e.target.value)}}/>
 <button aria-label="Next" onClick={()=>move(1)}><ChevronRight/></button>
 <button onClick={()=>{pick(today());select('All')}}>Today</button>
 <button className="primary" onClick={()=>open(blank('Event',day))}><Plus size={16}/>Add event</button>
 </div>
 {save.error&&!editor&&<p role="alert">{save.error.message}</p>}
 {!calendar&&<div className="planStats">{stats.map(([kind,name,count,Icon])=><button key={kind} aria-pressed={filter===kind} onClick={()=>select(filter===kind?'All':kind)}>
 <Icon/><span>{name}<b>{count}</b></span></button>)}</div>}
 <div className={calendar?'planColumns monthView':'planColumns'}>
 <div>
 {calendar&&<section><div className="monthGrid">
 {['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].map(x=><b key={x}>{x}</b>)}
 {Array.from({length:(first.getUTCDay()+6)%7},(_,i)=><span key={'empty'+i}/>)}
 {Array.from({length:days},(_,i)=>{
  const d=month+'-'+String(i+1).padStart(2,'0')
  const set=visible.filter(r=>key(r.due)===d)
  return <button key={d} aria-label={dayLabel(d)+', '+set.length+' items'} aria-pressed={d===day} aria-current={here===d?'date':undefined} onClick={()=>pick(d)}>
   <b>{i+1}</b>{set.slice(0,2).map(r=><small key={r.id} data-kind={r.kind}>{r.title}</small>)}
   {!!set.length&&<em>{set.length}</em>}{set.length>2&&<span>+{set.length-2} more</span>}</button>
 })}</div></section>}
 {!calendar&&<section><h2><CalendarDays/>Schedule<a href={'/calendar?date='+day}>View calendar <ArrowRight/></a></h2>
 {list(items,'Nothing scheduled for this selection.')}</section>}
 <section><h2><Zap/>Quick actions</h2><div className="planActions">
 <button onClick={()=>open(blank('Task',day))}><ClipboardCheck/>Personal task</button>
 <button onClick={()=>open(blank('Note',day))}><NotebookPen/>Add note</button>
 {links.filter(([kind])=>me.rights.includes('Create '+kind)).map(([kind,name,Icon])=><a key={kind} href={'/'+(kind==='tickets'?'service-desk':kind)+'?create=1'}><Icon/>{name}</a>)}
 </div></section>
 </div>
 <div>
 {calendar?<section><h2><CalendarPlus/>{dayLabel(day)}<a href={'/my-day?date='+day}>My Day <ArrowRight/></a></h2>
 <select value={filter} aria-label="Calendar filter" onChange={e=>select(e.target.value)}>{['All','High',...Object.keys(icons)].map(x=><option key={x}>{x}</option>)}</select>
 {list(items,'No matching entries.')}</section>:<>
 <section><h2><ClipboardCheck/>My tasks ({tasks.length})</h2>{list(tasks,'No tasks due on this date.')}</section>
 <section><h2><Phone/>Follow-ups ({calls.length})</h2>{list(calls,'No follow-ups due on this date.')}</section>
 {!!overdue.length&&<section><h2><Flag/>Earlier overdue work</h2>{list(overdue,'',true)}</section>}
 <section><h2><Clock/>Coming up</h2>{list(later,'No upcoming entries.',true)}</section></>}
 </div></div>
 {editor&&<Dialog title={(editor.id?'Edit ':'Add ')+editor.kind.toLowerCase()} close={()=>edit(null)}>
 <form onSubmit={e=>{
  e.preventDefault()
  const f=new FormData(e.currentTarget)
  const fields={kind:editor.kind,title:f.get('title'),details:f.get('details'),due:new Date(f.get('start')+':00+05:30').toISOString(),minutes:Number(f.get('minutes')),high:f.has('high')}
  save.mutate({row:editor,method:editor.id?'PATCH':'POST',body:editor.id?{version:editor.revision,fields}:fields})
 }}>
 <label>Title<input required name="title" defaultValue={editor.title} maxLength={140} pattern=".*\S.*"/></label>
 <label>{editor.kind==='Task'?'Deadline':'Date and time'} (IST)<input required type="datetime-local" name="start" defaultValue={local(editor.due).slice(0,16)} min="2000-01-01T00:00" max="2099-12-31T23:59"/></label>
 {editor.kind==='Event'&&<label>Duration in minutes<input type="number" name="minutes" required min="1" max="1440" defaultValue={editor.minutes}/></label>}
 <label>Details<textarea name="details" maxLength={2000} defaultValue={editor.details}/></label>
 <label className="flex items-center"><input type="checkbox" name="high" defaultChecked={editor.high}/>High priority</label>
 {save.error&&<p role="alert">{save.error.message}</p>}
 <button className="primary" disabled={save.isPending}>Save {editor.kind.toLowerCase()}</button>
 {editor.id&&<button className="danger" type="button" disabled={save.isPending} onClick={()=>confirm?save.mutate({row:editor,method:'DELETE',body:{version:editor.revision}}):ask(true)}>{confirm?'Confirm deletion':'Delete'}</button>}
 </form></Dialog>}
 </div>
}
