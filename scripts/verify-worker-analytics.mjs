import assert from 'node:assert/strict';import fs from 'node:fs';import vm from 'node:vm';
const s=fs.readFileSync(new URL('../private-portfolio-sync-worker.js',import.meta.url),'utf8');
const start=s.indexOf('function quotaWindow(now)'),end=s.indexOf('export default {async scheduled',start);
assert.ok(start>=0&&end>start);
const c=vm.createContext({URL,ownerResponse:(status,data)=>({status,data}),authorized:async(req)=>req.auth===true,fetch:async()=>{throw Error('unexpected network')}});
vm.runInContext(s.slice(start,end)+'\nthis.read=readAccountUsage;this.diagnostic=analyticsDiagnostic;',c);
const now=Date.parse('2026-12-29T12:00:00Z');
let calls=0;const mock=async()=>{calls++;return {ok:true,json:async()=>({data:{viewer:{accounts:[{d1AnalyticsAdaptiveGroups:[{sum:{rowsRead:100,rowsWritten:2}}]}]}}})}};
assert.equal((await c.read({},now,mock)).status,'UNKNOWN');assert.equal(calls,0);
const x=await c.read({CF_ANALYTICS_ACCOUNT_ID:'a'.repeat(32),CF_ANALYTICS_TOKEN:'synthetic'},now,mock);
assert.equal(x.reads,100);assert.equal(x.executionAuthorized,false);assert.equal(calls,1);
assert.equal((s.match(/readAccountUsage\(/g)||[]).length,1);
console.log('Standalone analytics helper verified; operational invocation remains disabled');

const req={method:'GET',url:'https://example.com/owner/analytics-diagnostic',auth:true};let diagCalls=0;const reader=async()=>{diagCalls++;return {status:'ANALYTICS_ESTIMATE',reads:10,writes:2,windowId:'2026-12-29',queriedThrough:now,verified:false,executionAuthorized:false,token:'must-not-leak'}};const env={CF_ANALYTICS_DIAGNOSTIC_ENABLED:'true'};
assert.equal((await c.diagnostic(req,{},reader)).status,404);assert.equal((await c.diagnostic({...req,auth:false},env,reader)).status,401);assert.equal((await c.diagnostic({...req,method:'POST'},env,reader)).status,405);assert.equal(diagCalls,0);const d=await c.diagnostic(req,env,reader);assert.equal(d.status,200);assert.equal(d.data.executionAuthorized,false);assert.equal(d.data.token,undefined);assert.equal(diagCalls,1);

for(const reason of ['CONFIG_OR_WINDOW','API_AUTH','API_LIMIT','API_HTTP','API_JSON','GRAPHQL_ERROR','ACCOUNT_RESPONSE','GROUP_RESPONSE','METRIC_RESPONSE','NETWORK_OR_RUNTIME','must-not-leak']){const d=await c.diagnostic(req,env,async()=>({status:'UNKNOWN',reason,token:'must-not-leak'}));assert.equal(d.status,503);assert.equal(d.data.reason,reason==='must-not-leak'?'UNCLASSIFIED':reason);assert.equal(d.data.executionAuthorized,false);assert.ok(!JSON.stringify(d).includes('must-not-leak'));}
for(const status of [401,403,429,500]){const x=await c.read({CF_ANALYTICS_ACCOUNT_ID:'a'.repeat(32),CF_ANALYTICS_TOKEN:'synthetic'},now,async()=>({ok:false,status}));assert.equal(x.reason,status===429?'API_LIMIT':status===500?'API_HTTP':'API_AUTH');}
console.log('Integrated diagnostic response cases passed');

const bindingContext=vm.createContext({URL,ownerResponse:()=>{},authorized:async()=>true});
vm.runInContext("globalThis.fetch=function(url,options){'use strict';if(this!==globalThis)throw new TypeError('Illegal invocation');return Promise.resolve({ok:true,json:async()=>({data:{viewer:{accounts:[{d1AnalyticsAdaptiveGroups:[{sum:{rowsRead:7,rowsWritten:3}}]}]}}})})}",bindingContext);
vm.runInContext(s.slice(start,end)+'\nthis.read=readAccountUsage;this.direct=accountAnalytics;',bindingContext);
const bindingEnv={CF_ANALYTICS_ACCOUNT_ID:'a'.repeat(32),CF_ANALYTICS_TOKEN:'synthetic'};
assert.equal((await bindingContext.read(bindingEnv,now)).reads,7);
assert.equal((await bindingContext.direct({accountId:bindingEnv.CF_ANALYTICS_ACCOUNT_ID,token:'synthetic',now})).writes,3);
console.log('Native fetch receiver regression passed');

for(const status of [301,302,303,307,308]){let n=0;const result=await c.read(bindingEnv,now,async(url,options)=>{n++;assert.equal(url,'https://api.cloudflare.com/client/v4/graphql');assert.equal(options.redirect,'manual');return {ok:false,status};});assert.equal(n,1);assert.equal(result.reason,'API_HTTP');assert.equal(result.executionAuthorized,false);}
console.log('Manual redirect fail-closed regression passed');
