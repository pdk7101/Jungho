// IEUM INVEST — 박정호; AI assistance 이음. Dedicated synthetic SQLite only.
import {DatabaseSync} from 'node:sqlite';
import {openOwnedQueue} from './history-owned-queue.mjs';
import {openQuotaReservationStore} from './history-quota-reservation-store.mjs';
const locked={researchOnly:true,dispatchAuthorized:false,executionAuthorized:false,storageAuthorized:false,deleteStored:false,providerCalls:0};
const wait=reason=>({...locked,status:'WAIT',reason});
const kindOf=id=>typeof id==='string'&&/^KR:(KOSPI|KOSDAQ):[A-Z0-9]{6}$/.test(id)?'stock':
 typeof id==='string'&&/^KR:KRX-ETF:[A-Z0-9]{6}$/.test(id)?'etf':null;
export function openIntegratedHistoryQueue(db,{sandboxAuthorized=false}={}){
 if(!(db instanceof DatabaseSync)||sandboxAuthorized!==true||db.isTransaction)throw Error('LOCAL_SANDBOX_REQUIRED');
 const options={sandboxAuthorized:true,nestedResearchTransaction:true};
 const queue=openOwnedQueue(db,options),quota=openQuotaReservationStore(db,options);
 // Reject legacy/unpaired reservations rather than guessing their ownership.
 function paired(){
 const owners=queue.list(),rows=db.prepare('SELECT id,kind,calls FROM research_quota_reservations').all();
 const sessions=db.prepare('SELECT owner,instrument_id AS instrumentId FROM research_owned_sessions').all();
 const groups=new Map(),ledgers=new Map(rows.map(r=>[r.id,r]));
 for(const s of sessions){if(!groups.has(s.owner))groups.set(s.owner,[]);groups.get(s.owner).push(s)}
 for(const o of owners){
 const group=groups.get(o.id)||[],r=ledgers.get(o.id);
 if(o.state==='QUEUED'){
 if(!r||!group.length||r.calls!==group.length||!['stock','etf'].includes(r.kind)||group.some(s=>kindOf(s.instrumentId)!==r.kind))return false;
 }else if(r||group.length)return false;
 groups.delete(o.id);ledgers.delete(o.id);
 }
 return !groups.size&&!ledgers.size;
 }
 function atomic(fn){
 if(db.isTransaction)return wait('OUTER_TRANSACTION_ACTIVE');
 let begun=false;
 try{
 db.exec('BEGIN IMMEDIATE');begun=true;
 if(!paired()){db.exec('ROLLBACK');return wait('PAIR_RECONCILIATION_REQUIRED')}
 const r=fn();
 if(r.status==='WAIT'){db.exec('ROLLBACK');return r}
 if(!paired())throw Error('UNPAIRED');
 db.exec('COMMIT');return r;
 }catch{if(begun&&db.isTransaction)try{db.exec('ROLLBACK')}catch{}return wait('LOCAL_INTEGRATION_BLOCKED')}
 }
 function enqueue({request,now,evidence}={}){
 if(evidence?.syntheticOnly!==true||evidence?.localReservationsExcluded!==true)return wait('SYNTHETIC_DISJOINT_EVIDENCE_REQUIRED');
 if(!Array.isArray(request?.sessions)||!request.sessions.length||request.sessions.length>25200)return wait('INVALID_REQUEST');
 const kind=kindOf(request.sessions[0]?.instrumentId);
 if(!kind||request.sessions.some(s=>kindOf(s?.instrumentId)!==kind))return wait('UNSUPPORTED_OR_MIXED_KIND');
 return atomic(()=>{
 const queued=queue.enqueue(request);
 if(queued.status!=='LOCAL_QUEUED')return wait(queued.reason);
 // Conservative synthetic rehearsal: one call unit for each owned session.
 // Not a provider paging/charging guarantee and never trusts request.calls.
 const reserved=quota.reserve({request:{id:request.id,kind,state:'QUEUED',calls:queued.reserved},now,evidence});
 if(reserved.status!=='LOCAL_QUOTA_RESERVED')return wait(reserved.reason);
 return {...locked,status:'LOCAL_PAIRED',sessions:queued.reserved,syntheticCallUnits:queued.reserved,remainingAfterQueue:reserved.remainingAfterQueue};
 });
 }
 function reconcile(){return atomic(()=>{
 const result=queue.reconcile();
 if(result.status!=='LOCAL_RECONCILED')return wait(result.reason);
 const remove=db.prepare('DELETE FROM research_quota_reservations WHERE id=? AND calls=?');
 // Only never-dispatched synthetic reservations; no real usage is refunded.
 for(const d of result.decisions)if(remove.run(d.id,d.released).changes!==1)throw Error('QUOTA_RELEASE_MISMATCH');
 return {...locked,status:'LOCAL_PAIRED_RECONCILED',decisions:result.decisions};
 })}
 return {enqueue,reconcile,list:queue.list,count:()=>({sessions:queue.count(),quotaReservations:quota.count()})};
}
