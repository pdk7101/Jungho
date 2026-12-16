import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const base=readFileSync(new URL('../private-portfolio-sync-batch-history-candidate-v17.js',import.meta.url),'utf8');
const candidate=readFileSync(new URL('../private-portfolio-sync-core-priority-candidate-v17.js',import.meta.url),'utf8');
const block=s=>s.slice(s.indexOf('function autoRepairChoice('),s.indexOf('function scheduledRepairCandidate('));
assert.equal(candidate.replace(block(candidate),block(base)),base,'only repair priority may change');
const load=s=>new Function(s.replace('export default {','const worker={')+'\nreturn {autoRepairChoice,repairSessions,scheduledRepairCandidate,runKRHistoryRepairs,KR_CODES,REPAIR_SYMBOLS,EXTRA_REPAIR_GROUPS};')();
const {autoRepairChoice,repairSessions,scheduledRepairCandidate,runKRHistoryRepairs,KR_CODES,REPAIR_SYMBOLS,EXTRA_REPAIR_GROUPS}=load(candidate);
const expected='20261216',days=repairSessions(expected),prior=days.at(-2);
assert.equal(prior,'20261215');
const all=Object.fromEntries(Object.keys(KR_CODES).map(id=>[id,{source:'KRX 공식 확정 종가',date:'2026-12-16'}]));
const prev=Object.fromEntries(Object.keys(KR_CODES).map(id=>[id,{source:'KRX 공식 확정 종가',date:'2026-12-15'}]));
const stored=REPAIR_SYMBOLS.flatMap(symbol=>days.slice(0,-2).map(trade_date=>({symbol,trade_date})));
assert.equal(stored.length,228);
const complete=REPAIR_SYMBOLS.flatMap(symbol=>days.map(trade_date=>({symbol,trade_date})));
for(const day of ['2026-12-16','2026-12-17','2026-12-18']){
 for(const time of ['07:00','08:30','18:00','20:00','22:00']){
  const stamp=Date.parse(day+'T'+time+':00+09:00');
  for(let offset=0;offset<8;offset++){
   const r=autoRepairChoice(expected,stored,all,stamp,offset);
   assert.equal(r.group,null);assert.deepEqual(r.plan.request,['20261216','20261215']);
   assert.equal(autoRepairChoice(expected,stored,prev,stamp,offset).expected,prior);
   assert.equal(autoRepairChoice(expected,stored,prev,stamp,offset).plan.request[0],prior);
   assert.equal(autoRepairChoice(expected,stored,all,stamp,offset,new Set(['core'])),null);
   const extra=autoRepairChoice(expected,complete,all,stamp,offset);
   assert.ok(Object.hasOwn(EXTRA_REPAIR_GROUPS,extra.group));
  }
 }
}
const inventory=[...complete,...Object.values(EXTRA_REPAIR_GROUPS).flatMap(symbols=>symbols.flatMap(symbol=>days.map(trade_date=>({symbol,trade_date}))))];
assert.equal(autoRepairChoice(expected,inventory,all,Date.parse('2026-12-16T18:00:00+09:00')),null);
assert.equal(scheduledRepairCandidate(Date.parse('2026-12-16T08:30:00+09:00')).expected,prior);
let calls=0;
const stop=await runKRHistoryRepairs({KR_EXTRA_HISTORY_AUTHORIZED:'true'},expected,days,Date.parse('2026-12-16T18:00:00+09:00'),async()=>{calls++;return {status:'stop',group:'core',advance:1,accepted:0}},()=>0);
assert.equal(calls,1);assert.equal(stop.accepted,0);
console.log('PASS 228/240 core priority at every existing slot, prior-date guard, extra repair resumption, provider stop and byte-for-byte unrelated code preservation');
