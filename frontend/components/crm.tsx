'use client'
import {Status} from './status'
import {useState} from 'react'
import {useMutation,useQuery,useQueryClient} from '@tanstack/react-query'
import {proposalSteps} from '@followflow/shared'
import {Plus,Trash2,FileText,Contact} from 'lucide-react'
import {Dialog} from './workspace'
import {type Account} from './users'
import {api} from '../lib/api'

type Parent={id:string,company:string,ownerId?:string,state?:string}
type Line={description:string,quantity:number|string,price:number|string}
type Row={id:string,revision:number,customer?:Parent,lead?:Parent,customerId?:string,leadId?:string,
 name:string,job:string,email:string,phone:string,archived:boolean,title:string,lines:Line[],status:string,feedback:string}
type Data={rows:Row[],customers:Parent[],leads?:Parent[]}
const blank=():Line=>({description:'',quantity:1,price:''})
const total=(lines:Line[])=>new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR'}).format(
 lines.reduce((n,l)=>n+Math.round(Number(l.price)*100)*Number(l.quantity),0)/100)
const actions:Record<string,string>={Review:'Submit for review',Approved:'Approve',Returned:'Return for changes',Sent:'Mark sent',Accepted:'Mark accepted',Declined:'Mark declined',Withdrawn:'Withdraw'}
const steps:Record<string,string[]>=proposalSteps

