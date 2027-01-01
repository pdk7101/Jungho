// IEUM INVEST — 박정호 / AI assistance 이음. Offline KR history evidence only.
// The expected hash, entitlement, calendar, listing, and adjustment records must come from
// independently reviewed sources. No caller flag or hash alone proves market-data provenance.
import {verifyHistoryBytes} from './history-integrity.mjs';
import {assessCoverage} from './history-coverage-assessment.mjs';
import {adjustmentGate} from './history-adjustment-gate.mjs';
import {reviewProviderRight} from './provider-rights-registry.mjs';
import {pointInTime} from './backtest-point-in-time.mjs';
const reference=x=>typeof x==='string'&&!!x.trim();
export function reviewKRHistoryEvidence({bytes,manifest,calendar,listing,adjustments,rights,reviewedAt,decisionAt}={}){
 const wait=(stage,reason,extra={})=>({status:'WAIT',stage,reason,...extra,researchOnly:true,backtestReady:false,executionAuthorized:false,providerCalls:0,orders:[]});
 if(manifest?.reviewed!==true||!reference(manifest.evidenceRef)||!reference(manifest.provider)||!reference(manifest.source)||
    !/^[0-9A-Z]{6}$/.test(manifest.symbol??'')||manifest.market!=='KR')return wait('manifest','SOURCE_UNVERIFIED');
 const permitted=provider=>['personal-analysis','storage','derived-data'].every(scope=>reviewProviderRight(rights,provider,scope,reviewedAt).allowed);
 if(!permitted(manifest.provider))return wait('rights','RAW_RIGHTS_UNVERIFIED');
 const raw=verifyHistoryBytes({bytes,sha256:manifest.sha256,source:manifest.source});
 if(raw.status!=='RAW_INVENTORY_READY'||raw.hashVerified!==true)return wait('integrity',raw.reason);
 if(raw.rows.some(r=>r.symbol!==manifest.symbol))return wait('identity','MIXED_SYMBOL');
 if(calendar?.verified!==true||!reference(calendar.evidenceRef)||listing?.verified!==true||
    listing.symbol!==manifest.symbol||!reference(listing.evidenceRef))return wait('coverage','CALENDAR_OR_LISTING_UNVERIFIED');
 const iso=r=>r.trade_date.slice(0,4)+'-'+r.trade_date.slice(4,6)+'-'+r.trade_date.slice(6);
 const coverage=assessCoverage({sessions:calendar.sessions,observed:raw.rows.map(iso),listingDate:listing.date,
    listingVerified:true,calendarVerified:true});
 if(coverage.status!=='COVERAGE_READY')return wait('coverage',coverage.reason,{observed:coverage.observed??null,exactMissing:coverage.exactMissing});
 const sessions=calendar.sessions.slice(-252);
 if(raw.rows.length!==252||raw.rows.some(r=>!sessions.includes(iso(r))))return wait('coverage','EXACT_WINDOW_REQUIRED');
 if(!Array.isArray(adjustments)||adjustments.some(e=>!e||!reference(e.evidenceRef)||!reference(e.provider)||
    !permitted(e.provider)))return wait('rights','ADJUSTMENT_RIGHTS_UNVERIFIED');
 const gate=adjustmentGate({inventory:raw,evidence:adjustments});
 if(gate.status!=='ADJUSTMENT_EVIDENCE_READY')return wait('adjustment',gate.reason);
 // Do not assume a publication time or price vintage from date alone.
 const byDate=new Map(raw.rows.map(r=>[iso(r),r]));
 const adj=new Map(adjustments.map(e=>[e.trade_date,e]));
 const rows=sessions.map(date=>{
  const r=byDate.get(date),e=adj.get(r.trade_date);
  return {market:'KR',symbol:r.symbol,date,mode:'historical',verified:true,source:manifest.source,
   rawClose:r.close,adjustedClose:e.adjustedClose,adjustmentBasis:e.basis,closeAt:e.closeAt,availableAt:e.rawAvailableAt,
   adjustmentVintageVerified:e.adjustmentVintageVerified===true,adjustmentAvailableAt:e.adjustmentAvailableAt};
 });
 // Actual market close date must agree with the session (KST, no future dates).
 if(rows.some(r=>!Number.isFinite(Date.parse(r.closeAt))||new Date(Date.parse(r.closeAt)+9*3600000).toISOString().slice(0,10)!==r.date))return wait('timing','CLOSE_SESSION_MISMATCH');
 const check=pointInTime({history:{market:'KR',symbol:manifest.symbol,mode:'historical',calendarVerified:true,sessions,rows},
    decisionAt,decisionSession:sessions.at(-1)});
 if(check.status!=='POINT_IN_TIME_READY')return wait('timing',check.reason);
 return {status:'EVIDENCE_REVIEW_READY',stage:'review',reason:'RESEARCH_ONLY',coverage:252,
   researchOnly:true,backtestReady:false,executionAuthorized:false,providerCalls:0,orders:[]};
}
