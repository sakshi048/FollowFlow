'use client'

import Link from 'next/link'
import {useState} from 'react'
import {ArrowRight, RotateCcw, ShieldCheck, BriefcaseBusiness, ClipboardList, UsersRound, Headset,
  Layers, BadgeCheck, AlertTriangle, Ticket, Target, FolderKanban, Clock, Search, History,
  ArrowUpRight, ListChecks, type LucideIcon} from 'lucide-react'
import {ProjectLogo} from '../../components/brand'
import {initial, roles, snapshot, tasks, tickets, priorities, isOpen, type Role} from './workspace'
import {Charts,money} from './charts'
import styles from './demo.module.css'

const icons = [ShieldCheck, BriefcaseBusiness, ClipboardList, UsersRound, Headset]
type Metric = [string,number|string,LucideIcon,boolean?]
type Entry = {role:Role,text:string}
const suggestions: Record<Role,string> = {
  Admin:'Switch to Sales to close the overdue Juniper Bay Foods deal and follow its impact on bookings.',
  'Sales Executive':'Juniper Bay Foods accepted the proposal. Mark the deal won, then check the Admin totals.',
  'Project Member':'Submit a task for review. Switch to Manager to see it in the review queue.',
  Manager:'Approve a submitted task or return it to the project member for changes.',
  'Support Executive':'Resolve an open ticket, then check the ticket count in Admin.'
}

