// IEUM INVEST — 박정호 / AI assistance 이음. Research only.
import {simulateBuy} from './backtest-order-simulation.mjs';
const int=n=>Number.isSafeInteger(n)&&n>=0;
export function settlePlan({plan,availableCash,month}={}){
 const fail=reason=>({status:'INSUFFICIENT_EVIDENCE',reason,researchOnly:true,orders:[]});
 if(!plan||![plan.baseAllocation,plan.opportunityAllocation,plan.allocationKRW,availableCash].every(int)||plan.baseAllocation+plan.opportunityAllocation!==plan.allocationKRW||!/^\d{4}-(0[1-9]|1[0-2])$/.test(month??'')||plan.execution?.date?.slice(0,7)!==month)return fail('INPUT');
 const result=simulateBuy({...plan,availableCash});
 if(result.status!=='SIMULATED_BUY')return result;
 if(!int(result.spent)||result.spent>plan.allocationKRW||result.spent>availableCash)return fail('CAP');
 // Explicit research convention: consume base allocation first, then opportunity.
 const baseSpent=Math.min(result.spent,plan.baseAllocation),opportunitySpent=result.spent-baseSpent;
 if(opportunitySpent>plan.opportunityAllocation||(opportunitySpent>0&&(typeof plan.eventKey!=='string'||!plan.eventKey)))return fail('POOL');
 return {...result,fill:{id:result.event.id,month,verified:true,baseSpent,opportunitySpent,total:result.spent,eventKey:plan.eventKey},remainingCash:availableCash-result.spent,researchOnly:true,orders:[]};
}
