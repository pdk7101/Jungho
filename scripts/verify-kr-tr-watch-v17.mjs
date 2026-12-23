import assert from 'node:assert/strict';
import {krTRWatch} from '../kr-tr-watch-v17.mjs';
for(const base of [31150,30000,29860,10001])for(const qty of [1,2,3]){
 const target=Math.floor(base*.95/5)*5;
 for(const close of [null,target-5,target,target+5]){
 assert.deepEqual(krTRWatch(base,qty,close),{state:'watch',target,qty,reached:close===null?null:close<=target});
 }
}
for(const base of [null,0,-1,NaN,Infinity,'31150'])assert.equal(krTRWatch(base,1).state,'wait');
for(const qty of [0,-1,1.5,null])assert.equal(krTRWatch(31150,qty).state,'wait');
console.log('PASS 200TR watch price and no automatic buy');
