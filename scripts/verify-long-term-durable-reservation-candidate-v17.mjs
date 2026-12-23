import assert from 'node:assert/strict';
import {initializeDurableReservationRehearsal as init,openDurableReservationRehearsal as open} from '../long-term-durable-reservation-candidate-v17.mjs';
import {DatabaseSync} from 'node:sqlite';
import {mkdtempSync,rmSync,existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {instrument} from '../instrument-registry.mjs';
const now=Date.UTC(2026,11,23,6),scope={accountScope:'synthetic-account',databaseScope:'synthetic-db'};
const policy={accountScope:scope.accountScope,plan:'workers_free',reviewed:true,reviewedAt:now,limits:{accountStorageBytes:5000,databaseStorageBytes:1000,rowsReadPerDay:1000,rowsWrittenPerDay:100,workerRequestsPerDay:100,workerCpuMsPerInvocation:10,d1QueriesPerInvocation:50}};
const account={accountScope:scope.accountScope,plan:'workers_free',verified:true,scopeKind:'entire_account',upperBoundIncludesReserved:true,observedAt:now,usageThrough:now,utcDay:'2026-12-23',storageBytes:4500,rowsRead:100,rowsWritten:10,workerRequests:5};
const measurement={...scope,observedAt:now,verified:true,source:'existing_d1_query_meta',usedBytes:780};
const estimate={...scope,action:'collect',reviewedAt:now,conservativeUpperBound:true,storageGrowthBytes:100,rowsRead:10,rowsWritten:10,workerRequests:1,workerCpuMs:5,d1Queries:5};
const auditEstimate={...estimate,action:'reservation_audit',storageGrowthBytes:10,rowsRead:5,rowsWritten:4,workerRequests:1,workerCpuMs:2,d1Queries:4};
const metering={scope,now,policy,account,measurement};
const date='20261222';
const entry=(market,symbol)=>{const i=instrument({market,venue:market==='KR'?'KOSPI':'US',symbol,name:symbol});return {instrument:i,role:'held',active:true,bars:[],listingEvidence:{instrumentId:i.id,date,reviewed:true,source:'https://example.invalid/listing'}};};
const calendar=market=>({market,verified:true,actualSessionsConfirmed:true,sessions:[date],expectedDate:date});
const quota=profile=>({profile,verifiedFree:true,rateLimited:false,remaining:10,observedAt:now});
const collection={entries:[entry('US','SCHD'),entry('US','JEPQ'),entry('KR','005930')],calendars:{KR:calendar('KR'),US:calendar('US')},capacity:{KRX:quota('KRX'),US_HISTORY:quota('US_HISTORY')}};
const keys=['ALPACA:SCHD:'+date+':'+date,'ALPACA:JEPQ:'+date+':'+date,'KRX:KOSPI:'+date];
const baseline={metering,collection};
const run=promisify(execFile);
const thisFile=fileURLToPath(import.meta.url);
if(process.argv[2]==='reserve-child'){
 const [, , ,path,key]=process.argv;
 const ledger=open(path,baseline);
 const result=ledger.reserve({expectedRevision:0,now,jobKey:key,estimate,auditEstimate});
 // Simulate process exit immediately after committed result, without close() or finish().
 console.log(JSON.stringify(result));process.exit(0);
}
if(process.argv[2]==='uncommitted-child'){
 const db=new DatabaseSync(process.argv[3]);
 db.exec('BEGIN IMMEDIATE');
 db.prepare('UPDATE epoch SET revision=99 WHERE id=1').run();
 process.exit(0); // SQLite must discard an uncommitted transaction
}
const dir=mkdtempSync(join(tmpdir(),'v17-durable-'));
const path=n=>join(dir,n+'.reservation-test.sqlite');
const handles=new Set();
const start=(p,b=baseline)=>{const s=init(p,b);handles.add(s);return s;};
const reopen=(p,b=baseline)=>{const s=open(p,b);handles.add(s);return s;};
const close=s=>{s.close();handles.delete(s);};
const reserve=(s,key,extra={})=>s.reserve({expectedRevision:s.snapshot().revision,now,jobKey:key,estimate,auditEstimate,...extra});
const finish=(s,id,outcome)=>s.finish({expectedRevision:s.snapshot().revision,now,id,outcome});
try{
 assert.throws(()=>open(path('missing'),baseline));assert.equal(existsSync(path('missing')),false);
 const p=path('race'),seed=start(p);assert.equal(seed.snapshot().revision,0);close(seed);
 assert.throws(()=>init(p,baseline)); // existing epoch cannot be reset
 const results=await Promise.all(keys.slice(0,2).map(k=>run(process.execPath,[thisFile,'reserve-child',p,k]).then(r=>JSON.parse(r.stdout))));
 assert.deepEqual(results.map(r=>r.status).sort(),['reserved_simulation','revision_conflict']);
 const winner=results.find(r=>r.status==='reserved_simulation');
 assert.equal(winner.collectionAuthorization,false);
 let s=reopen(p);
 assert.equal(s.snapshot().revision,1);assert.equal(s.snapshot().records[0].cost.storageGrowthBytes,110);assert.equal(s.snapshot().records[0].cost.rowsWritten,14);assert.equal(s.snapshot().records[0].outcome,'reserved');
 assert.equal(reserve(s,winner.reservation.key).status,'duplicate');
 assert.equal(finish(s,winner.reservation.id,'unknown').status,'recorded_simulation');close(s);
 s=reopen(p);assert.equal(s.snapshot().records[0].outcome,'unknown');
 assert.equal(reserve(s,keys.find(k=>k!==winner.reservation.key&&k.startsWith('ALPACA'))).status,'reserved_simulation');
 assert.equal(reserve(s,keys[2]).status,'metering_blocked');
 const snap=s.snapshot();assert.equal(snap.localAuditEvents,3);assert.ok(snap.localFileBytes>0);assert.equal(snap.actualProductionWrites,0);assert.equal(snap.actualNetworkRequests,0);
 close(s);
 assert.throws(()=>open(p,{...baseline,metering:{...metering,now:now+1}}),/epoch/);
 await run(process.execPath,[thisFile,'uncommitted-child',p]);
 s=reopen(p);assert.equal(s.snapshot().revision,3);close(s);
 // Rollback after event insert but before updating the audit head.
 const p2=path('rollback'),r=start(p2);
 const raw=new DatabaseSync(p2);raw.exec("CREATE TRIGGER fail_head BEFORE UPDATE ON epoch BEGIN SELECT RAISE(ABORT,'synthetic failure'); END;");
 assert.throws(()=>reserve(r,keys[0]),/synthetic failure/);assert.equal(r.snapshot().revision,0);
 raw.exec('DROP TRIGGER fail_head');raw.close();
 assert.equal(reserve(r,keys[0]).status,'reserved_simulation');
 assert.equal(finish(r,1,'rate_limited').status,'recorded_simulation');close(r);
 const restored=reopen(p2);
 assert.deepEqual(restored.snapshot().limitedProfiles,['US_HISTORY']);
 assert.equal(reserve(restored,keys[1]).status,'not_planned');assert.equal(reserve(restored,keys[2]).status,'reserved_simulation');close(restored);
 // Stale evidence remains blocked after restarting. No automatic new epoch.
 const old=start(path('expired'));close(old);
 const expired=reopen(path('expired'));
 assert.equal(reserve(expired,keys[0],{now:now+16*60000}).status,'audit_cost_unconfirmed');
 const later=now+16*60000;assert.equal(reserve(expired,keys[0],{now:later,estimate:{...estimate,reviewedAt:later},auditEstimate:{...auditEstimate,reviewedAt:later}}).status,'metering_blocked');close(expired);
 const cost=start(path('audit-cost'),{...baseline,metering:{...metering,account:{...account,rowsWritten:88}}});
 assert.equal(reserve(cost,keys[0],{auditEstimate:undefined}).status,'audit_cost_unconfirmed');
 assert.equal(reserve(cost,keys[0],{auditEstimate:{...auditEstimate,rowsWritten:3}}).status,'audit_cost_unconfirmed');
 assert.equal(reserve(cost,keys[0]).status,'metering_blocked');assert.equal(cost.snapshot().revision,0);close(cost);
 // Corrupted audit data is rejected rather than silently reset.
 const bad=new DatabaseSync(p2);bad.exec("UPDATE events SET payload='{}' WHERE revision=1");bad.close();
 assert.throws(()=>open(p2,baseline),/audit integrity/);
 console.log('PASS durable local reservation: independent-process CAS, restart/unknown, rollback/crash, scope, stale quota, 429, corruption; no real transport or production writes');
}finally{for(const h of handles)h.close();rmSync(dir,{recursive:true,force:true});}
