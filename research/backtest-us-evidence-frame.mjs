// IEUM INVEST — 박정호 / AI assistance 이음. US/USD-KRW offline research only.
import {createHash} from 'node:crypto';
import {assessCoverage} from './history-coverage-assessment.mjs';
import {reviewProviderRight} from './provider-rights-registry.mjs';
import {pointInTime} from './backtest-point-in-time.mjs';
const ref=x=>typeof x==='string'&&!!x.trim();
const money=n=>Number.isSafeInteger(n)&&n>=0;
const ny=new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'});
const nyDay=s=>{const parts=Object.fromEntries(ny.formatToParts(new Date(s)).map(p=>[p.type,p.value]));return parts.year+'-'+parts.month+'-'+parts.day;};
const blocked=reason=>({status:'WAIT',reason,researchOnly:true,backtestReady:false,executionAuthorized:false,providerCalls:0,orders:[]});
// Manifest/hash, source, rights, calendar, listing and timestamps are independently reviewed inputs,
// not proof of authenticity merely because flags or a hash are present.
export function reviewUSHistoryEvidence({bytes,manifest,calendar,listing,rights,reviewedAt,decisionAt}={}){
 try{
  const m=manifest;
  if(m?.reviewed!==true||m.market!=='US'||!['synthetic','historical'].includes(m.dataMode)||
     !/^[A-Z0-9][A-Z0-9.-]*$/.test(m.symbol??'')||
     ![m.evidenceRef,m.provider,m.source,m.fxProvider,m.fxSource].every(ref)||m.fxUnit!=='KRW_PER_USD')return blocked('MANIFEST_UNVERIFIED');
  if(!(reviewedAt instanceof Date)||!Number.isFinite(+reviewedAt)||!Number.isFinite(Date.parse(decisionAt))||+reviewedAt<Date.parse(decisionAt))return blocked('REVIEW_TIME');
  const permitted=p=>['personal-analysis','storage','derived-data'].every(scope=>reviewProviderRight(rights,p,scope,reviewedAt).allowed);
  if(!permitted(m.provider)||!permitted(m.fxProvider))return blocked('RIGHTS_UNVERIFIED');
  if(!(bytes instanceof Uint8Array)||!bytes.length||!/^[a-f0-9]{64}$/.test(m.sha256??'')||createHash('sha256').update(bytes).digest('hex')!==m.sha256)return blocked('HASH_MISMATCH');
  const rows=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
  if(!Array.isArray(rows)||rows.length!==252||calendar?.verified!==true||calendar.market!=='US'||!ref(calendar.evidenceRef)||
     !Array.isArray(calendar.sessions)||listing?.verified!==true||listing.symbol!==m.symbol||listing.market!=='US'||!ref(listing.evidenceRef))return blocked('COVERAGE_UNVERIFIED');
  const coverage=assessCoverage({sessions:calendar.sessions,observed:rows.map(r=>r?.date),listingDate:listing.date,listingVerified:true,calendarVerified:true});
  if(coverage.status!=='COVERAGE_READY')return blocked('COVERAGE_UNVERIFIED');
  const sessions=calendar.sessions.slice(-252);
  if(rows.some((r,i)=>r.date!==sessions[i]||r.source!==m.source||r.fxSource!==m.fxSource||
     r.provider!==m.provider||r.fxProvider!==m.fxProvider||r.fxUnit!==m.fxUnit||
     ![r.priceEvidenceRef,r.fxEvidenceRef,r.adjustmentEvidenceRef].every(ref)))return blocked('SOURCE_OR_SESSION_MISMATCH');
  const history={market:'US',symbol:m.symbol,mode:m.dataMode,calendarVerified:true,sessions,rows};
  const check=pointInTime({history,decisionAt,decisionSession:sessions.at(-1)});
  if(check.status!=='POINT_IN_TIME_READY')return blocked(check.reason);
  // Conservative first FX policy: same New York session date and published no later than
  // the close. No stale carry-forward, inferred conversion, inverse rate or after-close FX.
  if(rows.some(r=>nyDay(r.closeAt)!==r.date||r.fxDate!==r.date||nyDay(r.fxAvailableAt)!==r.fxDate||
     Date.parse(r.fxAvailableAt)>Date.parse(r.closeAt)))return blocked('FX_OR_CLOSE_SESSION_TIMING');
  return {status:'US_EVIDENCE_READY',coverage:252,mode:m.dataMode,rows:check.rows,
   researchOnly:true,backtestReady:false,executionAuthorized:false,providerCalls:0,orders:[]};
 }catch{return blocked('INVALID_EVIDENCE');}
}
export function prepareUSBacktestFrame({signalEvidence,executionEvidence,decision,assumptions,mode}={}){
 if(!['synthetic','historical'].includes(mode)||decision?.verified!==true||decision.mode!==mode||
    !['BUY','HOLD','STOP'].includes(decision.direction)||!ref(decision.evidenceRef)||!ref(decision.id))return blocked('DECISION_UNVERIFIED');
 if(assumptions?.reviewed!==true||!ref(assumptions.evidenceRef)||assumptions.noCorporateActionsVerified!==true||
    assumptions.fillModel!=='next-session-close'||!money(assumptions.budget)||!money(assumptions.contribution)||
    !money(assumptions.feeBps)||assumptions.feeBps>10000)return blocked('ASSUMPTIONS_UNVERIFIED');
 const a=reviewUSHistoryEvidence(signalEvidence),b=reviewUSHistoryEvidence(executionEvidence);
 if(a.status!=='US_EVIDENCE_READY'||b.status!=='US_EVIDENCE_READY'||a.mode!==mode||b.mode!==mode)return blocked('HISTORY_UNVERIFIED');
 const am=signalEvidence.manifest,bm=executionEvidence.manifest;
 if(['symbol','provider','source','fxProvider','fxSource','fxUnit'].some(k=>am[k]!==bm[k]))return blocked('SOURCE_MISMATCH');
 const prior=a.rows.at(-1),next=b.rows.at(-1),date=next.date,symbol=prior.symbol;
 if(decision.symbol!==symbol||decision.date!==prior.date||decision.decidedAt!==signalEvidence.decisionAt||
    date<=prior.date||b.rows.at(-2).date!==prior.date||Date.parse(signalEvidence.decisionAt)>=Date.parse(next.closeAt))return blocked('SESSION_OR_DECISION');
 // Adjusted close vintages may differ across cutoffs; raw prices and FX observations may not.
 const keys=['date','symbol','rawClose','closeAt','availableAt','fx','fxDate','fxAvailableAt','adjustmentBasis'];
 if(a.rows.slice(1).some((r,i)=>keys.some(k=>r[k]!==b.rows[i][k])))return blocked('OVERLAP_MISMATCH');
 const quote=r=>({market:'US',symbol,date:r.date,expectedDate:r.date,calendarVerified:true,verified:true,rawPrice:r.rawClose,fx:r.fx,fxVerified:true});
 const signal={id:decision.id,market:'US',symbol,date:prior.date,direction:decision.direction,verified:true,mode};
 const execution={market:'US',symbol,date,nextSession:date,calendarVerified:true,verified:true,mode,rawPrice:next.rawClose,fx:next.fx,fxVerified:true};
 const compact=prior.date.replaceAll('-','');
 const frame={date,events:assumptions.contribution?[{id:'contribution:'+date,date,type:'contribution',amount:assumptions.contribution,verified:true,startOfDayVerified:true}]:[],
  allocationInput:{budget:assumptions.budget,month:date.slice(0,7),revision:1,expectedRevision:1,
   rows:[{market:'US',symbol,weightBps:10000,signal:decision.direction,eligible:true,confirmed:true,date:compact,expectedDate:compact,close:prior.rawClose,fx:prior.fx,fxVerified:true,sessions:1}]},
  executionInputs:decision.direction==='BUY'?[{mode,feeBps:assumptions.feeBps,shareMode:'whole',quantityStep:1,signal,execution}]:[]};
 return {status:'FRAME_REVIEW_READY',frame,valuation:{date,verified:true,preFlowQuotes:[quote(prior)],closeQuotes:[quote(next)]},
  mode,fillModel:assumptions.fillModel,researchOnly:true,backtestReady:false,executionAuthorized:false,providerCalls:0,orders:[]};
}
