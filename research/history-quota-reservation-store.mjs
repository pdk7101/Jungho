// IEUM INVEST — 박정호; AI assistance 이음. Synthetic local rehearsal only.
import {DatabaseSync} from 'node:sqlite';
import {reviewQueueQuota} from './history-queue-quota-review.mjs';
export function openQuotaReservationStore(db,{sandboxAuthorized=false,nestedResearchTransaction=false}={}){
 if(!(db instanceof DatabaseSync)||sandboxAuthorized!==true)throw Error('LOCAL_SANDBOX_REQUIRED');
 db.exec("CREATE TABLE IF NOT EXISTS research_quota_reservations (id TEXT PRIMARY KEY, kind TEXT NOT NULL, calls INTEGER NOT NULL, reset_at TEXT NOT NULL, scope TEXT NOT NULL, unit_cost INTEGER NOT NULL) STRICT");
 const locked={dispatchAuthorized:false,executionAuthorized:false,providerCalls:0,storageAuthorized:false};
 const wait=reason=>({...locked,status:'WAIT',reason});
 function reserve({request,now,evidence}={}){
 let begun=false;
 const nested=nestedResearchTransaction===true;
 if(nested&&!db.isTransaction)return wait('OUTER_TRANSACTION_REQUIRED');
 const rollback=()=>db.exec(nested?'ROLLBACK TO quota_unit; RELEASE quota_unit':'ROLLBACK');
 try{
 if(evidence?.syntheticOnly!==true||evidence?.localReservationsExcluded!==true)return wait('SYNTHETIC_DISJOINT_EVIDENCE_REQUIRED');
 db.exec(nested?'SAVEPOINT quota_unit':'BEGIN IMMEDIATE');begun=true;
 const rows=db.prepare('SELECT * FROM research_quota_reservations LIMIT 25201').all();
 if(rows.length>=25200||rows.some(r=>r.id===request?.id))throw Error('LEDGER_LIMIT_OR_DUPLICATE');
 // No automatic expiry or pool migration: changed evidence requires reconciliation.
 if(rows.some(r=>r.reset_at!==evidence.resetAt||r.scope!==evidence.scope||r.unit_cost!==evidence.costPerRequest))throw Error('POOL_RECONCILIATION_REQUIRED');
 const pending=rows.map(r=>({id:r.id,kind:r.kind,calls:r.calls,state:'QUEUED'}));
 const review=reviewQueueQuota({kind:request?.kind,now,evidence,pending:[...pending,request],requestId:request?.id});
 if(review.status!=='QUEUE_QUOTA_REVIEW_READY'){rollback();begun=false;return wait(review.reason)}
 db.prepare('INSERT INTO research_quota_reservations VALUES (?,?,?,?,?,?)').run(request.id,request.kind,request.calls,evidence.resetAt,evidence.scope,evidence.costPerRequest);
 db.exec(nested?'RELEASE quota_unit':'COMMIT');begun=false;
 return {...locked,status:'LOCAL_QUOTA_RESERVED',remainingAfterQueue:review.remainingAfterQueue};
 }catch{if(begun)try{rollback()}catch{}return wait('LOCAL_LEDGER_BLOCKED')}
 }
 return {reserve,count:()=>db.prepare('SELECT count(*) AS n FROM research_quota_reservations').get().n};
}
