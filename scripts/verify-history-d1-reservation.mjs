import assert from 'node:assert/strict';
import {d1Reservation} from '../research/history-d1-reservation.mjs';
let args,sql,calls=0,result={success:true,meta:{changes:1}};
const reserve=d1Reservation({prepare(s){sql=s;calls++;return {bind(...a){args=a;return {run:async()=>result}}}}});
assert.equal(await reserve('window',10),true);
assert.deepEqual(args,[10,'window',10,10]);
assert.match(sql,/capacity-reserved/);
for(const n of [0,-1,101,1.5])assert.equal(await reserve('window',n),false);
assert.equal(calls,1);
for(const x of [{success:true,meta:{changes:0}},{success:false,meta:{changes:1}},{success:true},null]){result=x;assert.equal(await reserve('window',1),false);}
console.log('D1 reservation adapter mock contract passed');
