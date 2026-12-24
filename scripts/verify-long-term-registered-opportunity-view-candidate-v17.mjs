import assert from 'node:assert/strict';
import {evaluateRegisteredOpportunity as evaluate,parseRiskReviews} from '../long-term-registered-opportunity-view-v17.mjs';
import {accumulationResearchRows} from '../long-term-accumulation-view-v17.mjs';
import {completedKRHistoryPhase} from '../dashboard-unified-v17.mjs';
import {resolveResearchInstrument} from '../long-term-instrument-registry-candidate-v17.mjs';
const now=Date.parse('2026-12-23T09:00:00Z'),phase=completedKRHistoryPhase(new Date(now));
const id='KR:KRX-ETF:469070',series=phase.sessions.map((date,n)=>({date,close:n===39?95:n===38?94:100}));
const [row]=accumulationResearchRows({krRows:[{id,market:'KR',venue:'KRX-ETF',symbol:'469070',currency:'KRW',date:phase.expected,status:'ready',series}],krPhase:phase,now});
const keys=resolveResearchInstrument({symbol:row.symbol,instrument:{registered:true,market:'KR',currency:'KRW',symbol:row.symbol,assetType:'ETF'}}).requiredEvidence;
const review={schema:'v17-instrument-risk-review',instrumentId:id,reviewed:true,reviewedAt:now-1000,evidence:Object.fromEntries(keys.map(k=>[k,{instrumentId:id,verified:true,source:'https://example.invalid/review',status:'clear',observedAt:now-2000,validUntil:now+1000}])),corporateActionReview:{instrumentId:id,verified:true,noPriceDistortingEvent:true,source:'https://example.invalid/actions',from:series[0].date,through:row.date,checkedNextSession:row.nextSession,reviewedAt:now}};
const input={row,review,now,thresholds:{minDrawdown:.04,maxDrawdown:.1,minRecovery:.005},budgetKRW:10000,basePercent:70,cap:95};
const ok=evaluate(input);assert.equal(ok.reason,'hypothesis_met');assert.deepEqual(ok.scenario,{baseKRW:7000,extraKRW:3000,unspentKRW:0});assert.equal(ok.referenceCeiling,95);
assert.deepEqual(evaluate({...input,thresholds:{...input.thresholds,minDrawdown:.07}}).scenario,{baseKRW:7000,extraKRW:0,unspentKRW:3000});
for(const [data,reason] of [[{review:null},'risk_review_required'],[{review:{...review,instrumentId:'KR:KOSPI:469070'}},'risk_review_required'],[{review:{...review,reviewedAt:now-31*86400000}},'risk_review_required'],[{review:{...review,corporateActionReview:null}},'corporate_review_required'],[{thresholds:null},'invalid_hypothesis'],[{basePercent:null},'budget_ratio_required'],[{cap:93},'cap_below_observation'],[{row:{...row,band:null}},'price_unconfirmed'],[{row:{...row,excluded:true}},'excluded']]){
 const result=evaluate({...input,...data});assert.equal(result.reason,reason);assert.equal(result.scenario,null);assert.equal(result.actualOrder,false);assert.equal(result.actualQuantity,null);assert.equal(result.actualOrderPrice,null);
}
const high=structuredClone(review);high.evidence[keys[0]].status='high';assert.equal(evaluate({...input,review:high,row:{...row,band:null}}).reason,'risk_high');
const mismatch=structuredClone(review);mismatch.evidence[keys[0]].instrumentId='KR:KOSPI:469070';assert.equal(evaluate({...input,review:mismatch}).risk,'unknown');
const newUS={...row,id:'US:US:TEST',market:'US',venue:'US',symbol:'TEST',currency:'USD'};
assert.equal(evaluate({...input,row:newUS,review:null}).reason,'asset_type_unconfirmed');
const usReview=structuredClone(review);usReview.instrumentId=newUS.id;usReview.assetType='ETF';for(const x of Object.values(usReview.evidence))x.instrumentId=newUS.id;usReview.corporateActionReview.instrumentId=newUS.id;
assert.equal(evaluate({...input,row:newUS,review:usReview}).status,'scenario_ready'); // evaluator consumes the upstream calendar-audited row
assert.equal(evaluate({...input,row:{...newUS,id:'US:US:CONY',symbol:'CONY'},review:null}).reason,'excluded');
const bundle={schema:'v17-risk-review-bundle',reviews:[review]};assert.equal(parseRiskReviews(JSON.stringify(bundle))[id].instrumentId,id);
assert.throws(()=>parseRiskReviews(JSON.stringify({...bundle,reviews:[review,review]})));assert.throws(()=>parseRiskReviews(' '.repeat(65537)));
assert.equal(ok.actualOrder,false);assert.equal(ok.actualQuantity,null);assert.equal(ok.actualOrderPrice,null);
console.log('PASS registered opportunity: scoped reviewed evidence, high-risk priority, action checks, explicit hypotheses, cap, budget, new US asset, no orders and bounded import');
