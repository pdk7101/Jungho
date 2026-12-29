// IEUM INVEST — Owner: 박정호; AI assistance: 이음.
// Synthetic-only integration. No transport, callbacks, credentials, market data,
// D1 bindings, scheduled tasks, order dispatch or activation path.
import {prepareHistory} from './history-preparation.mjs';
import {requestPlan} from './history-request-plan.mjs';
import {reviewProviderRight} from './provider-rights-registry.mjs';
import {reviewFscQuota} from './history-fsc-quota-bridge.mjs';
import {accountStoragePreflight} from './history-account-preflight.mjs';
import {openWitnessedFscJournal} from './history-fsc-witnessed-journal.mjs';

const lock={researchOnly:true,executionAuthorized:false,storageAuthorized:false,
 deploymentAuthorized:false,backtestReady:false,providerCalls:0,productionWrites:0,orders:Object.freeze([])};
const response=(reason,stage,status='WAIT',reserved=false,settled=false)=>({...lock,status,reason,stage,simulatedReservation:reserved,simulatedSettlement:settled});
const stamp=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString()===s;
const outcomes=new Set(['CONFIRMED','REJECTED','TIMEOUT','UNKNOWN']);
export async function rehearseFscSingleGap(options={}){
 try{
  const {mode,rehearsalApproved,now,settlementAt,outcome,gap,target,registry,rights,fscEvidence,account,journal}=options;
  if(mode!=='synthetic'||rehearsalApproved!==true)return response('RESEARCH_APPROVAL_REQUIRED','APPROVAL');
  if(!stamp(now)||!stamp(settlementAt)||settlementAt<now||!outcomes.has(outcome))return response('INVALID_REHEARSAL_TIME_OR_OUTCOME','INPUT');
  const todayKst=new Date(Date.parse(now)+9*3600000).toISOString().slice(0,10).replaceAll('-','');
  if(!target||!/^\d{6}$/.test(target.symbol??'')||!/^\d{8}$/.test(target.date??'')||
     !['stock','etf'].includes(target.kind)||typeof gap?.expected!=='string'||gap.expected>=todayKst)return response('HISTORICAL_TARGET_REQUIRED','INPUT');
  const plan=prepareHistory({...gap,market:'KR',maxTasks:1});
  if(plan.status!=='PLAN_READY')return response(plan.reason,'GAP');
  if(plan.totalMissing!==1||plan.tasks.length!==1||plan.tasks[0].symbol!==target.symbol||plan.tasks[0].date!==target.date)return response('EXACT_SINGLE_GAP_REQUIRED','GAP');
  const req=requestPlan({plan,registry,maxRequests:1});
  if(req.status!=='REQUEST_PLAN_READY'||req.totalRequests!==1||req.requests.length!==1)return response(req.reason??'REQUEST_AMBIGUOUS','REQUEST');
  const r=req.requests[0];
  if(r.symbols.length!==1||r.symbols[0]!==target.symbol||r.date!==target.date||
     (target.kind==='etf'?r.venue!=='KRX-ETF':!['KOSPI','KOSDAQ'].includes(r.venue)))return response('OPERATION_VENUE_MISMATCH','REQUEST');
  for(const scope of ['personal-analysis','automated-collection','storage']){
   const checked=reviewProviderRight(rights,'FSC_DATA_GO_KR',scope,new Date(now));
   if(!checked.allowed)return response('RIGHTS_NOT_VERIFIED:'+scope,'RIGHTS');
  }
  const quota=reviewFscQuota({kind:target.kind,now,evidence:fscEvidence});
  if(quota.status!=='RESEARCH_PREFLIGHT_READY')return response(quota.reason,'FSC_QUOTA');
  const storage=accountStoragePreflight({...account,requested:1,now:Date.parse(now)});
  if(storage.status!=='ACCOUNT_PREFLIGHT_READY'||storage.allowed!==1)return response(storage.reason,'ACCOUNT_STORAGE');
  // No device/service may be addressed by the rehearsal. Only the witnessed
  // local research pair already explicitly initialized can be opened.
  let j,reserved=false,settled=false,result;
  try{
   j=await openWitnessedFscJournal(journal);
   const held=await j.hold({kind:target.kind,symbol:target.symbol,date:target.date,now,evidence:fscEvidence});
   if(held.status!=='SANDBOX_RESERVED')result=response(held.reason,'RESERVATION');
   else{
    reserved=true;
    // Synthetic outcome only; no request or response is generated.
    const finish=await j.settle({requestId:held.requestId,now:settlementAt,outcome});
    settled=finish.status==='SANDBOX_SETTLED';
    result=settled?response('SIMULATION_ONLY_NO_LIVE_AUTHORIZATION','COMPLETE','REHEARSAL_COMPLETED',true,true):
      response(finish.reason,'SETTLEMENT','WAIT',true,false);
   }
  }catch{result=response('RECONCILIATION_REQUIRED','JOURNAL','WAIT',reserved,settled);}
  if(j)try{await j.close();}catch{return response('RECONCILIATION_REQUIRED','JOURNAL_CLOSE','WAIT',reserved,settled);}
  return result;
 }catch{return response('INVALID_REHEARSAL_INPUT','INPUT');}
}
