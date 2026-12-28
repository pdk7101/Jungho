import assert from 'node:assert/strict';
import {extractKRXFields as run} from '../research/history-krx-fields.mjs';
const row={ISU_CD:'0167B0',BAS_DD:'20261224',TDD_CLSPRC:'10,000',CMPPREVDD_PRC:'0',FLUC_RT:'0.00',LIST_SHRS:'1,000'};
const input={row,symbol:row.ISU_CD,date:row.BAS_DD};
assert.equal(run(input).status,'FIELDS_READY');assert.equal(run(input).rate,0);assert.equal(run(input).verified,false);
for(const v of ['',null,'-', '1,2'])assert.equal(run({...input,row:{...row,FLUC_RT:v}}).status,'WAIT');
assert.equal(run({...input,row:{...row,CMPPREVDD_PRC:'-50',FLUC_RT:'-0.50'}}).change,-50);
assert.equal(run({...input,date:'20261223'}).reason,'IDENTITY');console.log('KRX fields checks passed');
