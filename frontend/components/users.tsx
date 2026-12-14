'use client'
import {Status} from './status'
import {useState} from 'react'
import {useQuery,useMutation,useQueryClient} from '@tanstack/react-query'
import {roles,labels} from '@followflow/shared'
import {api} from '../lib/api'
import {RoleIcon,UserAvatar} from './brand'
export type Account={id:string,managerId?:string|null,rights:string[],name:string,email:string,role:string,status:string,lastLogin:string|null,unread:number}
type Result={items:Account[],total:number,counts:Record<string,number>}
export const date=(s:string)=>new Date(s).toLocaleString('en-IN',{timeZone:'Asia/Kolkata',dateStyle:'medium',timeStyle:'short'})
export function Users({me}:{me:Account}){
 const [filter,set]=useState({search:'',role:'',status:'',page:1})
 const [editing,edit]=useState<Account|null>(null)
 const client=useQueryClient()
 const query=new URLSearchParams({search:filter.search,page:String(filter.page)})
 if(filter.role)query.set('role',filter.role)
 if(filter.status)query.set('status',filter.status)
 const {data,error}=useQuery({queryKey:['users',filter],queryFn:()=>api<Result>('users?'+query)})
 const managers=useQuery({queryKey:["managers"],queryFn:()=>api<Account[]>("manage/managers")})
 const [link,issue]=useState('')
 const staff=useQuery({queryKey:['staff'],queryFn:()=>api<Account[]>('manage/staff')})
 const resend=useMutation({mutationFn:(id:string)=>api<{link:string}>('manage/users/'+id+'/reinvite',{}),onSuccess:r=>issue(r.link)})
 const save=useMutation({mutationFn:(body:unknown)=>api<{link?:string}>(editing?.id?'manage/users/'+editing.id:'manage/users',body,editing?.id?'PATCH':'POST'),onSuccess:r=>{
  if(r.link)issue(r.link);edit(null);client.invalidateQueries()
 }})
 const [copied,copy]=useState(false)
 const statuses=['Pending','Active','Inactive']
 return <>
 {link&&<dialog ref={el=>{if(el&&!el.open)el.showModal()}} onCancel={()=>{issue("");copy(false)}}><h2>Private invitation</h2><p>Share only with this employee. Expires in 24 hours.</p><input aria-label="Invitation link" className="w-full" readOnly value={link} onFocus={e=>e.target.select()}/><button onClick={async()=>{try{await navigator.clipboard.writeText(link);copy(true)}catch{copy(false);window.alert("Select the link and copy it manually.")}}}>{copied?"Copied":"Copy link"}</button><button onClick={()=>{issue("");copy(false)}}>Close</button></dialog>}
 {resend.error&&<p role="alert">{resend.error.message}</p>}
 <div className="grid gap-4 sm:grid-cols-3">{statuses.map(s=><section key={s}><Status value={s}/><h1>{data?(data.counts[s]||0):'—'}</h1></section>)}</div>
 <div className="toolbar"><button className="primary" onClick={()=>{save.reset();edit({...me,id:"",name:"",email:"",role:"",managerId:null})}}>＋ Invite employee</button>
 <input aria-label="Search users" placeholder="Search name, email or ID" value={filter.search} onChange={e=>set({...filter,page:1,search:e.target.value})}/>
 <select aria-label="Role" value={filter.role} onChange={e=>set({...filter,page:1,role:e.target.value})}><option value="">All roles</option>{roles.map((r,i)=><option key={r} value={r}>{labels[i]}</option>)}</select>
 <select aria-label="Status" value={filter.status} onChange={e=>set({...filter,page:1,status:e.target.value})}><option value="">All statuses</option>{statuses.map(s=><option key={s}>{s}</option>)}</select>
 </div>
 {error?<p role="alert">{error.message}</p>:!data?<p>Loading users…</p>:<>
 <section className="overflow-auto"><table><thead><tr>{['Name','Email','Role','Status','Last login (IST)','Access'].map(s=><th key={s}>{s}</th>)}</tr></thead>
 <tbody>{data.items.map(u=><tr key={u.id}><td><UserAvatar name={u.name}/> {u.name}</td><td>{u.email}</td><td><RoleIcon role={u.role}/></td><td><Status value={u.status}/></td><td>{u.lastLogin?date(u.lastLogin):'Never'}</td>
 <td>{u.id===me.id?'You':<button onClick={()=>{save.reset();edit(u)}}>Manage</button>}{u.status==="Pending"&&<button disabled={resend.isPending} onClick={()=>resend.mutate(u.id)}>Reissue invitation</button>}</td></tr>)}</tbody></table>
 {!data.items.length&&<p>No matching users.</p>}</section>
 <div className="toolbar">{data.total} users · Page {filter.page}
 <button disabled={filter.page===1} onClick={()=>set({...filter,page:filter.page-1})}>Previous</button>
 <button disabled={filter.page*10>=data.total} onClick={()=>set({...filter,page:filter.page+1})}>Next</button></div></>}
 {editing&&<dialog ref={el=>{if(el&&!el.open)el.showModal()}} onCancel={()=>edit(null)}>
 <form onSubmit={e=>{e.preventDefault();const data=Object.fromEntries(new FormData(e.currentTarget));save.mutate({...data,managerId:data.managerId||null})}}>
 <h2>{editing.id?'Manage access':'Add user'}</h2>
 <label>Name<input name="name" required defaultValue={editing.name}/></label>
 <label>Email<input name="email" type="email" readOnly={!!editing.id} required defaultValue={editing.email}/></label>
 <label>Reporting manager<select name="managerId" defaultValue={editing.managerId||''}><option value="">No manager</option>{managers.data?.filter(m=>m.id!==editing.id).map(m=><option key={m.id} value={m.id}>{m.name}</option>)}</select></label>
 <label>Role<select name="role" required defaultValue={editing.role||''}><option value="">Select a role</option>{roles.map((r,i)=><option key={r} value={r}>{labels[i]}</option>)}</select></label>
 {editing.id&&<><label>Status<select name="status" defaultValue={editing.status==='Active'?'Active':'Inactive'}>{editing.status!=='Pending'&&<option>Active</option>}<option>Inactive</option></select></label>
 <label>Transfer work on deactivation or role change<select name="transferTo"><option value="">No transfer</option>{staff.data?.filter(s=>s.id!==editing.id).map(s=><option key={s.id} value={s.id}>{s.name} · {s.role}</option>)}</select></label></>}
 {save.error&&<p role="alert">{save.error.message}</p>}
 <button className="primary" disabled={save.isPending}>{editing.id?'Save access':'Create invitation'}</button><button type="button" onClick={()=>edit(null)}>Cancel</button>
 </form></dialog>}
 </>
}
