// IEUM INVEST — 박정호 / AI 보조 이음. Mock Cloudflare API only; no credentials or live calls.
import assert from 'node:assert/strict';
import {createSyntheticFreeUsageSource} from '../research/note-cloud/free-usage-source.mjs';
import {openProtectedSyntheticCloudRuntime} from '../research/note-cloud/runtime.mjs';
import portfolioWorker from '../private-portfolio-sync-worker.js';
import {assessJournalFreeUsage} from '../research/note-cloud/free-protection.mjs';
globalThis.fetch=()=>{throw Error('NETWORK_FORBIDDEN')};
let now=Date.UTC(2027,0,2,12),calls=0,mode='ok';
const accountId='a'.repeat(32),analyticsToken='synthetic-analytics-token-123456',metadataToken='synthetic-metadata-token-123456';
const fetchImpl=async(url,options)=>{
 calls++;assert.equal(options.redirect,'manual');assert.equal(Object.hasOwn(options,'cache'),false);assert.ok(options.signal instanceof AbortSignal);
 if(url.endsWith('/graphql')){
  assert.equal(options.headers.Authorization,'Bearer '+analyticsToken);assert.equal(options.method,'POST');
  const q=JSON.parse(options.body);assert.equal(q.variables.account,accountId);assert.match(q.query,/workersInvocationsAdaptive/);assert.match(q.query,/d1AnalyticsAdaptiveGroups/);
  if(mode==='auth')return new Response('{}',{status:403});
  return Response.json({data:{viewer:{accounts:[{d1AnalyticsAdaptiveGroups:[{sum:{rowsRead:35.1,rowsWritten:138}}],workersInvocationsAdaptive:mode==='missing'?[]:[{sum:{requests:mode==='high'?95000:70000}}]}]}}});
 }
 assert.equal(url,'https://api.cloudflare.com/client/v4/accounts/'+accountId+'/d1/database?page=1&per_page=10&fields=uuid,file_size');
 assert.equal(options.method,'GET');assert.equal(options.headers.Authorization,'Bearer '+metadataToken);
 if(mode==='metadataAuth')return new Response('{}',{status:403});
 return Response.json({success:true,errors:[],result:[{uuid:'db1',file_size:100},{uuid:'db2',...(mode==='size'?{}:{file_size:200})}],result_info:{page:1,count:2,total_count:mode==='pagination'?3:2}});
};
const options={accountId,analyticsToken,metadataToken,freePlanConfirmed:true,syntheticOnly:true,sandboxAuthorized:true,fetchImpl,clock:()=>now};
assert.throws(()=>createSyntheticFreeUsageSource({...options,freePlanConfirmed:false}));
const source=createSyntheticFreeUsageSource(options);
const [a,b,c]=await Promise.all([source.readSnapshot(),source.readSnapshot(),source.readSnapshot()]);
assert.equal(calls,2);assert.equal(a,b);assert.equal(b,c);assert.equal(a.rowsRead.used,36);assert.equal(a.storageBytes.used,300);assert.equal(a.estimate,true);
assert.equal(assessJournalFreeUsage(a,{action:'list'},now).level,'warning');
now+=119999;await source.readSnapshot();assert.equal(calls,2);
now+=1;mode='pagination';assert.equal(await source.readSnapshot(),null);assert.equal(calls,4);
assert.equal(await source.readSnapshot(),null);assert.equal(calls,4);
now+=60000;mode='ok';assert.ok(await source.readSnapshot());assert.equal(calls,6);
now=Date.UTC(2027,0,3,0,0,1);assert.ok(await source.readSnapshot());assert.equal(calls,8);
for(const [invalid,code] of [['size','INCOMPLETE_STORAGE_INVENTORY'],['missing','METRIC'],['auth','ANALYTICS_AUTH_FAILED'],['metadataAuth','D1_METADATA_AUTH_FAILED']]){mode=invalid;const s=createSyntheticFreeUsageSource(options);assert.equal(await s.readSnapshot(),null);assert.equal(s.getFailureCode(),code);assert.equal(await s.readSnapshot(),null);assert.equal(s.getFailureCode(),code)}
assert.equal(source.getFailureCode(),null);
for(const [status,code] of [[301,'REDIRECT'],[302,'REDIRECT'],[303,'REDIRECT'],[307,'REDIRECT'],[308,'REDIRECT'],[400,'BAD_REQUEST'],[429,'RATE_LIMITED'],[503,'SERVER_ERROR']]){
 const s=createSyntheticFreeUsageSource({...options,fetchImpl:(url,o)=>url.endsWith('/graphql')?Promise.resolve(new Response('{}',{status})):fetchImpl(url,o)});
 mode='ok';assert.equal(await s.readSnapshot(),null);assert.equal(s.getFailureCode(),'ANALYTICS_'+code);
}
for(const [response,code] of [[()=>Response.json({errors:[{message:'private'}]}),'GRAPHQL_ERROR'],[()=>new Response('invalid'),'INVALID_JSON'],[()=>{throw Error('private')},'NETWORK_ERROR'],[()=>{throw new DOMException('private','TimeoutError')},'TIMEOUT']]){
 const s=createSyntheticFreeUsageSource({...options,fetchImpl:async(url,o)=>url.endsWith('/graphql')?response():fetchImpl(url,o)});
 assert.equal(await s.readSnapshot(),null);assert.equal(s.getFailureCode(),'ANALYTICS_'+code);
}
// Directly connect the read-only source to actual owner authentication and protected runtime.
mode='high';const liveShape=createSyntheticFreeUsageSource(options),ownerToken='synthetic-portfolio-owner-token-123456789';let dbCalls=0;
const runtime=await openProtectedSyntheticCloudRuntime({env:{PORTFOLIO_SYNC_TOKEN:ownerToken,IEUM_NOTE_OWNER_RESEARCH_ENABLED:'true',IEUM_NOTE_CLOUD_RESEARCH_ENABLED:'true',IEUM_NOTE_VAULT_OWNER:'synthetic_owner',IEUM_NOTE_VAULT_KEY_HEX:'21'.repeat(32),IEUM_NOTE_DB:{prepare(){dbCalls++;throw Error('DB_FORBIDDEN')},batch(){dbCalls++;throw Error('DB_FORBIDDEN')}}},portfolioWorker,syntheticOnly:true,sandboxAuthorized:true,clock:()=>now,readSnapshot:liveShape.readSnapshot});
const request=auth=>new Request('https://note-auth.invalid/owner/notes-research',{method:'POST',headers:{Origin:'https://pdk7101.github.io',Authorization:'Bearer '+auth,'Content-Type':'application/json'},body:JSON.stringify({action:'list'})});
const prior=calls;assert.equal((await runtime.handle(request('wrong'))).status,401);assert.equal(calls,prior);
assert.equal((await (await runtime.handle(request(ownerToken))).json()).reason,'FREE_JOURNAL_HOLD');
assert.equal(calls,prior+2);assert.equal(dbCalls,0);
assert.equal((await (await runtime.handle(request(ownerToken))).json()).freeUsage.level,'stopped');assert.equal(calls,prior+2);
console.log('PASS: account-wide mock analytics and complete D1 inventory, cache singleflight, refresh/UTC turnover, error hold, no live calls');
