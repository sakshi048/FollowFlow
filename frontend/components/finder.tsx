'use client'
import {useEffect,useRef,useState} from 'react'
import {useQuery} from '@tanstack/react-query'
import {Search,X,ArrowUpRight} from 'lucide-react'
import {api} from '../lib/api'

export default function Finder({routes,user}:{routes:{path:string,name:string}[],user:string}){
 const [text,set]=useState(''),[term,update]=useState(''),[index,pick]=useState(0)
 const input=useRef<HTMLInputElement>(null)
 const q=text.trim()
 useEffect(()=>{const t=setTimeout(()=>update(q),200);return ()=>clearTimeout(t)},[q])
 const result=useQuery({queryKey:['search',user,term],enabled:!!term&&term===q,queryFn:()=>api<{path:string,label:string}[]>('search?q='+encodeURIComponent(term))})
 const items=[...routes.filter(r=>r.name.toLowerCase().includes(q.toLowerCase())).map(r=>({href:'/'+r.path,label:r.name,group:'Page'})),
 ...(term===q?result.data||[]:[]).filter(r=>routes.some(p=>p.path===r.path)).map(r=>({href:'/'+r.path+'?q='+encodeURIComponent(r.label),label:r.label,group:routes.find(p=>p.path===r.path)?.name}))]
 function clear(){set('');pick(0)}
 function go(){const hit=items[index];if(q&&hit)location.assign(hit.href);else input.current?.focus()}
 useEffect(()=>{if(q)document.getElementById('hit-'+index)?.scrollIntoView({block:'nearest'})},[index,q])
 return <div className="finder" role="search" onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget))clear()}}>
 <div className="field">
 <input ref={input} role="combobox" aria-label="Search pages and records" aria-expanded={!!q} aria-controls="ffMatches" aria-activedescendant={q&&items[index]?'hit-'+index:undefined} placeholder="Search pages and records…" value={text} maxLength={150}
 onChange={e=>{set(e.target.value);pick(0)}} onKeyDown={e=>{
 if(e.key==='Escape')clear()
 if(e.key==='Enter')go()
 if(items.length&&['ArrowUp','ArrowDown'].includes(e.key)){e.preventDefault();pick((index+(e.key==='ArrowDown'?1:-1)+items.length)%items.length)}
 }}/>
 {text&&<button aria-label="Clear search" onClick={()=>{clear();input.current?.focus()}}><X size={16}/></button>}
 <button aria-label="Search" onClick={go}><Search size={20}/></button></div>
 {q&&<section id="ffMatches" role="listbox" aria-label="Matches">{items.map((r,i)=><a role="option" id={'hit-'+i} aria-selected={index===i} key={i} href={r.href}><ArrowUpRight size={15}/>{r.label}<small>{r.group}</small></a>)}
 {(!items.length||result.error)&&<p role="status">{term!==q||result.isFetching?'Searching…':result.error?'Record search unavailable.':'No results'}</p>}</section>}</div>
}
