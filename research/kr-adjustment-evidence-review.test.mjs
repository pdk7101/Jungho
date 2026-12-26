import assert from 'node:assert/strict';
import {reviewAdjustmentEvidence as review} from './kr-adjustment-evidence-review.mjs';
const base={symbol:'TEST',basis:'raw',actionCoverageConfirmed:true,identityConfirmed:true,factorValidationConfirmed:true,actions:[]};
const a={date:'20261224',factor:0.5,sourceRef:'synthetic'};
const cases=[[base,true],[null,false],[{...base,symbol:''},false],[{...base,basis:'unknown'},false],[{...base,actionCoverageConfirmed:false},false],[{...base,identityConfirmed:false},false],[{...base,factorValidationConfirmed:false},false],[{...base,actions:null},false],[{...base,actions:[a]},false],[{...base,basis:'split-adjusted',actions:[a]},true],[{...base,basis:'split-adjusted',actions:[a,a]},false],[{...base,basis:'split-adjusted',actions:[{...a,factor:0}]},false],[{...base,basis:'split-adjusted',actions:[{...a,sourceRef:''}]},false],[{...base,basis:'split-adjusted',actions:[{...a,date:'bad'}]},false]];
for(const [input,eligible] of cases){const r=review(input);assert.equal(r.eligible,eligible);assert.equal(r.verified,false);}
console.log('14 synthetic adjustment checks passed');
