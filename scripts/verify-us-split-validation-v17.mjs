import assert from 'node:assert/strict';
import {validateSplitHistory as validate} from '../us-split-validation-v17.mjs';
const bars=Array.from({length:40},(_,i)=>({date:new Date(Date.UTC(2026,8,1+i)).toISOString().slice(0,10).replaceAll('-',''),close:100,volume:1000}));
const expected=bars.at(-1).date;
for(const factor of [0.1,10,1]){
 const raw=bars.map((b,i)=>({...b,close:i<39?b.close*factor:b.close,volume:i<39?b.volume/factor:b.volume}));
 const result=validate(raw,bars,expected);
 assert.equal(result.ok,true);
 assert.equal(result.close,100);
 assert.deepEqual(result.bars,bars);
}
assert.equal(validate(bars,bars.slice(1),expected).ok,false);
assert.equal(validate(bars,bars,'20261130').ok,false);
assert.equal(validate(bars,bars.map((b,i)=>i===39?{...b,close:101}:b),expected).ok,false);
assert.equal(validate(bars,bars.map((b,i)=>i===20?{...b,volume:-1}:b),expected).ok,false);
assert.equal(validate(bars,bars.map((b,i)=>i===20?{...b,date:bars[19].date}:b),expected).ok,false);
console.log('PASS split history pairing and raw valuation preservation');
