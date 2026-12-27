import test from 'node:test';
import assert from 'node:assert/strict';
import {datesFromFixture,targets,validate,run} from './probe-public-data-kr-252.mjs';
const dates=await datesFromFixture(), t=targets[0];
const make=(code=t.code)=>({response:{header:{resultCode:'00'},body:{totalCount:252,items:{item:dates.map(basDt=>({basDt,srtnCd:code,mkp:'100',hipr:'110',lopr:'90',clpr:'105',trqu:'50'}))}}}});
const rows=j=>j.response.body.items.item;
const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Seoul'}).format(new Date()).replaceAll('-','');
const env={FSC_252_QUOTA_CONFIRMED_KST:today,DATA_GO_KR_SERVICE_KEY:'SYNTHETIC_ONLY'};
test('252 observed dates, full reversed list passes',()=>{const j=make();rows(j).reverse();assert.match(validate(j,t,dates).digest,/^[0-9a-f]{64}$/)});
for(const [name,change] of [
 ['missing row',j=>rows(j).pop()],['duplicate date',j=>rows(j)[1].basDt=dates[0]],['wrong code',j=>rows(j)[1].srtnCd='000000'],['bad OHLC',j=>rows(j)[1].hipr='80'],['negative volume',j=>rows(j)[1].trqu=-1],['provider error',j=>j.response.header.resultCode='22'],['pagination incomplete',j=>j.response.body.totalCount=253]
])test(name,()=>{const j=make();change(j);assert.equal(validate(j,t,dates).ok,false)});
test('no quota, stale quota, missing key: no network',async()=>{for(const e of [{},{...env,FSC_252_QUOTA_CONFIRMED_KST:'20000101'},{FSC_252_QUOTA_CONFIRMED_KST:today}]){const r=await run({env:e,fetchFn:()=>assert.fail('network'),log:()=>{}});assert.equal(r.requests,0)}});
test('two calls, fixed parameters, no raw prices or secret in logs',async()=>{let calls=0;const lines=[];const r=await run({env,fetchFn:async u=>{calls++;assert.equal(u.hostname,'apis.data.go.kr');assert.equal(u.searchParams.get('numOfRows'),'252');assert.equal(u.searchParams.get('endBasDt'),'20261225');return {ok:true,status:200,json:async()=>make(u.searchParams.get('srtnCd'))}},log:(...a)=>lines.push(a.join(' '))});assert.deepEqual(r,{valid:2,requests:2,analysisReady:false});assert.equal(calls,2);assert.ok(!lines.join('\n').includes(env.DATA_GO_KR_SERVICE_KEY));assert.ok(!lines.join('\n').includes('"clpr"'))});
test('first failure stops second request',async()=>{const r=await run({env,fetchFn:async()=>({ok:false,status:429}),log:()=>{}});assert.deepEqual(r,{valid:0,requests:1,analysisReady:false})});
test('provider failure stops second request',async()=>{const r=await run({env,fetchFn:async()=>({ok:true,status:200,json:async()=>({response:{header:{resultCode:'22'}}})}),log:()=>{}});assert.equal(r.requests,1)});

test('fixed transport categories, never log error detail or URLs',async()=>{
 const secret=env.DATA_GO_KR_SERVICE_KEY;
 for(const [code,expected] of [['ENOTFOUND','dns lookup'],['EAI_AGAIN','dns temporary'],['ECONNRESET','connection reset'],['UND_ERR_CONNECT_TIMEOUT','timeout'],['CERT_HAS_EXPIRED','tls certificate'],[secret,'transport failure unknown'],['__proto__','transport failure unknown']]){
  const lines=[];let calls=0;const data=await run({env,fetchFn:async()=>{calls++;throw Object.assign(new Error('https://host/?serviceKey='+secret),{cause:{code,message:secret}})},log:(...a)=>lines.push(a.join(' '))});
  assert.equal(calls,1);assert.equal(data.requests,1);assert.equal(data.valid,0);assert.ok(lines.join(' ').includes(expected));assert.ok(!lines.join(' ').includes(secret));assert.ok(!lines.join(' ').includes('https://'));
 }
});
test('abort and timeout retain single attempt',async()=>{for(const name of ['AbortError','TimeoutError']){const lines=[];const data=await run({env,fetchFn:async()=>{throw Object.assign(new Error(env.DATA_GO_KR_SERVICE_KEY),{name})},log:(...a)=>lines.push(a.join(' '))});assert.equal(data.requests,1);assert.match(lines.join(' '),/timeout or abort/);assert.ok(!lines.join(' ').includes(env.DATA_GO_KR_SERVICE_KEY))}});
test('redirect is not followed or logged, HTTP failures categorized',async()=>{
 for(const [status,expected] of [[301,'redirect refused'],[307,'redirect refused'],[401,'access rejected'],[403,'access rejected'],[429,'rate limited'],[503,'upstream HTTP failure'],[400,'request rejected'],[env.DATA_GO_KR_SERVICE_KEY,'invalid HTTP status']]){
  const lines=[];let calls=0;const data=await run({env,fetchFn:async(u,opt)=>{calls++;assert.equal(opt.redirect,'manual');return {ok:false,status,headers:{get:()=>assert.fail('Never inspect redirect location')},json:()=>assert.fail('Never parse error body')}},log:(...a)=>lines.push(a.join(' '))});assert.equal(calls,1);assert.equal(data.requests,1);assert.ok(lines.join(' ').includes(expected));assert.ok(!lines.join(' ').includes(env.DATA_GO_KR_SERVICE_KEY));
 }
});
test('body failures distinct from transport errors, no body or error text',async()=>{
 for(const [error,expected] of [[new SyntaxError(env.DATA_GO_KR_SERVICE_KEY),'invalid JSON'],[new TypeError(env.DATA_GO_KR_SERVICE_KEY),'response body processing failure']]){
 const lines=[];const data=await run({env,fetchFn:async()=>({ok:true,status:200,json:async()=>{throw error}}),log:(...a)=>lines.push(a.join(' '))});assert.equal(data.requests,1);assert.equal(data.valid,0);assert.ok(lines.join(' ').includes(expected));assert.ok(!lines.join(' ').includes(env.DATA_GO_KR_SERVICE_KEY));
 }
});
test('inconsistent success flag and status fail closed',async()=>{const lines=[];const data=await run({env,fetchFn:async()=>({ok:false,status:200,json:()=>assert.fail('No body')}),log:(...a)=>lines.push(a.join(' '))});assert.equal(data.requests,1);assert.match(lines.join(' '),/inconsistent HTTP response/)});
test('validation exception is distinct and never exposes provider objects',async()=>{const lines=[];const data=await run({env,fetchFn:async()=>({ok:true,status:200,json:async()=>({get response(){throw Error(env.DATA_GO_KR_SERVICE_KEY)}})}),log:(...a)=>lines.push(a.join(' '))});assert.equal(data.requests,1);assert.match(lines.join(' '),/response validation exception/);assert.ok(!lines.join(' ').includes(env.DATA_GO_KR_SERVICE_KEY))});

// Execute the dedicated count diagnostics within the existing offline CI entry point.
await import('./test-fsc-252-count-diagnostics.mjs');
