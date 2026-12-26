// IEUM INVEST | Owner 박정호; AI assistant 이음.
// Synthetic end-to-end comparison only; never emits a decision or certifies real history.
import {reviewKrSplitPricePair} from './kr-split-price-pair-review.mjs';
import {technicalPriceOnlyResearchMetrics} from './technical-metrics.mjs';
export function reviewKrLongPrice({mode,pair}={}){
 const base={researchOnly:true,verified:false,analysisReady:false,volumeVerified:false,totalReturnVerified:false,orders:[]};
 const wait=reason=>({...base,status:'WAIT',reason,metrics:null});
 if(mode!=='synthetic-review')return wait('SYNTHETIC_ONLY');
 if(!Array.isArray(pair?.sessions)||pair.sessions.length!==252)return wait('MISSING_SESSIONS');
 const check=reviewKrSplitPricePair(pair);
 if(!check.matched)return wait(check.reason);
 // evidenceConfirmed here is an internal synthetic-comparison flag, not provider authorization.
 const r=technicalPriceOnlyResearchMetrics({market:'KR',bars:pair.candidate.rows,expected:pair.asOf,verifiedSessions:pair.sessions,evidenceConfirmed:true});
 if(r.status!=='PRICE_METRICS_REVIEW_ONLY')return wait(r.reason);
 return {...base,status:r.status,reason:'SYNTHETIC_PAIR_MATCH_ONLY',date:r.date,count:r.count,metrics:r.metrics};
}
