import assert from 'node:assert/strict';
import {technicalPolicyReview} from '../research/technical-policy-review.mjs';
const holdingId='toss-us|US:US:CONY';
let count=0;
for(const direction of ['BUY','WAIT','STOP'])for(let mask=0;mask<16;mask++){
 const technical={direction,researchOnly:true,evidenceStatus:'VERIFIED_INPUT'};
 const policy={holdingId,confirmed:true,paused:!!(mask&1),capBlocked:!!(mask&2),scheduleBlocked:!!(mask&4),linkedBlocked:!!(mask&8),sellReview:true};
 const input={technical,holdingId,policy},before=JSON.stringify(input),r=technicalPolicyReview(input);
 assert.deepEqual(r.technical,technical);assert.equal(r.policyStatus,mask?'BLOCKED':'CLEAR');assert.equal(r.reviewStatus,direction!=='BUY'?'TECHNICAL_NOT_BUY':mask?'POLICY_HOLD':'USER_REVIEW');assert.equal(r.sellReview,true);assert.equal(r.orderAuthorized,false);assert.deepEqual(r.orders,[]);assert.equal(JSON.stringify(input),before);count++;
}
const technical={direction:'BUY',researchOnly:true,evidenceStatus:'VERIFIED_INPUT'};
for(const policy of [undefined,{holdingId:'other',confirmed:true},{holdingId,confirmed:true}]){
 const r=technicalPolicyReview({technical,holdingId,policy});assert.equal(r.policyStatus,'UNCONFIRMED');assert.equal(r.reviewStatus,'POLICY_HOLD');assert.equal(r.orderAuthorized,false);count++;
}
assert.equal(technicalPolicyReview({technical:{...technical,evidenceStatus:'UNAVAILABLE'},holdingId}).reviewStatus,'EVIDENCE_UNAVAILABLE');count++;
console.log('PASS: '+count+' synthetic policy separation cases');
