import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {historyBudgetDecision,publicHistoryBudget} from '../long-term-history-budget-runtime-candidate-v17.mjs';
import {historyBudgetWarnings} from '../dashboard-unified-v17.mjs';
import {budgetFixture,budgetEnv} from './history-budget-fixture-v17.mjs';
const load=async(file,keys)=>import('data:text/javascript;base64,'+Buffer.from(readFileSync(new URL('../'+file,import.meta.url),'utf8')+'\nexport {'+keys+'};').toString('base64'));
const kr=await load('private-portfolio-sync-worker.js','historyBudgetRuntime,claimHistoryBudget,registeredKRBackfill,cleanupRegisteredRepairMetadata,repairSessions');
const us=await load('private-us-scheduled-worker-v17.js','historyBudgetRuntime,claimHistoryBudget');
const now=Date.parse('2026-12-23T13:00:00Z');
for(const operation of ['KR_BACKFILL','KR_REGISTERED_WRITE','US_DAILY','KR_REPAIR_META_CLEANUP']){
 const f=budgetFixture(operation,now);const cases=[budgetEnv(operation,now),{},budgetEnv(operation,now,{policy:{...f.policy,plan:'workers_paid'}}),budgetEnv(operation,now,{account:{...f.account,observedAt:now-16*60000}}),budgetEnv(operation,now,{account:{...f.account,rowsWritten:99999}}),budgetEnv(operation,now,{account:{...f.account,storageBytes:950000}}),budgetEnv(operation,now,{provider:{...f.provider,rateLimited:true}})];
 for(const env of cases){
  const a=historyBudgetDecision(env,operation,now);
  assert.deepEqual(kr.historyBudgetRuntime.historyBudgetDecision(env,operation,now),a);
  assert.deepEqual(us.historyBudgetRuntime.historyBudgetDecision(env,operation,now),a);
  assert.equal(Object.hasOwn(publicHistoryBudget(a),'reservationId'),false);
 }
 assert.equal(historyBudgetDecision(cases[0],operation,now).eligible,true);
 assert.equal(historyBudgetDecision(cases[1],operation,now).eligible,false);
 assert.equal(historyBudgetDecision(cases[2],operation,now).reason,'free_plan_or_policy_unconfirmed');
 assert.equal(historyBudgetDecision(cases[3],operation,now).reason,'account_usage_unconfirmed');
 assert.equal(historyBudgetDecision(cases[4],operation,now).reason,'usage_budget_exhausted');
 if(operation!=='KR_REPAIR_META_CLEANUP')assert.equal(historyBudgetDecision(cases[5],operation,now).reason,'storage_headroom');
 if(['KR_BACKFILL','US_DAILY'].includes(operation))assert.equal(historyBudgetDecision(cases[6],operation,now).reason,'rate_limited');
}
const sessions=kr.repairSessions('20261223');
assert.equal(await kr.registeredKRBackfill({KR_REGISTERED_BACKFILL_AUTHORIZED:'true',KR_HISTORY_BACKFILL_AUTHORIZED:'true',KR_HISTORY_SCHEDULED_AUTHORIZED:'true',DB:{prepare(){throw Error('no DB access')}}},{instruments:[]},'20261223',sessions,now),'measurement_unconfirmed');
const sql=new DatabaseSync(':memory:');
const db={prepare(query){const p=sql.prepare(query);const wrap=args=>({bind(...a){return wrap(a)},async run(){return {meta:{changes:Number(p.run(...args).changes)}}},async all(){return {results:p.all(...args)}}});return wrap([])}};
const env={DB:db,...budgetEnv('US_DAILY',now)};
const review=us.historyBudgetRuntime.historyBudgetDecision(env,'US_DAILY',now);
assert.deepEqual((await Promise.all([us.claimHistoryBudget(env,review,now),us.claimHistoryBudget(env,review,now)])).sort(),[false,true]);
const cleanup={DB:db,KR_REGISTERED_REPAIR_CLEANUP_AUTHORIZED:'true',...budgetEnv('KR_REPAIR_META_CLEANUP',now)};
await db.prepare('CREATE TABLE kr_registered_repair_attempt_v17(day TEXT PRIMARY KEY,venue TEXT,trade_date TEXT)').run();
await db.prepare('CREATE TABLE kr_registered_history_v17(id TEXT)').run();
await db.prepare("INSERT INTO kr_registered_history_v17 VALUES('protected')").run();
for(let n=1;n<=35;n++){const day=new Date(now-(150+n)*86400000).toISOString().slice(0,10).replaceAll('-','');await db.prepare('INSERT INTO kr_registered_repair_attempt_v17 VALUES(?,?,?)').bind(day,'KOSPI',day).run();}
await db.prepare("INSERT INTO kr_registered_repair_attempt_v17 VALUES('20261222','KOSPI','20261222')").run();
assert.equal(await kr.cleanupRegisteredRepairMetadata(cleanup,now,'rate_limited'),'not_authorized');
assert.equal(await kr.cleanupRegisteredRepairMetadata(cleanup,now,'storage_headroom'),'not_authorized');
assert.equal(await kr.cleanupRegisteredRepairMetadata(cleanup,now,'storage_capacity'),'remeasure_required');
assert.equal(sql.prepare('SELECT COUNT(*) n FROM kr_registered_repair_attempt_v17').get().n,6);
assert.equal(sql.prepare("SELECT COUNT(*) n FROM kr_registered_repair_attempt_v17 WHERE day='20261222'").get().n,1);
assert.equal(sql.prepare('SELECT COUNT(*) n FROM kr_registered_history_v17').get().n,1);
assert.equal(await kr.cleanupRegisteredRepairMetadata(cleanup,now,'storage_capacity'),'reservation_used');
// UI accepts only the expected authenticated cache envelopes, not arbitrary display text.
const history={schema:'kr-history-cache-v17',cachedOnly:true,collectionBudget:[{operation:'KR_BACKFILL',eligible:false,reason:'storage_capacity'}]};
const daily={schema:'us-private-daily-v17',cachedOnly:true,collectionBudget:[{operation:'US_DAILY',eligible:false,reason:'rate_limited'}]};
assert.deepEqual(historyBudgetWarnings(history,daily),['국내 누락 일봉 수집 보류: 저장 공간 부족 · 기존 자료 보존','미국 확정 일봉 수집 보류: 공급처 요청 제한 · 기존 자료 보존']);
assert.deepEqual(historyBudgetWarnings({...history,cachedOnly:false},null),[]);
// Ensure the US scheduler really exits before registry/provider access when guard is enabled.
const realNow=Date.now;Date.now=()=>Date.parse('2026-12-23T22:00:00Z');try{
 let scheduled=[];await us.default.scheduled({}, {DB:{prepare(){throw Error('unexpected DB')}},US_DAILY_AUTHORIZED:'true',ALPACA_API_KEY:'fixture',ALPACA_SECRET_KEY:'fixture',V17_HISTORY_BUDGET_GUARD:'true'},{waitUntil:p=>scheduled.push(p)});await Promise.all(scheduled);assert.equal(scheduled.length,1);
}finally{Date.now=realNow;}
console.log('PASS history budget runtime: KR/US parity, stale/paid/quota/provider blocks, reservation concurrency, bounded metadata cleanup, protected raw history, status alerts, US schedule guard');
