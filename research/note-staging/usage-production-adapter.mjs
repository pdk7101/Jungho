// IEUM INVEST — 박정호 / AI 보조 이음. Isolated read-only acceptance, no storage binding.
import {createProductionFreeUsageSource} from '../note-cloud/free-usage-source.mjs';
const reply=(status,body)=>Response.json({...body,storageAuthorized:false,executionAuthorized:false},{status,headers:{'Cache-Control':'no-store'}});
export default {async fetch(req,env){
 let phase='REQUEST';
 try{
 const u=new URL(req.url);
 if(req.method!=='POST'||u.pathname!=='/ieum-note-stage/usage'||u.search||env.IEUM_STAGE_USAGE_ENABLED!=='true'||env.IEUM_STAGE_ENABLED!=='false'||env.IEUM_STAGE_ACTIONS_ENABLED!=='false'||env.IEUM_STAGE_OPTIMIZED_PROVISION_ENABLED!=='false'||env.DB||env.PORTFOLIO_SYNC_TOKEN)return reply(503,{status:'GATE_CLOSED'});
 phase='CONFIG';
 const token=env.IEUM_STAGE_TOKEN,analytics=env.CF_ANALYTICS_TOKEN,account=env.CF_ANALYTICS_ACCOUNT_ID;
 if(!/^[a-f0-9]{64}$/.test(token||'')||typeof analytics!=='string'||analytics.length<20||analytics===token||analytics===env.IEUM_STAGE_KEY||!/^[a-f0-9]{32}$/.test(account||''))return reply(503,{status:'CONFIG'});
 if(req.headers.get('Authorization')!=='Bearer '+token)return reply(401,{status:'AUTH_REQUIRED'});
 phase='BODY';
 if(req.body){const reader=req.body.getReader();try{const first=await reader.read();if(!first.done&&first.value?.byteLength!==0)return reply(400,{status:'BODY_NOT_EMPTY'});}finally{await reader.cancel();reader.releaseLock();}}
 phase='SOURCE_CONFIGURATION';
 const source=createProductionFreeUsageSource({IEUM_NOTE_PRODUCTION_ENABLED:'true',IEUM_NOTE_FREE_PLAN_CONFIRMED:'true',CF_ANALYTICS_ACCOUNT_ID:account,CF_ANALYTICS_TOKEN:analytics});
 phase='SOURCE_READ';
 const s=await source.readSnapshot();
 if(!s)return reply(502,{status:'PROVIDER_HOLD',reason:source.getFailureCode()});
 phase='RESPONSE';
 return reply(200,{status:'USAGE_ESTIMATE_OBSERVED',observedAt:new Date(s.observedAt).toISOString(),workerRequests:s.workerRequests.used,rowsRead:s.rowsRead.used,rowsWritten:s.rowsWritten.used,storageBytes:s.storageBytes.used,estimate:true});
 }catch{return reply(503,{status:'INTERNAL_HOLD',phase});}
}};
