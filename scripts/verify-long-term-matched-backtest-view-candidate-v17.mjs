import assert from 'node:assert/strict';
import {compareRegisteredBacktest as compare,parseMatchedBacktest,auditRegisteredBacktestData} from '../long-term-matched-backtest-view-candidate-v17.mjs';
import {tradingDate} from './us-close-calendar.mjs';
import {completedKRHistoryPhase} from '../dashboard-unified-v17.mjs';
import {resolveResearchInstrument} from '../long-term-instrument-registry-candidate-v17.mjs';
import {paintAccumulationResearch} from '../long-term-accumulation-view-v17.mjs';
const D=86400000,now=Date.parse('2026-12-24T10:00:00Z'),phase=completedKRHistoryPhase(new Date('2026-12-23T09:00:00Z'));
const krDates=phase.sessions,dt=s=>Date.parse(s.slice(0,4)+'-'+s.slice(4,6)+'-'+s.slice(6)+'T00:00:00Z'),source='https://example.invalid/fixture';
function fixture(market,venue,symbol){
 const dates=market==='KR'?krDates:(()=>{const list=[];for(let t=dt(krDates.at(-1));list.length<40;t-=D){const key=new Date(t).toISOString().slice(0,10).replaceAll('-','');if(tradingDate(key))list.unshift(key);}return list;})();
 const id=market+':'+venue+':'+symbol,currency=market==='KR'?'KRW':'USD',row={id,market,venue,symbol,currency,name:symbol,status:'ready',date:dates.at(-1),nextSession:phase.nextSession,band:{lower:90,upper:95,close:95,mean:96,drawdown:-5,recovery:1},series:dates.map(date=>({date,close:100}))};
 const required=resolveResearchInstrument({symbol,instrument:{registered:true,market,currency,symbol,assetType:'ETF'}}).requiredEvidence;
 const bars=dates.map((date,i)=>{const close=i===19?90:i===20?95:100;return {instrumentId:id,date,open:close,close,high:close+1,low:close-1,verified:true};});
 const riskSnapshots=dates.map(date=>({instrumentId:id,date,reviewed:true,reviewedAt:dt(date)-1000,evidence:Object.fromEntries(required.map(key=>[key,{instrumentId:id,verified:true,source,availableAt:dt(date)-2000,observedAt:dt(date)-3000,validUntil:dt(date)+D,status:'clear'}]))}));
 const data={schema:'v17-matched-backtest',instrumentId:id,currency,assetType:'ETF',calendar:{market,verified:true,complete:true,source,sessions:dates},priceSource:source,rawPrices:true,splitFree:true,bars,riskSnapshots,corporateReview:{instrumentId:id,verified:true,complete:true,noCapitalActions:true,distributionsComplete:true,source,from:dates[0],to:dates.at(-1),reviewedAt:now},distributions:[]};
 if(market==='US'){data.fx=[];for(let t=dt(dates[0])-3*D;t<=dt(dates.at(-1));t+=D)data.fx.push({date:new Date(t).toISOString().slice(0,10).replaceAll('-',''),rate:1400,verified:true,vintageVerified:true,source,availableAt:t+D});}
 return {row,data,contributionKRW:10000,thresholds:{minDrawdown:.04,maxDrawdown:.15,minRecovery:.01},feeRate:.001,withholdingRate:.15,wholeShares:false,now};
}
const kr=fixture('KR','KRX-ETF','469070'),dates=krDates,r=compare(kr);
const audit=auditRegisteredBacktestData({row:kr.row,data:kr.data,now});assert.equal(audit.status,'audit_ready');assert.deepEqual(audit.results,[]);assert.equal(audit.actualOrder,false);assert.equal(auditRegisteredBacktestData({row:kr.row,data:{...kr.data,riskSnapshots:[]},now}).reason,'risk_history_required');
assert.equal(r.status,'research_ready');assert.deepEqual(r.results.map(v=>v.basePercent),[100,80,70,60]);assert.equal(r.signals,1);assert.equal(r.eligibleSignals,19);assert.ok(r.results.every(v=>v.invested===dates.length*10000&&v.history[20].shares===0&&v.history[21].shares>0&&v.history[20].value===210000));
assert.ok(r.results.every(v=>v.fees>0&&v.maxDrawdown>=0&&v.cash>=v.reserve));
const changed=structuredClone(kr.data);changed.bars[30].open=1000;changed.bars[30].close=1000;changed.bars[30].high=1001;changed.bars[30].low=999;
const altered=compare({...kr,data:changed});
assert.deepEqual(altered.results.map(v=>v.history.slice(0,30)),r.results.map(v=>v.history.slice(0,30)));
assert.equal(r.actualOrder,false);assert.equal(r.actualQuantity,null);
const data=structuredClone(kr.data);data.riskSnapshots[20].reviewedAt=dt(dates[20])+1;const future=compare({...kr,data});assert.equal(future.signals,0);assert.equal(future.riskCounts.unknown,1);assert.ok(future.results.every(v=>v.history[21].shares===0));assert.equal(future.coverageIncomplete,true);
const high=structuredClone(kr.data);high.riskSnapshots[20].evidence.nav.status='high';assert.equal(compare({...kr,data:high}).riskCounts.high,1);assert.equal(compare({...kr,data:high}).signals,0);
const bad=structuredClone(kr.data);bad.riskSnapshots[20].evidence.nav.availableAt=dt(dates[20])+1;assert.equal(compare({...kr,data:bad}).signals,0);
assert.equal(compare({...kr,data:{...kr.data,riskSnapshots:[]}}).reason,'risk_history_required');
assert.equal(compare({...kr,data:{...kr.data,riskSnapshots:[kr.data.riskSnapshots[0],kr.data.riskSnapshots[0]]}}).reason,'risk_format');
assert.equal(compare({...kr,data:{...kr.data,corporateReview:{...kr.data.corporateReview,distributionsComplete:false}}}).reason,'corporate_required');
assert.equal(compare({...kr,data:{...kr.data,instrumentId:'KR:KOSPI:469070'}}).reason,'dataset_required');
assert.equal(compare({...kr,feeRate:undefined}).reason,'assumptions_required');
const dist={instrumentId:kr.row.id,currency:'KRW',verified:true,source,exDate:dates[23],payDate:dates[25],perShare:2,declaredAt:dt(dates[22])};
const paid=compare({...kr,data:{...kr.data,distributions:[dist]}});
assert.ok(paid.results.every(v=>v.dividends>0&&v.history[23].receivable>0&&v.history[25].receivable===0));
assert.equal(compare({...kr,data:{...kr.data,distributions:[{...dist,declaredAt:dt(dates[24])}]}}).reason,'distribution_required');
const us=fixture('US','US','TEST');
const skipped=structuredClone(us.data);skipped.calendar.sessions.splice(5,1);skipped.bars.splice(5,1);assert.equal(compare({...us,data:skipped}).reason,'calendar_required');assert.equal(compare(us).status,'research_ready');assert.equal(compare(us).referenceFxOnly,true);
const revised=structuredClone(us.data);revised.fx[1].availableAt=now;assert.equal(compare({...us,data:revised}).reason,'fx_required');
assert.equal(compare({...us,data:{...us.data,fx:[]}}).reason,'fx_required');
assert.equal(compare({...kr,wholeShares:true}).status,'research_ready');
assert.throws(()=>parseMatchedBacktest(JSON.stringify({...kr.data,bars:null})));
assert.equal(parseMatchedBacktest(JSON.stringify(kr.data)).instrumentId,kr.row.id);
class Node{constructor(tag){this.tag=tag;this.children=[];this.style={};this.textContent='';this.value='';this.listeners={};}append(x){this.children.push(x);x.parent=this;}setAttribute(){}replaceChildren(){this.children=[];}addEventListener(e,f){this.listeners[e]=f;}querySelector(){return null;}get text(){return this.textContent+' '+this.children.map(n=>n.text).join(' ');}find(fn){if(fn(this))return this;for(const c of this.children){const v=c.find(fn);if(v)return v;}}}
const n=Date.now;Date.now=()=>now;
try{
 const ui={instrumentId:kr.row.id,backtestData:kr.data,conditions:{[kr.row.id]:{testContribution:'10000',testFee:'.1',testTax:'15',testLots:'fraction',minDrawdown:'4',maxDrawdown:'15',minRecovery:'1'}}};
 const panel=paintAccumulationResearch({createElement:t=>new Node(t)},new Node('root'),[kr.row],ui);
 assert.match(panel.text,/비교 실행을 누르세요/);assert.equal(ui.backtestRun,undefined);
 panel.find(n=>n.tag==='button'&&n.textContent==='백테스트 비교 실행').listeners.click();
 assert.equal(ui.backtestRun.result.results.length,4);assert.match(panel.text,/최대 낙폭/);assert.match(panel.text,/400,000/);
}finally{Date.now=n;}
console.log('PASS matched registered backtest: equal cash, 20-day warmup, prior-close signals, historical risk/FX availability, distributions, no future data or orders, explicit UI run');
