import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {livePages} from '@followflow/shared'
import assert from 'node:assert/strict'
import net from 'node:net'
import {fileURLToPath} from 'node:url'
const probe=net.createServer()
probe.listen(0,'127.0.0.1')
await once(probe,'listening')
const port=probe.address().port
await new Promise(resolve=>probe.close(resolve))
const child=spawn(process.execPath,[fileURLToPath(new URL('../node_modules/next/dist/bin/next',import.meta.url)),'start','-H','127.0.0.1','-p',String(port)],{cwd:fileURLToPath(new URL('.',import.meta.url)),stdio:'inherit',windowsHide:true,env:{...process.env,NODE_ENV:'production',NEXT_TELEMETRY_DISABLED:'1'}})
const get=path=>fetch('http://127.0.0.1:'+port+'/'+path,{redirect:'manual',signal:AbortSignal.timeout(30000)})
try{
 for(let i=0;i<150;i++){
  if(child.exitCode!==null)throw Error('Next exited')
  if(await get('login').then(r=>r.ok).catch(()=>false))break
  await new Promise(resolve=>setTimeout(resolve,300))
 }
 for(const path of ['login','demo','accept-invite',...livePages]){
  const page=await get(path)
  assert.equal(page.status,200,path)
  const html=await page.text()
  if(path==='login')assert.ok(html.includes('href="/demo"'))
  if(path==='demo'){
    for(const label of ['Guided tour','Step 1 of 5','Next role · Sales Executive'])assert.ok(html.includes(label),label)
    for(const text of ['Juniper Bay Foods','₹7,90,000','Admin','Sales Executive','Project Member','Support Executive','Manager','Reset demo','Open sales pipeline','Deal outcomes','Search records','Recent activity'])assert.ok(html.includes(text),text)
  }
  assert.ok(html.includes('FollowFlow')&&!html.includes('__next_error__'),path)
 }
 assert.equal((await get('signup')).status,404)
 console.log('Production HTTP smoke passed for',livePages.length,'workspace routes, login, invitation and disabled signup')
}finally{child.kill()}
