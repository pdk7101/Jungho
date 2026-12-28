import assert from 'node:assert/strict';
import {diagnosticResponse} from '../research/analytics-diagnostic-response.mjs';
const secret='synthetic-secret';
const good={status:'ANALYTICS_ESTIMATE',windowId:'2026-12-29',reads:12,writes:3,queriedThrough:Date.parse('2026-12-29T01:00:00Z'),verified:false,executionAuthorized:false};
const reasons=['CONFIG_OR_WINDOW','API_AUTH','API_LIMIT','API_HTTP','API_JSON','GRAPHQL_ERROR','ACCOUNT_RESPONSE','GROUP_RESPONSE','METRIC_RESPONSE','NETWORK_OR_RUNTIME'];
for(const reason of reasons)assert.deepEqual(diagnosticResponse({status:'UNKNOWN',reason,secret}),{httpStatus:503,body:{status:'UNKNOWN',reason,executionAuthorized:false}});
for(const x of [null,{}, {status:'UNKNOWN',reason:secret},{...good,reads:-1},{...good,verified:true},{...good,executionAuthorized:true},{...good,windowId:secret},{...good,queriedThrough:Infinity}])assert.deepEqual(diagnosticResponse(x),{httpStatus:503,body:{status:'UNKNOWN',reason:'UNCLASSIFIED',executionAuthorized:false}});
assert.deepEqual(diagnosticResponse({...good,secret}),{httpStatus:200,body:good});
console.log('19 response contract cases passed');
