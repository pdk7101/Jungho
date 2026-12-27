import assert from 'node:assert/strict';
import {technicalDirection,SIGNAL_COLORS} from '../research/technical-direction.mjs';
const dates=Array.from({length:252},(_,i)=>new Date(Date.UTC(2025,0,1+i)).toISOString().slice(0,10).replaceAll('-',''));
const history=(fn,width=.5)=>({market:'US',expected:dates.at(-1),verifiedSessions:dates,evidenceConfirmed:true,bars:dates.map((date,i)=>{const close=fn(i);return {date,open:close,close,high:close+width,low:close-width,volume:100};})});
const types=['index','growth','dividend','coveredCall','highRiskIncome','mortgageReit','equityReit','specialTheme','equity','bond'];
let count=0;
for(const type of types){
 for(const [h,expected] of [[history(()=>100),'BUY'],[history(i=>100+i),'WAIT'],[history(i=>400-i),'STOP'],[history(()=>100,10),'STOP']]){
  const before=JSON.stringify(h),r=technicalDirection({type,history:h});
  assert.equal(r.direction,expected,type);assert.equal(r.color,SIGNAL_COLORS[expected]);assert.equal(r.date,h.expected);assert.equal(r.evidenceStatus,'VERIFIED_INPUT');assert.deepEqual(r.orders,[]);assert.equal(JSON.stringify(h),before);count++;
 }
 const h=history(()=>100);h.bars.pop();
 const r=technicalDirection({type,history:h});assert.equal(r.direction,'WAIT');assert.equal(r.evidenceStatus,'UNAVAILABLE');assert.equal(r.date,null);assert.equal(r.metrics,null);count++;
}
assert.equal(technicalDirection({type:'unknown',history:history(()=>100)}).reason,'TYPE_UNCONFIRMED');
assert.equal(technicalDirection({type:'index',history:history(()=>100),paused:true,cap:0}).direction,'BUY');
console.log('PASS: '+(count+2)+' synthetic direction cases; no account policy or orders');
