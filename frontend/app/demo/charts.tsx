import {ChartNoAxesCombined, ChartPie, Target} from 'lucide-react'
import {breakdown, type snapshot, type Role, type Workspace} from './workspace'
import css from './demo.module.css'

export const money = (value:number) => '₹'+value.toLocaleString('en-IN')
type Series = {label:string, value:number}[]
const palette = ['#105840','#81bb42','#efb941','#6193bd','#97b6ad']

function Distribution({title,items,colors=palette}:{title:string,items:Series,colors?:string[]}) {
  const total = items.reduce((sum,item)=>sum+item.value,0)
  let end = 0
  const stops = items.map(({value},i)=>{
    const start = end
    end += value*100/(total||1)
    return colors[i]+' '+start+'% '+end+'%'
  })
  return <section className={css.chart}>
    <h2><ChartPie/>{title}</h2>
    <div className={css.distribution}>
      <div className={css.ring} aria-hidden="true" style={{background:total?'conic-gradient('+stops.join(',')+')':'#e6eee9'}}>
        <b>{total}</b>
      </div>
      <ul>{items.map(({label,value},i)=><li key={label}>
        <i style={{background:colors[i]}}/>{label}<b>{value}</b>
      </li>)}</ul>
    </div>
  </section>
}

function Targets({items,title}:{items:{label:string,value:number,goal:number}[],title:string}){
  return <section className={css.chart}>
    <h2><Target/>{title}</h2>
    {items.map(({label,value,goal})=>{
      const format = label==='Booked value'?money:String
      return <div className={css.target} key={label}>
        <div>{label}<b>{Math.round(value*100/goal)}%</b></div>
        <progress aria-label={label} value={value} max={goal}/>
        <small>{format(value)} of {format(goal)}</small>
      </div>
    })}
  </section>
}

export function Charts({role,data,summary}:{role:Role,data:Workspace,summary:ReturnType<typeof snapshot>}){
  const stats = breakdown(data,summary)
  const project = role==='Manager'||role==='Project Member'
  const support = role==='Support Executive'
  const bars = support?stats.ticketStatus:stats.pipeline
  const peak = Math.max(1,...bars.map(item=>item.value))
  return <div className={css.charts}>
    {project ? <Targets title="Delivery progress" items={stats.projects}/> :
      <section className={css.chart}>
        <h2><ChartNoAxesCombined/>{support?'Tickets by status':'Open sales pipeline'}</h2>
        {bars.map(({label,value})=><div className={css.meter} key={label}>
          {label}<div><i style={{width:value*100/peak+'%'}}/></div><b>{support?value:money(value)}</b>
        </div>)}
      </section>}
    {project ? <Distribution title={role==='Manager'?'Team tasks':'My tasks by status'} items={stats.taskStatus} colors={['#efb941','#96cd4a','#6193bd','#105840']}/>
      : support ? <Distribution title="Open by priority" items={stats.priority} colors={['#dc5249','#efb941','#69af47']}/>
      : role==='Sales Executive' ? <Targets title="Booking target" items={[{label:'Booked value',value:summary.booked,goal:500000},{label:'Deals won',value:summary.wins.length,goal:4}]}/>
      : <Distribution title="Deal outcomes" items={stats.outcomes}/>}
  </div>
}
