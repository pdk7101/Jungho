import assert from 'node:assert/strict';
import {reviewChecklist,reviewOverview,createReviewDraft,applySelectedReview,exportReviewBundle} from '../long-term-review-management-candidate-v17.mjs';
import {parseRiskReviews,evaluateRegisteredOpportunity} from '../long-term-registered-opportunity-view-v17.mjs';
import {accumulationResearchRows,paintAccumulationResearch} from '../long-term-accumulation-view-v17.mjs';
import {completedKRHistoryPhase} from '../dashboard-unified-v17.mjs';
const now=Date.parse('2026-12-23T09:00:00Z'),D=86400000,phase=completedKRHistoryPhase(new Date(now));
const raw=(symbol,venue)=>({id:'KR:'+venue+':'+symbol,market:'KR',venue,symbol,currency:'KRW',date:phase.expected,status:'ready',series:phase.sessions.map((date,n)=>({date,close:n===39?95:n===38?94:100}))});
const [row,newKR]=accumulationResearchRows({krRows:[raw('469070','KRX-ETF'),raw('123456','KOSDAQ')],krPhase:phase,now});
const newUS={...row,id:'US:US:TEST',market:'US',venue:'US',symbol:'TEST',currency:'USD'};
assert.throws(()=>createReviewDraft(newKR,''));
const draft=createReviewDraft(row,'',{accountAlias:'test-account',broker:'KIWOOM'}),r=parseRiskReviews(draft)[row.id];
assert.equal(r.reviewed,false);assert.ok(Object.values(r.evidence).every(e=>e.verified===false&&e.status===null&&e.source===''));assert.equal(r.corporateActionReview.verified,false);assert.equal(r.executionReviews[0].tick.reviewed,false);
assert.equal(evaluateRegisteredOpportunity({row,review:r,now}).risk,'unknown');assert.equal(reviewChecklist({row,review:r,now}).state,'missing');
assert.ok(parseRiskReviews(createReviewDraft(newKR,'EQUITY'))[newKR.id].evidence.cashFlow);
assert.ok(parseRiskReviews(createReviewDraft(newUS,'ETF',{accountAlias:'test-account',broker:'TOSS'}))[newUS.id].executionReviews[0].fx);
const r2=structuredClone(r),source='https://example.invalid/fixture';
r2.reviewed=true;r2.reviewedAt=now-1000;
for(const e of Object.values(r2.evidence))Object.assign(e,{verified:true,source,observedAt:now-2000,validUntil:now+10*D,status:'clear'});
Object.assign(r2.corporateActionReview,{verified:true,noPriceDistortingEvent:true,source,reviewedAt:now});
assert.equal(reviewChecklist({row,review:r2,now}).state,'current');
assert.equal(reviewChecklist({row,review:r2,now:now+D-1000}).state,'due_soon');
assert.equal(reviewChecklist({row,review:r2,now:now+D+1000}).state,'expired');
const risk=structuredClone(r2);risk.evidence.nav.status='high';assert.equal(reviewChecklist({row,review:risk,now}).state,'high');
const expired=structuredClone(r2);expired.evidence.nav.validUntil=now-1;assert.equal(reviewChecklist({row,review:expired,now}).state,'expired');
const other=structuredClone(r2);other.corporateActionReview.checkedNextSession='20270101';assert.equal(reviewChecklist({row,review:other,now}).state,'missing');
const account=r2.executionReviews[0];Object.assign(account,{wholeShareLimitReservationSupported:true});for(const x of [account.tick,account.fee])Object.assign(x,{reviewed:true,source,observedAt:now-1000,validUntil:now+1000});
assert.equal(reviewChecklist({row,review:r2,now}).execution[0].items[0].state,'due_soon');
assert.equal(reviewChecklist({row,review:r2,now:now+1001}).execution[0].items[0].state,'expired');
const dup=structuredClone(r2);dup.executionReviews.push(account);assert.equal(reviewChecklist({row,review:dup,now}).execution[0].items[0].state,'unconfirmed');
const excluded={...newUS,id:'US:US:CONY',symbol:'CONY'};assert.throws(()=>createReviewDraft(excluded,'ETF'));
const overview=reviewOverview([row,row,newKR,newUS,excluded],{[row.id]:r2},now);
assert.deepEqual(overview.counts,{current:1,due_soon:0,missing:2,expired:0,high:0,excluded:1});
const original={[row.id]:r2};assert.throws(()=>applySelectedReview(draft,newKR,original));assert.equal(original[row.id].reviewed,true);
const merged=applySelectedReview(createReviewDraft(newKR,'EQUITY'),newKR,original);assert.equal(merged[row.id].reviewed,true);assert.equal(merged[newKR.id].reviewed,false);
assert.equal(Object.keys(parseRiskReviews(exportReviewBundle(merged))).length,2);
assert.equal(overview.reviewOnly,true);assert.equal(reviewChecklist({row,review:r2,now}).actualOrder,false);
class Node{
 constructor(tag){this.tag=tag;this.children=[];this.style={};this.textContent='';this.value='';this.listeners={};}
 append(x){this.children.push(x);x.parent=this;}setAttribute(){}replaceChildren(){this.children=[];}addEventListener(e,f){this.listeners[e]=f;}
 querySelector(){return null;}get text(){return this.textContent+' '+this.children.map(n=>n.text).join(' ');}
 find(fn){if(fn(this))return this;for(const c of this.children){const v=c.find(fn);if(v)return v;}}
}
const savedNow=Date.now;Date.now=()=>now;
try{
 const ui={instrumentId:row.id,riskReviews:{[row.id]:r2}},host=new Node('root');
 const panel=paintAccumulationResearch({createElement:t=>new Node(t)},host,[row,newKR],ui);
 assert.match(panel.text,/유효 1종목/);
 const click=label=>panel.find(n=>n.tag==='button'&&n.textContent===label).listeners.click();
 click('미검증 양식 만들기');assert.equal(ui.riskReviews[row.id].reviewed,true);
 assert.equal(parseRiskReviews(panel.find(n=>n.tag==='textarea').value)[row.id].reviewed,false);
 click('선택 종목 자료 교체');assert.equal(ui.riskReviews[row.id].reviewed,false);assert.match(panel.text,/검토 대기 2종목/);
 panel.find(n=>n.tag==='textarea').value=createReviewDraft(newKR,'EQUITY');click('선택 종목 자료 교체');assert.equal(ui.riskReviews[newKR.id],undefined);assert.match(panel.text,/기존 자료 유지/);
}finally{Date.now=savedNow;}
console.log('PASS review management: unverified drafts, expiry/renewal/risks, scoped identity, preserve other records, account freshness and screen editing, no orders');
