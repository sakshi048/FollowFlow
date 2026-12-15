'use client'
import {useQuery,useMutation,useQueryClient} from '@tanstack/react-query'
import {useState} from 'react'
import {api} from '../lib/api'
import {date,Account} from './users'
type Issue={row:number,reason:string}
type Result={valid:number,total:number,errors:Issue[],preview:{name:string,company:string,email:string}[]}
type Job={id:string,created:string,total:number,imported:number,errors:Issue[]}
function Errors({items}:{items:Issue[]}){
 if(!items.length)return null
 return <details><summary>{items.length} rejected rows</summary>
 {items.map(e=><p key={e.row}>Row {e.row} · {e.reason}</p>)}
 <a download="errors.csv" href={'data:text/csv;charset=utf-8,'+encodeURIComponent('Row,Reason\n'+items.map(e=>e.row+',"'+e.reason+'"').join('\n'))}>Download issues</a></details>
}
export default function Imports({me,quality}:{me:Account,quality:boolean}){
 const [csv,set]=useState(''),[ownerId,assign]=useState(me.id),[error,warn]=useState('')
 const client=useQueryClient()
 const owners=useQuery({queryKey:['owners'],queryFn:()=>api<Account[]>('owners')})
 const jobs=useQuery({queryKey:['jobs'],queryFn:()=>api<Job[]>('imports/jobs')})
 const run=useMutation({mutationFn:(commit:boolean)=>api<Result>('imports/leads',{csv,commit,ownerId}),onSuccess:(_,commit)=>{if(commit)client.invalidateQueries()}})
 const d=run.data
 return <>{!quality&&<section><h2>Import leads</h2>
 <a download="leads.csv" href="data:text/csv;charset=utf-8,company,name,email,value,action,due%0A">Download CSV template</a>
 <p>UTF-8 · 500 rows maximum · Use a future deadline in IST (YYYY-MM-DD HH:mm or DD-MM-YYYY HH:mm). Only valid rows will be saved.</p>
 <div className="toolbar">
 <input aria-label="CSV file" type="file" disabled={run.isPending} accept=".csv" onChange={async e=>{
  run.reset();set('');warn('')
  const file=e.target.files?.[0]
  if(!file)return
  if(file.size>400000||!file.name.toLowerCase().endsWith('.csv'))return warn('Choose a CSV under 400 KB.')
  const input=e.currentTarget;const text=await file.text();if(input.files?.[0]===file)set(text)
 }}/>
 <label>Assign to<select disabled={run.isPending} value={ownerId} onChange={e=>{run.reset();assign(e.target.value)}}>{owners.data?.map(o=><option key={o.id} value={o.id}>{o.name}</option>)}</select></label>
 <button className="primary" disabled={!csv||run.isPending||!owners.data?.some(o=>o.id===ownerId)} onClick={()=>run.mutate(false)}>Validate CSV</button></div>
 {owners.error&&<p role="alert">{owners.error.message}</p>}{run.isPending&&<p>Processing…</p>}<p role="alert">{error||run.error?.message}</p>
 {d&&<><h2>{d.valid} of {d.total} {run.variables?'imported':'valid'}</h2>
 {d.preview.map(r=><p key={r.email}>{r.company} · {r.name} · {r.email}</p>)}
 <Errors items={d.errors}/>
 {!run.variables&&d.valid>0&&<button className="primary" onClick={()=>run.mutate(true)}>Import {d.valid} valid rows</button>}</>}</section>}
 <section><h2>Import history</h2>{jobs.error?.message}
 {jobs.data?.length===0&&<p>No imports yet.</p>}{jobs.data?.map(j=><div key={j.id} className="py-3"><b>{date(j.created)} IST · {j.imported}/{j.total} imported · {Math.round(100*j.imported/j.total)}% valid</b><Errors items={j.errors}/></div>)}</section></>
}