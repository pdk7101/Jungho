import assert from 'node:assert/strict';
import {addHolding} from '../instrument-registry.mjs';
import {registryTechnicalDirection} from '../research/registry-technical-direction.mjs';
let state={catalog:{},holdings:{}};
for(const symbol of ['CONY','SPCX','NEW'])state=addHolding(state,'toss-us',{market:'US',venue:'US',symbol,name:'Synthetic '+symbol});
const dates=Array.from({length:252},(_,i)=>new Date(Date.UTC(2025,0,1+i)).toISOString().slice(0,10).replaceAll('-',''));
const classification={},history={};
for(const id of Object.keys(state.catalog)){
 classification[id]={instrumentId:id,verified:true,source:'synthetic fixture only',type:id.endsWith('CONY')?'highRiskIncome':'specialTheme'};
 history[id]={instrumentId:id,market:'US',adjustment:'split-adjusted',evidenceConfirmed:true,expected:dates.at(-1),verifiedSessions:dates,bars:dates.map(date=>({date,open:100,close:100,high:100.5,low:99.5,volume:100}))};
}
const input={state,registryConfirmed:true,classification,history};
const before=JSON.stringify(input),run=(extra={})=>registryTechnicalDirection({...input,...extra});
const result=run();assert.equal(result.items.length,3);assert.ok(result.items.every(x=>x.direction==='BUY'&&x.researchOnly));assert.deepEqual(result.orders,[]);
assert.deepEqual(run({paused:true,cap:0}),result);
assert.equal(run({registryConfirmed:false}).items.length,0);
const id='US:US:SPCX';
assert.equal(run({classification:{...classification,[id]:{...classification[id],verified:false}}}).items.find(x=>x.instrumentId===id).reason,'TYPE_UNCONFIRMED');
assert.equal(run({history:{...history,[id]:{...history[id],instrumentId:'US:US:CONY'}}}).items.find(x=>x.instrumentId===id).reason,'HISTORY_UNCONFIRMED');
assert.equal(run({history:{...history,[id]:{...history[id],adjustment:'raw'}}}).items.find(x=>x.instrumentId===id).reason,'HISTORY_UNCONFIRMED');
assert.equal(JSON.stringify(input),before);
console.log('PASS: synthetic CONY/SPCX/new routing, policy independence, evidence rejection and immutability');
