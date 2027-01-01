// IEUM INVEST — 박정호 / AI 보조 이음.
// Isolated read-only diagnostic. No D1 binding access, no market calls, no production route.
const API='https://api.cloudflare.com/client/v4';
const QUERY='query JournalUsage($account: String!, $start: Time!, $end: Time!) { viewer { accounts(filter: {accountTag: $account}) { d1AnalyticsAdaptiveGroups(limit: 1, filter: {datetime_geq: $start, datetime_lt: $end}) { sum { rowsRead rowsWritten } } workersInvocationsAdaptive(limit: 1, filter: {datetime_geq: $start, datetime_lt: $end}) { sum { requests } } } } }';
const reply=(status,body)=>Response.json({...body,executionAuthorized:false,storageAuthorized:false},{status,headers:{'Cache-Control':'no-store'}});
export default {async fetch(req,env){
 try{
 const u=new URL(req.url);
 if(req.method!=='POST'||u.pathname!=='/ieum-note-stage/usage'||u.search||env.IEUM_STAGE_USAGE_ENABLED!=='true'||env.IEUM_STAGE_ENABLED!=='false'||env.IEUM_STAGE_ACTIONS_ENABLED!=='false'||env.IEUM_STAGE_OPTIMIZED_PROVISION_ENABLED!=='false'||env.DB||env.PORTFOLIO_SYNC_TOKEN)return reply(503,{status:'WAIT'});
 const token=env.IEUM_STAGE_TOKEN,analytics=env.CF_ANALYTICS_TOKEN,account=env.CF_ANALYTICS_ACCOUNT_ID;
 if(!/^[a-f0-9]{64}$/.test(token||'')||typeof analytics!=='string'||analytics.length<20||analytics===token||analytics===env.IEUM_STAGE_KEY||!/^[a-f0-9]{32}$/.test(account||''))return reply(503,{status:'CONFIG'});
 if(req.headers.get('Authorization')!=='Bearer '+token)return reply(401,{status:'WAIT'});
 if(req.body){const reader=req.body.getReader();try{const first=await reader.read();if(!first.done)return reply(400,{status:'WAIT'});}finally{await reader.cancel();reader.releaseLock();}}
 const now=Date.now(),day=Math.floor(now/86400000)*86400000;
 const headers={Authorization:'Bearer '+analytics,Accept:'application/json'};
 const [g,d]=await Promise.all([fetch(API+'/graphql',{method:'POST',headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify({query:QUERY,variables:{account,start:new Date(day).toISOString(),end:new Date(now).toISOString()}}),redirect:'error',signal:AbortSignal.timeout(5000)}),fetch(API+'/accounts/'+account+'/d1/database?page=1&per_page=10&fields=uuid,file_size',{headers,redirect:'error',signal:AbortSignal.timeout(5000)})]);
 if(!g.ok||!d.ok)return reply(502,{status:'PROVIDER_HTTP',analyticsStatus:g.status,metadataStatus:d.status});
 const [j,k]=await Promise.all([g.json(),d.json()]);
 const a=j?.data?.viewer?.accounts;
 const one=(groups,key)=>Array.isArray(groups)&&groups.length===1&&typeof groups[0]?.sum?.[key]==='number'&&Number.isFinite(groups[0].sum[key])&&groups[0].sum[key]>=0?Math.ceil(groups[0].sum[key]):null;
 const reads=one(a?.[0]?.d1AnalyticsAdaptiveGroups,'rowsRead'),writes=one(a?.[0]?.d1AnalyticsAdaptiveGroups,'rowsWritten'),requests=one(a?.[0]?.workersInvocationsAdaptive,'requests');
 const rows=k?.result,info=k?.result_info;
 const complete=k?.success===true&&!k?.errors?.length&&Array.isArray(rows)&&rows.length<=10&&info?.page===1&&info.count===rows.length&&info.total_count===rows.length&&new Set(rows.map(r=>r.uuid)).size===rows.length&&rows.every(r=>typeof r.uuid==='string'&&Number.isSafeInteger(r.file_size)&&r.file_size>=0);
 const bytes=complete?rows.reduce((n,r)=>n+r.file_size,0):null;
 if(j?.errors?.length||a?.length!==1||[reads,writes,requests,bytes].some(v=>!Number.isSafeInteger(v)))return reply(502,{status:'PROVIDER_SHAPE',analyticsValid:!j?.errors?.length&&a?.length===1&&[reads,writes,requests].every(Number.isSafeInteger),metadataValid:complete});
 return reply(200,{status:'USAGE_ESTIMATE_OBSERVED',observedAt:new Date(now).toISOString(),workerRequests:requests,rowsRead:reads,rowsWritten:writes,storageBytes:bytes,databaseCount:rows.length,estimate:true});
 }catch{return reply(503,{status:'WAIT'});}
}};
