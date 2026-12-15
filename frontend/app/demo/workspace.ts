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
    unresolved:state.tickets.filter(s=>s!=='Resolved' && s!=='Closed').length
  }
}
