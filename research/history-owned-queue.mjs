// IEUM INVEST — 박정호; AI assistance 이음. Local research only.
import {DatabaseSync} from 'node:sqlite';
import {openHistoryRegistryJournal} from './history-registry-journal.mjs';
import {reviewSessionReservations} from './history-session-reservation.mjs';
export function openOwnedQueue(db,{sandboxAuthorized=false,nestedResearchTransaction=false}={}){
 if(!(db instanceof DatabaseSync)||sandboxAuthorized!==true)throw Error('LOCAL_SANDBOX_REQUIRED');
 const journal=openHistoryRegistryJournal(db,{sandboxAuthorized:true});
 db.exec("CREATE TABLE IF NOT EXISTS research_owned_queue (id TEXT PRIMARY KEY, revision INTEGER NOT NULL, state TEXT NOT NULL CHECK(state IN ('QUEUED','CANCELLED','REPLAN_REQUIRED'))) STRICT; CREATE TABLE IF NOT EXISTS research_owned_sessions (instrument_id TEXT NOT NULL, session_date TEXT NOT NULL, owner TEXT NOT NULL REFERENCES research_owned_queue(id), PRIMARY KEY(instrument_id,session_date)) STRICT");
 const locked={dispatchAuthorized:false,providerCalls:0,storageAuthorized:false,deleteStored:false};
 const wait=reason=>({...locked,status:'WAIT',reason});
 function tx(fn){
 const nested=nestedResearchTransaction===true;
 if(nested&&!db.isTransaction)return wait('OUTER_TRANSACTION_REQUIRED');
 let begun=false;
 const rollback=()=>db.exec(nested?'ROLLBACK TO owned_queue_unit; RELEASE owned_queue_unit':'ROLLBACK');
 try{
 db.exec(nested?'SAVEPOINT owned_queue_unit':'BEGIN IMMEDIATE');begun=true;
 const r=fn();
 if(r.status==='WAIT')rollback();else db.exec(nested?'RELEASE owned_queue_unit':'COMMIT');
 return r;
 }catch{if(begun)try{rollback()}catch{}return wait('LOCAL_QUEUE_ERROR')}
 }
 const active=s=>new Set(Object.values(s.registry.holdings).filter(h=>!h.archived).map(h=>h.instrumentId));
 function enqueue(r){return tx(()=>{
 const current=journal.latest();
 if(!current||r?.revision!==current.revision||typeof r.id!=='string'||!/^[A-Za-z0-9._:-]{1,128}$/.test(r.id)||!Array.isArray(r.sessions)||!r.sessions.length||r.sessions.length>25200)return wait('INVALID_REQUEST');
 if(db.prepare('SELECT id FROM research_owned_queue WHERE id=?').get(r.id))return wait('DUPLICATE_ID');
 if(db.prepare('SELECT count(*) AS n FROM research_owned_queue').get().n>=25200)return wait('QUEUE_LIMIT');
 const targets=active(current);
 if(r.sessions.some(s=>!targets.has(s?.instrumentId)))return wait('INACTIVE_TARGET');
 const existing=db.prepare('SELECT instrument_id AS instrumentId,session_date AS date FROM research_owned_sessions LIMIT 25201').all();
 const review=reviewSessionReservations(existing,r.sessions);
 if(review.status!=='REVIEW_READY')return wait(review.reason);
 if(review.overlap.length)return wait('SESSION_ALREADY_RESERVED');
 if(existing.length+review.available.length>25200)return wait('SESSION_LIMIT');
 db.prepare("INSERT INTO research_owned_queue VALUES (?,?,'QUEUED')").run(r.id,r.revision);
 const insert=db.prepare('INSERT INTO research_owned_sessions VALUES (?,?,?)');
 for(const s of review.available)insert.run(s.instrumentId,s.date,r.id);
 return {...locked,status:'LOCAL_QUEUED',reserved:review.available.length};
 })}
 function reconcile(){return tx(()=>{
 const current=journal.latest();if(!current)return wait('REGISTRY_MISSING');
 const targets=active(current),decisions=[];
 for(const r of db.prepare("SELECT * FROM research_owned_queue WHERE state='QUEUED'").all()){
 if(r.revision>current.revision||!journal.read(r.revision))throw Error('REVISION_INVALID');
 if(r.revision===current.revision)continue;
 const sessions=db.prepare('SELECT instrument_id FROM research_owned_sessions WHERE owner=?').all(r.id);
 if(!sessions.length)throw Error('OWNERSHIP_MISSING');
 const state=sessions.every(s=>!targets.has(s.instrument_id))?'CANCELLED':'REPLAN_REQUIRED';
 db.prepare('UPDATE research_owned_queue SET state=? WHERE id=?').run(state,r.id);
 const released=db.prepare('DELETE FROM research_owned_sessions WHERE owner=?').run(r.id).changes;
 decisions.push({id:r.id,state,released});
 }
 return {...locked,status:'LOCAL_RECONCILED',decisions};
 })}
 return {enqueue,reconcile,list:()=>db.prepare('SELECT * FROM research_owned_queue ORDER BY id').all(),count:()=>db.prepare('SELECT count(*) AS n FROM research_owned_sessions').get().n};
}
