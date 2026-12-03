import assert from 'node:assert/strict';
import {krLinkedClosePlan} from '../kr-linked-close-plan-v17.mjs';
const buy={confirmed:true,bar:{close:9000,low20:8500,high20:10500,trend:{ma5:9100,ma20:9500,maRising:false}},cap:9500,basis:{qty:2,avgKRW:9400},graph:{level:'neutral'}};
const inputs={buy,stop:{...buy,cap:8999},wait:{...buy,confirmed:false}};
for(const r of Object.keys(inputs))for(const s of Object.keys(inputs))for(const t of Object.keys(inputs)){
 const {rows}=krLinkedClosePlan({robot:inputs[r],space:inputs[s],sol:inputs[t],reitReady:true});
 const known=r!=='wait'&&s!=='wait',n=Number(r==='stop')+Number(s==='stop');
 assert.equal(rows.sol.qty,known&&n&&t==='buy'?1:0);
 assert.equal(rows.reit.qty,!known||(n&&t==='wait')?0:n&&t==='stop'?4:n+1);
}
assert.equal(krLinkedClosePlan({robot:buy,space:buy,sol:buy}).rows.reit.type,'wait');
console.log('PASS 27 linked next-session combinations and missing REIT gate');
