import assert from 'node:assert/strict';
import {compatibleReview as run} from '../research/history-krx-compatible-review.mjs';
const previous={ISU_SRT_CD:'A0167B0',BAS_DD:'2026-12-23',TDD_CLSPRC:'100',CMPPREVDD_PRC:'0',FLUC_RT:'0',LIST_SHRS:'1000'};
const current={...previous,BAS_DD:'2026-12-24',TDD_CLSPRC:'50',LIST_SHRS:'2000'};
const input={previous,current,symbol:'0167B0',previousDate:'20261223',currentDate:'20261224',sourceVerified:true,adjacentVerified:true,rateTolerance:0.01};
assert.equal(run(input).status,'REVIEW_REQUIRED');assert.equal(run(input).sharesChanged,true);assert.equal(run(input).backtestReady,false);
assert.equal(run({...input,sourceVerified:false}).reason,'SOURCE');
assert.equal(run({...input,current:{...current,SRT_CD:'005930'}}).reason,'FIELDS');
assert.equal(run({...input,adjacentVerified:false}).status,'WAIT');
