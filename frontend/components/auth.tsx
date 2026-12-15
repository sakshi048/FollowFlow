'use client'
import {useEffect,useState} from 'react'
import Link from 'next/link'
import {ArrowRight,CalendarCheck,UserPlus,CircleCheck,Eye,EyeOff,Mail,LockKeyhole,UserRound} from 'lucide-react'
import {ProjectLogo} from './brand'
import {api} from '../lib/api'
export const actions:Record<string,string>={login:'Sign in','accept-invite':'Set password','forgot-password':'Send reset link','reset-password':'Reset password'}
function Field({name,label,type='text',auto}:{name:string,label:string,type?:string,auto:string}){
 const [visible,toggle]=useState(false)
 const Icon=type==='password'?LockKeyhole:type==='email'?Mail:UserRound
 return <label>{label}<span className="field"><Icon/>
 <input name={name} placeholder={name==="email"?"you@company.com":name==="name"?"Your full name":name==="confirm"?"Repeat your password":"Enter your password"} autoComplete={auto} type={visible?'text':type} required minLength={type==='password'?10:2} maxLength={name==='name'?80:254}/>
 {type==='password'&&<button type="button" aria-pressed={visible} aria-label={visible?'Hide password':'Show password'} onClick={()=>toggle(!visible)}>{visible?<EyeOff/>:<Eye/>}</button>}</span></label>
}
export default function Auth({page}:{page:string}){
 const login=page==='login',invite=page==='accept-invite',reset=invite||page==='reset-password',forgot=page==='forgot-password'
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[message,setMessage]=useState(''),[token,setToken]=useState('')
 useEffect(()=>{if(reset){setToken(location.hash.slice(1));if(location.hash.length!==65)setError('Invalid reset link. Request a new one.')}},[reset])
 async function submit(e:React.FormEvent<HTMLFormElement>){
  e.preventDefault()
  const {confirm,...data}=Object.fromEntries(new FormData(e.currentTarget))
  if(reset&&confirm!==data.password)return setError('Passwords must match.')
  if(data.password&&new TextEncoder().encode(String(data.password)).length>72)return setError('Password exceeds 72 bytes.')
  setBusy(true);setError('')
  try{
   const result=await api<{message:string}>('auth/'+page,reset?{...data,token}:data)
   if(login)location.replace('/dashboard')
   else setMessage(result.message)
  }catch(e){setError((e as Error).message)}finally{setBusy(false)}
 }
 return <main className="auth">
 <div className="story">
  <ProjectLogo/>
  <div className="storyBody">
   <h2>Every lead.<br/><em>Every next step.</em></h2>
   <div className="flowArt" aria-hidden="true">
    <svg viewBox="0 0 500 270" preserveAspectRatio="none"><path d="M165 42H336Q368 42 368 74V105M338 135H155Q119 135 119 171V197M156 227H413"/></svg>
    <div><UserPlus/><span>New lead<small>Enquiry received</small></span></div>
    <div><CalendarCheck/><span>Follow-up<small>Meeting scheduled</small></span></div>
    <div><CircleCheck/><span>Deal won<small>Customer added</small></span></div>
   </div>
  </div>
  <div className="waves" aria-hidden="true"><svg viewBox="0 0 800 160" preserveAspectRatio="none"><path fill="var(--primary)" d="M0 35Q170 0 400 100T800 45V160H0Z"/><path fill="var(--chart-2)" opacity=".55" d="M0 98Q180 20 440 122T800 62V160H0Z"/><path fill="var(--accent)" d="M0 160Q300 180 545 88T800 19V160Z"/></svg></div>
 </div>
 <div className="access"><div className="accessBody">
 <h1>{login?'Welcome back':invite?'Activate your account':forgot?'Forgot password?':actions[page]}</h1>
 {!message&&<p>{login?'Sign in to your workspace.':invite?'Set your password to activate your invitation.':forgot?'Enter your email to request a password reset.':'Choose a new password for your account.'}</p>}
 {message?<p role="status">{message}</p>:<form onSubmit={submit}>
 {!reset&&<Field name="email" label="Email" type="email" auto="email"/>}
 {!forgot&&<Field name="password" label={reset?'New password':'Password'} type="password" auto={login?'current-password':'new-password'}/>}
 {reset&&<><small>At least 10 characters, up to 72 bytes.</small><Field name="confirm" label="Confirm password" type="password" auto="new-password"/></>}
 {login&&<Link href="/forgot-password">Forgot password?</Link>}
 
 {error&&<p role="alert">{error}</p>}
 <button className="primary" disabled={busy||(reset&&token.length!==64)}>{busy?'Please wait…':actions[page]} <ArrowRight/></button>
 </form>}
 <footer>{login?<><small>Access by invitation only</small><Link href="/demo">Explore the interactive demo →</Link></>:<Link href="/login">Back to sign in</Link>} {reset&&!invite&&<Link href="/forgot-password">Request another link</Link>}</footer>
 </div></div></main>
}
