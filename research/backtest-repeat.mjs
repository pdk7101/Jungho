// IEUM INVEST — 박정호 / AI assistance 이음. Research only.
import {simulateBuy} from './backtest-order-simulation.mjs';
import {replay} from './backtest-ledger.mjs';
export function repeatBuys({initialCash,steps,mode,sourceVerified}={}){
 const fail=reason=>({status:'INSUFFICIENT_EVIDENCE',reason,researchOnly:true,orders:[]});
 if(sourceVerified!==true||!['synthetic','historical'].includes(mode)||!Array.isArray(steps)||!Number.isSafeInteger(initialCash)||initialCash<0)return fail('INPUT');
 const events=[],decisions=[],seen=new Set();let last='',ledger=replay({initialCash,events,sourceVerified});
 for(const step of steps){
  if(!step||typeof step.date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(step.date)||!Number.isFinite(Date.parse(step.date))||new Date(step.date).toISOString().slice(0,10)!==step.date||step.date<last||typeof step.id!=='string'||!step.id||seen.has(step.id))return fail('STEP_ORDER');
  last=step.date;seen.add(step.id);
  if(step.type==='event'){
   if(!step.event||step.event.date!==step.date||!['contribution','split','dividend'].includes(step.event.type))return fail('EVENT');
   events.push({...step.event});
  }else if(step.type==='plan'){
   if(!step.plan||step.plan.execution?.date!==step.date||step.plan.mode!==mode)return fail('PLAN');
   const direction=step.plan.signal?.direction;
   if(['STOP','WAIT'].includes(direction)&&step.plan.signal?.verified===true&&step.plan.signal?.mode===mode){decisions.push({id:step.id,status:direction});continue;}
   const result=simulateBuy({...step.plan,availableCash:ledger.cash,mode});
   if(result.status==='INSUFFICIENT_EVIDENCE')return fail(result.reason);
   decisions.push({id:step.id,status:result.status,spent:result.spent});
   if(result.event)events.push(result.event);
  }else return fail('STEP_TYPE');
  ledger=replay({initialCash,events,sourceVerified});
  if(ledger.status!=='LEDGER_READY'||ledger.journal.some(x=>x.status==='REJECTED_CASH'))return fail('LEDGER_RECONCILIATION');
 }
 return {status:'REPLAY_READY',mode,events,decisions,ledger,researchOnly:true,orders:[]};
}
