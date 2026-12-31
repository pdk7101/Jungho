// IEUM INVEST — 박정호 / AI 보조 이음. New measurement and advisory policy only.
import test from 'node:test';
import assert from 'node:assert/strict';
import {measureOwnerVaultResources} from './note-owner-vault-resources.mjs';
import {reviewOwnerVaultBudget} from './note-owner-vault-budget.mjs';

test('bounded synthetic vault measures actual persisted rows, ciphertext traffic, CPU and file overhead',()=>{
 assert.throws(()=>measureOwnerVaultResources(),/SYNTHETIC_MEASUREMENT_ONLY/);
 const r=measureOwnerVaultResources({syntheticOnly:true,sandboxAuthorized:true});
 assert.equal(r.providerCalls,0);assert.deepEqual(r.profiles.map(p=>p.notes),[10,50,100]);
 const readOnly=(s,bytes)=>{assert.equal(s.readRows,s.samples??1);assert.equal(s.readStatements,s.samples??1);assert.equal(s.writeRows,0);assert.equal(s.writeStatements,0);assert.equal(s.readCipherBytes,bytes*(s.samples??1));assert.equal(s.writeCipherBytes,0)};
 const valid=s=>{for(const k of ['cpuMicros','elapsedMicros','readStatements','writeStatements','readRows','writeRows','readCipherBytes','writeCipherBytes','osFsReadDelta','osFsWriteDelta'])assert.ok(Number.isSafeInteger(s[k])&&s[k]>=0,k)};
 let previous=r.initial.cipherBytes;
 for(const p of r.profiles){
  assert.ok(p.before.cipherBytes>previous&&p.after.cipherBytes>p.before.cipherBytes);
  assert.ok(p.after.dbFileBytes>=p.after.cipherBytes);previous=p.after.cipherBytes;
  for(const s of [p.cold,p.list,p.detail,p.edit,p.seed])valid(s);
  for(const s of [p.cold,p.list,p.detail])readOnly(s,p.before.cipherBytes);
  assert.equal(p.edit.readRows,p.edit.samples);assert.equal(p.edit.writeRows,p.edit.samples);
  assert.ok(p.edit.writeCipherBytes>p.edit.readCipherBytes);
  assert.equal(p.seed.writeRows,p.seed.samples);
  assert.ok(p.edit.cpuMicros>0&&p.list.cpuMicros>0);
 }
 const n=r.nearCapacity;assert.ok(n.cipherBytes>=r.capBytes*0.85&&n.cipherBytes<=r.capBytes);assert.ok(n.dbFileBytes>=n.cipherBytes);
 for(const s of [n.cold,n.list,n.detail]){valid(s);readOnly(s,n.cipherBytes)}
 valid(n.denied);assert.equal(n.denied.reason,'VAULT_CAPACITY');readOnly(n.denied,n.cipherBytes);
 assert.equal(n.deniedBefore.vaultRevision,n.vaultRevision);assert.equal(n.deniedBefore.cipherBytes,n.cipherBytes);assert.equal(r.final.vaultRevision,n.vaultRevision);assert.equal(r.final.cipherBytes,n.cipherBytes);
 // Aggregates only; no note text, key, owner ID, path, or credentials.
 console.log('VAULT_RESOURCE_EVIDENCE '+JSON.stringify(r));
});
const now=1800000000000,limit=1048576;
function input(intent='manual-write'){
 const evidence={verified:true,source:'synthetic verified adapter fixture only',observedAt:now};
 const q={limit:1000,used:100,reserved:100,inflight:50,safety:50,validUntil:now+1000};
 return {syntheticOnly:true,intent,now,snapshotBytes:100000,projectedBytes:120000,
  quota:{...evidence,freeOnly:true,cpuLimitMicros:10000,cpuSafetyMicros:1000,rowsRead:{...q},rowsWritten:{...q},workerRequests:{...q},storageBytes:{...q,limit:1000000}},
  cost:{...evidence,scope:'verified-provider-adapter',intent,cpuMicros:5000,rowsRead:2,rowsWritten:intent==='read'?0:1,workerRequests:1,storageBytes:intent==='read'?0:100}};
}
test('missing, stale, paid, unverified or local-only measurements never supply free-provider capacity',()=>{
 for(const alter of [x=>delete x.quota,x=>delete x.cost,x=>x.quota.freeOnly=false,x=>x.quota.observedAt=now-300001,x=>x.cost.observedAt=now+1,x=>x.cost.scope='local-sqlite',x=>x.quota.verified=false,x=>x.cost.verified=false,x=>x.quota.workerRequests.validUntil=now]){
  const x=input();alter(x);const r=reviewOwnerVaultBudget(x);assert.equal(r.status,'WAIT');assert.equal(r.executionAuthorized,false);assert.equal(r.autoPurge,false);
 }
});
test('independent fresh quota dimensions preserve safety/reserved/inflight capacity and CPU headroom',()=>{
 const plan=reviewOwnerVaultBudget(input());assert.equal(plan.status,'BUDGET_PLAN_READY');assert.equal(plan.executionAuthorized,false);assert.equal(plan.reservationRequired,true);
 for(const dim of ['rowsRead','rowsWritten','workerRequests','storageBytes']){
  const x=input();x.quota[dim].used=x.quota[dim].limit-x.quota[dim].reserved-x.quota[dim].inflight-x.quota[dim].safety;
  assert.equal(reviewOwnerVaultBudget(x).reason,'BUDGET_EXHAUSTED_'+dim);
 }
 const x=input();x.cost.cpuMicros=9001;assert.equal(reviewOwnerVaultBudget(x).reason,'CPU_BUDGET');
 const read=input('read');read.quota.rowsWritten.used=read.quota.rowsWritten.limit;
 assert.equal(reviewOwnerVaultBudget(read).allowed,true,'zero-write read does not need write allowance');
});
test('70% warning and 85% optional hold; manual writes need proven projection, reads remain possible, no automatic deletion',()=>{
 const write=input();write.snapshotBytes=Math.ceil(limit*.7);write.projectedBytes=write.snapshotBytes+100;
 assert.equal(reviewOwnerVaultBudget(write).warning,'warning');
 const bg=input('background-write');bg.snapshotBytes=Math.ceil(limit*.85);bg.projectedBytes=bg.snapshotBytes;
 assert.equal(reviewOwnerVaultBudget(bg).reason,'OPTIONAL_WRITE_HOLD');
 const manual=input();manual.snapshotBytes=Math.ceil(limit*.85);manual.projectedBytes=limit;
 const plan=reviewOwnerVaultBudget(manual);assert.equal(plan.allowed,true);assert.equal(plan.warning,'critical');assert.equal(plan.autoPurge,false);
 manual.projectedBytes=limit+1;assert.equal(reviewOwnerVaultBudget(manual).reason,'SNAPSHOT_LIMIT');
 delete manual.projectedBytes;assert.equal(reviewOwnerVaultBudget(manual).reason,'PROJECTION_UNKNOWN');
 const read=input('read');read.snapshotBytes=limit;assert.equal(reviewOwnerVaultBudget(read).allowed,true);
});
