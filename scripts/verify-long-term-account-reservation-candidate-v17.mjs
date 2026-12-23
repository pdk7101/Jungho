import assert from 'node:assert/strict';
import {initializeAccountReservationRehearsal as init,openAccountReservationRehearsal as open} from '../long-term-account-reservation-candidate-v17.mjs';
import {instrument} from '../instrument-registry.mjs';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
const now=Date.UTC(2026,11,23,23,58),accountScope='synthetic-account',date='20261222',dbs=['synthetic-KR','synthetic-US'];
const policy={accountScope,plan:'workers_free',reviewed:true,reviewedAt:now,limits:{accountStorageBytes:1000,databaseStorageBytes:800,rowsReadPerDay:1000,rowsWrittenPerDay:100,workerRequestsPerDay:100,workerCpuMsPerInvocation:20,d1QueriesPerInvocation:50}};
const quota=(profile,at=now,remaining=10)=>({profile,verifiedFree:true,rateLimited:false,remaining,observedAt:at});
const makeMeter=(at=now,rowsWritten=80,storageBytes=500)=>({policy,account:{accountScope,plan:'workers_free',verified:true,scopeKind:'entire_account',upperBoundIncludesReserved:true,observedAt:at,usageThrough:at,utcDay:new Date(at).toISOString().slice(0,10),storageBytes,rowsRead:0,rowsWritten,workerRequests:0},measurements:dbs.map(databaseScope=>({accountScope,databaseScope,observedAt:at,verified:true,source:'existing_d1_query_meta',usedBytes:200})),capacity:{KRX:quota('KRX',at),US_HISTORY:quota('US_HISTORY',at)}});
const entry=(market,symbol,venue=market==='KR'?'KOSPI':'US')=>{const i=instrument({market,venue,symbol,name:symbol});return {instrument:i,role:'held',active:true,bars:[],listingEvidence:{instrumentId:i.id,date,reviewed:true,source:'https://example.invalid/listing'}};};
const calendar=market=>({market,verified:true,actualSessionsConfirmed:true,sessions:[date],expectedDate:date});
const config={accountScope,targets:[{databaseScope:dbs[0],collection:{entries:[entry('KR','005930'),entry('KR','000660','KOSDAQ'),entry('US','SCHD')],calendars:{KR:calendar('KR'),US:calendar('US')}}},{databaseScope:dbs[1],collection:{entries:[entry('US','SCHD'),entry('US','JEPQ'),entry('US','SPYM')],calendars:{US:calendar('US')}}}]};
const kr='KRX:KOSPI:'+date,kr2='KRX:KOSDAQ:'+date,us='ALPACA:SCHD:'+date+':'+date,us2='ALPACA:JEPQ:'+date+':'+date,us3='ALPACA:SPYM:'+date+':'+date;
const costs=(databaseScope,at)=>{const estimate={accountScope,databaseScope,action:'collect',reviewedAt:at,conservativeUpperBound:true,storageGrowthBytes:100,rowsRead:10,rowsWritten:10,workerRequests:1,workerCpuMs:5,d1Queries:5};return {estimate,auditEstimate:{...estimate,action:'reservation_audit',storageGrowthBytes:10,rowsRead:5,rowsWritten:4,workerRequests:1,workerCpuMs:2,d1Queries:4}};};
const reserve=(s,databaseScope,jobKey,at=now,rev=s.snapshot().revision)=>s.reserve({expectedRevision:rev,now:at,databaseScope,jobKey,...costs(databaseScope,at)});
const finish=(s,id,outcome,at=now)=>s.finish({expectedRevision:s.snapshot().revision,now:at,id,outcome});
const refresh=(s,m,at,settledIds=[],extra={})=>s.refresh({expectedRevision:s.snapshot().revision,now:at,meter:m,evidence:{accountScope,reviewed:true,coverage:'account_storage_daily_and_provider',observedAt:m.account.usageThrough,settledIds,...extra}});
if(process.argv[2]==='child'){
 const [, , ,path,db,key]=process.argv,s=open(path,config);
 console.log(JSON.stringify(reserve(s,db,key,now,0)));s.close();process.exit(0);
}
const dir=mkdtempSync(join(tmpdir(),'v17-account-')),handles=new Set(),path=n=>join(dir,n+'.account-reservation-test.sqlite');
const start=(name,meter=makeMeter())=>{const s=init(path(name),config,{meter,now});handles.add(s);return s;};
const reopen=name=>{const s=open(path(name),config);handles.add(s);return s;};
const close=s=>{s.close();handles.delete(s);};
try{
 // Independent processes contend across two databases, not two separate budgets.
 const a=start('race');close(a);
 const run=promisify(execFile),file=fileURLToPath(import.meta.url);
 const race=await Promise.all([[dbs[0],kr],[dbs[1],us]].map(([db,k])=>run(process.execPath,[file,'child',path('race'),db,k]).then(r=>JSON.parse(r.stdout))));
 assert.deepEqual(race.map(r=>r.status).sort(),['reserved_simulation','revision_conflict']);
 const r=reopen('race'),winner=race.find(x=>x.status==='reserved_simulation').reservation;
 const other=winner.databaseScope===dbs[0]?[dbs[1],us]:[dbs[0],kr];
 assert.equal(reserve(r,...other).reason,'usage_budget_exhausted'); // 80 + 14 + 14 > 100
 assert.equal(r.snapshot().records.length,1);close(r);
 const b=start('storage',makeMeter(now,0,850));assert.equal(reserve(b,dbs[0],kr).status,'reserved_simulation');
 assert.equal(reserve(b,dbs[1],us).reason,'storage_capacity'); // account quota, DB itself has room
 const q=makeMeter(now,0);q.measurements[0].usedBytes=690;q.measurements[1].usedBytes=200;q.account.storageBytes=890;q.policy={...policy,limits:{...policy.limits,accountStorageBytes:2000}};
 const d=start('db-limit',q);assert.equal(reserve(d,dbs[0],kr).status,'reserved_simulation'); // exactly 800
 assert.equal(reserve(d,dbs[0],kr2).reason,'storage_capacity');assert.equal(reserve(d,dbs[1],us).status,'reserved_simulation');
 const p=makeMeter(now,0);p.capacity.US_HISTORY.remaining=1;
 const prov=start('provider',p);
 assert.equal(reserve(prov,dbs[0],us).status,'reserved_simulation');
 assert.equal(reserve(prov,dbs[1],us).status,'duplicate');
 assert.equal(reserve(prov,dbs[1],us2).status,'not_planned');
 assert.equal(reserve(prov,dbs[0],kr).status,'reserved_simulation');
 // Clock rollover: one verified accounted operation, one unknown carried in full.
 const c=start('rollover',makeMeter(now,0));
 assert.equal(reserve(c,dbs[0],kr).status,'reserved_simulation');
 assert.equal(reserve(c,dbs[1],us).status,'reserved_simulation');
 assert.equal(finish(c,1,'verified').status,'recorded_simulation');
 assert.equal(finish(c,2,'unknown').status,'recorded_simulation');
 const after=now+3*60000,newMeter=makeMeter(after,80,600);
 assert.equal(reserve(c,dbs[1],us2,after).status,'measurement_unconfirmed');
 assert.equal(refresh(c,newMeter,after,[2]).status,'reconciliation_unconfirmed');
 assert.equal(refresh(c,newMeter,after,[1],{reviewed:false}).status,'reconciliation_unconfirmed');
 const reconciled=refresh(c,newMeter,after,[1]);assert.equal(reconciled.status,'reconciled_simulation');assert.equal(reconciled.changedDay,true);assert.equal(reconciled.heldCount,1);
 assert.equal(reserve(c,dbs[1],us2,after).reason,'usage_budget_exhausted'); // unknown prior-day hold still 14
 close(c);const restored=reopen('rollover');assert.equal(restored.snapshot().records[0].accountedAt,after);assert.equal(restored.snapshot().records[1].accountedAt,null);
 assert.equal(reserve(restored,dbs[0],kr,after).status,'duplicate');
 assert.equal(refresh(restored,makeMeter(after+1000,79,600),after+1000).status,'usage_regression');
 assert.equal(refresh(restored,newMeter,after).status,'measurement_unconfirmed');
 const f=start('429',makeMeter(now,0));assert.equal(reserve(f,dbs[1],us).status,'reserved_simulation');assert.equal(finish(f,1,'rate_limited').status,'recorded_simulation');
 assert.equal(refresh(f,makeMeter(after,0),after).status,'reconciled_simulation');
 assert.equal(reserve(f,dbs[1],us3,after).status,'not_planned');
 assert.equal(reserve(f,dbs[0],kr,after).status,'reserved_simulation');
 assert.equal(f.snapshot().actualNetworkRequests,0);assert.equal(f.snapshot().actualProductionWrites,0);
 assert.throws(()=>open(path('race'),{...config,accountScope:'wrong'}),/identity/);
 const invalid=makeMeter(now,0);invalid.measurements[0].accountScope='wrong';assert.throws(()=>start('invalid',invalid),/measurement/);
 const noSecret=makeMeter(now,0);noSecret.account.arbitrary='fixture-secret-not-to-store';const ns=start('sanitized',noSecret);assert.equal(JSON.stringify(ns.snapshot()).includes('fixture-secret-not-to-store'),false);
 console.log('PASS account-wide local ledger: cross-DB race, account/storage/provider budgets, duplicates, UTC rollover, explicit reconciliation, unresolved holds and sticky 429');
}finally{for(const s of handles)s.close();rmSync(dir,{recursive:true,force:true});}
