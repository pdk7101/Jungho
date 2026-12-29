import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {buildKRPortfolioPeriod as build,simulateKRPortfolio as run} from '../research/backtest-kr-portfolio-period.mjs';
const dates=Array.from({length:256},(_,i)=>new Date(Date.UTC(2026,0,30)+(i-252)*86400000).toISOString().slice(0,10));
const provider='fixture';
const rights=['personal-analysis','storage','derived-data'].map(scope=>({provider,scope,allowed:true,reviewed:true,evidenceRef:'fixture',validFrom:'2025-01-01T00:00:00Z',validUntil:'2027-01-01T00:00:00Z'}));
function track(symbol,weightBps,price,directions,mode='synthetic'){
 const windows=Array.from({length:5},(_,i)=>{
  const sessions=dates.slice(i,i+252),rows=sessions.map(d=>({symbol,trade_date:d.replaceAll('-',''),open:price,high:price,low:price,close:price,volume:20}));
  const bytes=new TextEncoder().encode(JSON.stringify(rows)),sha256=createHash('sha256').update(bytes).digest('hex');
  const adjustments=rows.map((r,j)=>({symbol,trade_date:r.trade_date,rawClose:price,adjustedClose:price,basis:'split-only',source:'fixture',provider,evidenceRef:'fixture',verified:true,corporateActionsVerified:true,closeAt:sessions[j]+'T06:30:00Z',rawAvailableAt:sessions[j]+'T08:00:00Z',adjustmentVintageVerified:true,adjustmentAvailableAt:sessions[j]+'T08:00:00Z'}));
  return {bytes,manifest:{reviewed:true,evidenceRef:'fixture',provider,source:'fixture',market:'KR',symbol,sha256,dataMode:mode},calendar:{verified:true,evidenceRef:'fixture',sessions},listing:{verified:true,evidenceRef:'fixture',symbol,date:dates[0]},adjustments,rights,reviewedAt:new Date('2026-12-29T01:00:00Z'),decisionAt:sessions.at(-1)+'T09:00:00Z'};
 });
 const decisions=directions.map((direction,i)=>({verified:true,mode,direction,evidenceRef:'fixture',id:symbol+'-'+i,symbol,date:dates[251+i],decidedAt:windows[i].decisionAt}));
 return {symbol,weightBps,windows,decisions};
}
const a=track('000001',6000,100,['BUY','HOLD','STOP','BUY']),b=track('000002',4000,50,['BUY','BUY','HOLD','STOP']);
const monthlyPlans=[{month:'2026-01',verified:true,evidenceRef:'fixture',budget:10000,contribution:10000,sessions:dates.slice(252,254)},{month:'2026-02',verified:true,evidenceRef:'fixture',budget:5000,contribution:5000,sessions:dates.slice(254,256)}];
const input={universe:[b,a],monthlyPlans,weightsEvidence:{verified:true,evidenceRef:'fixture fixed weights'},mode:'synthetic',initialCash:0,conditionsId:'synthetic only',assumptions:{reviewed:true,evidenceRef:'fixture',noCorporateActionsVerified:true,fillModel:'next-session-close',feeBps:0}};
let count=0;
const deny=(overrides,reason)=>{const r=build({...input,...overrides});assert.equal(r.status,'WAIT');assert.equal(r.reason,reason);assert.equal(r.executionAuthorized,false);count++};
deny({weightsEvidence:{verified:false}},'UNIVERSE_OR_WEIGHTS');
deny({universe:[a,{...b,weightBps:5000}]},'WEIGHT_TOTAL');
deny({universe:[a,a]},'UNIVERSE_OR_WEIGHTS');
deny({universe:[a,{...b,decisions:[{...b.decisions[0],id:a.decisions[0].id},...b.decisions.slice(1)]}]},'DECISION_ID_OR_SYMBOL');
deny({universe:[a,{...b,windows:b.windows.slice(0,-1)}]},'INPUT');
deny({universe:[a,{...b,decisions:[{...b.decisions[0],verified:false},...b.decisions.slice(1)]}]},'DECISION_UNVERIFIED');
const p=build(input);assert.equal(p.status,'PORTFOLIO_PERIOD_READY');assert.deepEqual(p.frames.map(f=>f.events.length),[1,0,1,0]);assert.deepEqual(p.frames.map(f=>f.allocationInput.budget),[10000,10000,5000,5000]);assert.deepEqual(p.frames[0].allocationInput.rows.map(r=>r.weightBps),[6000,4000]);assert.deepEqual(p.frames.map(f=>f.executionInputs.length),[2,1,0,1]);assert.ok(p.valuations.every(v=>v.closeQuotes.length===2&&v.preFlowQuotes.length===2));count++;
const r=run(input);assert.equal(r.status,'COMPARISON_READY');assert.equal(r.results.length,5);assert.ok(r.results.every(x=>x.endingValue===15000));assert.ok(r.details.every(x=>x.fills.length===4));assert.deepEqual(r.orders,[]);assert.equal(r.policyApproved,false);assert.equal(r.executionAuthorized,false);count++;
const reversed=run({...input,universe:[a,b]});assert.deepEqual(reversed,r);count++;
const h={...input,mode:'historical',universe:[track('000001',6000,100,['BUY','HOLD','STOP','BUY'],'historical'),track('000002',4000,50,['BUY','BUY','HOLD','STOP'],'historical')]};assert.equal(run(h).reason,'HISTORICAL_REPLAY_LOCK');count++;
console.log(count+' KR portfolio period checks passed (synthetic fixtures only)');
