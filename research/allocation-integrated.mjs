// IEUM INVEST — 박정호 / AI assistance 이음. Research only.
import {allocate} from './allocation.mjs';
import {opportunity} from './opportunity.mjs';
export function integratedAllocation(input={}){
 const base=allocate(input);
 if(base.status!=='READY')return base;
 const rows=base.rows.map((r,i)=>{
  const source=input.rows[i];
  if(r.reason!=='BASE_REFERENCE_ONLY')return r;
  const evidence={...source.opportunityEvidence,market:source.market,symbol:source.symbol,date:source.date,expectedDate:source.expectedDate,signal:source.signal,confirmed:source.confirmed,eligible:source.eligible,fx:source.fx,fxVerified:source.fxVerified};
  const o=opportunity({policy:source.opportunityPolicy,evidence,remaining:base.pools.opportunityRemaining,weightBps:source.weightBps,reconciliation:input.reconciliation});
  return {...r,opportunity:o.amount,opportunityReason:o.reason,eventKey:o.eventKey};
 });
 const baseTotal=rows.reduce((s,r)=>s+r.base,0),opportunityTotal=rows.reduce((s,r)=>s+r.opportunity,0);
 if(!Number.isSafeInteger(baseTotal)||!Number.isSafeInteger(opportunityTotal)||baseTotal>base.pools.baseRemaining||opportunityTotal>base.pools.opportunityRemaining)return {status:'WAIT',reason:'INTEGRATED_CAP_BLOCK',rows:[],researchOnly:true,orders:[]};
 return {...base,rows,totals:{base:baseTotal,opportunity:opportunityTotal,combined:baseTotal+opportunityTotal},researchOnly:true,orders:[]};
}
