import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,rmSync,readFileSync,writeFileSync,renameSync,existsSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {DatabaseSync} from 'node:sqlite';
import {randomUUID} from 'node:crypto';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {initializeWitnessedFscJournal as initialize,openWitnessedFscJournal as open} from '../research/history-fsc-witnessed-journal.mjs';
import {openGuardedFscJournal as oldOpen} from '../research/history-fsc-guarded-journal.mjs';
const now='2026-12-29T08:00:00.000Z';
const evidence={sourceKind:'AUTHENTICATED_PROVIDER_USAGE',independentlyReviewed:true,exactCounter:true,allConsumersIncluded:true,reservationsReviewed:true,provider:'FSC_DATA_GO_KR',bindingName:'DATA_GO_KR_SERVICE_KEY',accountScopeReviewed:true,freeOnly:true,noPaidFallback:true,approvalCurrent:true,resetVerified:true,scope:'SHARED_ACCOUNT',coveredOperations:['getStockPriceInfo_V3','getETFPriceInfo_V3'],limit:10,used:9,reserved:0,costPerRequest:1,observedAt:now,windowStartAt:'2026-12-29T00:00:00.000Z',resetAt:'2026-12-30T00:00:00.000Z'};
const input=(symbol='003280')=>({kind:'stock',symbol,date:'20261224',now,evidence});
if(process.argv[2]==='child'){
 const p=JSON.parse(process.argv[3]);
 const j=await open(p);
 const original=DatabaseSync.prototype.prepare;
 DatabaseSync.prototype.prepare=function(sql){
  const stmt=original.call(this,sql);
  if(sql==='INSERT INTO journal(state,payload) VALUES(?,?)')return {run(...args){
   const result=stmt.run(...args);
   if(args[0]==='RESULT')process.kill(process.pid,'SIGKILL');
   return result;
  }};
  return stmt;
 };
 await j.hold(input());
 throw Error('SIGKILL boundary not reached');
}
const dir=mkdtempSync(join(tmpdir(),'fsc-witness-'));
function check(r,reason){assert.equal(r.reason,reason);assert.equal(r.providerCalls,0);assert.equal(r.executionAuthorized,false);assert.equal(r.storageAuthorized,false);}
const reject=(fn,p)=>assert.rejects(fn(p),/RECONCILIATION_REQUIRED/);
const witness=p=>JSON.parse(readFileSync(p.witnessPath,'utf8'));
let count=0;
async function scenario(name,fn){
 const root=join(dir,String(count));mkdirSync(root);for(const sub of ['data','anchor','trust'])mkdirSync(join(root,sub));
 const p={journalPath:join(root,'data','data.fsc-research.sqlite'),anchorPath:join(root,'anchor','anchor.fsc-anchor.sqlite'),witnessPath:join(root,'trust','current.fsc-witness.json'),enrollmentId:randomUUID()};
 // Test stand-in for independently reviewed NEW enrollment; never part of production runtime.
 writeFileSync(p.witnessPath,JSON.stringify({version:1,enrollmentId:p.enrollmentId,journal:p.journalPath,anchor:p.anchorPath,phase:'NEW',generation:0,pair:null}),{flag:'wx',mode:0o600});
 await fn(p);count++;console.log('PASS '+name);
}
async function seed(p){await initialize(p);const j=await open(p);check(await j.hold(input()),'SIMULATION_ONLY');await j.close();}
function removePair(p){rmSync(p.journalPath);rmSync(p.anchorPath);}
function quarantine(p){renameSync(p.journalPath,p.journalPath+'.original');renameSync(p.anchorPath,p.anchorPath+'.original');}
function restore(p){renameSync(p.journalPath+'.original',p.journalPath);renameSync(p.anchorPath+'.original',p.anchorPath);}
async function replace(p){const j=await oldOpen({...p,create:true});await j.close();}
try{
 await scenario('NEW witness permits initialization only once',async p=>{await seed(p);assert.equal(witness(p).generation,2);await reject(initialize,p);});
 await scenario('both files deleted: no recreation or re-enrollment',async p=>{await seed(p);const prior=readFileSync(p.witnessPath);removePair(p);await reject(open,p);await reject(initialize,p);assert(!existsSync(p.journalPath)&&!existsSync(p.anchorPath));assert.deepEqual(readFileSync(p.witnessPath),prior);});
 await scenario('consistent newly created pair rejected',async p=>{await seed(p);quarantine(p);await replace(p);const before=readFileSync(p.witnessPath);await reject(open,p);await reject(initialize,p);assert.deepEqual(readFileSync(p.witnessPath),before);});
 await scenario('coherent old pair rollback in original inodes rejected',async p=>{await initialize(p);const oldJ=readFileSync(p.journalPath),oldA=readFileSync(p.anchorPath);const j=await open(p);check(await j.hold(input()),'SIMULATION_ONLY');await j.close();writeFileSync(p.journalPath,oldJ);writeFileSync(p.anchorPath,oldA);const prior=await oldOpen(p);await prior.close();await reject(open,p);});
 await scenario('exact original pair restored retains dedup and exhausted quota',async p=>{await seed(p);quarantine(p);await replace(p);await reject(open,p);removePair(p);restore(p);const j=await open(p);check(await j.hold(input()),'DUPLICATE_REQUEST');check(await j.hold(input('329200')),'POOL_EXHAUSTED');await j.close();});
 await scenario('missing trust record blocks resume and initialization',async p=>{await seed(p);rmSync(p.witnessPath);await reject(open,p);await reject(initialize,p);assert(!existsSync(p.witnessPath));});
 await scenario('all three absent: no runtime trust bootstrap',async p=>{await seed(p);removePair(p);rmSync(p.witnessPath);await reject(open,p);await reject(initialize,p);assert(!existsSync(p.witnessPath));});
 await scenario('wrong independently configured enrollment id',async p=>{await seed(p);await reject(open,{...p,enrollmentId:randomUUID()});});
 await scenario('PENDING witness cannot be cleared by complete pair',async p=>{await seed(p);writeFileSync(p.witnessPath,JSON.stringify({...witness(p),phase:'PENDING'}));await reject(open,p);await reject(initialize,p);});
 await scenario('uncertain settlement persists external PENDING',async p=>{await initialize(p);const j=await open(p);const reserved=await j.hold(input());check(reserved,'SIMULATION_ONLY');check(await j.settle({requestId:reserved.requestId,now,outcome:'TIMEOUT'}),'RECONCILIATION_REQUIRED');await j.close();assert.equal(witness(p).phase,'PENDING');await reject(open,p);});
 await scenario('live double replacement blocked and cannot update witness',async p=>{await seed(p);const j=await open(p);const prior=readFileSync(p.witnessPath);quarantine(p);await replace(p);check(await j.hold(input('329200')),'RECONCILIATION_REQUIRED');await j.close();assert.deepEqual(readFileSync(p.witnessPath),prior);});
 await scenario('abandoned witness lock requires independent review',async p=>{await seed(p);mkdirSync(p.witnessPath+'.lock');await reject(open,p);await reject(initialize,p);assert(existsSync(p.witnessPath+'.lock'));});
 await scenario('real SIGKILL leaves witness PENDING and stale lock',async p=>{
  await initialize(p);
  const child=spawnSync(process.execPath,[fileURLToPath(import.meta.url),'child',JSON.stringify(p)],{encoding:'utf8',timeout:15000});
  assert.equal(child.signal,'SIGKILL',child.stderr);assert.equal(child.status,null);
  assert.equal(witness(p).phase,'PENDING');assert(existsSync(p.witnessPath+'.lock'));
  await reject(open,p);await reject(initialize,p);
 });
 await scenario('live witness deletion cannot recreate authority',async p=>{await seed(p);const j=await open(p);rmSync(p.witnessPath);check(await j.hold(input('329200')),'RECONCILIATION_REQUIRED');await j.close();assert(!existsSync(p.witnessPath));});
 await scenario('concurrent owner rejected',async p=>{await seed(p);const j=await open(p);await reject(open,p);await j.close();});
 console.log(count+' new witnessed journal scenarios passed; zero live provider calls');
}finally{rmSync(dir,{recursive:true,force:true});}
