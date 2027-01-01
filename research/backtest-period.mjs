// IEUM INVEST — 박정호 / AI assistance 이음. Research only.
import {runCycle} from './backtest-cycle.mjs';
import {replay} from './backtest-ledger.mjs';
export function runPeriod({initialCash,frames,baseBps,mode,sourceVerified}={}){
 const fail=reason=>({status:'INSUFFICIENT_EVIDENCE',reason,researchOnly:true,orders:[]});
 if(sourceVerified!==true||!Number.isSafeInteger(initialCash)||initialCash<0||!Array.isArray(frames)||![10000,9000,8000,7000,6000].includes(baseBps)||!['synthetic','historical'].includes(mode))return fail('INPUT');
 let cash=initialCash,fills=[],last='';const events=[],cycles=[];
 for(const frame of frames){
  const date=frame?.date;
  if(typeof date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(Date.parse(date))||new Date(date).toISOString().slice(0,10)!==date||date<=last||!Array.isArray(frame.events)||!Array.isArray(frame.executionInputs)||frame.allocationInput?.month!==date.slice(0,7))return fail('FRAME');
  for(const e of frame.events){if(e?.date!==date||!['contribution','split','dividend'].includes(e.type))return fail('EVENT');events.push(e);}
  let ledger=replay({initialCash,events,sourceVerified});
  if(ledger.status!=='LEDGER_READY')return fail('LEDGER');
  cash=ledger.cash;
  for(const x of frame.executionInputs){if(x?.execution?.date!==date||typeof x.signal?.date!=='string'||x.signal.date>=date||(last&&x.signal.date<last))return fail('CHRONOLOGY');}
  const result=runCycle({allocationInput:frame.allocationInput,executionInputs:frame.executionInputs,baseBps,mode,availableCash:cash,fills});
  if(result.status!=='CYCLE_READY')return fail(result.reason);
  events.push(...result.events);fills=result.fills;cash=result.cash;
  ledger=replay({initialCash,events,sourceVerified});
  if(ledger.status!=='LEDGER_READY'||ledger.cash!==cash||ledger.journal.some(x=>x.status==='REJECTED_CASH'))return fail('CASH_RECONCILIATION');
  cycles.push({date,cash,spending:result.spending,decisions:result.decisions});last=date;
 }
 return {status:'PERIOD_READY',baseBps,mode,cash,fills,events,cycles,researchOnly:true,orders:[]};
}
