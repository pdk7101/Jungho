// IEUM INVEST — 박정호 / AI assistance 이음. Synthetic local decision review.
import {DatabaseSync} from 'node:sqlite';
import {isDeepStrictEqual} from 'node:util';
import {prepareNoteSnapshot} from './invest-note-snapshot.mjs';
import {reviewNoteReturns} from './invest-note-review.mjs';
import {reviewCashReturn} from './invest-note-cash-return.mjs';
import {readTimedNoteRevision} from './timed-note-revision.mjs';
import {reviewLinkedNet} from './saved-note-net-link.mjs';

const locked={researchOnly:true,providerCalls:0,storageAuthorized:false};
const wait=reason=>({...locked,status:'WAIT',reason});
const date=d=>typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(d).toISOString().slice(0,10)===d;
const decimal=s=>typeof s==='string'&&/^(0|[1-9][0-9]{0,14})(\.[0-9]{1,12})?$/.test(s);
const marketDate=(s,currency)=>new Intl.DateTimeFormat('sv-SE',{timeZone:currency==='KRW'?'Asia/Seoul':'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(s));

export function reviewSavedNote(db,{sandboxAuthorized=false,syntheticOnly=false,id,revision,timedRevision=false,evidence,calendar,bars,cutoff,cash,netEvidence}={}){
 if(!(db instanceof DatabaseSync)||db.isTransaction||sandboxAuthorized!==true||syntheticOnly!==true)return wait('SANDBOX');
 if(typeof id!=='string'||!/^[A-Za-z0-9_-]{1,80}$/.test(id)||!Number.isSafeInteger(revision)||revision<1||(timedRevision!==true&&revision!==1))return wait('FIRST_REVISION_ONLY');
 let s;
 if(timedRevision===true){
  const timed=readTimedNoteRevision(db,{sandboxAuthorized,syntheticOnly,id,revision});
  if(timed.status!=='TIMED_REVISION_FOUND')return wait(timed.reason);
  s=timed.snapshot;
 }else try{
  // A single read statement binds both immutable historical rows without initializing storage.
  const r=db.prepare('SELECT h.payload AS note,s.payload AS snapshot FROM research_note_history h JOIN research_note_snapshots s ON h.id=s.id AND h.revision=s.revision WHERE h.id=? AND h.revision=?').get(id,revision);
  if(!r)return wait('SNAPSHOT_MISSING');
  const note=JSON.parse(r.note);s=JSON.parse(r.snapshot);
  const common={instrumentId:s.instrumentId,syntheticOnly:true};
  const validated=prepareNoteSnapshot({note,quote:{...s.quote,...common,currency:s.currency,final:true},position:{...s.position,...common,currency:s.currency},decision:{...s.decision,...common,quoteAsOf:s.quote.asOf}});
  if(validated.status!=='NOTE_SNAPSHOT_READY'||!isDeepStrictEqual(validated.snapshot,s)||s.noteId!==id)return wait('SNAPSHOT_INVALID');
 }catch{return wait('READ_BLOCKED')}
 const {instrumentId,currency}=s;
 // Explicit synthetic evidence: no split over the entire supplied interval; never infer adjustment provenance.
 if(!evidence||evidence.syntheticOnly!==true||evidence.calendarReviewed!==true||evidence.noSplitThrough!==cutoff||!date(cutoff)||evidence.instrumentId!==instrumentId||evidence.quoteAsOf!==s.quote.asOf||evidence.rawClose!==s.quote.close||typeof evidence.basisId!=='string'||!/^[A-Za-z0-9_-]{1,80}$/.test(evidence.basisId))return wait('BASELINE_EVIDENCE');
 const baselineDate=evidence.sessionDate;
 if(!date(baselineDate)||[s.quote.asOf,s.decision.asOf,s.recordedAt].some(t=>marketDate(t,currency)!==baselineDate))return wait('BASELINE_SESSION');
 if(!Array.isArray(bars)||bars.length>3000||bars.some(b=>b?.currency!==currency||b.basisId!==evidence.basisId||b.syntheticOnly!==true))return wait('BAR_SCOPE');
 const base=bars.find(b=>b.date===baselineDate);
 if(!base||base.close!==s.quote.close)return wait('BASELINE_PRICE_MISMATCH');
 const price=reviewNoteReturns({instrumentId,baselineDate,calendar,bars,cutoff,syntheticOnly:true});
 if(price.status!=='REVIEW_READY')return wait(price.reason);
 let cashValid=false;
 if(cash?.syntheticOnly===true&&date(cash.completeThrough)&&cash.completeThrough>=baselineDate&&cash.completeThrough<=cutoff&&cash.instrumentId===instrumentId&&cash.currency===currency&&cash.basisId===evidence.basisId&&Array.isArray(cash.distributions)&&cash.distributions.length<=1000){
  const ids=new Set();
  cashValid=cash.distributions.every(d=>{
   if(!d||typeof d.id!=='string'||!d.id||ids.has(d.id)||d.instrumentId!==instrumentId||d.currency!==currency||d.basisId!==evidence.basisId||d.syntheticOnly!==true||d.basis!=='SPLIT_ADJUSTED_PER_SHARE'||d.gross!==true||!date(d.exDate)||!date(d.paidDate)||d.exDate<=baselineDate||d.paidDate<d.exDate||d.paidDate>cash.completeThrough||!decimal(d.amount))return false;
   ids.add(d.id);return true;
  });
 }
 const results=price.results.map(p=>{
  let grossCash={status:'WAIT',reason:'CASH_COVERAGE'};
  if(p.status!=='READY')grossCash={status:p.status};
  else if(cashValid&&p.target<=cash.completeThrough){
   const target=bars.find(b=>b.date===p.target);
   grossCash=reviewCashReturn({instrumentId,currency,baseline:base,target,distributions:cash.distributions.filter(d=>d.paidDate<=p.target),complete:true,syntheticOnly:true});
  }
  let netKRW={status:'WAIT',reason:'ACCOUNT_FLOW_LINK_REQUIRED'};
  if(netEvidence){
   if(p.status!=='READY')netKRW={status:p.status};
   else if(grossCash.status!=='CASH_RETURN_READY')netKRW={status:'WAIT',reason:'GROSS_CASH_REQUIRED'};
   else netKRW=reviewLinkedNet({snapshot:s,revision,baseline:base,target:bars.find(b=>b.date===p.target),distributions:cash.distributions.filter(d=>d.paidDate<=p.target),evidence:netEvidence,basisId:evidence.basisId,cutoff});
  }
  return {...p,grossCash,netKRW};
 });
 return {...locked,status:'SAVED_NOTE_REVIEW_READY',id,revision,instrumentId,currency,baselineDate,observedAt:s.recordedAt,quoteAsOf:s.quote.asOf,signal:s.decision.signal,cutoff,results};
}
