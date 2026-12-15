export const roles = ['Admin','Sales Executive','Project Member','Manager','Support Executive'] as const
export type Role = typeof roles[number]

export const leads = [
  {company:'Juniper Bay Foods', value:180000, stage:'Negotiation'},
  {company:'Solspire Energy', value:150000, stage:'Proposal sent'},
  {company:'Meadowark Retail', value:120000, stage:'Qualified'},
  {company:'Orbitlane Logistics', value:90000, stage:'Qualified'},
  {company:'Lakefold Labs', value:110000, stage:'Contacted'},
  {company:'Amberdock Studio', value:80000, stage:'Contacted'},
  {company:'Lumenpath Systems', value:60000, stage:'New'},
  {company:'Cedarline Textiles', value:240000, stage:'Won'},
  {company:'Birchtrail Design', value:50000, stage:'Won'},
  {company:'Northfern Works', value:70000, stage:'Lost'}
]
export const initial = {
  won:false,
  tasks:['Done','Review','In progress','To do','Done'],
  tickets:['Assigned','In progress','Open','Resolved','Closed']
}
export const tasks = ['Map customer fields','Review migration sample','Validate duplicate contacts','Test mobile layout','Confirm portal branding']
export const tickets = ['Singapore portal access','Mumbai invoice export stalls','London billing address update','Berlin design preview is blank','Missing training invite for Pune']
export type Workspace = typeof initial

export function tourStep(role:Role, state:Workspace) {
  const index = roles.indexOf(role)
  const next = roles[(index + 1) % roles.length]
  const reviewing = state.tasks.filter(status=>status==='Review').length
  const openTickets = state.tickets.filter(isOpen).length
  const hints:Record<Role,string> = {
    Admin: state.won
      ? 'Juniper Bay Foods is now booked. Compare the updated bookings with the sales target in Sales.'
      : 'Find the overdue Juniper Bay Foods deal. In Sales, you can move ₹1,80,000 from pipeline to bookings.',
    'Sales Executive': state.won
      ? 'Juniper Bay Foods is booked. Check your target progress, then explore project delivery.'
      : 'Juniper Bay Foods accepted the proposal. Select “Mark won” and watch your booking target update.',
    'Project Member': state.tasks.includes('In progress')
      ? 'Submit an in-progress task for review. You’ll see it in the Manager queue.'
      : state.tasks.includes('To do')
        ? 'Start a task, then submit it for review. Manager can review submitted work.'
        : reviewing ? 'Your submitted work is ready for Manager review.' : 'Both projects are complete. Check the team totals in Manager.',
    Manager: reviewing
      ? 'Approve a task in Review or return it for changes. Then explore the support queue.'
      : 'The review queue is clear. Check delivery progress before moving to Support.',
    'Support Executive': openTickets
      ? 'Resolve an open ticket, then return to Admin to check the open ticket count.'
      : 'All tickets are resolved or closed. Return to Admin to confirm the open count is zero.'
  }
  return {
    next, hint:hints[role], progress:'Step '+(index+1)+' of '+roles.length,
    button:index===roles.length-1 ? 'Back to '+next : 'Next role · '+next
  }
}

export function snapshot(state: Workspace) {
  const deals = leads.map((lead,i) => i===0 && state.won ? {...lead,stage:'Won'} : lead)
  const open = deals.filter(d => !['Won','Lost'].includes(d.stage))
  const wins = deals.filter(d => d.stage==='Won')
  const total = (items: typeof deals) => items.reduce((sum,d)=>sum+d.value,0)
  return {
    deals, open, wins, pipeline:total(open), booked:total(wins),
    risk:state.won ? 0 : leads[0].value,
    done:state.tasks.filter(s=>s==='Done').length,
    review:state.tasks.filter(s=>s==='Review').length,
    unresolved:state.tickets.filter(isOpen).length
  }
}

export const priorities = ['Medium','High','Low','High','Medium']
export const isOpen = (status:string) => !['Resolved','Closed'].includes(status)

export function breakdown(state: Workspace, summary = snapshot(state)) {
  const counts = (labels:string[], values:string[]) =>
    labels.map(label => ({label, value:values.filter(v=>v===label).length}))
  return {
    pipeline:['New','Contacted','Qualified','Proposal sent','Negotiation'].map(label=>({
      label, value:summary.open.filter(d=>d.stage===label).reduce((sum,d)=>sum+d.value,0)
    })),
    outcomes:counts(['Open','Won','Lost'],summary.deals.map(d=>['Won','Lost'].includes(d.stage)?d.stage:'Open')),
    taskStatus:counts(['To do','In progress','Review','Done'],state.tasks),
    ticketStatus:counts(['Open','Assigned','In progress','Resolved','Closed'],state.tickets),
    priority:counts(['High','Medium','Low'],priorities.filter((_,i)=>isOpen(state.tickets[i]))),
    projects:[
      {label:'Cedarline · Mumbai CRM rollout',values:state.tasks.slice(0,3)},
      {label:'Birchtrail · Singapore portal',values:state.tasks.slice(3)}
    ].map(({label,values})=>({label, value:values.filter(v=>v==='Done').length, goal:values.length}))
  }
}
