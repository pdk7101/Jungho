import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {reviewUSHistoryEvidence as review,prepareUSBacktestFrame as prep} from '../research/backtest-us-evidence-frame.mjs';
import {fullBacktest} from '../research/backtest-full.mjs';
// Synthetic consecutive calendar dates, not real trading sessions, prices, FX or rights.
const dates=Array.from({length:253},(_,i)=>new Date(Date.UTC(2026,0,1+i)).toISOString().slice(0,10));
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
const signalEvidence=make(dates.slice(0,252)),executionEvidence=make(dates.slice(1));
const decision={verified:true,mode:'synthetic',direction:'BUY',evidenceRef:'fixture signal',id:'test',symbol,date:dates[251],decidedAt:signalEvidence.decisionAt};
const assumptions={reviewed:true,evidenceRef:'fixture assumptions',noCorporateActionsVerified:true,fillModel:'next-session-close',budget:110000,contribution:110000,feeBps:0};
const input={signalEvidence,executionEvidence,decision,assumptions,mode:'synthetic'};
let count=0;
const deny=(e,reason)=>{const r=review(e);assert.equal(r.status,'WAIT');assert.equal(r.reason,reason);assert.equal(r.executionAuthorized,false);count++};
deny({...signalEvidence,manifest:{...signalEvidence.manifest,sha256:'0'.repeat(64)}},'HASH_MISMATCH');
deny({...signalEvidence,rights:rights.filter(r=>r.provider!==fxProvider)},'RIGHTS_UNVERIFIED');
deny(make(dates.slice(0,252),r=>{r.pop()}),'COVERAGE_UNVERIFIED');
deny(make(dates.slice(0,252),r=>{r[0].fxVerified=false}),'FX');
deny(make(dates.slice(0,252),r=>{r[0].fxDate='2025-12-31'}),'FX_OR_CLOSE_SESSION_TIMING');
deny(make(dates.slice(1),r=>{r.at(-1).fxAvailableAt=dates.at(-1)+'T21:00:00Z'}),'FX_OR_CLOSE_SESSION_TIMING');
deny(make(dates.slice(0,252),r=>{r.at(-1).fxAvailableAt=dates[251]+'T23:00:00Z'}),'FUTURE_FX');
deny(make(dates.slice(0,252),r=>{r.at(-1).adjustmentAvailableAt=dates[251]+'T23:00:00Z'}),'ADJUSTMENT_VINTAGE');
deny(make(dates.slice(0,252),r=>{r[0].fxSource='unreviewed'}),'SOURCE_OR_SESSION_MISMATCH');
deny(make(dates.slice(0,252),r=>{r[0].fxUnit='USD_PER_KRW'}),'SOURCE_OR_SESSION_MISMATCH');
deny(make(dates.slice(0,252),r=>{r[0].mode='historical'}),'PRICE_OR_PROVENANCE');
const denyFrame=(overrides,reason)=>{const r=prep({...input,...overrides});assert.equal(r.status,'WAIT');assert.equal(r.reason,reason);assert.equal(r.executionAuthorized,false);count++};
denyFrame({executionEvidence:make(dates.slice(1),r=>{r[0].fx=1001})},'OVERLAP_MISMATCH');
denyFrame({mode:'historical',decision:{...decision,mode:'historical'}},'HISTORY_UNVERIFIED');
denyFrame({decision:{...decision,date:dates[250]}},'SESSION_OR_DECISION');
denyFrame({assumptions:{...assumptions,noCorporateActionsVerified:false}},'ASSUMPTIONS_UNVERIFIED');
const frame=prep(input);assert.equal(frame.status,'FRAME_REVIEW_READY');assert.equal(frame.frame.allocationInput.rows[0].fx,1000);assert.equal(frame.frame.executionInputs[0].execution.fx,1100);assert.equal(frame.valuation.closeQuotes[0].fx,1100);assert.equal(frame.executionAuthorized,false);count++;
for(const direction of ['HOLD','STOP']){const r=prep({...input,decision:{...decision,direction}});assert.equal(r.status,'FRAME_REVIEW_READY');assert.deepEqual(r.frame.executionInputs,[]);count++}
const result=fullBacktest({initialCash:0,frames:[frame.frame],valuations:[frame.valuation],mode:'synthetic',sourceVerified:true,conditionsId:'fixture-only'});
assert.equal(result.status,'COMPARISON_READY');assert.equal(result.mode,'synthetic');assert.equal(result.results.length,5);assert.ok(result.results.every(x=>x.endingValue===110000));assert.equal(result.policyApproved,false);assert.deepEqual(result.orders,[]);count++;
console.log(count+' US price/FX evidence and frame checks passed (synthetic fixtures only)');
