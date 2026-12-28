import assert from 'node:assert/strict';
import {diagnosticLabel} from '../research/analytics-diagnostic-label.mjs';
import {diagnosticResponse} from '../research/analytics-diagnostic-response.mjs';
const codes=['CONFIG_OR_WINDOW','API_AUTH','API_LIMIT','API_HTTP','API_JSON','GRAPHQL_ERROR','ACCOUNT_RESPONSE','GROUP_RESPONSE','METRIC_RESPONSE','NETWORK_OR_RUNTIME','UNCLASSIFIED'];
const fallback='사용량 미확인 · 실행 승인 아님';
const seen=new Set();
for(const reason of codes){const r=diagnosticResponse({status:'UNKNOWN',reason});const label=diagnosticLabel(r.httpStatus,r.body);assert.notEqual(label,fallback);assert.match(label,/실행 승인 아님$/);seen.add(label);}
assert.equal(seen.size,11);
for(const body of [null,{}, {status:'UNKNOWN',reason:'secret',executionAuthorized:false},{status:'UNKNOWN',reason:'__proto__',executionAuthorized:false},{status:'UNKNOWN',reason:'API_AUTH',executionAuthorized:true}])assert.equal(diagnosticLabel(503,body),fallback);
assert.equal(diagnosticLabel(200,{status:'UNKNOWN',reason:'API_AUTH',executionAuthorized:false}),fallback);
console.log('17 diagnostic label cases passed');
