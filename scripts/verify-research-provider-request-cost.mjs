import assert from 'node:assert/strict';
import {instrument} from '../instrument-registry.mjs';
import {providerRequestCost as plan} from '../research/provider-request-cost.mjs';
const sessions=[];for(let d=new Date('2025-01-01T00:00:00Z');sessions.length<300;d.setUTCDate(d.getUTCDate()+1))
 if(d.getUTCDay()%6)sessions.push(d.toISOString().slice(0,10).replaceAll('-',''));
const expected=sessions.at(-1),recent=sessions.slice(-252),now=10000;
const mk=(market,venue,symbol,missing=[],listed=sessions[0])=>{
 const i=instrument({market,venue,symbol,name:'Synthetic fixture'});
 return {instrument:i,expected,calendar:{market,venue,kind:'historical-actual',verified:true,source:'synthetic',sessions},
 listing:{instrumentId:i.id,date:listed,verified:true,source:'synthetic'},
 inventory:{instrumentId:i.id,dates:recent.filter(d=>d>=listed&&!missing.includes(d)),verified:true,source:'synthetic'}};
};
const route={verified:true,source:'synthetic',retryPolicy:'NO_UNRESERVED_RETRIES'};
const routes={KRX:{...route,mode:'VENUE_SESSION',singlePageVerified:true},ALPACA:{...route,
 mode:'SINGLE_SYMBOL_PAIRED_RANGE',maxRangeDays:100,rawPageCap:1,splitPageCap:1,stopAtPageCap:true}};
const quota=(kind,remaining=20,reserve=0)=>({verified:true,source:'synthetic',freeOnly:true,allWindowsVerified:true,
 observedAt:now,validUntil:now+100,maxBatch:20,rateLimited:false,windows:[{kind,remaining,reserve,resetAt:now+1000}]});
const quotas={KRX:quota('day'),ALPACA:quota('minute')};
const k1=mk('KR','KRX-ETF','000001',[expected]),k2=mk('KR','KRX-ETF','000002',[expected]),k3=mk('KR','KOSPI','000003',[expected]);
const u=mk('US','US','TEST',recent.slice(-40)),v=mk('US','US','OTHER',[expected]);
let n=0;
function test(instruments,patch,verify){
 const input={now,instruments,routes,quotas,...patch},before=JSON.stringify(input),r=plan(input);
 assert.equal(JSON.stringify(input),before);assert.equal(r.execute,false);assert.deepEqual(r.orders,[]);assert.deepEqual(r.deletions,[]);
 assert.equal(r.reservedCalls,r.plan.reduce((s,x)=>s+x.reservedCalls,0));
 verify(r);n++;return r;
}
const stat=(status,reason)=>r=>{assert.equal(r.status,status);assert.equal(r.reason,reason);};
const calls=(c,b)=>r=>{assert.equal(r.reservedCalls,c);assert.equal(r.plan.reduce((s,x)=>s+x.targetBars,0),b);};
test([k1,k2],{},r=>{calls(1,2)(r);assert.equal(r.plan[0].ids.length,2);});
test([k1,k2,k3],{},calls(2,3));
test([mk('KR','KRX-ETF','000001',recent.slice(-2))],{},calls(2,2));
test([u],{},r=>{calls(2,40)(r);assert.equal(r.plan[0].pageCaps.raw,1);assert.equal(r.plan[0].pageCaps.split,1);});
test([u,v],{},calls(4,41));
test([k1,k2,u],{},calls(3,42));
test([u],{routes:{...routes,ALPACA:{...routes.ALPACA,rawPageCap:2,splitPageCap:3}}},calls(5,40));
test([u],{routes:{...routes,ALPACA:{...routes.ALPACA,maxRangeDays:10}}},r=>{assert(r.plan.length>1);assert(r.plan.every(x=>x.rangeDays<=10));assert.equal(r.plan.reduce((s,x)=>s+x.targetBars,0),40);});
test([mk('US','US','TEST',[recent[0],expected])],{},calls(4,2));
test([mk('US','US','TEST',[recent.at(-3),expected])],{},r=>{calls(2,2)(r);assert.deepEqual(r.plan[0].dates,[recent.at(-3),expected]);});
test([u],{quotas:{...quotas,ALPACA:quota('minute',1)}},r=>{calls(0,0)(r);assert.equal(r.providers[1].reason,'PAIR_OR_BATCH_TOO_LARGE');});
test([u,v],{quotas:{...quotas,ALPACA:quota('minute',5,3)}},r=>{calls(2,41-r.providers[1].deferredBars)(r);assert.equal(r.providers[1].deferredBars>0,true);});
test([k1,k3],{quotas:{...quotas,KRX:quota('day',1)}},calls(1,1));
test([k1,u],{quotas:{...quotas,KRX:{...quotas.KRX,rateLimited:true}}},r=>{calls(2,40)(r);assert.equal(r.providers[0].reason,'RATE_LIMIT_OR_UNKNOWN');});
test([u],{quotas:{...quotas,ALPACA:{...quotas.ALPACA,windows:[...quotas.ALPACA.windows,{kind:'day',remaining:1,reserve:0,resetAt:now+1000}]}}},calls(0,0));
test([k1],{quotas:{...quotas,KRX:{...quotas.KRX,freeOnly:false}}},calls(0,0));
test([k1],{quotas:{...quotas,KRX:{...quotas.KRX,validUntil:now}}},calls(0,0));
test([k1],{quotas:{...quotas,KRX:{...quotas.KRX,allWindowsVerified:false}}},calls(0,0));
test([k1],{quotas:{...quotas,KRX:quota('minute')}},calls(0,0));
test([k1],{quotas:{...quotas,KRX:{...quotas.KRX,windows:[...quotas.KRX.windows,...quotas.KRX.windows]}}},calls(0,0));
test([u],{routes:{...routes,ALPACA:{...routes.ALPACA,stopAtPageCap:false}}},calls(0,0));
test([u],{routes:{...routes,ALPACA:{...routes.ALPACA,rawPageCap:0}}},calls(0,0));
test([k1],{routes:{...routes,KRX:{...routes.KRX,singlePageVerified:false}}},calls(0,0));
test([u],{routes:{...routes,ALPACA:{...routes.ALPACA,maxRangeDays:101}}},calls(0,0));
test([mk('US','US','TEST',[],recent.at(-40))],{},stat('NO_MISSING','PLAN_ONLY'));
test([mk('US','US','TEST',[expected],recent.at(-40))],{},r=>{calls(2,1)(r);assert.equal(r.items[0].inventoryStatus,'WAIT');});
test([k1,k1],{},stat('WAIT','DUPLICATE_INSTRUMENT'));
test([{...k1,listing:null}],{},stat('WAIT','INVENTORY_LISTING_EVIDENCE'));
test([{...k1,calendar:{...k1.calendar,verified:false}}],{},stat('WAIT','INVENTORY_CALENDAR_EVIDENCE'));
test([{...k1,inventory:{...k1.inventory,dates:[...k1.inventory.dates,'20250104']}}],{},stat('WAIT','INVENTORY_OFF_CALENDAR_DATE'));
test([k1],{now:-1},stat('WAIT','INPUT'));
test([],{},stat('NO_MISSING','PLAN_ONLY'));
console.log('PASS '+n+' synthetic provider request cost cases; plans only');
