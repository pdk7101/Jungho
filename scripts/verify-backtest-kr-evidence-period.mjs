import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {buildKRBacktestPeriod as build,simulateKRResearchPeriod as run} from '../research/backtest-kr-evidence-period.mjs';
const dates=Array.from({length:256},(_,i)=>new Date(Date.UTC(2026,0,30)+(i-252)*86400000).toISOString().slice(0,10));
const symbol='000001',provider='fixture';
const rights=['personal-analysis','storage','derived-data'].map(scope=>({provider,scope,allowed:true,reviewed:true,evidenceRef:'fixture',validFrom:'2025-01-01T00:00:00Z',validUntil:'2027-01-01T00:00:00Z'}));
function window(start,mode='synthetic'){
 const sessions=dates.slice(start,start+252),rows=sessions.map(d=>({symbol,trade_date:d.replaceAll('-',''),open:100,high:100,low:100,close:100,volume:20}));
 const bytes=new TextEncoder().encode(JSON.stringify(rows)),sha256=createHash('sha256').update(bytes).digest('hex');
 const adjustments=rows.map((r,i)=>({symbol,trade_date:r.trade_date,rawClose:100,adjustedClose:100,basis:'split-only',source:'fixture',provider,evidenceRef:'fixture',verified:true,corporateActionsVerified:true,closeAt:sessions[i]+'T06:30:00Z',rawAvailableAt:sessions[i]+'T08:00:00Z',adjustmentVintageVerified:true,adjustmentAvailableAt:sessions[i]+'T08:00:00Z'}));
 return {bytes,manifest:{reviewed:true,evidenceRef:'fixture',provider,source:'fixture',market:'KR',symbol,sha256,dataMode:mode},calendar:{verified:true,evidenceRef:'fixture',sessions},listing:{verified:true,evidenceRef:'fixture',symbol,date:dates[0]},adjustments,rights,reviewedAt:new Date('2026-12-29T01:00:00Z'),decisionAt:sessions.at(-1)+'T09:00:00Z'};
}
const windows=Array.from({length:5},(_,i)=>window(i));
const decisions=['BUY','HOLD','STOP','BUY'].map((direction,i)=>({verified:true,mode:'synthetic',direction,evidenceRef:'fixture',id:'s'+i,symbol,date:dates[251+i],decidedAt:windows[i].decisionAt}));
const monthlyPlans=[{month:'2026-01',verified:true,evidenceRef:'fixture schedule',budget:2000,contribution:2000,sessions:dates.slice(252,254)},{month:'2026-02',verified:true,evidenceRef:'fixture schedule',budget:1000,contribution:1000,sessions:dates.slice(254,256)}];
const input={windows,decisions,monthlyPlans,mode:'synthetic',initialCash:0,conditionsId:'synthetic fixture',assumptions:{reviewed:true,evidenceRef:'fixture',noCorporateActionsVerified:true,fillModel:'next-session-close',feeBps:0}};
let count=0;
const deny=(overrides,reason)=>{const r=build({...input,...overrides});assert.equal(r.status,'WAIT');assert.equal(r.reason,reason);assert.equal(r.executionAuthorized,false);count++};
deny({windows:windows.slice(0,-1)},'INPUT');
deny({monthlyPlans:[{...monthlyPlans[0],verified:false},monthlyPlans[1]]},'MONTH_PLAN');
deny({monthlyPlans:[{...monthlyPlans[0],sessions:[...monthlyPlans[0].sessions].reverse()},monthlyPlans[1]]},'MONTH_PLAN_ORDER');
deny({monthlyPlans:monthlyPlans.slice(0,1)},'SCHEDULE_COVERAGE');
deny({decisions:[...decisions.slice(0,3),{...decisions[3],id:decisions[0].id}]},'DECISION_ID');
deny({decisions:[...decisions.slice(0,2),{...decisions[2],verified:false},decisions[3]]},'DECISION_UNVERIFIED');
deny({windows:[windows[0],windows[2],windows[2],windows[3],windows[4]]},'SESSION_OR_DECISION');
const b=build(input);assert.equal(b.status,'PERIOD_REVIEW_READY');assert.deepEqual(b.frames.map(f=>f.allocationInput.rows[0].sessions),[2,1,2,1]);assert.deepEqual(b.frames.map(f=>f.events.length),[1,0,1,0]);assert.deepEqual(b.frames.map(f=>f.executionInputs.length),[1,0,0,1]);count++;
const out=run(input);assert.equal(out.status,'COMPARISON_READY');assert.equal(out.results.length,5);assert.ok(out.results.every(r=>r.endingValue===3000));assert.deepEqual(out.details.map(d=>d.fills.length),[2,2,2,2,2]);assert.equal(out.executionAuthorized,false);assert.equal(out.policyApproved,false);assert.deepEqual(out.orders,[]);count++;
const historical={...input,mode:'historical',windows:Array.from({length:5},(_,i)=>window(i,'historical')),decisions:decisions.map(d=>({...d,mode:'historical'}))};assert.equal(run(historical).reason,'HISTORICAL_REPLAY_LOCK');count++;
console.log(count+' KR period checks passed (synthetic fixtures only)');
