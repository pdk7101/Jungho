// IEUM INVEST — 박정호 / AI assistance 이음. Offline only.
import {planContiguousPages} from './history-contiguous-page-plan.mjs';
export function reviewPagePlan({sessions,tasks,calendarReviewed,proposed}={}){
 const locked={researchOnly:true,dispatchAuthorized:false,executionAuthorized:false,storageAuthorized:false,providerCalls:0,providerCostVerified:false};
 const wait=reason=>({...locked,status:'WAIT',reason});
 const expected=planContiguousPages({sessions,tasks,calendarReviewed});
 if(expected.status!=='PAGE_ESTIMATE_READY')return wait(expected.reason);
 if(proposed?.status!=='PAGE_ESTIMATE_READY'||!Array.isArray(proposed.pages)||proposed.pages.length!==expected.pages.length||proposed.totalMissing!==expected.totalMissing||proposed.estimatedPages!==expected.estimatedPages)return wait('PLAN_MISMATCH');
 for(let i=0;i<expected.pages.length;i++){
 const a=expected.pages[i],b=proposed.pages[i];
 if(!b||a.symbol!==b.symbol||a.from!==b.from||a.to!==b.to||a.estimatedRows!==b.estimatedRows||!Array.isArray(b.dates)||a.dates.length!==b.dates.length||a.dates.some((d,j)=>d!==b.dates[j]))return wait('PAGE_MISMATCH');
 }
 return {...locked,status:'PAGE_COVERAGE_REVIEW_READY',totalMissing:expected.totalMissing,estimatedPages:expected.estimatedPages,pages:expected.pages};
}