export default function Demo(){
  const [role,setRole] = useState<Role>('Admin')
  const [data,setData] = useState(initial)
  const [activity,setActivity] = useState<Entry[]>([])
  const [query,setQuery] = useState('')
  const [filter,setFilter] = useState('')
  const s = snapshot(data)
  const project = role==='Project Member' || role==='Manager'
  const support = role==='Support Executive'
  const metrics:Metric[] = project
    ? [['Projects',2,FolderKanban],['Assigned tasks',tasks.length,ClipboardList],['In review',s.review,Clock],['Completed',s.done,BadgeCheck]]
    : support
      ? [['All assigned',tickets.length,Layers],['Open tickets',s.unresolved,Ticket],['In progress',data.tickets.filter(v=>v==='In progress').length,Clock],['Resolved or closed',tickets.length-s.unresolved,BadgeCheck]]
      : [['Open pipeline',money(s.pipeline),Layers],['Booked value',money(s.booked),BadgeCheck],['At risk',money(s.risk),AlertTriangle,s.risk>0],role==='Admin'?['Open tickets',s.unresolved,Ticket]:['Deals won',s.wins.length,Target]]

  function log(text:string){
    setActivity(previous=>[{role,text},...previous].slice(0,5))
  }
  function update(group:'tickets'|'tasks',index:number,status:string){
    setData(current=>({...current,[group]:current[group].map((v,i)=>i===index?status:v)}))
    log((group==='tasks'?tasks:tickets)[index]+' · '+status)
  }
  function switchRole(next:Role){
    setRole(next)
    setQuery('')
    setFilter('')
  }
  const nextRole:Role = role==='Admin'?'Sales Executive':role==='Project Member'?'Manager':role==='Manager'?'Project Member':'Admin'
  const title = project?(role==='Manager'?'Team tasks':'My tasks'):support?'Ticket queue':'Sales pipeline'
  const records = project || support ? (support?tickets:tasks).map((name,i)=>({
    name,i,status:support?data.tickets[i]:data.tasks[i],
    detail:support?priorities[i]+' priority':i<3?'Cedarline · Mumbai CRM rollout':'Birchtrail · Singapore portal'
  })) : s.deals.map(({company,stage,value},i)=>({name:company,status:stage,i,detail:money(value)}))
  const visible = records.filter(({name,status,detail})=>
    (!filter || filter===status) && [name,status,detail].join(' ').toLowerCase().includes(query.toLowerCase().trim()))
  const hint = !project && !support && data.won ? 'Juniper Bay Foods is now booked. The open pipeline fell by ₹1,80,000 and bookings rose by the same amount.'
    : support && !s.unresolved ? 'All tickets are resolved or closed. Check the Admin totals.'
    : project && s.done===tasks.length ? 'All tasks are complete. Both projects are ready for handover.'
    : role==='Manager' && !s.review ? 'The review queue is clear. Switch to Project Member to submit another task.'
    : suggestions[role]

  return <div className={styles.demo}>
    <div className={styles.rail}>
      <ProjectLogo/>
      <div className={styles.roles} role="group" aria-label="Choose a demo role">
        <small>View dashboard as</small>
        {roles.map((name,i)=>{
          const Icon=icons[i]
          return <button key={name} aria-pressed={role===name} onClick={()=>switchRole(name)}><Icon/>{name}</button>
        })}
      </div>
      <select aria-label="Demo role" value={role} onChange={event=>switchRole(event.target.value as Role)}>
        {roles.map(name=><option key={name}>{name}</option>)}
      </select>
      <div className={styles.foot}>Fictional records<br/>Refresh to start over.</div>
    </div>
    <div className={styles.workspace}>
      <div className={styles.top}>
        <span>Interactive demo</span>
        <button onClick={()=>{setData(initial);switchRole('Admin');setActivity([])}}><RotateCcw/> Reset demo</button>
        <Link href="/login">Sign in <ArrowUpRight/></Link>
      </div>
      <main className={styles.content}>
        <div><h1>Welcome, {role}</h1><p>Switch roles to follow the same fictional records across teams.</p></div>
        <div className={styles.metrics}>
          {metrics.map(([label,value,Icon,warning])=><div key={label} data-warning={warning}>
            <Icon/>{label}<b>{value}</b>
          </div>)}
        </div>
        <Charts role={role} data={data} summary={s}/>
        <div className={styles.grid}>
          <section className={styles.panel}>
            <div className={styles.tools}>
              <h2><ListChecks/>{title} ({visible.length})</h2>
              <div><Search/><input type="search" value={query} placeholder="Search records" aria-label="Search records" onChange={event=>setQuery(event.target.value)}/></div>
              <select aria-label="Filter by status" value={filter} onChange={event=>setFilter(event.target.value)}>
                <option value="">All statuses</option>
                {[...new Set([...records.map(r=>r.status),filter])].filter(Boolean).map(status=><option key={status}>{status}</option>)}
              </select>
            </div>
            {!visible.length && <div className={styles.row}>No matching records <button onClick={()=>{setQuery('');setFilter('')}}>Clear filters</button></div>}
            {visible.map(({name,i,status,detail})=>{
              const change = (value:string)=>update(support?'tickets':'tasks',i,value)
              return <div className={styles.row} key={name}>
                <div><b>{name}</b>{(project||support)&&<small>{detail}</small>}</div>
                {!project&&!support&&<b>{detail}</b>}
                <span data-status={status}>{status}</span>
                {!project&&!support&&i===0&&!data.won&&(role==='Admin'?<em>Overdue</em>:<button onClick={()=>{
                  setData({...data,won:true})
                  log('Juniper Bay Foods won · ₹1,80,000 booked')
                }}>Mark won</button>)}
                {support && isOpen(status) && <button onClick={()=>change('Resolved')}>Resolve</button>}
                {role==='Project Member' && status==='To do' && <button onClick={()=>change('In progress')}>Start</button>}
                {role==='Project Member' && status==='In progress' && <button onClick={()=>change('Review')}>Submit for review</button>}
                {role==='Manager' && status==='Review' && <>
                  <button onClick={()=>change('In progress')}>Return</button>
                  <button onClick={()=>change('Done')}>Approve</button>
                </>}
              </div>
            })}
          </section>
          <div className={styles.side}>
            <div className={styles.guide}>
              <h2>Try this workflow</h2>
              <p>{hint}</p>
              <button onClick={()=>switchRole(nextRole)}>View as {nextRole} <ArrowRight/></button>
            </div>
            <section className={styles.panel}>
              <h2><History/>Recent activity</h2>
              <div role="log" aria-label="Demo activity">
                {activity.length===0 && <p>Your demo actions will appear here.</p>}
                {activity.map((entry,index)=><div className={styles.entry} key={activity.length-index}>
                  <b>{entry.text}</b><small>{entry.role}</small>
                </div>)}
              </div>
            </section>
          </div>
        </div>
      </main>
    </div>
  </div>
}
