import assert from 'node:assert/strict';
import vm from 'node:vm';
import fs from 'node:fs/promises';
const source=await fs.readFile(new URL('../unattended-orders.js',import.meta.url),'utf8');
const initial={'isa-unattended-order-plan-v1':JSON.stringify({usSchdDaily:0,usAgncDaily:0,usSpymDaily:0}),'isa-rules':JSON.stringify({capMode:'manual',robotCap:9123,trBase:30000}),'isa-unattended-order-status-v1':JSON.stringify({cony:{status:'paused'}})};
function run(readonly){
 const data=new Map(Object.entries(initial));let writes=0,history=0;
 const window={location:{hash:'#toss-collection=2026-11-01;schd:running;agnc:running;spym:running;cony:running'},history:{replaceState(){history++}}};
 vm.runInNewContext(source,{window,document:{documentElement:{dataset:{v17Readonly:String(readonly)}}},localStorage:{getItem:k=>data.get(k)??null,setItem(k,v){writes++;data.set(k,v)}}});
 const api=window.ISA_ORDER_PLAN;
 assert.equal(api.rules().robot,9123);assert.equal(api.rules().trPrice,28500);
 if(readonly){assert.equal(api.tossDailyKrw('schd'),0);assert.equal(api.importTossConfirmation(),null);api.rows();api.budget();assert.equal(writes,0);assert.equal(history,0);assert.deepEqual(Object.fromEntries(data),initial);}
 else {assert.equal(api.tossDailyKrw('schd'),4000);assert.equal(writes,2);}
}
run(true);run(false);
console.log('PASS readonly order plan preserves all storage and legacy migration remains active');
