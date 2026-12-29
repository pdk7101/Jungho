import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {reviewUSHistoryEvidence as review,prepareUSBacktestFrame as prep} from '../research/backtest-us-evidence-frame.mjs';
import {buildUSBacktestPeriod as build,simulateUSResearchPeriod as simulate} from '../research/backtest-us-evidence-period.mjs';
// Synthetic consecutive calendar dates, not real trading sessions, prices, FX or rights.
const dates=Array.from({length:256},(_,i)=>new Date(Date.UTC(2026,0,1+i)).toISOString().slice(0,10));
const symbol='TEST',provider='fixture-price',fxProvider='fixture-fx';
const rights=[provider,fxProvider].flatMap(provider=>['personal-analysis','storage','derived-data'].map(scope=>({provider,scope,allowed:true,reviewed:true,evidenceRef:'fixture',validFrom:'2026-01-01T00:00:00Z',validUntil:'2027-01-01T00:00:00Z'})));
const make=(sessions,edit=()=>{})=>{
 const rows=sessions.map(date=>({market:'US',symbol,date,mode:'synthetic',verified:true,provider,source:'fixture price',priceEvidenceRef:'fixture',
  rawClose:10,adjustedClose:10,adjustmentBasis:'split-only',adjustmentVintageVerified:true,adjustmentEvidenceRef:'fixture',
  closeAt:date+'T20:00:00Z',availableAt:date+'T21:00:00Z',adjustmentAvailableAt:date+'T21:00:00Z',
  fx:date===dates.at(-1)?1100:1000,fxUnit:'KRW_PER_USD',fxDate:date,fxVerified:true,fxAvailableAt:date+'T18:00:00Z',
  fxProvider,fxSource:'fixture fx',fxEvidenceRef:'fixture'}));
 edit(rows);
 const bytes=new TextEncoder().encode(JSON.stringify(rows)),sha256=createHash('sha256').update(bytes).digest('hex');
 return {bytes,manifest:{market:'US',symbol,provider,source:'fixture price',fxProvider,fxSource:'fixture fx',fxUnit:'KRW_PER_USD',reviewed:true,evidenceRef:'fixture',dataMode:'synthetic',sha256},
 calendar:{market:'US',verified:true,evidenceRef:'fixture',sessions},listing:{market:'US',symbol,verified:true,evidenceRef:'fixture',date:dates[0]},
 rights,reviewedAt:new Date('2026-12-29T00:00:00Z'),decisionAt:sessions.at(-1)+'T22:00:00Z'};
};

const windows=Array.from({length:5},(_,i)=>make(dates.slice(i,i+252)));
const decisions=windows.slice(0,4).map((w,i)=>({verified:true,mode:'synthetic',direction:['BUY','HOLD','STOP','BUY'][i],evidenceRef:'fixture',id:'d'+i,symbol,date:dates[251+i],decidedAt:w.decisionAt}));
const sessions=dates.slice(252);
const monthlyPlans=[...new Set(sessions.map(d=>d.slice(0,7)))].map(month=>({month,verified:true,evidenceRef:'fixture',budget:110000,contribution:110000,sessions:sessions.filter(d=>d.startsWith(month))}));
const input={windows,decisions,monthlyPlans,assumptions:{reviewed:true,evidenceRef:'fixture',noCorporateActionsVerified:true,fillModel:'next-session-close',feeBps:0},mode:'synthetic',initialCash:0,conditionsId:'fixture'};
const out=build(input);assert.equal(out.status,'PERIOD_REVIEW_READY');assert.equal(out.frames.length,4);assert.equal(out.frames[1].executionInputs.length,0);assert.equal(out.frames[2].executionInputs.length,0);
assert.equal(out.frames.flatMap(f=>f.events).reduce((s,e)=>s+e.amount,0),110000*monthlyPlans.length);
assert.equal(out.frames[0].allocationInput.rows[0].sessions,monthlyPlans[0].sessions.length);
assert.equal(build({...input,windows:windows.slice(1)}).status,'WAIT');
assert.equal(build({...input,decisions:decisions.map(d=>({...d,id:'duplicate'}))}).status,'WAIT');
assert.equal(build({...input,monthlyPlans:[]}).status,'WAIT');
const result=simulate(input);assert.equal(result.status,'COMPARISON_READY');assert.equal(result.results.length,5);assert.equal(result.executionAuthorized,false);assert.deepEqual(result.orders,[]);
console.log('US consecutive synthetic period checks passed');
