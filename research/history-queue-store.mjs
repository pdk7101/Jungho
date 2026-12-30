// IEUM INVEST — 박정호; AI assistance 이음. Local research only.
import {DatabaseSync} from 'node:sqlite';
import {openHistoryRegistryJournal} from './history-registry-journal.mjs';
export function openResearchQueue(db,{sandboxAuthorized=false}={}){
 if(!(db instanceof DatabaseSync)||sandboxAuthorized!==true)throw Error('LOCAL_SANDBOX_REQUIRED');
 const journal=openHistoryRegistryJournal(db,{sandboxAuthorized:true});
 db.exec("CREATE TABLE IF NOT EXISTS research_history_queue (id TEXT PRIMARY KEY, revision INTEGER NOT NULL, targets TEXT NOT NULL, state TEXT NOT NULL CHECK(state IN ('QUEUED','CANCELLED','REPLAN_REQUIRED'))) STRICT");
 const locked={dispatchAuthorized:false,providerCalls:0,deleteStored:false};
 const wait=reason=>({...locked,status:'WAIT',reason});
 function transaction(fn){let begun=false;try{db.exec('BEGIN IMMEDIATE');begun=true;const r=fn();db.exec('COMMIT');return r}catch{if(begun)try{db.exec('ROLLBACK')}catch{}return wait('QUEUE_ERROR')}}
 function enqueue(r){
 return transaction(()=>{
 const current=journal.latest();
 if(!current||r?.revision!==current.revision||typeof r.id!=='string'||!/^[A-Za-z0-9._:-]{1,128}$/.test(r.id)||!Array.isArray(r.targetIds)||!r.targetIds.length||r.targetIds.length>100||new Set(r.targetIds).size!==r.targetIds.length)return wait('INVALID_REQUEST');
 const active=new Set(Object.values(current.registry.holdings).filter(h=>!h.archived).map(h=>h.instrumentId));
 if(r.targetIds.some(id=>!active.has(id)))return wait('INACTIVE_TARGET');
 if(db.prepare('SELECT id FROM research_history_queue WHERE id=?').get(r.id))return wait('DUPLICATE_ID');
 db.prepare("INSERT INTO research_history_queue VALUES (?,?,?,'QUEUED')").run(r.id,r.revision,JSON.stringify([...r.targetIds].sort()));
 return {...locked,status:'LOCAL_QUEUED'};
 });
 }
 function reconcile(){return transaction(()=>{
 const current=journal.latest();if(!current)return wait('REGISTRY_MISSING');
 const active=new Set(Object.values(current.registry.holdings).filter(h=>!h.archived).map(h=>h.instrumentId));
 const rows=db.prepare("SELECT * FROM research_history_queue WHERE state='QUEUED'").all();
 const decisions=[];
 for(const r of rows){
 if(!journal.read(r.revision)||r.revision>current.revision)throw Error('REVISION_INVALID');
 if(r.revision===current.revision)continue;
 const targets=JSON.parse(r.targets);
 const state=targets.every(id=>!active.has(id))?'CANCELLED':'REPLAN_REQUIRED';
 db.prepare('UPDATE research_history_queue SET state=? WHERE id=?').run(state,r.id);decisions.push({id:r.id,state});
 }
 return {...locked,status:'LOCAL_RECONCILED',decisions};
 })}
 return {enqueue,reconcile,list:()=>db.prepare('SELECT id,revision,state FROM research_history_queue ORDER BY id').all()};
}
