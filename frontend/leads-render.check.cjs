const assert = require('node:assert/strict')
const React = require('react')
const {renderToStaticMarkup} = require('react-dom/server')
const {QueryClient, QueryClientProvider} = require('@tanstack/react-query')
const {Leads} = require('./components/workspace.tsx')

// Trigger the browser-only lazy state initializers during the first render.
for (const [board, search, create, expected] of [
  [false, '', true, false],
  [true, '', true, false],
  [false, '?create=1', true, true],
  [false, '?create=1', false, false],
]) {
  global.window = {location: {search}}
  global.location = window.location
  const me = {id:'fixture', name:'Test', rights:create?['Read leads','Create leads']:['Read leads']}
  const client = new QueryClient()
  const mode = board?'board':'list'
  client.setQueryData(['leads','mode='+mode+'&page=1'], {items:[],total:0,all:0,active:0,late:0,won:0})
  const html = renderToStaticMarkup(React.createElement(QueryClientProvider,{client},
    React.createElement(Leads,{me,board})))
  assert.equal(html.includes('New lead'),expected)
  assert.ok(html.includes(board?'Negotiation':'No matching leads'))
  client.clear()
  console.log(mode,search,create?'creator':'viewer','passed')
}

const Business = require('./components/business.tsx').default
for (const kind of ['customers','tickets','projects','tasks','orders']) {
  const client = new QueryClient()
  const me = {id:'fixture',role:'Admin',rights:['Read '+kind,'Create '+kind]}
  client.setQueryData(['business',kind,me.id],{rows:[],owners:[],customers:[],projects:[]})
  const html = renderToStaticMarkup(React.createElement(QueryClientProvider,{client},
    React.createElement(Business,{page:kind,me})))
  assert.ok(html.toLowerCase().includes(kind.slice(0,-1)),kind)
  client.clear()
  console.log(kind,'empty state passed')
}

const Manager = require('./components/manager-dashboard.tsx').default
for (const mode of ['empty','review','limited']) {
  const client = new QueryClient()
  const me = {id:'manager',role:'Manager',rights:mode==='limited'?[]:['Update tasks','Create tasks']}
  const sales={total:0,pipeline:0,byStage:[],trend:[],members:[{id:me.id,name:'Manager',leads:0,won:0}]}
  const review=mode==='review'?[{id:'task',title:'Check order',owner:'Member',ownerId:'member',due:'2026-12-21T12:00:00Z'}]:[]
  client.setQueryData(['manager',me.id,'6'],{sales:mode==='limited'?null:sales,tickets:0,
    tasks:{total:review.length,byStatus:[],review},queue:[],late:0})
  const html=renderToStaticMarkup(React.createElement(QueryClientProvider,{client},React.createElement(Manager,{me})))
  assert.equal(html.includes('Approve'),mode==='review')
  assert.equal(html.includes('Team performance'),mode!=='limited')
  assert.equal(html.includes('/tasks?create=1'),mode!=='limited')
  assert.ok(!html.includes('NaN'))
  client.clear()
  console.log('Manager',mode,'passed')
}

const Sales = require('./components/sales-dashboard.tsx').default
for(const mode of ['empty','populated','limited']){
  const client=new QueryClient()
  const me={id:'sales',role:'Sales',rights:[]}
  const month=new Date(Date.now()+19800000).toISOString().slice(0,7)
  const populated=mode==='populated'
  const sales={total:populated?2:0,pipeline:0,due:0,won:populated?1:0,
    byStage:[{stage:'New',count:0}],sources:populated?[{name:'Referral',count:2}]:[],
    trend:[{month,value:populated?500:0}],target:populated?{amount:1000,deals:2}:null,follow:[]}
  client.setQueryData(['sales',me.id,month],{sales:mode==='limited'?null:sales,tasks:mode==='limited'?null:[],month})
  const html=renderToStaticMarkup(React.createElement(QueryClientProvider,{client},React.createElement(Sales,{me})))
  assert.equal(html.includes('My sales pipeline'),mode!=='limited')
  assert.equal(html.includes('No targets set'),mode==='empty')
  assert.equal(html.includes('Referral'),populated)
  assert.equal(html.includes('50%'),populated)
  assert.ok(!html.includes('NaN'))
  client.clear()
  console.log('Sales',mode,'passed')
}

