let refresh:Promise<Response>|undefined
export async function api<T>(path:string,body?:unknown,method=body?'POST':'GET'):Promise<T>{
 const send=()=>fetch('/api/v1/'+path,{method,headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})
 let r=await send()
 if(r.status===401 && (!path.startsWith('auth/')||path==='auth/me')){
  refresh??=fetch('/api/v1/auth/refresh',{method:'POST'}).finally(()=>{refresh=undefined})
  if((await refresh).ok)r=await send()
  if(r.status===401){location.replace('/login');throw Error('Sign in again.')}
 }
 const data=await r.json().catch(()=>null)
 if(!r.ok)throw Error(data?.error||'Unable to complete this request.')
 return data
}
