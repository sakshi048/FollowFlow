'use client'
import {useState} from 'react'
import {useMutation,useQuery,useQueryClient} from '@tanstack/react-query'
import {Folder,ClipboardCheck,CircleCheck,Clock,CalendarDays,ChartColumn,History,BookOpen,ArrowRight,RefreshCw,CalendarClock,Send,Play} from 'lucide-react'
import {api} from '../lib/api'
import {type Account,date} from './users'
import {Dialog} from './workspace'

type Work={id:string,title:string,due:string,status:string,late:boolean}
type Summary={
 projects:null|(Work&{completed:number,total:number})[]
 tasks:null|{total:number,done:number,week:number,byStatus:{status:string,count:number}[],items:(Work&{week:boolean,project?:string})[]}
 schedule:{id:string,title:string,due:string,path:string}[]
 activity:{id:string,entityId:string,action:string,title:string,path:string,created:string}[]
}
const colors=['#f4c340','#9bd74a','#6999c4','#075839']
const percent=(done:number,total:number)=>total?Math.round(100*done/total)+'%':'—'
const shortDate=(value:string)=>new Date(value).toLocaleDateString('en-IN',{day:'numeric',month:'short',timeZone:'Asia/Kolkata'})
const clock=(value:string)=>new Date(value).toLocaleTimeString('en-IN',{hour:'numeric',minute:'2-digit',timeZone:'Asia/Kolkata'})
const record=(path:string,id:string)=>'/'+path+'?q='+encodeURIComponent(id)

