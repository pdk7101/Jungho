import assert from 'node:assert/strict';
import fs from 'node:fs';
import {initialPreview,previewAdd} from '../registry-ui-preview.mjs';
import {krxRequestPlan,validateKrResponse,krxClient} from '../registry-krx-client-v17.mjs';
const source=fs.readFileSync(new URL('../private-krx-etf-worker.js',import.meta.url),'utf8');
const api=new Function(source.replace('export default {','const worker={')+'\nreturn {worker,dynamicPlan,candidateDays,extractDynamic,dynamicCloses};')();
let model=initialPreview();
const before=krxRequestPlan(model);
assert.equal(before.instruments.length,10);
model=previewAdd(model,{account:'toss-kr',venue:'KRX-ETF',symbol:'0167B0',name:'SOL'}).model;
assert.equal(krxRequestPlan(model).instruments.length,10);
model=previewAdd(model,{account:'kiwoom-isa',venue:'KRX-ETF',symbol:'123456',name:'Synthetic ETF'}).model;
assert.equal(krxRequestPlan(model).instruments.length,11);
const plan=krxRequestPlan(model),groups=api.dynamicPlan(plan);
assert.equal(groups.length,3);
assert.ok(groups.find(x=>x.venue==='KRX-ETF').codes.includes('123456'));
assert.throws(()=>api.dynamicPlan({instruments:[{venue:'US',symbol:'QQQM'}]}));
assert.throws(()=>api.dynamicPlan({instruments:[{venue:'KRX-ETF',symbol:'123456',qty:2}]}));
assert.throws(()=>api.dynamicPlan({instruments:Array.from({length:101},()=>({venue:'KRX-ETF',symbol:'123456'}))}));
assert.deepEqual(api.candidateDays(new Date('2026-11-30T01:00:00Z')),['20261127','20261126','20261125']);
const day='20261127',group={venue:'KRX-ETF',codes:['0167B0','123456']};
const row=(code,price,date=day)=>({ISU_SRT_CD:code,BAS_DD:date,TDD_CLSPRC:price});
let result=api.extractDynamic(group,day,{OutBlock_1:[row('A0167B0','10,000'),row('123456','5000','20261126'),row('999999','100')]});
assert.equal(result.length,1);assert.equal(result[0].close,10000);assert.equal(result[0].id,'KR:KRX-ETF:0167B0');
assert.equal(api.extractDynamic(group,day,{OutBlock_1:[row('123456',5000),row('123456',5001)]}).length,0);
let requests=0;
const collected=await api.dynamicCloses({groups,days:[day,'20261126','20261125'],key:'synthetic',fetchImpl:async url=>{
 requests++;const group=groups.find(g=>url.includes(g.venue==='KRX-ETF'?'etp/etf_bydd_trd':g.venue==='KOSPI'?'sto/stk_bydd_trd':'sto/ksq_bydd_trd'));
 return {ok:true,json:async()=>({OutBlock_1:group.codes.map(c=>row(c,1000))})};
}});
assert.equal(requests,3);assert.equal(Object.keys(collected.byId).length,11);
assert.equal(validateKrResponse(collected,plan).byId['KR:KRX-ETF:123456'].close,1000);
const mismatched=validateKrResponse({...collected,byId:{...collected.byId,'KR:KRX-ETF:123456':{...collected.byId['KR:KRX-ETF:123456'],date:'20261130'}}},plan);
assert.equal(mismatched.byId['KR:KRX-ETF:123456'].error,'official_close_unconfirmed');
let rateCalls=0;
const rate=await api.dynamicCloses({groups,days:[day,'20261126'],key:'synthetic',fetchImpl:async()=>{rateCalls++;return {ok:false,status:429}}});
assert.equal(rateCalls,1);assert.equal(Object.keys(rate.byId).length,11);
const env={KRX_VIEW_TOKEN:'synthetic-test-token-long',KRX_AUTH_KEY:'synthetic'};
const request=(token=env.KRX_VIEW_TOKEN)=>new Request('https://test.invalid/api/krx-dynamic-close',{method:'POST',headers:{Origin:'https://pdk7101.github.io',Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(plan)});
assert.equal((await api.worker.fetch(request('wrong'),env)).status,401);
assert.equal((await api.worker.fetch(request(),env)).status,503);
let clientCalls=0;
const client=krxClient({url:'https://test.account.workers.dev',token:env.KRX_VIEW_TOKEN,fetchImpl:async(url,options)=>{clientCalls++;assert.ok(url.endsWith('/api/krx-dynamic-close'));assert.equal(options.redirect,'error');assert.deepEqual(JSON.parse(options.body),plan);return {ok:true,json:async()=>collected};}});
assert.equal((await client.closes(model)).byId['KR:KRX-ETF:123456'].close,1000);
assert.equal(clientCalls,1);
console.log('PASS: dynamic KRX market batching, deduplication, date validation, authorization, rate-limit stop and client connection');

 // Current-day opt-in must preserve the legacy history contract and source dates.
 const historyCalls=[];
 const realFetch=globalThis.fetch;
 try{
  globalThis.fetch=async url=>{
   const u=new URL(url),date=u.searchParams.get('basDd');
   historyCalls.push(u.pathname);
   return {ok:true,json:async()=>({OutBlock_1:[{ISU_SRT_CD:'329200',BAS_DD:date,TDD_OPNPRC:100,TDD_HGPRC:110,TDD_LWPRC:90,TDD_CLSPRC:105,ACC_TRDVOL:10}]})};
  };
  const getHistory=query=>api.worker.fetch(new Request('https://test.invalid/api/krx-history?'+query,{headers:{Origin:'https://pdk7101.github.io',Authorization:'Bearer '+env.KRX_VIEW_TOKEN}}),env);
  const latest=await getHistory('page=0&latestOnly=1');
  assert.equal(latest.status,200);
  const payload=await latest.json();
  assert.equal(payload.rows.length,1);
  assert.equal(payload.rows[0].date,payload.latestExpected);
  assert.equal(historyCalls.filter(p=>p.includes('etf_bydd_trd')).length,1);
  const count=historyCalls.length;
  assert.equal((await getHistory('page=1&latestOnly=1')).status,400);
  assert.equal(historyCalls.length,count);
  historyCalls.length=0;
  const legacy=await getHistory('page=0');
  assert.equal(legacy.status,200);
  assert.ok((await legacy.json()).rows.length>=14);
  assert.ok(historyCalls.filter(p=>p.includes('etf_bydd_trd')).length>=14);
 }finally{globalThis.fetch=realFetch;}
 console.log('PASS: current-day opt-in and legacy history regression (mock provider)');

 // Diagnostic must distinguish stale source dates from missing requested symbols,
 // preserve prior-day fallback, and never add provider requests or expose keys.
 const diagnosticLogs=[], diagnosticRequests=[];
 const originalLog=console.log;
 let diagnosticResult;
 try{
  console.log=(...args)=>diagnosticLogs.push(args);
  diagnosticResult=await api.dynamicCloses({
   groups:[group],days:[day,'20261126'],key:'synthetic-diagnostic-key',
   fetchImpl:async url=>{
    const date=new URL(url).searchParams.get('basDd');
    diagnosticRequests.push(date);
    return {ok:true,json:async()=>({OutBlock_1:date===day?
     [row('0167B0',10000),row('123456',5000,'20261126'),row('999999',100)]:
     [row('123456',4900,'20261126')]})};
   }
  });
 }finally{console.log=originalLog;}
 assert.deepEqual(diagnosticRequests,[day,'20261126']);
 assert.deepEqual(diagnosticLogs,[['KRX_CANDIDATE_DIAGNOSTIC','KRX-ETF',day,3,2,2,1],['KRX_OHLCV_EXTRACT_DIAG',day,1,1,0]]);
 assert.equal(diagnosticResult.byId['KR:KRX-ETF:0167B0'].date,day);
 assert.equal(diagnosticResult.byId['KR:KRX-ETF:123456'].date,'20261126');
 assert.ok(!JSON.stringify(diagnosticLogs).includes('synthetic-diagnostic-key'));
 console.log('PASS: KRX incomplete candidate diagnostics and dated fallback without additional requests');

 // Failure diagnostics must distinguish HTTP, timeout and malformed data
 // without changing the response contract or logging upstream payloads.
 const failureLogs=[];
 const savedLog=console.log;
 try{
  console.log=(...args)=>failureLogs.push(args);
  const cases=[
   [async()=>({ok:false,status:403}),['http',403],403],
   [async()=>{throw new DOMException('synthetic-private-detail','TimeoutError')},['timeout'],'unavailable'],
   [async()=>({ok:true,json:async()=>({unexpected:'synthetic-private-detail'})}),['network_or_schema'],'unavailable']
  ];
  for(const [fetchImpl,expected,status] of cases){
   const start=failureLogs.length;
   const failure=await api.dynamicCloses({groups:[group],days:[day,'20261126'],key:'synthetic-private-key',fetchImpl});
   assert.equal(failure.requests,expected[0]==='timeout'?2:1);
   assert.equal(failure.errors[0].status,status);
   assert.equal(failure.byId['KR:KRX-ETF:123456'].error,'official_close_unconfirmed');
   const failed=['KRX_UPSTREAM_FAILURE','KRX-ETF',day,...expected];
   assert.deepEqual(failureLogs.slice(start),expected[0]==='timeout'?[failed,['KRX_CANDIDATE_RETRY','KRX-ETF',day,15000],failed]:[failed]);
  }
  const start=failureLogs.length;
  globalThis.fetch=async()=>{throw new DOMException('synthetic-private-detail','TimeoutError')};
  const failedHistory=await api.worker.fetch(new Request('https://test.invalid/api/krx-history?page=0&latestOnly=1',{headers:{Origin:'https://pdk7101.github.io',Authorization:'Bearer '+env.KRX_VIEW_TOKEN}}),env);
  assert.equal(failedHistory.status,502);
  assert.deepEqual(failureLogs.slice(start),[['KRX_HISTORY_UPSTREAM_FAILURE',api.candidateDays()[0],'timeout']]);
 }finally{console.log=savedLog;globalThis.fetch=realFetch;}
 assert.ok(!JSON.stringify(failureLogs).includes('synthetic-private'));
 console.log('PASS: sanitized upstream HTTP, timeout and malformed-response diagnostics');

// When today's feed is empty, reuse the OHLCV from the already-required
// fallback request. Its original source date remains unchanged.
{
 const days=[day,'20261126'],calls=[];
 const r=await api.dynamicCloses({groups:[{venue:'KRX-ETF',codes:['329200']}],days,key:'synthetic',fetchImpl:async url=>{
  const d=new URL(url).searchParams.get('basDd');calls.push(d);
  return {ok:true,json:async()=>({OutBlock_1:d===day?[]:[{ISU_SRT_CD:'329200',BAS_DD:d,TDD_OPNPRC:100,TDD_HGPRC:110,TDD_LWPRC:90,TDD_CLSPRC:105,ACC_TRDVOL:10}]})};
 }});
 assert.deepEqual(calls,days);assert.equal(r.asOfCandidate,day);assert.equal(r.historyRows.length,1);assert.equal(r.historyRows[0].date,'20261126');assert.equal(r.byId['KR:KRX-ETF:329200'].date,'20261126');
}
console.log('PASS reuse actual prior-day ETF OHLCV without additional requests');

 // Recovery from a transient timeout must preserve exact dates and full OHLCV.
 {
  const calls=[],logs=[],log=console.log;
  try{
   console.log=(...args)=>logs.push(args);
   const groups=[{venue:'KRX-ETF',codes:['329200']},{venue:'KOSPI',codes:['003280']},{venue:'KOSDAQ',codes:['321370']}];
   const seen=new Set();
   const r=await api.dynamicCloses({groups,days:[day,'20261126'],key:'synthetic-private',fetchImpl:async url=>{
    const u=new URL(url);calls.push([u.pathname,u.searchParams.get('basDd')]);
    if(!seen.has(u.pathname)){seen.add(u.pathname);throw new DOMException('private','TimeoutError');}
    const code=u.pathname.includes('etf_bydd_trd')?'329200':u.pathname.includes('ksq_bydd_trd')?'321370':'003280';
    return {ok:true,json:async()=>({OutBlock_1:[{ISU_SRT_CD:code,BAS_DD:day,TDD_OPNPRC:100,TDD_HGPRC:110,TDD_LWPRC:90,TDD_CLSPRC:105,ACC_TRDVOL:10}]})};
   }});
   assert.equal(r.requests,6);assert.equal(calls.length,6);assert.ok(calls.every(x=>x[1]===day));
   assert.equal(Object.values(r.byId).filter(q=>q.date===day).length,3);
   assert.equal(r.errors.length,0);assert.equal(r.historyRows.length,1);
   assert.equal(logs.filter(x=>x[0]==='KRX_CANDIDATE_RETRY_RESULT').length,3);
   assert.ok(!JSON.stringify(logs).includes('synthetic-private'));
  }finally{console.log=log;}
 }
 console.log('PASS bounded exact-date timeout recovery, no extra calls on normal responses and existing security gates');
