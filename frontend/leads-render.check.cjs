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
