// Render navigation without a browser. CSS is checked by the Next production build.
require.extensions['.css']=()=>{}
const assert=require('node:assert/strict')
const React=require('react')
const {renderToStaticMarkup}=require('react-dom/server')
const {QueryClient,QueryClientProvider}=require('@tanstack/react-query')
const {roles,scope,defaults,pageRight,livePages}=require('@followflow/shared')
const Shell=require('./components/shell.tsx').default
const {Status}=require('./components/status.tsx')
const {createElement:h}=React
let count=0
for(const role of roles){
 const client=new QueryClient()
 const me={id:role,role,rights:defaults(role),name:role,unread:0}
 client.setQueryData(['me'],me)
 client.setQueryData(['insights',me.id,me.rights],{generated:new Date().toISOString(),matches:[],scores:[],performance:[],series:[],forecast:null,booked:0,overdue:0,lost:0,missing:0,history:[]})
 for(const page of livePages){
  const html=renderToStaticMarkup(h(QueryClientProvider,{client},h(Shell,{page})))
  const allowed=!!scope(role,page)&&(!pageRight(page)||me.rights.includes(pageRight(page)))
  assert.equal(html.includes('Access denied'),!allowed,role+' '+page)
  assert.match(html,/<aside>.*aria-label="Sign Out".*<\/aside>/s)
  assert.ok(!html.includes('Ctrl K'))
  assert.match(html,/aria-label="Search"/)
  assert.ok(!html.includes('Planned</small>'))
  count++
 }
 client.clear()
}
for(const [value,tone] of Object.entries({Won:'good',Pending:'wait',High:'bad',Review:'review',Assigned:'info'})){
 const html=renderToStaticMarkup(h(Status,{value}))
 assert.ok(html.includes(value)&&html.includes('ffStatus '+tone))
}
console.log(count,'role and route renders plus status checks passed')

const failing=new QueryClient()
failing.setQueryData(['me'],{id:'test'})
failing.getQueryCache().find({queryKey:['me']}).setState({error:new Error('Unavailable'),status:'error'})
const retry=renderToStaticMarkup(h(QueryClientProvider,{client:failing},h(Shell,{page:'dashboard'})))
assert.ok(retry.includes('Retry'))
failing.clear()
