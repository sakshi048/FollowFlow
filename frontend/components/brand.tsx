import {ShieldCheck,UsersRound,BriefcaseBusiness,Headset,ClipboardList} from 'lucide-react'
import {roles,labels} from '@followflow/shared'
export function FlowMark(){
 return <svg aria-hidden="true" viewBox="0 0 48 48" fill="currentColor"><path d="M5 42V19C5 10 11 5 20 5h11v9H20c-4 0-6 2-6 6v12c0 6-3 9-9 10Z"/><circle cx="39" cy="9.5" r="5.5"/><path d="M18 22h9v-5l12 9-12 9v-5h-9z"/></svg>
}
export function ProjectLogo(){
 return <div className="logo"><FlowMark/><span>FollowFlow 360</span></div>
}
export function RoleIcon({role}:{role:string}){
 const i=roles.indexOf(role),Icon=[ShieldCheck,UsersRound,BriefcaseBusiness,Headset,ClipboardList][i]
 return Icon?<span className="role"><Icon size={16}/>{labels[i]}</span>:<>Unassigned</>
}
export function UserAvatar({name}:{name:string}){
 return <span className="avatar">{name.trim().split(/\s+/).slice(0,2).map(w=>w[0]).join('').toUpperCase()}</span>
}