export default function CRM({page,me}:{page:string,me:Account}){
 const quote=page==='proposals'
 const can=(verb:string)=>me.rights.includes(verb+' '+page)
 const client=useQueryClient()
 const url='crm/'+page
 const params=new URLSearchParams(typeof window==='undefined'?'':window.location.search)
 const [search,set]=useState(params.get('q')||'')
 const [filter,choose]=useState('')
 const [editor,show]=useState<Row|null|undefined>()
 const [lines,change]=useState<Line[]>([blank()])
 const [decision,decide]=useState<{row:Row,status:string}|null>(null)
 const [notice,tell]=useState('')
 const {data,error,refetch}=useQuery({queryKey:[page,me.id],queryFn:()=>api<Data>(url),refetchInterval:60000})
 const save=useMutation({mutationFn:(body:unknown)=>api(url,body),onSuccess:()=>{
  tell('Changes saved.');show(undefined);decide(null);client.invalidateQueries()
 },onError:()=>refetch()})
 if(!data||error)return <p role="status">{error?.message||'Loading records…'}{error&&<button onClick={()=>refetch()}>Retry</button>}</p>
 const company=(r:Row)=>r.customer?.company||r.lead?.company||'Unnamed company'
 const status=(r:Row)=>quote?r.status:r.archived?'Archived':'Active'
 const rows=data.rows.filter(r=>(!filter||status(r)===filter)&&[r.name,r.email,r.phone,r.job,r.title,company(r),r.id].join(' ').toLowerCase().includes(search.trim().toLowerCase()))
 const options=[...data.customers.map(c=>({value:'customer/'+c.id,text:'Customer · '+c.company})),...(data.leads||[]).map(l=>({value:'lead/'+l.id,text:'Lead · '+l.company}))]
 function edit(r:Row|null){save.reset();tell('');change(r?.lines||[blank()]);show(r)}
 function submit(e:React.FormEvent<HTMLFormElement>){
  e.preventDefault()
  const f=new FormData(e.currentTarget)
  const fields=quote?{title:f.get('title'),lines:lines.map(l=>({description:l.description,price:Number(l.price),quantity:Number(l.quantity)}))}:
   {name:f.get('name'),job:f.get('job'),email:f.get('email'),phone:f.get('phone')}
  if(editor)return save.mutate({id:editor.id,revision:editor.revision,fields})
  const [parent,parentId]=String(f.get('parent')).split('/')
  save.mutate(quote?{parent,parentId,fields}:{customerId:parentId,fields})
 }
 return <div className="crmDesk">
 <div className="toolbar"><input type="search" placeholder={'Search '+page+' or company'} aria-label={'Search '+page} value={search} onChange={e=>set(e.target.value)}/>
 <select aria-label="Filter status" value={filter} onChange={e=>choose(e.target.value)}><option value="">All statuses</option>
 {(quote?Object.keys(steps):['Active','Archived']).map(s=><option key={s}>{s}</option>)}</select>
 {can('Create')&&<button className="primary" disabled={!options.length} onClick={()=>edit(null)}><Plus size={17}/>New {quote?'proposal':'contact'}</button>}</div>
 {!options.length&&can('Create')&&<p>{quote?'An open lead or active customer is needed to create a proposal.':'An active customer is needed to add a contact.'}</p>}
 {notice&&<p role="status">{notice}</p>}
 <div className="crmFilters">{(quote?['Draft','Review','Approved','Sent','Accepted']:['Active','Archived']).map(s=><button key={s} aria-pressed={filter===s} onClick={()=>choose(filter===s?'':s)}><Status value={s}/>{data.rows.filter(r=>status(r)===s).length}</button>)}{(filter||search)&&<button onClick={()=>{choose('');set('')}}>Clear filters</button>}</div>
 <section><h2>{quote?<FileText/>:<Contact/>}{quote?'Proposals':'Customer contacts'} ({rows.length})</h2>
 {!rows.length?<p>No matching {page}.</p>:rows.map(r=><article key={r.id}>
 <div className="crmHeading"><div><strong>{quote?r.title:r.name}</strong><p>{company(r)} · {quote?(r.lead?'Lead':'Customer'):r.job||'Contact'}</p></div>
 {quote&&<b>{total(r.lines)}</b>}<Status value={status(r)}/></div>
 {quote?<><details><summary>Line items ({r.lines.length})</summary>
 {r.lines.map((l,i)=><div className="crmHeading" key={i}><span>{l.description}</span><b>{l.quantity} × {total([{...l,quantity:1}])}</b></div>)}</details>
 {r.feedback&&<p>Reviewer feedback · {r.feedback}</p>}</>:<p>{[r.email,r.phone].filter(Boolean).join(' · ')}</p>}
 <div className="crmButtons">
 {can('Update')&&(quote?['Draft','Returned'].includes(r.status):!r.archived&&r.customer?.state==='Active')&&<button onClick={()=>edit(r)}>Edit</button>}
 {(quote?steps[r.status]:can('Archive')&&r.customer?.state==='Active'?[r.archived?'Restore':'Archive']:[]).map(s=>{
  const review=['Approved','Returned'].includes(s)
  if(quote&&(review?(!can('Approve')||(me.role==='Manager'&&(r.customer||r.lead)?.ownerId===me.id)):!can('Update')))return null
  return <button key={s} onClick={()=>{save.reset();tell('');decide({row:r,status:s})}}>{actions[s]||s}</button>
 })}</div></article>)}</section>
 {editor!==undefined&&<Dialog title={(editor?'Edit ':'New ')+(quote?'proposal':'contact')} close={()=>show(undefined)}>
 <form onSubmit={submit}>
 {editor?<strong>{company(editor)}</strong>:<label>{quote?'Lead or customer':'Customer'}<select name="parent" required defaultValue=""><option value="">Select company</option>{options.map(o=><option key={o.value} value={o.value}>{o.text}</option>)}</select></label>}
 {quote?<><label>Proposal title<input name="title" maxLength={150} required defaultValue={editor?.title}/></label>
 {lines.map((line,i)=><fieldset key={i} className="crmItem">
 <label>Description<input required maxLength={150} value={line.description} onChange={e=>change(lines.map((l,j)=>i===j?{...l,description:e.target.value}:l))}/></label>
 <div className="crmHeading">{(['quantity','price'] as const).map(k=><label key={k}>{k==='price'?'Unit price (₹)':'Quantity'}<input type="number" required min={k==='price'?0:1} max={k==='price'?99999999:10000} step={k==='price'?0.01:1} value={line[k]} onChange={e=>change(lines.map((l,j)=>i===j?{...l,[k]:e.target.value}:l))}/></label>)}
 <button type="button" aria-label={'Remove line '+(i+1)} disabled={lines.length===1} onClick={()=>change(lines.filter((_,j)=>i!==j))}><Trash2 size={16}/></button></div></fieldset>)}
 <button type="button" disabled={lines.length>=50} onClick={()=>change([...lines,blank()])}>+ Add line</button><strong>Total · {total(lines)}</strong></>:
 <><label>Full name<input required name="name" maxLength={150} defaultValue={editor?.name}/></label><label>Job title<input name="job" maxLength={100} defaultValue={editor?.job}/></label>
 <small>Enter an email or phone number.</small>
 <label>Email<input type="email" name="email" defaultValue={editor?.email}/></label><label>Phone<input type="tel" name="phone" maxLength={24} defaultValue={editor?.phone}/></label></>}
 {save.error&&<p role="alert">{save.error.message}</p>}
 <button className="primary" disabled={save.isPending}>{quote?'Save draft':'Save contact'}</button>
 </form></Dialog>}
 {decision&&<Dialog title={actions[decision.status]||decision.status} close={()=>decide(null)}>
 <form onSubmit={e=>{e.preventDefault();const {row,status}=decision
 save.mutate({id:row.id,revision:row.revision,...(quote?{status,feedback:new FormData(e.currentTarget).get('feedback')||''}:{archived:status==='Archive'})})}}>
 <strong>{decision.row.title||decision.row.name} · {company(decision.row)}</strong>
 {decision.status==='Returned'&&<label>Reason<textarea name="feedback" required maxLength={500}/></label>}
 {decision.status==='Sent'&&<p>Confirm you already shared this proposal. This action only records the status.</p>}
 {save.error&&<p role="alert">{save.error.message}</p>}
 <button className="primary" disabled={save.isPending}>Confirm</button></form></Dialog>}
 </div>
}
