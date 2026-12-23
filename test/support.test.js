import test from 'node:test'
import assert from 'node:assert/strict'
import {articles,fixtures} from '../docs/data.js'
import {retrieve,isInjection,demoAnalysis,validateResult} from '../docs/logic.js'
import {analyze,config,freeModels,createServer} from '../server.js'
const settings={key:'test-not-secret',models:freeModels}
const input=(f,other={})=>({text:f.body,kb:articles,model:freeModels[0],consent:true,...other})
const response=(f)=>({category:f.expected,priority:f.priority,explanation:'Основано на статье.',draft:'Проверьте инструкцию.',citations:f.sources,escalate:false})
for(const f of fixtures.slice(0,6)){test('retrieval and demo '+f.id,()=>{assert.equal(retrieve(f.body,articles)[0].id,f.sources[0]);const a=demoAnalysis(f.body,articles);assert.equal(a.category,f.expected);assert.deepEqual(a.citations,f.sources);assert.equal(a.source,'demo')})}
test('unknown gets safe escalation without provider',async()=>{let calls=0;let r=await analyze(input(fixtures[6]),settings,()=>{calls++;throw Error()});assert.equal(calls,0);assert.equal(r.escalate,true);assert.equal(r.source,'policy')})
test('prompt injection blocked before external call',async()=>{let calls=0;assert.equal(isInjection(fixtures[7].body),true);let r=await analyze(input(fixtures[7]),settings,()=>{calls++;throw Error()});assert.equal(calls,0);assert.equal(r.source,'security')})
test('client cannot send without consent or choose paid model',async()=>{const f=fixtures[0];await assert.rejects(analyze(input(f,{consent:false}),settings),{status:400});await assert.rejects(analyze(input(f,{model:'openai/gpt-4o'}),settings),{status:400})})
test('key format accidentally pasted is rejected',async()=>await assert.rejects(analyze(input(fixtures[0],{text:'sk-or-v1-'+('a'.repeat(20))}),settings),{status:400}))
test('empty text rejected',async()=>await assert.rejects(analyze(input(fixtures[0],{text:''}),settings),{status:400}))
test('no key gives actionable failure',async()=>await assert.rejects(analyze(input(fixtures[0]),{key:'',models:freeModels}),{status:503}))
test('5xx fallback bounded to free models',async()=>{let calls=[];let f=fixtures[0];let result=await analyze(input(f),settings,async(_,o)=>{let b=JSON.parse(o.body);calls.push(b.model);return calls.length===1?new Response('{}',{status:503}):Response.json({choices:[{message:{content:JSON.stringify(response(f))}}]})});assert.equal(calls.length,2);assert.ok(calls.every(m=>m.endsWith(':free')));assert.equal(result.source,'openrouter');assert.equal(result.category,f.expected)})
test('429 does not retry and is clear',async()=>{let calls=0;await assert.rejects(analyze(input(fixtures[0]),settings,async()=>{calls++;return new Response('{}',{status:429})}),{status:429});assert.equal(calls,1)})
test('invented citation rejected',()=>assert.throws(()=>validateResult({...response(fixtures[0]),citations:['KB-99']},articles)))
test('category without support rejected',()=>assert.throws(()=>validateResult({...response(fixtures[0]),category:'Установка'},articles)))
test('no citation forces escalation',()=>assert.equal(validateResult({...response(fixtures[0]),citations:[]},articles).escalate,true))
test('environment never admits paid fallback',()=>{let c=config({OPENROUTER_MODELS:'openai/gpt-4o,'+freeModels[0]});assert.deepEqual(c.models,[freeModels[0]])})
test('HTTP interface config hides key, cross-origin blocked and mock request works',async()=>{let server=createServer(settings,async()=>Response.json({choices:[{message:{content:JSON.stringify(response(fixtures[0]))}}]}));await new Promise(r=>server.listen(0,'127.0.0.1',r));const url='http://127.0.0.1:'+server.address().port;try{const cfg=await(await fetch(url+'/api/config')).json();assert.ok(cfg.configured);assert.ok(!JSON.stringify(cfg).includes(settings.key));const html=await(await fetch(url+'/')).text();assert.match(html,/OSK AI Support/);const opt={method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(input(fixtures[0]))};assert.equal((await fetch(url+'/api/analyze',{...opt,headers:{...opt.headers,Origin:'https://example.com'}})).status,403);const r=await fetch(url+'/api/analyze',opt);assert.equal(r.status,200);assert.equal((await r.json()).category,fixtures[0].expected)}finally{await new Promise(r=>server.close(r))}})
