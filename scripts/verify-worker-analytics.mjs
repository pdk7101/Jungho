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

const req={method:'GET',url:'https://example.com/owner/analytics-diagnostic',auth:true};let diagCalls=0;const reader=async()=>{diagCalls++;return {status:'ANALYTICS_ESTIMATE',reads:10,writes:2,token:'must-not-leak'}};const env={CF_ANALYTICS_DIAGNOSTIC_ENABLED:'true'};
assert.equal((await c.diagnostic(req,{},reader)).status,404);assert.equal((await c.diagnostic({...req,auth:false},env,reader)).status,401);assert.equal((await c.diagnostic({...req,method:'POST'},env,reader)).status,405);assert.equal(diagCalls,0);const d=await c.diagnostic(req,env,reader);assert.equal(d.status,200);assert.equal(d.data.executionAuthorized,false);assert.equal(d.data.token,undefined);assert.equal(diagCalls,1);
