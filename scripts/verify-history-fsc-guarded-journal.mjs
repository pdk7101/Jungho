import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,mkdirSync,copyFileSync,renameSync,existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
import {DatabaseSync} from 'node:sqlite';
import {openGuardedFscJournal as open} from '../research/history-fsc-guarded-journal.mjs';
const now='2026-12-29T08:00:00.000Z';
const evidence={sourceKind:'AUTHENTICATED_PROVIDER_USAGE',independentlyReviewed:true,exactCounter:true,allConsumersIncluded:true,reservationsReviewed:true,provider:'FSC_DATA_GO_KR',bindingName:'DATA_GO_KR_SERVICE_KEY',accountScopeReviewed:true,freeOnly:true,noPaidFallback:true,approvalCurrent:true,resetVerified:true,scope:'SHARED_ACCOUNT',coveredOperations:['getStockPriceInfo_V3','getETFPriceInfo_V3'],limit:10,used:9,reserved:0,costPerRequest:1,observedAt:now,windowStartAt:'2026-12-29T00:00:00.000Z',resetAt:'2026-12-30T00:00:00.000Z'};
const input=(symbol='003280')=>({kind:'stock',symbol,date:'20261224',now,evidence});
const paths=dir=>({journalPath:join(dir,'journal.fsc-research.sqlite'),anchorPath:join(dir,'anchor','checkpoint.fsc-anchor.sqlite')});
function check(r,reason){assert.equal(r.reason,reason);assert.equal(r.executionAuthorized,false);assert.equal(r.storageAuthorized,false);assert.equal(r.providerCalls,0);}
if(process.argv[2]==='child'){
 const p=paths(process.argv[3]),phase=process.argv[4];
 const j=await open(p);
 // Test-only instrumentation: terminate the real child immediately after a durable
 // INTENT or RESULT insert, or after the wrapper acknowledges a committed hold.
 if(phase==='INTENT'||phase==='RESULT'){
  const prepare=DatabaseSync.prototype.prepare;
  DatabaseSync.prototype.prepare=function(sql){
   const stmt=prepare.call(this,sql);
   if(sql==='INSERT INTO journal(state,payload) VALUES(?,?)'){
    return {run(...args){const r=stmt.run(...args);if(args[0]===phase)process.kill(process.pid,'SIGKILL');return r;}};
   }
   return stmt;
  };
 }
 check(await j.hold(input()),'SIMULATION_ONLY');
 if(phase==='COMMITTED')process.kill(process.pid,'SIGKILL');
 throw Error('kill boundary not reached');
}
const dir=mkdtempSync(join(tmpdir(),'fsc-guarded-'));
let cases=0;
async function scenario(name,fn){
 const location=join(dir,name);mkdirSync(location);mkdirSync(join(location,'anchor'));
 const p=paths(location);
 await fn(p,location);cases++;console.log('PASS '+name);
}
async function seed(p){const j=await open({...p,create:true});check(await j.hold(input()),'SIMULATION_ONLY');await j.close();}
const rejects=p=>assert.rejects(open(p),/RECONCILIATION_REQUIRED/);
try{
 await scenario('journal deleted',async p=>{await seed(p);rmSync(p.journalPath);await rejects(p);assert(!existsSync(p.journalPath));});
 await scenario('all rows removed',async p=>{await seed(p);const db=new DatabaseSync(p.journalPath);db.exec('DELETE FROM journal');db.close();await rejects(p);});
 await scenario('valid replacement',async(p,d)=>{await seed(p);const other=join(d,'other');mkdirSync(other);mkdirSync(join(other,'anchor'));const q=paths(other);await seed(q);renameSync(q.journalPath,p.journalPath);await rejects(p);});
 await scenario('previous valid snapshot',async(p,d)=>{let j=await open({...p,create:true});await j.close();const old=join(d,'old');copyFileSync(p.journalPath,old);j=await open(p);check(await j.hold(input()),'SIMULATION_ONLY');await j.close();copyFileSync(old,p.journalPath);await rejects(p);});
 await scenario('byte-identical replacement',async(p,d)=>{await seed(p);const copy=join(d,'copy');copyFileSync(p.journalPath,copy);renameSync(copy,p.journalPath);await rejects(p);});
 await scenario('anchor deleted',async p=>{await seed(p);rmSync(p.anchorPath);await rejects(p);assert(!existsSync(p.anchorPath));await rejects({...p,create:true});});
 await scenario('both missing on resume',async p=>{await seed(p);rmSync(p.anchorPath);rmSync(p.journalPath);await rejects(p);assert(!existsSync(p.anchorPath)&&!existsSync(p.journalPath));});
 await scenario('exclusive anchor',async p=>{const j=await open({...p,create:true});await rejects(p);await j.close();});
 await scenario('journal lost while open',async p=>{const j=await open({...p,create:true});rmSync(p.journalPath);check(await j.hold(input()),'RECONCILIATION_REQUIRED');assert(!existsSync(p.journalPath));await j.close();});
 await scenario('anchor lost while open',async p=>{const j=await open({...p,create:true});rmSync(p.anchorPath);check(await j.hold(input()),'RECONCILIATION_REQUIRED');await j.close();await rejects(p);});
 for(const phase of ['INTENT','RESULT','COMMITTED']){
  await scenario('actual SIGKILL '+phase,async(p,d)=>{
   const j=await open({...p,create:true});await j.close();
   const child=spawnSync(process.execPath,[fileURLToPath(import.meta.url),'child',d,phase],{encoding:'utf8',timeout:15000});
   assert.equal(child.signal,'SIGKILL',child.stderr);assert.equal(child.status,null);
   if(phase==='COMMITTED'){
    const resumed=await open(p);
    check(await resumed.hold(input()),'DUPLICATE_REQUEST');
    check(await resumed.hold(input('329200')),'POOL_EXHAUSTED');
    await resumed.close();
   }else{
    const db=new DatabaseSync(p.anchorPath,{readOnly:true});assert.equal(db.prepare('SELECT phase FROM checkpoint').get().phase,'PENDING');db.close();
    const journal=new DatabaseSync(p.journalPath,{readOnly:true});assert.equal(journal.prepare('SELECT count(*) n FROM journal').get().n,phase==='INTENT'?1:2);journal.close();
    await rejects(p);
   }
  });
 }
 console.log(cases+' new guarded journal scenarios passed; actual SIGKILL child tests; zero live provider calls');
}finally{rmSync(dir,{recursive:true,force:true});}
