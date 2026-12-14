'use client'
import {Status} from './status'
import {Notes} from './support-dashboard'
import {useState} from 'react'
import {useQuery,useMutation,useQueryClient} from '@tanstack/react-query'
import {workflows} from '@followflow/shared'
import {Dialog} from './workspace'
import {Account,date} from './users'
import {api} from '../lib/api'
type Person={id:string,name:string}
type Row={
 id:string,ownerId:string,owner:Person,status:string,state:string,subject:string,title:string,company:string,name:string,
 email:string,phone:string,priority:string,kind:string,description:string,summary:string,nextAction:string,
 responseDue:string,resolutionDue:string,responded:string,resolved:string,cycle:number,customerId:string,projectId:string,
 amount:string,due:string,archived:boolean,tasks:{status:string}[]
}
type Result={rows:Row[],owners:Person[],customers:{id:string,company:string}[],projects:{id:string,title:string}[]}
const next:Record<string,string[]>={Open:['Assigned'],Assigned:['In Progress'],'In Progress':['Waiting for Response','Resolved'],'Waiting for Response':['In Progress','Resolved'],Resolved:['Closed','Open'],Closed:['Open']}
function deadline(s:string){return s?new Date(Date.parse(s)+19800000).toISOString().slice(0,16):''}
export default function Business({me,page}:{me:Account,page:string}){
 const kind=(page==='service-desk'?'tickets':page) as keyof typeof workflows
 const tickets=kind==='tickets',customers=kind==='customers',ops=!tickets&&!customers
 const singular={customers:'customer',tickets:'ticket',projects:'project',tasks:'task',orders:'order'}[kind]
 const client=useQueryClient()
 const can=(verb:string)=>me.rights.includes(verb+' '+kind)
 const {data,error}=useQuery({queryKey:['business',kind,me.id],queryFn:()=>api<Result>('records/'+kind),refetchInterval:60000})
 const [editing,set]=useState<Row|null|undefined>(()=>typeof window!=='undefined'&&can('Create')&&new URLSearchParams(window.location.search).get('create')==='1'?null:undefined),[status,choose]=useState<string>(workflows[kind][0])
 const [search,find]=useState(()=>typeof window==='undefined'?'':new URLSearchParams(window.location.search).get('q')||'')
 const [notes,setNotes]=useState<Row|null>(null)
 const [filter,select]=useState(''),[notice,tell]=useState('')
 const save=useMutation({mutationFn:(body:unknown)=>api('records/'+kind,body),onSuccess:()=>{
  set(undefined);tell('Saved successfully');client.invalidateQueries()
 }})
 if(!data)return <p role="status">{error?.message||'Loading records…'}</p>
 const state=(r:Row)=>customers?r.state:r.archived?'Archived':r.status
 function open(r:Row|null){save.reset();tell('');set(r);choose(r&&me.role==='Project'?(r.status==='To Do'?'In Progress':'Review'):r?state(r):workflows[kind][0])}
 const rows=data.rows.filter(r=>(!filter||state(r)===filter)&&[r.id,r.title,r.company,r.name,r.owner?.name,r.subject,r.priority,r.email].join(' ').toLowerCase().includes(search.toLowerCase()))
 const r=editing
 const states=me.role==='Project'&&r?[r.status==='To Do'?'In Progress':'Review']:tickets?r?[r.status,...next[r.status]]:['Open']:workflows[kind]
 const reopening=tickets&&r?.resolved&&status==='Open'
 const restricted=me.role==='Project'||(me.role==='Sales'&&kind==='tasks')
 function submit(e:React.FormEvent<HTMLFormElement>){
  e.preventDefault()
  const body:Record<string,unknown>=Object.fromEntries(new FormData(e.currentTarget))
  body.id=r?.id;body.status=status
  body.ownerId=body.ownerId||r?.ownerId||me.id
  if(!customers)body.customerId=body.customerId||null
  if(tickets)body.priority=body.priority||r?.priority
  if(ops){
   body.projectId=restricted?r?.projectId:body.projectId||null
   body.due=new Date(body.due+':00+05:30').toISOString()
   body.archived=!!body.archived
   body.amount=body.amount||0
  }
  save.mutate(body)
 }
 return <>
 <div className="toolbar"><input aria-label="Search records" placeholder="Search records" value={search} onChange={e=>find(e.target.value)}/>
 <select aria-label="Filter status" value={filter} onChange={e=>select(e.target.value)}><option value="">All statuses</option>{[...workflows[kind],...(ops?['Archived']:[])].map(x=><option key={x}>{x}</option>)}</select>
 {can('Create')&&<button className="primary" onClick={()=>open(null)}>＋ New {singular}</button>}</div>
 {notice&&<p role="status">{notice}</p>}
 <section className="overflow-auto"><table><thead><tr><th>{tickets?'Subject':customers?'Company':'Name'}</th><th>Owner</th><th>Status</th><th>{tickets?'Next SLA (IST)':customers?'Contact':'Deadline (IST)'}</th><th>Details</th><th/></tr></thead>
 <tbody>{rows.map(item=>{
 const target=tickets?(item.responded?item.resolutionDue:item.responseDue):item.due
 const done=tickets?!!item.resolved:['Done','Completed','Cancelled','Archived'].includes(state(item))
 return <tr key={item.id}><td>{item.company||item.title||item.subject}</td><td>{item.owner?.name||'—'}</td><td><Status value={state(item)}/></td>
 <td className={!customers&&!done&&Date.parse(target)<Date.now()?'danger':''}>{customers?item.name:done&&tickets?'—':date(target)}</td>
 <td>{tickets?<><Status value={item.priority}/> {item.summary||item.nextAction}</>:customers?item.email||item.phone:kind==='projects'&&!me.rights.includes('Read tasks')?'—':kind==='projects'?item.tasks.filter(t=>t.status==='Done').length+' / '+item.tasks.length+' tasks done':kind==='orders'? '₹'+Number(item.amount).toLocaleString('en-IN'):data.projects.find(p=>p.id===item.projectId)?.title}</td>
 <td>{tickets&&<button onClick={()=>setNotes(item)}>Notes</button>}{can('Update')&&!(me.role==='Project'&&item.status==='Review')&&!(restricted&&kind==='tasks'&&item.status==='Done')&&<button onClick={()=>open(item)}>Manage</button>}</td></tr>
 })}</tbody></table>{!rows.length&&<p>No matching {kind}.</p>}</section>
 {notes&&<Notes me={me} issues={[notes]} close={()=>setNotes(null)}/>}
 {editing!==undefined&&<Dialog title={(r?'Manage ':'Create ')+singular} close={()=>set(undefined)}><form onSubmit={submit}>
 {customers?<><label>Company<input required name="company" defaultValue={r?.company}/></label>
 <label>Contact name<input name="name" required defaultValue={r?.name}/></label><label>Email<input name="email" type="email" defaultValue={r?.email||''}/></label><label>Phone<input name="phone" defaultValue={r?.phone||''}/></label></>:
 <><label>{tickets?'Subject':'Name'}<input required readOnly={restricted} name={tickets?'subject':'title'} defaultValue={r?.subject||r?.title}/></label>
 <label>Customer<select name="customerId" disabled={restricted} defaultValue={r?.customerId||''}><option value="">None</option>
 {r?.customerId&&!data.customers.some(c=>c.id===r.customerId)&&<option value={r.customerId}>Linked customer</option>}
 {data.customers.map(c=><option key={c.id} value={c.id}>{c.company}</option>)}</select></label></>}
 {can('Assign')&&<label>Owner<select required name="ownerId" defaultValue={r?.ownerId||me.id}>{data.owners.map(o=><option key={o.id} value={o.id}>{o.name}</option>)}</select></label>}
 <label>Status<select value={status} onChange={e=>choose(e.target.value)}>{states.filter(x=>!(restricted&&kind==='tasks'&&x==='Done')&&(x!=='Archived'||can('Archive')||r?.state==='Archived')).map(x=><option key={x} value={x}>{x==='Open'&&r?.resolved?'Reopen':x}</option>)}</select></label>
 {tickets&&<>
 <label>Type<select name="kind" defaultValue={r?.kind}>{['Incident','Service Request','Complaint','Technical Support','Access Request'].map(x=><option key={x}>{x}</option>)}</select></label>
 <label>Priority<select name="priority" defaultValue={r?.priority||'Medium'} disabled={!!r&&!reopening}>{['Critical','High','Medium','Low'].map(x=><option key={x}>{x}</option>)}</select></label>
 {r&&<small>Cycle {r.cycle} · Response by {date(r.responseDue)} · Resolve by {date(r.resolutionDue)} IST</small>}
 <label>Description<textarea name="description" defaultValue={r?.description}/></label>
 <label>Next action<input required={!['Resolved','Closed'].includes(status)} name="nextAction" defaultValue={r?.nextAction||''}/></label>
 <label>Resolution summary<textarea name="summary" required={['Resolved','Closed'].includes(status)} defaultValue={r?.summary||''}/></label></>}
 {ops&&<>
 {kind==='tasks'&&<label>Project<select name="projectId" disabled={restricted} required defaultValue={r?.projectId||''}><option value="">Select project</option>
 {r?.projectId&&!data.projects.some(p=>p.id===r.projectId)&&<option value={r.projectId}>Assigned project</option>}
 {data.projects.map(p=><option key={p.id} value={p.id}>{p.title}</option>)}</select></label>}
 <label>Deadline (IST)<input type="datetime-local" name="due" readOnly={restricted} required defaultValue={deadline(r?.due||'')}/></label>
 {kind!=='tasks'&&<label>{kind==='orders'?'Order amount':'Budget'} (₹)<input name="amount" type="number" min="0" step="0.01" required defaultValue={r?.amount||'0'}/></label>}
 {r&&can('Archive')&&<label className="flex items-center"><input type="checkbox" name="archived" defaultChecked={r.archived}/> Archive</label>}</>}
 {save.error&&<p role="alert">{save.error.message}</p>}
 <button className="primary" disabled={save.isPending}>Save {singular}</button>
 </form></Dialog>}
 </>
}