const {default:Support,KnowledgeBase}=require('./components/support-dashboard.tsx')
for(const mode of ['empty','active','limited','guides']){
  const client=new QueryClient()
  const me={id:'support',role:'Support',rights:mode==='limited'?[]:['Read tickets','Update tickets','Create tickets']}
  const month=new Date(Date.now()+19800000).toISOString().slice(0,7)
  const active=mode==='active'
  const queue=active?[{id:'issue',subject:'Sample request',due:'2026-01-01T01:00:00Z',priority:'High',deadline:'Response',late:true,status:'Assigned'}]:[]
  client.setQueryData(['support',me.id,month],{assigned:queue.length,queue,minutes:null,compliance:null,
   priorities:[{name:'High',count:queue.length}],statuses:[{name:'Assigned',count:queue.length}],
   days:[{day:1,created:queue.length,resolved:0}],resolved:0,activity:[]})
  client.setQueryData(['knowledge',me.id],{rows:[{resolved:'2026-01-01',subject:'Solved request',summary:'Reviewed'}]})
  const html=renderToStaticMarkup(React.createElement(QueryClientProvider,{client},React.createElement(mode==='guides'?KnowledgeBase:Support,{me})))
  assert.equal(html.includes('No open tickets.'),mode==='empty')
  assert.equal(html.includes('Response overdue'),active)
  assert.equal(html.includes('Ticket access is disabled'),mode==='limited')
  assert.equal(html.includes('Solved request'),mode==='guides')
  assert.ok(!html.includes('NaN'))
  client.clear()
  console.log('Support',mode,'passed')
}

const Project = require('./components/project-dashboard.tsx').default
for (const mode of ['empty','limited','To Do','In Progress','Review','Done']){
  const client=new QueryClient()
  const me={id:'project',role:'Project',rights:mode==='limited'?[]:['Read projects','Read tasks','Update tasks']}
  const count=['empty','limited'].includes(mode)?0:1
  const done=Number(mode==='Done')
  const due='2026-12-15T09:00:00Z'
  const tasks={total:count,done,week:0,byStatus:count?[{status:mode,count}]:[],items:count?[{title:'Assigned work',status:mode,id:'t',due}]:[]}
  const projects=count?[{title:'Team project',status:'In Progress',id:'p',due,total:count,completed:done}]:[]
  client.setQueryData(['project',me.id],{projects:mode==='limited'?null:projects,tasks:mode==='limited'?null:tasks,schedule:[],activity:[]})
  const html=renderToStaticMarkup(React.createElement(QueryClientProvider,{client},React.createElement(Project,{me})))
  assert.equal(html.includes('No projects assigned yet'),mode==='empty')
  assert.equal(html.includes('access is disabled'),mode==='limited')
  assert.equal(html.includes('Start</button>'),mode==='To Do')
  assert.equal(html.includes('Submit for review'),mode==='In Progress')
  assert.equal(html.includes('Assigned work'),['Review','To Do','In Progress'].includes(mode))
  assert.ok(!html.includes('NaN'))
  client.clear()
  console.log('Project',mode,'passed')
}

const Planner=require('./components/planner.tsx').default
for (const role of ['Admin','Sales','Manager','Project','Support']){
 for (const calendar of [false,true]){
  global.window.location.search='?date=2028-02-29'
  const me={id:role,role,rights:role==='Sales'?['Create leads']:[]}
  const client=new QueryClient()
  client.setQueryData(['planner',me.id],[
   {title:'Midnight meeting',kind:'Event',due:'2028-02-28T18:30:00.000Z',minutes:30,id:'1'},
   {title:'End of day',kind:'Task',due:'2028-02-29T18:29:00.000Z',done:true,id:'2'},
   {title:'March note',kind:'Note',due:'2028-02-29T18:30:00.000Z',id:'3',done:true}
  ])
  const html=renderToStaticMarkup(React.createElement(QueryClientProvider,{client},React.createElement(Planner,{me,calendar})))
  assert.ok(html.includes('Midnight meeting')&&html.includes('End of day'))
  assert.ok(!html.includes('March note'))
  assert.equal(html.includes('Create lead'),role==='Sales')
  assert.ok(html.includes(calendar?'/my-day?date=2028-02-29':'/calendar?date=2028-02-29'))
  client.clear()
  console.log(role,calendar?'Calendar':'My Day','IST boundary passed')
 }
}

const CRM=require('./components/crm.tsx').default
global.window.location.search=''
for(const page of ['contacts','proposals']){
 for(const mode of ['empty','Sales','Manager']){
  const client=new QueryClient()
  const me={id:mode,role:mode,rights:['Read '+page,'Create '+page,'Update '+page,...(mode==='Manager'?['Approve proposals','Archive contacts']:[])]}
  const customer={id:'customer',company:'Acme',ownerId:'Sales',state:'Active'}
  const row={id:'record',customer,name:'Test contact',title:'Test proposal',lines:[{quantity:3,price:'10.25',description:'Training'}],status:'Review'}
  client.setQueryData([page,me.id],{customers:[customer],rows:mode==='empty'?[]:[row],leads:[]})
  const html=renderToStaticMarkup(React.createElement(QueryClientProvider,{client},React.createElement(CRM,{me,page})))
  assert.equal(html.includes('No matching'),mode==='empty')
  assert.equal(html.includes('30.75'),page==='proposals'&&mode!=='empty')
  assert.equal(html.includes('>Approve</button>'),page==='proposals'&&mode==='Manager')
  assert.equal(html.includes('>Archive</button>'),page==='contacts'&&mode==='Manager')
  client.clear()
  console.log(page,mode,'passed')
 }
}
