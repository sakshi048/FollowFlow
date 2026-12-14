import {spawn} from 'node:child_process'
import {fileURLToPath} from 'node:url'
const port=Number(process.env.PORT||10000)
if(!Number.isInteger(port)||port===4100||port<1||port>65535)throw Error('Invalid public port')
const children=[]
let stopping=false
function stop(code){
 if(stopping)return
 stopping=true
 process.exitCode=code
 for(const child of children)if(child.exitCode===null)child.kill('SIGTERM')
}
function start(folder,args,env){
 const child=spawn(process.execPath,args,{cwd:fileURLToPath(new URL(folder+'/',import.meta.url)),env,stdio:'inherit',windowsHide:true})
 children.push(child)
 child.once('error',()=>stop(1))
 child.once('exit',()=>stop(1))
}
process.once('SIGTERM',()=>stop(0))
process.once('SIGINT',()=>stop(0))
start('backend',['--import','tsx','src/server.ts'],{...process.env,PORT:'4100',NODE_ENV:'production'})
start('frontend',['../node_modules/next/dist/bin/next','start','-H','0.0.0.0','-p',String(port)],{
 PATH:process.env.PATH,HOME:process.env.HOME,NODE_ENV:'production',NEXT_TELEMETRY_DISABLED:'1',PORT:String(port)
})
