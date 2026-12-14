'use client'
import {useMutation,useQuery,useQueryClient} from '@tanstack/react-query'
import {api} from '../lib/api'
import type {Account} from './users'
type Policy={priority:string,responseMinutes:number,resolutionMinutes:number}
export default function SettingsPage({me}:{me:Account}){
 const client=useQueryClient()
 const {data,error}=useQuery({queryKey:['preferences',me.id],queryFn:()=>api<{name:string,emailAlerts:boolean,organization:string,smtp:boolean}>('preferences')})
 const rules=useQuery({queryKey:['policies'],enabled:me.role==='Admin',queryFn:()=>api<Policy[]>('manage/policies')})
 const save=useMutation({mutationFn:({path,body,method}:{path:string,body:unknown,method:string})=>api(path,body,method),onSuccess:(_,req)=>{
  if(req.path==='password')location.replace('/login')
  else client.invalidateQueries()
 }})
 function form(path:string,method:string,children:React.ReactNode){
  return <form onSubmit={e=>{
   e.preventDefault()
   const body:Record<string,unknown>=Object.fromEntries(new FormData(e.currentTarget))
   if(path==='preferences')body.emailAlerts=!!body.emailAlerts
   if(path==='password'){
    if(body.password!==body.confirm){alert('Passwords must match');return}
    delete body.confirm
   }
   save.mutate({path,body,method})
  }}>{children}<button className="primary" disabled={save.isPending}>Save changes</button>
  {save.variables?.path===path&&<span role="status">{save.error?.message||(save.isSuccess?'Saved':'Saving…')}</span>}</form>
 }
 if(!data)return <p>{error?.message||'Loading…'}</p>
 return <div className="grid gap-4 lg:grid-cols-2">
 <section><h2>{data.organization} · My profile</h2><p>{me.email}</p>
 {form('preferences','PATCH',<><label>Display name<input name="name" required defaultValue={data.name}/></label>
 <label className="flex items-center"><input type="checkbox" name="emailAlerts" defaultChecked={data.emailAlerts}/> Email notifications</label>
 {!data.smtp&&<small>Email delivery is off. An administrator must enable mail and configure SMTP.</small>}</>)}</section>
 <section><h2>Change password</h2>{form('password','POST',<>
 <label>Current password<input required type="password" name="current" autoComplete="current-password"/></label>
 <label>New password<input type="password" name="password" required minLength={10} autoComplete="new-password"/></label>
 <label>Confirm password<input type="password" name="confirm" required minLength={10} autoComplete="new-password"/></label>
 <small>Changing your password signs out all sessions.</small></>)}</section>
 {me.role==='Admin'&&<><section><h2>Organization</h2>{form('manage/organization','PUT',<label>Organization name<input required name="name" defaultValue={data.organization}/></label>)}</section>
 <section><h2>SLA policies · Minutes</h2><small>Changes apply to new and reopened tickets.</small>{rules.error?.message}
 {rules.data?.map(r=><div key={r.priority} className="mt-5"><b>{r.priority}</b>{form('manage/policies/'+r.priority,'PUT',<div className="grid grid-cols-2 gap-2"><label>First response<input required type="number" name="responseMinutes" min={1} defaultValue={r.responseMinutes}/></label><label>Resolution<input required type="number" name="resolutionMinutes" min={1} defaultValue={r.resolutionMinutes}/></label></div>)}</div>)}</section></>}
 </div>
}