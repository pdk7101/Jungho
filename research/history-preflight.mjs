// IEUM INVEST — 박정호 / AI assistance 이음. Research only.
import {prepareHistory} from './history-preparation.mjs';
import {requestPlan} from './history-request-plan.mjs';
import {quotaPreflight} from './history-quota.mjs';
export function historyPreflight({preparation,registry,maxRequests,quota,now}={}){
 const fail=(stage,reason)=>({status:'WAIT',stage,reason,requests:[],providerCalls:0,executionAuthorized:false,orders:[]});
 const p=prepareHistory(preparation);
 if(p.status!=='PLAN_READY')return fail('inventory',p.reason);
 if(p.totalMissing===0)return {...fail('inventory','NO_GAPS'),status:'NO_GAPS',inventory:p.inventory};
 const q=requestPlan({plan:p,registry,maxRequests});
 if(q.status!=='REQUEST_PLAN_READY')return fail('grouping',q.reason);
 const z=quotaPreflight({plan:q,quota,now});
 if(z.status!=='PREFLIGHT_READY')return fail('quota',z.reason);
 return {...z,status:z.requests.length?'HISTORY_PREFLIGHT_READY':'WAIT',inventory:p.inventory,totalMissing:p.totalMissing,plannedRequests:q.totalRequests,researchOnly:true};
}
