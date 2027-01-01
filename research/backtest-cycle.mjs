// IEUM INVEST — 박정호 / AI assistance 이음. Research only.
import {buildAllocationPlans} from './backtest-allocation-plans.mjs';
import {settlePlan} from './backtest-fill.mjs';
import {reconcileSpending} from './backtest-spending.mjs';
export function runCycle({allocationInput,baseBps,executionInputs,mode,availableCash,fills}={}){
 const fail=reason=>({status:'INSUFFICIENT_EVIDENCE',reason,researchOnly:true,orders:[]});
 if(!allocationInput||!Number.isSafeInteger(availableCash)||availableCash<0||!Array.isArray(fills))return fail('INPUT');
 const {month,budget}=allocationInput;
 const reconcile=records=>reconcileSpending({month,budget,ratioBps:baseBps,fills:records});
 const before=reconcile(fills);
 if(before.status!=='SPENDING_READY')return fail(before.reason);
 const generated=buildAllocationPlans({allocationInput:{...allocationInput,baseSpent:before.baseSpent,opportunitySpent:before.opportunitySpent,spendingMonth:month,reconciliation:{confirmed:true,pending:0,usedEventKeys:before.usedEventKeys}},baseBps,executionInputs,mode});
 if(generated.status!=='PLANS_READY')return fail(generated.reason);
 let cash=availableCash;const records=[...fills],events=[],decisions=[];
 // Single execution session only; caller must reconcile cash and chronology.
 const dates=new Set(generated.plans.map(p=>p.execution?.date));
 if(dates.size>1)return fail('MULTIPLE_EXECUTION_SESSIONS');
 for(const plan of generated.plans){
  const result=settlePlan({plan,availableCash:cash,month});
  if(result.status==='NO_AFFORDABLE_BUY'){decisions.push({status:result.status,symbol:plan.signal.symbol});continue;}
  if(result.status!=='SIMULATED_BUY')return fail(result.reason);
  records.push(result.fill);events.push(result.event);cash=result.remainingCash;
  decisions.push({status:result.status,symbol:plan.signal.symbol,spent:result.spent});
 }
 const after=reconcile(records);
 if(after.status!=='SPENDING_READY')return fail(after.reason);
 return {status:'CYCLE_READY',cash,fills:records,events,decisions,spending:after,researchOnly:true,orders:[]};
}
