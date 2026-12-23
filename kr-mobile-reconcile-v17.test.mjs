import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {reconcileActiveSource,buildLocalReconciliation} from './scripts/reconcile-v17-active-worker.mjs';
const fixture=`const ORIGIN='https://example.invalid';
async function forwardQuote(){return new Response('{}');}
async function storeDynamicKR(){return true;}
// Separate cache: only validated requested instruments, monotonic source dates.
function legacyHelper(){return 17;}
export default {async scheduled(event,env,ctx){
  const plan={},result={},candidate={};let body,usedUnified;
  const saved=await storeDynamicKR(env,plan,result);
   body=candidate;usedUnified=true;
},async fetch(request,env){
 return new Response(JSON.stringify({legacy:legacyHelper()}));
}};
`;
const raw=Buffer.from(fixture);
const sha=b=>createHash('sha256').update(b).digest('hex');
test('insertions can be exactly reversed including BOM and CRLF',()=>{
 for(const b of [raw,Buffer.from('\ufeff'+fixture.replaceAll('\n','\r\n'))]){
  const {report,candidate}=reconcileActiveSource(b,sha(b));
  assert.equal(report.byteExactInverse,true);
  assert.equal(report.preservedFunctionCount,3);
  assert.equal(report.addedFunctionCount,1);
  assert.equal(report.readyForDeployment,false);
  assert.equal(report.activeVersionConfirmed,false);
  assert.match(candidate,/function legacyHelper\(\)\{return 17;\}/);
 }
});
test('fails closed for mismatched hash, drift, duplicate anchors and already patched inputs',()=>{
 assert.throws(()=>reconcileActiveSource(raw,'0'.repeat(64)),/source_hash_mismatch/);
 for(const s of [fixture.replace('body=candidate;','body=other;'),fixture.replace('body=candidate;usedUnified=true;','body=candidate;usedUnified=true;\n   body=candidate;usedUnified=true;')]){
  const b=Buffer.from(s);assert.throws(()=>reconcileActiveSource(b,sha(b)),/anchor_missing_or_ambiguous/);
 }
 const b=Buffer.from(reconcileActiveSource(raw,sha(raw)).candidate);
 assert.throws(()=>reconcileActiveSource(b,sha(b)),/unsupported_or_already_patched/);
});
test('standalone offline output keeps original route and denies new routes by default',async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'v17-reconcile-test-'));
 try{
  const input=path.join(dir,'source.txt'),output=path.join(dir,'output');fs.writeFileSync(input,raw);
  assert.throws(()=>buildLocalReconciliation(input,sha(raw),'./should-not-write'),/outside_repo/);
  const report=buildLocalReconciliation(input,sha(raw),output);
  const bundle=fs.readFileSync(path.join(output,'private-portfolio-sync-worker-candidate.js'));
  assert.equal(report.candidateSha256,sha(bundle));
  assert.throws(()=>buildLocalReconciliation(input,sha(raw),output),/output_exists/);
  const {default:worker}=await import('data:text/javascript;base64,'+bundle.toString('base64'));
  assert.deepEqual(await (await worker.fetch(new Request('https://example.invalid/sync'),{})).json(),{legacy:17});
  for(const p of ['evidence','history','symbols']){
   const url='https://example.invalid/internal/kr-collector-'+p;
   assert.equal((await worker.fetch(new Request(url),{})).status,503);
   assert.equal((await worker.fetch(new Request(url,{headers:{Origin:'https://example.invalid'}}),{})).status,403);
  }
  let scheduled=0;await worker.scheduled({}, {}, {waitUntil(){scheduled++;}});assert.equal(scheduled,0);
 }finally{fs.rmSync(dir,{recursive:true,force:true});}
});
