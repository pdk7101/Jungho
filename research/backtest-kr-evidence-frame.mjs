// IEUM INVEST — 박정호 / AI assistance 이음. Offline, single KR holding, close-price simulation.
import {reviewKRHistoryEvidence} from './history-kr-evidence-review.mjs';
const money=n=>Number.isSafeInteger(n)&&n>=0;
const ref=x=>typeof x==='string'&&!!x.trim();
const day=r=>r.trade_date.slice(0,4)+'-'+r.trade_date.slice(4,6)+'-'+r.trade_date.slice(6);
export function prepareKRBacktestFrame({signalEvidence,executionEvidence,decision,assumptions,mode}={}){
 const wait=reason=>({status:'WAIT',reason,researchOnly:true,backtestReady:false,executionAuthorized:false,orders:[]});
 if(!['synthetic','historical'].includes(mode)||decision?.verified!==true||decision.mode!==mode||
    !['BUY','HOLD','STOP'].includes(decision.direction)||!ref(decision.evidenceRef)||!ref(decision.id))return wait('DECISION_UNVERIFIED');
 if(assumptions?.reviewed!==true||!ref(assumptions.evidenceRef)||assumptions.noCorporateActionsVerified!==true||
    assumptions.fillModel!=='next-session-close'||!money(assumptions.budget)||!money(assumptions.contribution)||
    !money(assumptions.feeBps)||assumptions.feeBps>10000)return wait('ASSUMPTIONS_UNVERIFIED');
 try{
  const load=e=>{
   if(!e||!(e.bytes instanceof Uint8Array)||e.manifest?.dataMode!==mode)return null;
   const bytes=new Uint8Array(e.bytes);
   const review=reviewKRHistoryEvidence({...e,bytes});
   if(review.status!=='EVIDENCE_REVIEW_READY')return null;
   const rows=JSON.parse(new TextDecoder().decode(bytes)).sort((a,b)=>a.trade_date.localeCompare(b.trade_date));
   return {rows,manifest:e.manifest,decisionAt:e.decisionAt};
  };
  const a=load(signalEvidence),b=load(executionEvidence);
  if(!a||!b)return wait('HISTORY_UNVERIFIED');
  if(a.manifest.symbol!==b.manifest.symbol||a.manifest.provider!==b.manifest.provider||
     a.manifest.source!==b.manifest.source)return wait('SOURCE_MISMATCH');
  const prior=a.rows.at(-1),next=b.rows.at(-1),signalDate=day(prior),date=day(next);
  if(decision.symbol!==a.manifest.symbol||decision.date!==signalDate||decision.decidedAt!==a.decisionAt||
     date<=signalDate||day(b.rows.at(-2))!==signalDate||Date.parse(b.decisionAt)<Date.parse(a.decisionAt))return wait('SESSION_OR_DECISION');
  // The two independently reviewed exact windows must overlap by 251 unchanged raw bars.
  const fields=['symbol','trade_date','open','high','low','close','volume'];
  if(a.rows.slice(1).some((r,i)=>fields.some(k=>r[k]!==b.rows[i][k])))return wait('OVERLAP_MISMATCH');
  const nextAdj=executionEvidence.adjustments.find(e=>e.trade_date===next.trade_date);
  if(!nextAdj||Date.parse(a.decisionAt)>=Date.parse(nextAdj.closeAt))return wait('SIGNAL_AFTER_FILL');
  const symbol=prior.symbol,compact=prior.trade_date;
  const signal={id:decision.id,market:'KR',symbol,date:signalDate,direction:decision.direction,verified:true,mode};
  const execution={market:'KR',symbol,date,nextSession:date,calendarVerified:true,verified:true,mode,rawPrice:next.close};
  const quote=(r)=>({market:'KR',symbol,date:day(r),expectedDate:day(r),calendarVerified:true,verified:true,rawPrice:r.close});
  const frame={date,events:assumptions.contribution?[{id:'contribution:'+date,date,type:'contribution',amount:assumptions.contribution,verified:true,startOfDayVerified:true}]:[],
   allocationInput:{budget:assumptions.budget,month:date.slice(0,7),revision:1,expectedRevision:1,
    rows:[{market:'KR',symbol,weightBps:10000,signal:decision.direction,eligible:true,confirmed:true,date:compact,expectedDate:compact,close:prior.close,sessions:1}]},
   executionInputs:decision.direction==='BUY'?[{mode,feeBps:assumptions.feeBps,shareMode:'whole',quantityStep:1,signal,execution}]:[]};
  return {status:'FRAME_REVIEW_READY',frame,valuation:{date,verified:true,preFlowQuotes:[quote(prior)],closeQuotes:[quote(next)]},
    mode,fillModel:assumptions.fillModel,researchOnly:true,backtestReady:false,executionAuthorized:false,orders:[]};
 }catch{return wait('INVALID_EVIDENCE');}
}
