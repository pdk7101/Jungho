import assert from 'node:assert/strict';
import {reviewConnectorHistory as review,KRX_CONNECTOR_PROVIDER as provider} from '../research/krx-connector-history-gate.mjs';
const now=new Date('2026-12-29T06:00:00Z');
const e={provider,verified:true,evidenceRef:'synthetic-only',validFrom:'2026-12-29T00:00:00Z',validUntil:'2026-12-30T00:00:00Z'};
const base={kind:'etf',now,transport:{...e,mode:'independent-runtime',serviceAuthorized:true},cost:{...e,zeroIncrementalCost:true,paidApiRequired:false,billingEnabled:false},coverage:{...e,kind:'etf',interval:'day',exactDates:true,longHistorySupported:true},records:['personal-analysis','automated-collection','storage','derived-data'].map(scope=>({...e,scope,allowed:true,reviewed:true})),quota:{provider,transport:'independent-runtime',verified:true,freeOnly:true,source:'synthetic-only',limit:10,used:8,reserved:1,costPerRequest:1,observedAt:now.toISOString(),resetAt:'2026-12-30T00:00:00Z'}};
const cases=[
 [{},'INVALID_CONTEXT'],
 [{...base,transport:undefined},'EXTERNAL_TRANSPORT_UNVERIFIED'],
 [{...base,transport:{...base.transport,mode:'chatgpt-interactive'}},'EXTERNAL_TRANSPORT_UNVERIFIED'],
 [{...base,cost:{...base.cost,paidApiRequired:true}},'FREE_COST_UNVERIFIED'],
 [{...base,cost:{...base.cost,billingEnabled:true}},'FREE_COST_UNVERIFIED'],
 [{...base,records:base.records.filter(r=>r.scope!=='storage')},'RIGHT_UNVERIFIED:storage'],
 [{...base,records:base.records.concat(base.records[0])},'RIGHT_UNVERIFIED:personal-analysis'],
 [{...base,coverage:{...base.coverage,longHistorySupported:false}},'HISTORY_SUPPORT_UNVERIFIED'],
 [{...base,coverage:{...base.coverage,kind:'stock'}},'HISTORY_SUPPORT_UNVERIFIED'],
 [{...base,quota:{...base.quota,provider:'FSC'}},'QUOTA_SOURCE_MISMATCH'],
 [{...base,quota:{...base.quota,verified:false}},'QUOTA_UNVERIFIED'],
 [{...base,quota:{...base.quota,used:9}},'QUOTA_EXHAUSTED'],
 [{...base,quota:{...base.quota,observedAt:'2026-12-29T05:54:59Z'}},'QUOTA_STALE'],
 [{...base,transport:{...base.transport,validUntil:now.toISOString()}},'EXTERNAL_TRANSPORT_UNVERIFIED'],
 [base,'RESERVATION_AND_RELEASE_APPROVAL_REQUIRED']
];
for(const [input,reason] of cases){const r=review(input);assert.equal(r.reason,reason);assert.equal(r.providerCalls,0);assert.equal(r.executionAuthorized,false);assert.equal(r.storageAuthorized,false);assert.equal(r.analysisReady,false);assert.equal(r.status,reason==='RESERVATION_AND_RELEASE_APPROVAL_REQUIRED'?'RESEARCH_PREFLIGHT_READY':'WAIT');}
console.log('KRX connector history gate: '+cases.length+'/'+cases.length+' synthetic cases passed; no live requests');
