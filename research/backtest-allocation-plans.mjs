// IEUM INVEST — 박정호 / AI assistance 이음. Research only.
import {integratedAllocation} from './allocation-integrated.mjs';
import {candidateRatios} from './backtest-compare.mjs';
export function buildAllocationPlans({allocationInput,baseBps,executionInputs,mode}={}){
 const fail=reason=>({status:'INSUFFICIENT_EVIDENCE',reason,researchOnly:true,orders:[]});
 if(!allocationInput||!candidateRatios.includes(baseBps)||!Array.isArray(allocationInput.rows)||!Array.isArray(executionInputs)||!['synthetic','historical'].includes(mode))return fail('INPUT');
 const allocation=integratedAllocation({...allocationInput,ratioBps:baseBps});
 if(allocation.status!=='READY')return fail(allocation.reason);
 const plans=[];
 for(let i=0;i<allocation.rows.length;i++){
  const row=allocation.rows[i],src=allocationInput.rows[i],amount=row.base+row.opportunity;
  if(!Number.isSafeInteger(amount)||amount<0)return fail('AMOUNT');
  if(amount===0)continue;
  const matches=executionInputs.filter(x=>x?.signal?.market===src.market&&x?.signal?.symbol===src.symbol);
  if(matches.length!==1)return fail('EXECUTION_MATCH');
  const x=matches[0];
  if(x.mode!==mode||x.signal.date!==src.date.slice(0,4)+'-'+src.date.slice(4,6)+'-'+src.date.slice(6,8)||x.signal.direction!==src.signal||x.signal.verified!==true||x.execution?.market!==src.market||x.execution?.symbol!==src.symbol)return fail('SIGNAL_MATCH');
  plans.push({...x,allocationKRW:amount,baseAllocation:row.base,opportunityAllocation:row.opportunity,eventKey:row.eventKey});
 }
 return {status:'PLANS_READY',baseBps,plans,allocation,researchOnly:true,orders:[]};
}
