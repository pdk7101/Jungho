// Fully synthetic operational rehearsal. This script has no network or real storage adapter.
import assert from 'node:assert/strict';
import {instrument} from '../instrument-registry.mjs';
import {coordinateCollection} from '../long-term-collection-management-candidate-v17.mjs';
import {createResearchRequestGate,researchRequestLimit} from '../long-term-research-cost-guard-candidate-v17.mjs';
import {parseKrxHistoryDate} from '../long-term-krx-history-adapter-candidate-v17.mjs';
import {planStorageRetention,simulateStorageCleanup} from '../long-term-storage-retention-candidate-v17.mjs';
import {createCollectionAlertState} from '../long-term-collection-alert-candidate-v17.mjs';
const DAY=86400000,now=Date.UTC(2026,11,23,6),scope='synthetic:storage',dates=['20261221','20261222'];
const inst=(m,s,v=m==='KR'?'KOSPI':'US')=>instrument({market:m,symbol:s,venue:v,name:s});
const kr=inst('KR','005930'),krNew=inst('KR','000660'),us=inst('US','SCHD'),usNew=inst('US','NEW'),risk=inst('US','CONY');
const bar=(i,d)=>({symbol:i.symbol,market:i.market,venue:i.venue,currency:i.currency,date:d,verified:true,priceBasis:'raw',open:100,high:120,low:90,close:110,volume:500});
const entry=(i,role,have,listed=dates[0])=>({instrument:i,role,active:true,bars:have.map(d=>bar(i,d)),listingEvidence:{instrumentId:i.id,date:listed,reviewed:true,source:'https://example.invalid/synthetic'}});
const entries=[entry(kr,'held',[dates[0]]),entry(krNew,'new',[],dates[1]),entry(us,'held',[dates[0]]),entry(usNew,'new',[],dates[1]),entry(risk,'risk_watch',[dates[0]])];
const calendar=market=>({market,verified:true,actualSessionsConfirmed:true,sessions:dates,expectedDate:dates.at(-1)});
const sample=(used,at=now)=>({scope,verified:true,at,usedBytes:used,capacityBytes:1000});
const quota=(profile,remaining=10)=>({profile,verifiedFree:true,rateLimited:false,remaining,observedAt:now});
const cache=(id,bytes,age,extra={})=>({id,bytes,kind:'derived_cache',disposable:true,rebuildableWithoutRequests:true,dependenciesVerified:true,protected:false,pinned:false,active:false,createdAt:now-age*DAY,lastUsedAt:now-age*DAY,...extra});
const manifest={scope,revision:'r1',entries:[cache('old-cache',180,90),cache('newer-cache',100,60),cache('raw-KR',100,120,{kind:'ohlcv'}),cache('raw-US',100,120,{kind:'ohlcv'}),cache('portfolio',100,150,{kind:'investment_record'})]};
const initial={scope,now,samples:[sample(700)],nextBatchBytes:150,entries,calendars:{KR:calendar('KR'),US:calendar('US')},capacity:{KRX:quota('KRX'),US_HISTORY:quota('US_HISTORY')},manifest,storageWriteCostConfirmedFree:true,attemptedKeys:[]};
const krRow=(symbol,date)=>({BAS_DD:date,ISU_SRT_CD:symbol,TDD_OPNPRC:'100',TDD_HGPRC:'120',TDD_LWPRC:'90',TDD_CLSPRC:'110',ACC_TRDVOL:'500'});
const usRow=date=>({date,o:100,h:120,l:90,c:110,v:500});
// This parser is a fixture boundary only: date field deliberately normalized in the synthetic response.
// Production US response timestamps, pagination, entitlements and provenance require a separate verified adapter.
function fixtureUS(job,payload){
 if(payload?.symbol!==job.symbol||payload.next_page_token!==null||!Array.isArray(payload.bars))return [];
 const allowed=new Set(job.missingDates),seen=new Set(),out=[];
 for(const b of payload.bars){
  if(!allowed.has(b.date)||seen.has(b.date)||![b.o,b.h,b.l,b.c].every(x=>Number.isFinite(x)&&x>0)||b.h<Math.max(b.o,b.c)||b.l>Math.min(b.o,b.c)||b.h<b.l||!Number.isSafeInteger(b.v)||b.v<0)return [];
  seen.add(b.date);out.push({symbol:job.symbol,market:'US',venue:'US',currency:'USD',date:b.date,open:b.o,high:b.h,low:b.l,close:b.c,volume:b.v,verified:true,priceBasis:'raw'});
 }
 // A partially received single page is not taken as proof of full requested coverage.
 return out;
}
const response=job=>job.profile==='KRX'?{status:200,payload:{OutBlock_1:job.codes.map(c=>krRow(c,job.date))}}:{status:200,payload:{symbol:job.symbol,next_page_token:null,bars:job.missingDates.map(usRow)}};
function rehearse(input,fixture=response){
 const state=structuredClone(input),attempts=[],outcomes=[],alertState=createCollectionAlertState(),gates={};
 for(const profile of ['KRX','US_HISTORY'])if(state.capacity[profile]?.verifiedFree===true)gates[profile]=createResearchRequestGate({profile,confirmedFree:true,requestBudget:researchRequestLimit(profile)});
 // Serial replan immediately before each simulated request; a result cannot authorize the next request.
 let result=coordinateCollection(state);alertState.reportManagement(result.notices);
 for(let i=0;i<100;i++){
  const job=result.recovery.planned[0];if(!job)break;
  const q=state.capacity[job.profile];assert.ok(q.verifiedFree&&q.rateLimited===false&&q.remaining>0);
  gates[job.profile].take(job.provider,job.key.slice(job.provider.length+1));q.remaining--;state.attemptedKeys.push(job.key);attempts.push(job.key);
  let res;try{res=fixture(job);}catch{res={status:0};}
  let rows=[];
  if(res.status===429)q.rateLimited=true;
  if(res.status===200)try{rows=job.profile==='KRX'?parseKrxHistoryDate({venue:job.venue,date:job.date,codes:job.codes,payload:res.payload}).bars:fixtureUS(job,res.payload);}catch{rows=[];}
  for(const b of rows){const m=job.missing.find(x=>x.symbol===b.symbol&&x.date===b.date);assert.ok(m);const e=state.entries.find(x=>x.instrument.id===m.id);assert.ok(e);assert.equal(e.bars.some(x=>x.date===b.date),false);e.bars.push({...b,source:'synthetic fixture only'});}
  // Only local fictional byte accounting: conservative batch estimate remains 150.
  const last=state.samples.at(-1);if(rows.length)state.samples=[...state.samples.slice(0,-1),{...last,usedBytes:last.usedBytes+rows.length*5}];
  outcomes.push({key:job.key,status:res.status,accepted:rows.length});
  result=coordinateCollection(state);alertState.reportManagement(result.notices);
 }
 assert.equal(new Set(attempts).size,attempts.length);assert.equal(result.recovery.planned.length,0);
 return {state,result,attempts,outcomes,notices:alertState.snapshot().notices,realNetworkRequests:0,realStorageWrites:0};
}
// 1. Normal and new listings, grouped KRX request, no duplicate collection.
const normal=rehearse(initial);assert.equal(normal.result.status,'covered');assert.equal(normal.attempts.length,4);assert.ok(normal.result.instruments.every(i=>i.latestPriceDataVerified));assert.equal(normal.outcomes.find(o=>o.key.startsWith('KRX:')).accepted,2);assert.equal(normal.state.entries.find(e=>e.instrument.id===krNew.id).bars.length,1);assert.equal(normal.realNetworkRequests,0);assert.equal(normal.realStorageWrites,0);
assert.equal(rehearse(normal.state).attempts.length,0);
// 2. An actual simulated 429 blocks only that provider, even when its sole missing key was attempted.
const limited=rehearse({...initial,entries:[entry(kr,'held',[dates[0]]),entry(us,'held',[dates[0]])]},job=>job.profile==='US_HISTORY'?{status:429}:response(job));
assert.equal(limited.attempts.length,2);assert.ok(limited.notices.some(n=>n.source==='RECOVERY_US'&&n.reason==='rate_limited'));assert.ok(limited.result.instruments.find(i=>i.id===kr.id).latestPriceDataVerified);assert.ok(!limited.result.instruments.find(i=>i.id===us.id).latestPriceDataVerified);
const many429=rehearse(initial,job=>job.profile==='US_HISTORY'?{status:429}:response(job));assert.equal(many429.attempts.filter(k=>k.startsWith('ALPACA:')).length,1);assert.ok(many429.attempts.some(k=>k.startsWith('KRX:')));
// 3. Request budget and unverified storage cost block; no deletion to solve an API limit.
const zero=rehearse({...initial,samples:[sample(950)],capacity:{KRX:quota('KRX',0),US_HISTORY:quota('US_HISTORY',0)}});assert.equal(zero.attempts.length,0);assert.equal(zero.result.cleanup,null);assert.ok(zero.notices.some(n=>n.reason==='request_budget_exhausted'));
assert.equal(rehearse({...initial,storageWriteCostConfirmedFree:false}).attempts.length,0);
// 4. Storage full, protected raw records, explicit approval, stale plan, fresh remeasurement.
const full={...initial,samples:[sample(950)]};
const blocked=rehearse(full);assert.equal(blocked.attempts.length,0);assert.deepEqual(blocked.result.cleanup.proposedIds,['old-cache']);
const retentionInput={cause:'storage_capacity',storage:{verified:true,usedBytes:950,capacityBytes:1000,incomingBytes:150},manifest,now};
const proposed=planStorageRetention(retentionInput);
assert.equal(simulateStorageCleanup({input:retentionInput,plan:proposed}).applied,false);
assert.equal(simulateStorageCleanup({input:{...retentionInput,manifest:{...manifest,revision:'r2'}},plan:proposed,confirmed:true}).applied,false);
const clean=simulateStorageCleanup({input:retentionInput,plan:proposed,confirmed:true});assert.deepEqual(clean.removedIds,['old-cache']);assert.ok(clean.remainingEntries.some(r=>r.id==='portfolio'));assert.ok(clean.remainingEntries.some(r=>r.id==='raw-KR'));assert.ok(clean.remainingEntries.some(r=>r.id==='raw-US'));
const changed={...full,manifest:{...manifest,revision:'r2',entries:clean.remainingEntries}};assert.equal(rehearse(changed).attempts.length,0);
const remeasured={...changed,now:now+60000,samples:[sample(950),sample(770,now+60000)],capacity:{KRX:{...quota('KRX'),observedAt:now+60000},US_HISTORY:{...quota('US_HISTORY'),observedAt:now+60000}}};
assert.equal(rehearse(remeasured).result.status,'covered');
assert.equal(rehearse({...remeasured,samples:[sample(770,now-3600000)]}).attempts.length,0);
const protectedOnly=rehearse({...full,manifest:{...manifest,entries:manifest.entries.filter(r=>r.kind!=='derived_cache')}});assert.equal(protectedOnly.result.cleanup.status,'blocked');assert.equal(protectedOnly.attempts.length,0);
// 5. Partial KR response, invalid US payload, pagination and transport failure: no retries during this run.
const partial=rehearse(initial,job=>job.profile==='KRX'?{status:200,payload:{OutBlock_1:[krRow('005930',job.date)]}}:job.symbol==='SCHD'?{status:200,payload:{symbol:'WRONG',next_page_token:null,bars:job.missingDates.map(usRow)}}:job.symbol==='NEW'?{status:200,payload:{symbol:job.symbol,next_page_token:'fixture-next',bars:job.missingDates.map(usRow)}}:(()=>{throw Error('synthetic outage');})());
assert.equal(partial.attempts.length,4);assert.ok(partial.result.instruments.find(i=>i.id===kr.id).latestPriceDataVerified);assert.ok(!partial.result.instruments.find(i=>i.id===krNew.id).latestPriceDataVerified);assert.ok(partial.result.instruments.filter(i=>i.id.startsWith('US:')).every(i=>!i.latestPriceDataVerified));assert.ok(partial.notices.some(n=>n.reason==='data_incomplete'));
assert.equal(rehearse(partial.state).attempts.length,0);
assert.equal(initial.entries.find(e=>e.instrument.id===kr.id).bars.length,1);
console.log('PASS six synthetic operational scenarios: normal/new, provider 429, cost/quota, cleanup & remeasure, incomplete/invalid responses, no repeat collection; zero real API calls or writes');
