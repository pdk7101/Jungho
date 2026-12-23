// New development entry point: legacy upload plus private date-only collection plan.
import {authorized,collectorSecret,receiveCandidate} from './kr-mobile-candidate-worker-v17.mjs';
import {readMobileGapPlan} from './kr-mobile-gap-plan-v17.mjs';
import {readRollingMobileGapPlan} from './kr-mobile-rolling-audit-v17.mjs';
import {receiveSymbolRequest,PLAN_PATH,UPLOAD_PATH} from './kr-mobile-symbol-worker-v17.mjs';
import {calendarForRequest} from './kr-mobile-calendar-source-v17.mjs';
import {syncRegistrySnapshot} from './kr-mobile-registry-bridge-v17.mjs';
import {runCrossCheck} from './kr-mobile-cross-check-v17.mjs';
const PATH='/collector/kr-plan';
const reply=(status,data)=>new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
export async function receiveMobileRequest(request,env,now=new Date(),fetcher=fetch){
 const url=new URL(request.url);
 if([PLAN_PATH,UPLOAD_PATH].includes(url.pathname))return receiveSymbolRequest(request,env,now,fetcher);
 if(url.pathname!==PATH)return receiveCandidate(request,env,now,fetcher);
 if(url.search)return reply(404,{error:'path'});
 if(request.method!=='GET')return reply(405,{error:'method'});
 if(request.headers.has('Origin'))return reply(403,{error:'native_client_only'});
 if(env.KR_COLLECTOR_MODE!=='candidate'||env.KR_COLLECTOR_PLAN_MODE!=='enabled')return reply(503,{error:'plan_disabled'});
 const secret=collectorSecret(env);
 if(!secret)return reply(503,{error:'collector_config'});
 if(!await authorized(request,secret))return reply(401,{error:'authorization'});
 if(!env.DB)return reply(503,{error:'candidate_db_unavailable'});
 try{
  const calendar=await calendarForRequest(env,now,fetcher);
  const planner=env.KR_COLLECTOR_ROLLING_MODE==='enabled'?readRollingMobileGapPlan:readMobileGapPlan;
  const p=await planner(env.DB,{now,calendar,sameDayEnabled:env.KR_COLLECTOR_CLOSE_MODE==='scheduled_candidate'});
  const blocked=!p.calendarCoverageComplete||p.invalid.length>0||p.unexpected.length>0;
  // Current close first to keep current-day capture timely, then oldest missing history.
  const target=blocked?null:p.nextSameDayCandidate??p.nextHistoricalCandidate;
  const kind=target===null?null:target===p.nextSameDayCandidate?'same_day':'historical';
  return reply(200,{ok:true,schema:'v17-collector-plan-1',serverDate:p.today,status:blocked?'blocked':target?'ready':'wait',target,kind,signalEligible:false,verified:false});
 }catch{return reply(503,{error:'plan_unavailable'});}
}
export default {fetch(request,env){return receiveMobileRequest(request,env);},
 async scheduled(event,env,ctx){
  // 11:30 UTC = 20:30 KST. Dedicated collector only.
  if(event.cron==='15 * * * *'){ctx.waitUntil(runCrossCheck(env).catch(()=>{console.log('KR_CROSS_CHECK_FAILED');}));return;}
  if(event.cron!=='30 11 * * *')return;
  ctx.waitUntil(syncRegistrySnapshot(env).catch(()=>{console.log('KR_REGISTRY_SYNC_FAILED');}));
 }};
