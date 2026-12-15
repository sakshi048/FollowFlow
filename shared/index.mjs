export const roles = ['Admin','Manager','Sales','Support','Project']
export const labels = ['Admin','Manager','Sales Executive','Support Executive','Project Member']
export const groups = {
 Overview:['Dashboard','My Day','Calendar'],
 CRM:['Leads','Sales Pipeline','Customers','Contacts','Proposals'],
 Operations:['Projects','Tasks','Orders'],
 'Service Desk':['Tickets','SLA Dashboard','Knowledge Base'],
 Analytics:['Analytics Dashboard','Data Import','Data Quality','Reports'],
 Administration:['Users','Roles & Permissions','Audit Logs','Settings']
}
export const paths = ['dashboard','my-day','calendar','leads','pipeline','customers','contacts','proposals','projects','tasks','orders','service-desk','sla','knowledge-base','analytics','data-import','data-quality','reports','users','roles','audit-logs','settings']
export const pages = Object.entries(groups).flatMap(([group,names])=>names.map(name=>({group,name})))
 .map((item,i)=>({...item,path:paths[i]}))
export function scope(role='', path=''){
 if(!roles.includes(role)) return null
 if(['settings','notifications','my-day','calendar'].includes(path)) return 'own'
 const group=pages.find(p=>p.path===path)?.group
 if(!group) return null
 if(role==='Admin') return 'all'
 if(group==='Administration') return role==='Manager' && path==='audit-logs'?'team':null
 if(['data-import','data-quality'].includes(path)) return null
 if(role==='Manager') return 'team'
 if(group==='Overview'||group==='Analytics') return 'own'
 if(role==='Sales' && (group==='CRM'||path==='tasks')) return 'assigned'
 if(path==='customers') return 'linked'
 if(role==='Support' && group==='Service Desk') return 'assigned'
 if(role==='Project' && ['projects','tasks'].includes(path)) return 'assigned'
 return null
}
export const stages=['New','Contacted','Qualified','Proposal Sent','Negotiation']
export function pipeline(rows=[]){
 return stages.map(stage=>{
  const matching=rows.filter(row=>row.stage===stage)
  return {stage,count:matching.length,paise:matching.reduce((n,row)=>n+row.paise,0)}
 })
}

export const livePages=['contacts','proposals','knowledge-base','dashboard','my-day','calendar','leads','pipeline','customers','users','roles','audit-logs','settings','notifications','service-desk','sla','analytics','reports','projects','tasks','orders','data-import','data-quality']
const basic=['Read leads','Create leads','Update leads','Archive leads','Assign leads','Export leads','Read customers','Read audit','Read tickets','Read reports']
export const workKinds=['projects','tasks','orders']
export const extraRights=['customers','tickets',...workKinds].flatMap(kind=>['Read','Create','Update','Archive','Assign'].filter(a=>!(kind==='tickets'&&a==='Archive')).map(a=>a+' '+kind))
export const rights=[...new Set([...basic,'Read contacts','Create contacts','Update contacts','Archive contacts','Read proposals','Create proposals','Update proposals','Approve proposals',...extraRights,'Export reports'])]
export const workflows={
 tickets:['Open','Assigned','In Progress','Waiting for Response','Resolved','Closed'],
 customers:['Active','Inactive','Archived'],
 projects:['Planning','In Progress','On Hold','Completed'],
 tasks:['To Do','In Progress','Review','Done'],
 orders:['Received','Confirmed','Completed','Cancelled']
}
export function defaults(role=''){
 if(role==='Admin')return rights
 if(role==='Manager')return rights
 if(role==='Sales')return ['Read tasks','Update tasks',...rights.filter(r=>/ (leads|customers|contacts|proposals|reports)$/.test(r)&&!r.startsWith('Approve')&&!r.startsWith('Assign')&&!r.startsWith('Archive'))]
 if(role==='Support')return ['Read tickets','Create tickets','Update tickets','Read reports','Export reports']
 return role==='Project'?['Read reports','Export reports','Read projects','Read tasks','Update tasks']:[]
}
export function pageRight(path=''){
 if(workKinds.includes(path))return 'Read '+path
 return ({contacts:'Read contacts',proposals:'Read proposals','knowledge-base':'Read tickets',leads:'Read leads',pipeline:'Read leads',customers:'Read customers','audit-logs':'Read audit','service-desk':'Read tickets',sla:'Read tickets',reports:'Read reports',analytics:'Read reports'})[path]
}

export function transitions(stage=''){
 const index=stages.indexOf(stage)
 return index<0?[]:[stages[index+1]||'Won','Lost']
}

export const proposalSteps={
 Draft:['Review','Withdrawn'],Review:['Approved','Returned','Withdrawn'],Returned:['Review','Withdrawn'],
 Approved:['Sent','Withdrawn'],Sent:['Accepted','Declined'],Accepted:[],Declined:[],Withdrawn:[]
}

export { istDateTime, istDay, istMonth, istMonthBounds, formatRupees, compactRupees } from './india.mjs'