export default function ProjectDashboard({me}:{me:Account}){
 const client=useQueryClient()
 const [filter,choose]=useState('Pending')
 const [guide,show]=useState(false)
 const [more,expand]=useState(false)
 const {data,error,refetch,isFetching}=useQuery({queryKey:['project',me.id],queryFn:()=>api<Summary>('dashboard/project'),refetchInterval:60000})
 const update=useMutation({mutationFn:(body:{id:string,status:string})=>api('dashboard/project/status',body),onSettled:()=>client.invalidateQueries()})
 if(!data||error)return <p role="status">{error?.message||'Loading project dashboard…'}{error&&<button onClick={()=>refetch()}>Retry</button>}</p>
 const {projects,tasks,schedule,activity}=data
 const pending=(tasks?.total||0)-(tasks?.done||0)
 const rows=tasks?.items.filter(t=>filter==='All'||t.status===filter||
   (filter==='Pending'&&t.status!=='Done')||(filter==='This week'&&t.week&&t.status!=='Done')||(filter==='Overdue'&&t.late))||[]
 let angle=0
 const stops=tasks?.byStatus.map((s,i)=>{
  const from=angle
  angle+=s.count*360/(tasks.total||1)
  return colors[i]+' '+from+'deg '+angle+'deg'
 })
 const select=(value:string)=>{choose(value);expand(false)}
 return <div className="managerView projectView">
 <div className="mgrLine"><p>Your assignments and deadlines · Monday to Sunday · IST</p>
 <button disabled={isFetching} onClick={()=>refetch()}><RefreshCw size={16}/>Refresh</button></div>
 <div className="mgrStats">
 {projects&&<a href="/projects"><Folder/>My projects<strong>{projects.length}</strong></a>}
 {tasks&&<>
 <a href="#my-list" onClick={()=>select('All')}><ClipboardCheck/>Assigned tasks<strong>{tasks.total}</strong></a>
 <a href="#my-list" onClick={()=>select('Done')}><CircleCheck/>Completed tasks<strong>{tasks.done} <small>{percent(tasks.done,tasks.total)}</small></strong></a>
 <a href="#my-list" className="pendingWork" onClick={()=>select('Pending')}><Clock/>Pending tasks<strong>{pending}</strong></a>
 <a href="#my-list" className="weekWork" onClick={()=>select('This week')}><CalendarDays/>Due this week<strong>{tasks.week}</strong></a>
 </>}
 </div>
 {!tasks&&!projects&&<p>Project and task access is disabled for your role.</p>}
 <div className="projectTop">
 {projects&&<section><div className="mgrLine"><h2><Folder/>My projects ({projects.length})</h2><a href="/projects">View all <ArrowRight size={15}/></a></div>
 {projects.length?<div className="mgrScroll"><table>
 <thead><tr><th>Project</th>{tasks&&<th>My progress</th>}<th>Due date</th><th>Status</th></tr></thead>
 <tbody>{projects.map(p=><tr key={p.id}><td><a href={record('projects',p.id)}>{p.title}</a></td>
 {tasks&&<td>{p.total?<div className="projectProgress" title={p.completed+' of '+p.total+' approved'}><progress aria-label={p.title} value={p.completed} max={p.total}/>{percent(p.completed,p.total)}</div>:'No tasks'}</td>}
 <td className={p.late?'danger':''} title={date(p.due)}>{shortDate(p.due)}</td><td><span className="projectState" data-status={p.status}>{p.status}</span></td></tr>)}</tbody></table></div>:<p className="mgrEmpty">No projects assigned yet.</p>}
 </section>}
 {tasks&&<section><h2><ChartColumn/>My tasks by status</h2>
 <div className="mgrStages"><div className="mgrRing" style={{background:tasks.total?'conic-gradient('+stops?.join(',')+')':'#edf2ec'}}><strong>{tasks.total}</strong></div>
 <div>{tasks.byStatus.map((s,i)=><a key={s.status} href="#my-list" className="mgrLine" onClick={()=>select(s.status)}><i style={{background:colors[i]}}/>{s.status}<b>{s.count} · {percent(s.count,tasks.total)}</b></a>)}</div></div>
 </section>}
 </div>
 <div className="projectBottom">
 <section><div className="mgrLine"><h2><CalendarDays/>Today’s schedule</h2><a href="/calendar">Calendar <ArrowRight size={15}/></a></div>
 {schedule.length?schedule.map(s=><a key={s.id} href={record(s.path,s.id)} className="projectTime"><time>{clock(s.due)}</time><span>{s.title}<small>{s.path==='tasks'?'Task':'Project'} deadline</small></span></a>):<p className="mgrEmpty">No deadlines today.</p>}</section>
 {tasks&&<section id="my-list"><div className="mgrLine"><h2><ClipboardCheck/>My tasks ({rows.length})</h2>
 <select aria-label="Filter my tasks" value={filter} onChange={e=>select(e.target.value)}>{['Pending','All','This week','Overdue',...tasks.byStatus.map(s=>s.status)].map(f=><option key={f}>{f}</option>)}</select></div>
 {update.error&&<p role="alert">{update.error.message}</p>}
 {update.isSuccess&&<p role="status">{update.variables.status==='Review'?'Submitted for review.':'Task started.'}</p>}
 {rows.slice(0,more?rows.length:5).map(t=><div className="projectTask" key={t.id}>
 <a href={record('tasks',t.id)}>{t.title}<small>{t.project&&t.project+' · '}{t.status}</small>
 <small className={t.late?'danger':''}>{t.late?'Overdue · ':''}{date(t.due)}</small></a>
 {me.rights.includes('Update tasks')&&['To Do','In Progress'].includes(t.status)&&<button disabled={update.isPending} onClick={()=>update.mutate({id:t.id,status:t.status==='To Do'?'In Progress':'Review'})}>
 {t.status==='To Do'?<><Play size={14}/>Start</>:<><Send size={14}/>Submit for review</>}</button>}
 </div>)}
 {!rows.length&&<p className="mgrEmpty">No matching tasks.</p>}
 {rows.length>5&&<button onClick={()=>expand(!more)}>{more?'Show less':'View all'}</button>}
 </section>}
 <section><h2><History/>Recent activity</h2>
 <div className="projectLog">{activity.map(a=><a key={a.id} className="mgrDue" href={record(a.path,a.entityId)}>{a.title}<small>{a.action} · {date(a.created)}</small></a>)}</div>
 {!activity.length&&<p className="mgrEmpty">No project updates yet.</p>}</section>
 </div>
 <section className="projectLinks">
 {projects&&<a href="/projects"><Folder/>My projects</a>}{tasks&&<a href="/tasks"><ClipboardCheck/>My tasks</a>}
 <a href="/my-day"><CalendarClock/>My day</a><a href="/calendar"><CalendarDays/>Calendar</a>
 {me.rights.includes('Read reports')&&<a href="/reports"><ChartColumn/>My reports</a>}
 <button onClick={()=>show(true)}><BookOpen/>Project guidelines</button></section>
 {guide&&<Dialog title="Project guidelines" close={()=>show(false)}>
 <ol className="grid list-decimal gap-4 pl-5">
 <li>Start an assigned task to mark it In Progress.</li>
 <li>Submit finished work for review. Your reviewer can approve it or return it for changes.</li>
 <li>Returned tasks appear under In Progress. Submit them again after making changes.</li>
 <li>Only approved tasks count toward your progress. The percentage uses your own non-archived tasks.</li>
 </ol></Dialog>}
 </div>
}
