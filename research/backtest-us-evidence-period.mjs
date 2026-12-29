// IEUM INVEST — 박정호 / AI assistance 이음. Offline US single-symbol period builder with verified FX.
// Monthly session schedule must be fixed independently of future signals, not inferred from BUY days.
import {prepareUSBacktestFrame} from './backtest-us-evidence-frame.mjs';
import {fullBacktest} from './backtest-full.mjs';
const money=n=>Number.isSafeInteger(n)&&n>=0;
const ref=x=>typeof x==='string'&&!!x.trim();
const day=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x;
export function buildUSBacktestPeriod({windows,decisions,monthlyPlans,assumptions,mode,initialCash,conditionsId}={}){
 const wait=(reason,index=null)=>({status:'WAIT',reason,index,researchOnly:true,executionAuthorized:false,orders:[]});
 if(!['synthetic','historical'].includes(mode)||!money(initialCash)||!ref(conditionsId)||!Array.isArray(windows)||
    !Array.isArray(decisions)||!decisions.length||windows.length!==decisions.length+1||!Array.isArray(monthlyPlans)||!monthlyPlans.length)return wait('INPUT');
 const dates=[],planByDate=new Map(),months=new Set();
 for(const p of monthlyPlans){
  if(p?.verified!==true||!ref(p.evidenceRef)||!ref(p.month)||months.has(p.month)||!money(p.budget)||!money(p.contribution)||
     !Array.isArray(p.sessions)||!p.sessions.length||p.sessions.some(d=>!day(d)||d.slice(0,7)!==p.month))return wait('MONTH_PLAN');
  months.add(p.month);
  for(let i=0;i<p.sessions.length;i++){
   const d=p.sessions[i];
   if(dates.length&&d<=dates.at(-1))return wait('MONTH_PLAN_ORDER');
   dates.push(d);planByDate.set(d,{budget:p.budget,contribution:i===0?p.contribution:0,remaining:p.sessions.length-i});
  }
 }
 if(dates.length!==decisions.length)return wait('SCHEDULE_COVERAGE');
 const frames=[],valuations=[],ids=new Set();
 for(let i=0;i<decisions.length;i++){
  const d=decisions[i],plan=planByDate.get(dates[i]);
  if(!d||!ref(d.id)||ids.has(d.id))return wait('DECISION_ID',i);
  ids.add(d.id);
  // Reuse exactly the previous execution window as next signal window.
  const out=prepareUSBacktestFrame({signalEvidence:windows[i],executionEvidence:windows[i+1],decision:d,
     assumptions:{...assumptions,budget:plan.budget,contribution:plan.contribution},mode});
  if(out.status!=='FRAME_REVIEW_READY')return wait(out.reason,i);
  if(out.frame.date!==dates[i]||(i&&d.date!==frames.at(-1).date))return wait('SCHEDULE_SESSION_MISMATCH',i);
  // Denominator comes from independently predeclared sessions, including HOLD/STOP days.
  out.frame.allocationInput.rows[0].sessions=plan.remaining;
  frames.push(out.frame);valuations.push(out.valuation);
 }
 return {status:'PERIOD_REVIEW_READY',mode,initialCash,conditionsId,frames,valuations,researchOnly:true,executionAuthorized:false,orders:[]};
}
export function simulateUSResearchPeriod(input={}){
 const built=buildUSBacktestPeriod(input);
 if(built.status!=='PERIOD_REVIEW_READY')return built;
 // Historical runs require a separate explicit research approval; never automatic orders.
 if(built.mode==='historical'&&input.historicalReplayApproved!==true)return {status:'WAIT',reason:'HISTORICAL_REPLAY_LOCK',researchOnly:true,executionAuthorized:false,orders:[]};
 const out=fullBacktest({...built,sourceVerified:true});
 return {...out,executionAuthorized:false,researchOnly:true,orders:[]};
}
