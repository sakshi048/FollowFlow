import {CheckCircle2,Clock3,AlertTriangle,MinusCircle,Send,Eye} from 'lucide-react'

export function Status({value}:{value:string}){
 const [tone,Icon]=/^(Active|Won|Accepted|Done|Completed|Approved|Resolved|Closed|Low|Confirmed)$/i.test(value)?['good',CheckCircle2] as const:
 /^(No follow-up|Overdue|Lost|Critical|High|Declined|Breached|Failed)$/i.test(value)?['bad',AlertTriangle] as const:
 /^(Pending|Waiting for Response|On Hold|To Do|Returned|Medium|Open)$/i.test(value)?['wait',Clock3] as const:
 /^(Review|Proposal Sent|Negotiation|Qualified)$/i.test(value)?['review',Eye] as const:
 /^(Scheduled|Sent|Assigned|In Progress|New|Contacted|Received|Planning)$/i.test(value)?['info',Send] as const:['quiet',MinusCircle] as const
 return <span className={'ffStatus '+tone}><Icon size={14} aria-hidden="true"/>{value}</span>
}
