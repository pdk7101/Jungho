import assert from 'node:assert/strict';
import {rehearseOrderPrice as run} from '../long-term-order-price-candidate-v17.mjs';
import {accumulationResearchRows,paintAccumulationResearch} from '../long-term-accumulation-view-v17.mjs';
import {completedKRHistoryPhase} from '../dashboard-unified-v17.mjs';
import {tradingDate,closeContext} from './us-close-calendar.mjs';
import {resolveResearchInstrument} from '../long-term-instrument-registry-candidate-v17.mjs';
const now=Date.parse('2026-12-23T09:00:00Z'),phase=completedKRHistoryPhase(new Date(now));
const fixture=(market,venue,symbol,dates,cap)=>{
 const id=market+':'+venue+':'+symbol,currency=market==='KR'?'KRW':'USD';
 const raw={id,market,venue,symbol,currency,date:dates.at(-1),status:'ready',series:dates.map((date,n)=>({date,close:n===39?cap:n===38?cap*.99:cap/0.95}))};
 const [row]=accumulationResearchRows({[market==='KR'?'krRows':'usRows']:[raw],krPhase:phase,now});
 const keys=resolveResearchInstrument({symbol,instrument:{registered:true,market,currency,symbol,assetType:'ETF'}}).requiredEvidence;
 const source='https://example.invalid/fixture';
 const review={schema:'v17-instrument-risk-review',instrumentId:id,reviewed:true,reviewedAt:now-1000,assetType:'ETF',evidence:Object.fromEntries(keys.map(k=>[k,{instrumentId:id,verified:true,source,status:'clear',observedAt:now-2000,validUntil:now+1000}])),corporateActionReview:{instrumentId:id,verified:true,noPriceDistortingEvent:true,source,from:dates[0],through:row.date,checkedNextSession:row.nextSession,reviewedAt:now}};
 const meta={reviewed:true,source,observedAt:now-1000,validUntil:now+1000,session:row.nextSession};
 const executionReview={schema:'v17-execution-review',instrumentId:id,accountAlias:'test-account',broker:'KIWOOM',currency,session:row.nextSession,wholeShareLimitReservationSupported:true,tick:{...meta,bands:[{fromU:0,toU:1000000000,tickU:market==='KR'?50000:100}]},fee:{...meta,conservativeAllInUpperBound:true,rateBps:25,fixedKRW:10},fx:market==='US'?{...meta,conservativeUpperBound:true,krwPerUsdU:14000000}:null};
 return {now,opportunityInput:{row,review,budgetKRW:100000,basePercent:70,cap,thresholds:{minDrawdown:.04,maxDrawdown:.1,minRecovery:.005}},accountAlias:'test-account',quantity:2,executionReview};
};
const kr=fixture('KR','KRX-ETF','469070',phase.sessions,9503);
const good=run(kr);assert.equal(good.status,'simulation_ready');assert.deepEqual(good.estimate,{limitNative:9500,currency:'KRW',requestedQuantity:2,grossKRW:19000,feeUpperKRW:58,totalUpperKRW:19058,hypotheticalBudgetKRW:100000,remainingKRW:80942});
const end=closeContext(new Date(now)).expected,dates=[];for(let d=new Date(end.slice(0,4)+'-'+end.slice(4,6)+'-'+end.slice(6)+'T12:00:00Z');dates.length<40;d.setUTCDate(d.getUTCDate()-1)){const s=d.toISOString().slice(0,10).replaceAll('-','');if(tradingDate(s))dates.unshift(s);}
const us=fixture('US','US','TEST',dates,12.347);const usd=run(us);assert.equal(usd.status,'simulation_ready');assert.equal(usd.estimate.limitNative,12.34);assert.equal(usd.estimate.grossKRW,34552);assert.equal(usd.estimate.totalUpperKRW,34649);
const cases=[
 [{...kr,quantity:1.5},'account_quantity_required'],
 [{...kr,accountAlias:'other'},'execution_review_required'],
 [{...kr,executionReview:{...kr.executionReview,session:'20270101'}},'execution_review_required'],
 [{...kr,executionReview:{...kr.executionReview,wholeShareLimitReservationSupported:false}},'execution_review_required'],
 [{...kr,executionReview:{...kr.executionReview,tick:{...kr.executionReview.tick,observedAt:now-86400001}}},'tick_review_required'],
 [{...kr,executionReview:{...kr.executionReview,tick:{...kr.executionReview.tick,bands:[{fromU:0,toU:100000000,tickU:50000},{fromU:100050000,toU:200000000,tickU:50000}]}}},'tick_review_required'],
 [{...kr,executionReview:{...kr.executionReview,fee:{...kr.executionReview.fee,conservativeAllInUpperBound:false}}},'fee_review_required'],
 [{...us,executionReview:{...us.executionReview,fx:null}},'fx_review_required'],
 [{...kr,quantity:1000},'hypothetical_budget_insufficient'],
 [{...kr,opportunityInput:{...kr.opportunityInput,review:null}},'risk_review_required'],
 [{...kr,opportunityInput:{...kr.opportunityInput,cap:kr.opportunityInput.row.band.lower+.01},executionReview:{...kr.executionReview,tick:{...kr.executionReview.tick,bands:[{fromU:0,toU:1000000000,tickU:1000000}]}}},'no_tick_in_observation'],
 [{...kr,quantity:Number.MAX_SAFE_INTEGER},'amount_overflow']
];
for(const [input,reason] of cases){const result=run(input);assert.equal(result.reason,reason);assert.equal(result.estimate,null);assert.equal(result.actualOrder,false);assert.equal(result.actualOrderPrice,null);assert.equal(result.actualQuantity,null);}
for(const r of [good,usd]){assert.equal(r.actualOrder,false);assert.equal(r.actualOrderPrice,null);assert.equal(r.actualQuantity,null);assert.equal(r.simulationOnly,true);}
// Verify the UI consumes the same inputs, scoped by alias, without enabling execution.
class Node{
 constructor(tag){this.tag=tag;this.children=[];this.style={};this.textContent='';this.value='';this.listeners={};}
 append(x){this.children.push(x);x.parent=this;}setAttribute(){}replaceChildren(){this.children=[];}addEventListener(e,f){this.listeners[e]=f;}
 querySelector(){return null;}get text(){return this.textContent+' '+this.children.map(n=>n.text).join(' ');}
}
const host=new Node('root'),row=kr.opportunityInput.row;
const ui={instrumentId:row.id,budget:'100000',conditions:{[row.id]:{minDrawdown:'4',maxDrawdown:'10',minRecovery:'0.5',cap:'9503',ratio:'70',account:'test-account',quantity:'2'}},riskReviews:{[row.id]:{...kr.opportunityInput.review,executionReviews:[kr.executionReview]}}};
const originalNow=Date.now;Date.now=()=>now;
try{
 const panel=paintAccumulationResearch({createElement:t=>new Node(t)},host,[row],ui);
 assert.match(panel.text,/모의 호가 9,500 KRW/);assert.match(panel.text,/19,058원/);assert.match(panel.text,/주문 아님/);
 ui.riskReviews[row.id].executionReviews.push(kr.executionReview);
 const duplicate=paintAccumulationResearch({createElement:t=>new Node(t)},host,[row],ui);
 assert.match(duplicate.text,/해당 계좌 예약주문 조건 검토 대기/);assert.doesNotMatch(duplicate.text,/모의 호가 9,500/);
}finally{Date.now=originalNow;}
console.log('PASS offline reservation price: market ID/account/session-scoped inputs, exact round down, conservative KRW costs, no missing-input bypass, explicit quantity, no order');
