import assert from 'node:assert/strict';
import {accountAnalytics} from '../research/history-analytics-diagnostic-v2.mjs';
const token='synthetic-secret', now=Date.parse('2026-12-29T01:00:00Z');
const base={accountId:'a'.repeat(32),token,now};
const response=body=>async()=>({ok:true,json:async()=>body});
const good={data:{viewer:{accounts:[{d1AnalyticsAdaptiveGroups:[{sum:{rowsRead:12,rowsWritten:3}}]}]}}};
const cases=[
 ['CONFIG_OR_WINDOW',{token:''}],
 ...[401,403,429,500].map(status=>[status===429?'API_LIMIT':status===500?'API_HTTP':'API_AUTH',{fetcher:async()=>({ok:false,status})}]),
 ['API_JSON',{fetcher:async()=>({ok:true,json:async()=>{throw Error(token)}})}],
 ['GRAPHQL_ERROR',{fetcher:response({errors:[{message:token}]})}],
 ['ACCOUNT_RESPONSE',{fetcher:response({})}],
 ['GROUP_RESPONSE',{fetcher:response({data:{viewer:{accounts:[{}]}}})}],
 ['METRIC_RESPONSE',{fetcher:response({data:{viewer:{accounts:[{d1AnalyticsAdaptiveGroups:[{sum:{rowsRead:-1,rowsWritten:3}}]}]}}})}],
 ['NETWORK_OR_RUNTIME',{fetcher:async()=>{throw Error(token)}}]
];
for(const [reason,overrides] of cases){const result=await accountAnalytics({...base,fetcher:response(good),...overrides});assert.deepEqual(result,{status:'UNKNOWN',reason,executionAuthorized:false});assert.ok(!JSON.stringify(result).includes(token));}
const result=await accountAnalytics({...base,fetcher:response(good)});assert.equal(result.status,'ANALYTICS_ESTIMATE');assert.equal(result.reads,12);assert.equal(result.writes,3);assert.equal(result.executionAuthorized,false);assert.equal(result.verified,false);
console.log('12 sanitized analytics cases passed');
