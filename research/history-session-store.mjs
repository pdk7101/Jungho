// IEUM INVEST — 박정호; AI assistance 이음. Local research only.
import {DatabaseSync} from 'node:sqlite';
import {reviewSessionReservations} from './history-session-reservation.mjs';
export function openSessionStore(db,{sandboxAuthorized=false}={}){
 if(!(db instanceof DatabaseSync)||sandboxAuthorized!==true)throw Error('LOCAL_SANDBOX_REQUIRED');
 db.exec('CREATE TABLE IF NOT EXISTS research_session_reservation (instrument_id TEXT NOT NULL, session_date TEXT NOT NULL, PRIMARY KEY(instrument_id,session_date)) STRICT');
 const locked={dispatchAuthorized:false,providerCalls:0,storageAuthorized:false};
 const wait=reason=>({...locked,status:'WAIT',reason});
 function reserve(candidate){
 let begun=false;
 try{
 db.exec('BEGIN IMMEDIATE');begun=true;
 const existing=db.prepare('SELECT instrument_id AS instrumentId, session_date AS date FROM research_session_reservation LIMIT 25201').all();
 const review=reviewSessionReservations(existing,candidate);
 if(review.status!=='REVIEW_READY'||existing.length+review.available.length>25200){db.exec('ROLLBACK');begun=false;return wait(review.reason||'CAPACITY_LIMIT')}
 const insert=db.prepare('INSERT INTO research_session_reservation VALUES (?,?)');
 for(const r of review.available)insert.run(r.instrumentId,r.date);
 db.exec('COMMIT');begun=false;
 return {...locked,status:'LOCAL_RESERVED',added:review.available.length,overlap:review.overlap.length};
 }catch{if(begun)try{db.exec('ROLLBACK')}catch{}return wait('LOCAL_RESERVATION_ERROR')}
 }
 return {reserve,count:()=>db.prepare('SELECT count(*) AS n FROM research_session_reservation').get().n};
}
