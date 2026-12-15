'use client'

import Link from 'next/link'
import {useState} from 'react'
import {ArrowRight, RotateCcw, ShieldCheck, BriefcaseBusiness, ClipboardList, UsersRound, Headset} from 'lucide-react'
import {ProjectLogo} from '../../components/brand'
import {initial, roles, snapshot, tasks, tickets, type Role} from './workspace'
import styles from './demo.module.css'

const icons = [ShieldCheck, BriefcaseBusiness, ClipboardList, UsersRound, Headset]
const money = (value:number) => '₹'+value.toLocaleString('en-IN')
const hints: Record<Role,string> = {
  Admin:'One overdue pricing review puts the Juniper Bay Foods deal at risk. Open Sales to see how closing it changes bookings.',
  'Sales Executive':'The buyer at Juniper Bay Foods has accepted the proposal. Mark the deal won and check the Admin totals.',
  'Project Member':'Submit a task for review, then switch to Manager to approve it or request changes.',
  Manager:'Review submitted work. Return a task to the project member or approve it to update delivery progress.',
  'Support Executive':'Resolve an open ticket, then check the open ticket count in Admin.'
}

export default function Demo(){
  const [role,setRole] = useState<Role>('Admin')
  const [data,setData] = useState(initial)
  const [notice,setNotice] = useState('')
  const s = snapshot(data)
  const project = role==='Project Member' || role==='Manager'
  const support = role==='Support Executive'
  const metrics = project
    ? [['Projects',2],['Tasks',tasks.length],['In review',s.review],['Completed',s.done]]
    : support
      ? [['Assigned tickets',tickets.length],['Open tickets',s.unresolved],['Resolved or closed',tickets.length-s.unresolved]]
      : [['Open pipeline',money(s.pipeline)],['Booked value',money(s.booked)],['At risk',money(s.risk)],role==='Admin'?['Open tickets',s.unresolved]:['Deals won',s.wins.length]]

  function update(group:'tickets'|'tasks',index:number,status:string){
    setData(current=>({...current,[group]:current[group].map((v,i)=>i===index?status:v)}))
    setNotice((group==='tasks'?tasks:tickets)[index]+' · '+status)
  }
  function switchRole(next:Role){
    setRole(next)
    setNotice('')
  }
  const nextRole:Role = role==='Admin'?'Sales Executive':role==='Project Member'?'Manager':role==='Manager'?'Project Member':'Admin'
  return <div className={styles.demo}>
    <div className={styles.top}><ProjectLogo/><Link href="/login">Sign in <ArrowRight size={16}/></Link></div>
    <main className={styles.content}>
      <div className={styles.intro}>
        <div><strong>INTERACTIVE DEMO</strong><h1>Explore the workspace</h1>
          <p>Fictional records · Switch roles to follow the same work. Refresh to start over.</p></div>
        <button onClick={()=>{setData(initial);setRole('Admin');setNotice('Demo reset')}}><RotateCcw size={16}/> Reset demo</button>
      </div>
      <div className={styles.roles} role="group" aria-label="Choose a demo role">
        {roles.map((name,i)=>{
          const Icon=icons[i]
          return <button key={name} aria-pressed={role===name} onClick={()=>switchRole(name)}><Icon size={17}/>{name}</button>
        })}
      </div>
      <div className={styles.metrics}>
        {metrics.map(([label,value])=><div key={label}>{label}<b>{value}</b></div>)}
      </div>
      <div className={styles.grid}>
        <section className={styles.panel}>
          <h2>{project?'Project tasks':support?'Ticket queue':'Sales pipeline'}</h2>
          {project || support ? (support?tickets:tasks).map((name,i)=>{
            const status = support?data.tickets[i]:data.tasks[i]
            const detail = support?['Medium','High','Low','High','Medium'][i]+' priority':i<3?'Cedarline · Mumbai CRM rollout':'Birchtrail · Singapore portal'
            const change = (value:string)=>update(support?'tickets':'tasks',i,value)
            return <div className={styles.row} key={name}>
              <div><b>{name}</b><small>{detail}</small></div><span>{status}</span>
              {support && !['Resolved','Closed'].includes(status) && <button onClick={()=>change('Resolved')}>Resolve</button>}
              {role==='Project Member' && status==='To do' && <button onClick={()=>change('In progress')}>Start</button>}
              {role==='Project Member' && status==='In progress' && <button onClick={()=>change('Review')}>Submit for review</button>}
              {role==='Manager' && status==='Review' && <>
                <button onClick={()=>change('In progress')}>Return</button>
                <button onClick={()=>change('Done')}>Approve</button>
              </>}
            </div>
          }) : s.deals.map((deal,i)=><div key={deal.company} className={styles.row}>
            <div><b>{deal.company}</b><small>{deal.stage}</small></div>
            <b>{money(deal.value)}</b>
            {i===0 && !data.won && (role==='Admin'?<em>Overdue</em>:<button onClick={()=>{setData({...data,won:true});setNotice('Juniper Bay Foods won · ₹1,80,000 booked')}}>Mark won</button>)}
          </div>)}
        </section>
        <div className={styles.side}>
          <div className={styles.guide}>
            <h2>{role}</h2>
            <p>{data.won && !project && !support?'Juniper Bay Foods moved from open pipeline to bookings. Both wins and booked value now include this deal.':hints[role]}</p>
            <button onClick={()=>switchRole(nextRole)}>View as {nextRole} <ArrowRight size={16}/></button>
          </div>
          <section className={styles.panel}>
            <h2>{project?'Delivery progress':support?'Ticket resolution':'Booking target'}</h2>
            {(project ? [['Cedarline',data.tasks.slice(0,3).filter(t=>t==='Done').length,3],['Birchtrail',data.tasks.slice(3).filter(t=>t==='Done').length,2]]
              : support ? [['Resolved or closed',tickets.length-s.unresolved,tickets.length]]
              : [['Booked',s.booked,500000],['Deals won',s.wins.length,4]]).map(([label,count,total])=>{
                const percent=Math.round(Number(count)*100/Number(total))
                return <div key={label} className={styles.bar}>
                  <b>{label} · {percent}%</b>
                  <progress aria-label={String(label)} max={Number(total)} value={Number(count)}/>
                  {label==='Booked'?money(Number(count))+' of '+money(Number(total)):count+' of '+total}
                </div>
              })}
          </section>
          <p role="status">{notice}</p>
        </div>
      </div>
    </main>
  </div>
}
