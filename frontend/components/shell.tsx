'use client'
import Business from './business'
import Imports from './imports'
import SettingsPage from './settings'
import AdminDashboard from './admin-dashboard'
import {Audit,Permissions,Leads,Records} from './workspace'
import {groups,livePages,pageRight} from '@followflow/shared'
import {CalendarDays,CalendarCheck,Layers,Headphones,ChartColumn,Settings,Contact,Columns3,Building2,Ticket,ShieldCheck,History,FileChartColumn,LogOut,Plus} from 'lucide-react'
import Link from 'next/link'
import {useEffect,useRef,useState} from 'react'
import {useMutation,useQuery,useQueryClient} from '@tanstack/react-query'
import {Bell,LayoutDashboard,Users,PanelLeft,Search,ChevronDown,Inbox} from 'lucide-react'
import {scope,pages} from '@followflow/shared'
import {api} from '../lib/api'
import {ProjectLogo,RoleIcon,FlowMark} from './brand'
import {Users as Directory,date,type Account} from './users'

type Alert={id:string,message:string,created:string,read:boolean,path:string}
function Notifications({me,preview=false}:{me:Account,preview?:boolean}){
 const client=useQueryClient()
 const [onlyUnread,set]=useState(false)
 const {data,error}=useQuery({queryKey:['notifications'],queryFn:()=>api<Alert[]>('notifications')})
 const mark=useMutation({mutationFn:(body:unknown)=>api('notifications',body,'PATCH'),onSuccess:()=>client.invalidateQueries()})
 const items=data?.filter(a=>!onlyUnread||!a.read)
 if(error||mark.error)return <p role="alert">{(error||mark.error)?.message}</p>
 return <section><h2><Inbox/> {preview?'Recent notifications':'Inbox'}</h2>
 {!preview&&<div className="toolbar"><button onClick={()=>set(!onlyUnread)}>{onlyUnread?'Show all':'Unread only'}</button>
 <button disabled={!me.unread||mark.isPending} onClick={()=>mark.mutate({read:true})}>Mark all as read</button></div>}
 {!items?<p>Loading…</p>:!items.length?<p>No notifications here.</p>:items.slice(0,preview?5:items.length).map(a=><div className="notice" key={a.id}>
 <div>{allowedPath(me,a.path)&&livePages.includes(a.path)?<Link href={'/'+a.path}>{a.message}</Link>:a.message}<small className="block">{date(a.created)}</small></div>
 <button disabled={mark.isPending} onClick={()=>mark.mutate({id:a.id,read:!a.read})}>{a.read?'Mark unread':'Mark read'}</button>{!preview&&<button onClick={()=>mark.mutate({id:a.id,read:true,dismissed:true})}>Dismiss</button>}</div>)}</section>
}
const dashboards:Record<string,{title:string,queues:string[]}>={
 Admin:{title:'Administration',queues:[]},
 Manager:{title:'Team overview',queues:['leads','tasks','service-desk']},
 Sales:{title:'Sales workspace',queues:['leads','customers','proposals']},
 Support:{title:'Support workspace',queues:['service-desk','sla','knowledge-base']},
 Project:{title:'Project workspace',queues:['projects','tasks']}
}
function Dashboard({me}:{me:Account}){
 const {data,error,refetch}=useQuery({
  queryKey:['dashboard',me.id,me.role],
  queryFn:()=>api<{role:string,counts:Record<string,number>,inbox:Record<string,number>}>('dashboard')
 })
 if(error)return <button onClick={()=>refetch()}>Retry dashboard</button>
 if(!data)return <p>Loading dashboard…</p>
 const view=dashboards[data.role]
 if(!view||data.role!==me.role)return <p role="alert">Your access changed. Refresh this page.</p>
 return <>
 <h2>{view.title}</h2>
 {['Admin','Manager'].includes(data.role)&&<section>
 <h2>{data.role==='Admin'?'Organization accounts':'Direct reports'}</h2>
 <div className="flex flex-wrap gap-8">{['Active','Pending','Inactive'].map(status=><div key={status}>{status}<strong className="block text-3xl">{data.counts[status]??0}</strong></div>)}</div>
 {data.role==='Admin'&&<Link className="block mt-4" href="/users">Review registrations and manage users →</Link>}
 </section>}
 {view.queues.length>0&&<section><h2>My unread notifications by area</h2>
 <div className="flex flex-wrap gap-8">{view.queues.map(path=><div key={path}>{pages.find(p=>p.path===path)?.name}<strong className="block text-3xl">{data.inbox[path]??0}</strong></div>)}</div></section>}
 </>
}
const icons:Record<string,typeof Users>={Dashboard:LayoutDashboard,'My Day':CalendarCheck,Calendar:CalendarDays,CRM:Users,Operations:Layers,'Service Desk':Headphones,Analytics:ChartColumn,Administration:Settings,Users,Leads:Contact,'Sales Pipeline':Columns3,Customers:Building2,Tickets:Ticket,'SLA Dashboard':ShieldCheck,'Roles & Permissions':ShieldCheck,'Audit Logs':History,Reports:FileChartColumn,Settings}
function allowedPath(me:Account,path:string){
 const right=pageRight(path)
 return !!scope(me.role,path)&&(!right||me.rights.includes(right))
}
function Navigation({me,page,expand}:{me:Account,page:string,expand:()=>void}){
 const [group,set]=useState(pages.find(p=>p.path===page)?.group)
 return <aside><ProjectLogo/><nav>{Object.keys(groups).map(g=>{
 const rows=pages.filter(p=>p.group===g&&allowedPath(me,p.path)&&(g!=='Administration'||me.role==='Admin'||p.path==='audit-logs'))
 if(!rows.length)return null
 const Icon=icons[g]||Layers
 const current=rows.some(p=>p.path===page)
 return <div className="navBlock" key={g}>
 {g!=='Overview'&&<button className={current?'module selected':'module'} title={g} aria-expanded={g===group} onClick={()=>{expand();set(g===group?undefined:g)}}><Icon/><span>{g}</span><ChevronDown/></button>}
 {(g==='Overview'||g===group)&&<div className={g==='Overview'?'':'subnav'}>{rows.map(r=>{
 const Symbol=icons[r.name]||ChartColumn
 return livePages.includes(r.path)?<Link key={r.path} href={'/'+r.path} title={r.name} aria-current={page===r.path?'page':undefined}><Symbol/><span>{r.name}</span></Link>:<div className="future" key={r.path}>{r.name}<small>Planned</small></div>
 })}</div>}</div>
 })}</nav></aside>
}
export default function AppShell({page}:{page:string}){
 const [collapsed,collapse]=useState(false),[search,set]=useState(''),[failed,fail]=useState(false)
 const [signingOut,setSigningOut]=useState(false)
 async function signOut(){
  setSigningOut(true)
  fail(false)
  try{
   await api('auth/logout',{})
   location.replace('/login')
  }catch{
   fail(true)
   setSigningOut(false)
  }
 }
 const [term,debounce]=useState('')
 useEffect(()=>{const timer=setTimeout(()=>debounce(search.trim()),250);return ()=>clearTimeout(timer)},[search])
 const records=useQuery({queryKey:['search',term],enabled:!!term,queryFn:()=>api<{path:string,label:string}[]>('search?q='+encodeURIComponent(term))})
 const input=useRef<HTMLInputElement>(null)
 useEffect(()=>{
  function key(e:KeyboardEvent){if((e.ctrlKey||e.metaKey)&&e.key==='k'){e.preventDefault();input.current?.focus()}}
  window.addEventListener('keydown',key)
  return ()=>window.removeEventListener('keydown',key)
 },[])
 const {data:me,error,refetch}=useQuery({queryKey:['me'],queryFn:()=>api<Account>('auth/me'),refetchInterval:60000})
 if(error)return <main><p role="alert">{error.message}</p><button onClick={()=>refetch()}>Retry</button></main>
 if(!me)return <main aria-busy="true">Loading workspace…</main>
 const allowed=allowedPath(me,page)
 const routes=pages.filter(p=>livePages.includes(p.path)&&allowedPath(me,p.path))
 const title=page==='notifications'?'Notifications':routes.find(p=>p.path===page)?.name
 const results=[...routes,{name:'Notifications',path:'notifications'}].filter(p=>p.name.toLowerCase().includes(search.toLowerCase()))
 return <div className={collapsed?'shell compact':'shell'}>
 <Navigation me={me} page={page} expand={()=>{if(window.innerWidth>850)collapse(false)}}/>
 <div className="min-w-0"><header className="workspaceHeader">
 <button aria-label="Toggle navigation" onClick={()=>collapse(!collapsed)}><PanelLeft/></button>
 <div className="finder"><span className="field"><Search/><input aria-label="Search pages and records" ref={input} placeholder="Search pages and records…" value={search} onChange={e=>set(e.target.value)} onKeyDown={e=>{if(e.key==='Escape')set('');if(e.key==='Enter'&&results.length)location.assign('/'+results[0].path)}}/><kbd>Ctrl K</kbd></span>
 {search&&<section>{results.map(r=><Link key={r.path} href={'/'+r.path}>{r.name}</Link>)}{records.data?.map((r,i)=><a key={i} href={'/'+r.path+'?q='+encodeURIComponent(r.label)}>{r.label} · {r.path}</a>)}{!results.length&&!records.data?.length&&(records.isFetching?'Searching…':'No results')}</section>}</div>
 {me.rights.includes('Create leads')&&<a className="fastLead" href="/leads?create=1"><Plus aria-hidden="true"/>Add Lead</a>}
 <Link className="bell" aria-label={me.unread+' unread notifications'} href="/notifications"><Bell/>{me.unread>0&&<b>{me.unread}</b>}</Link>
 <Link href="/settings" className="profileLink" title={me.name+' · My profile'} aria-label={me.name+' · My profile'}>
  <span className="profileMark"><FlowMark/></span>
  <span className="profileName">{me.name}</span>
 </Link>
 <button className="signOut" onClick={signOut} disabled={signingOut} aria-label="Sign Out" title="Sign Out">
  <LogOut aria-hidden="true"/><span>{signingOut?'Signing out…':'Sign Out'}</span>
 </button></header>
 <main>{failed&&<p role="alert">Sign out failed. Please retry.</p>}
 {allowed?<>{page!=='dashboard'&&<small>{routes.find(p=>p.path===page)?.group||'Overview'} / {title}</small>}
 <h1>{page==='dashboard'?'Welcome, '+me.name:title}</h1>
 {page==='roles'&&<Permissions/>}
 {page==='audit-logs'&&<Audit/>}
 {['leads','pipeline'].includes(page)&&<Leads key={page} me={me} board={page==='pipeline'}/>}
 {['customers','service-desk','projects','tasks','orders'].includes(page)&&<Business me={me} key={page} page={page}/>}
 {['data-import','data-quality'].includes(page)&&<Imports me={me} quality={page==='data-quality'}/>}
 {['calendar','my-day','sla','analytics','reports'].includes(page)&&<Records key={page} me={me} page={page}/>}
 {page==='users'&&<Directory me={me}/>}
 {page==='settings'&&<SettingsPage me={me}/>}
 {page==='dashboard'&&(me.role==='Admin'?<AdminDashboard id={me.id}/>:<Dashboard me={me}/>)}
 {((page==='dashboard'&&me.role!=='Admin')||page==='notifications')&&<Notifications me={me} preview={page==='dashboard'}/>}</>:<h1>Access denied</h1>}
 </main></div></div>
}
