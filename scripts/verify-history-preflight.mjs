import assert from 'node:assert/strict';
import {historyPreflight as run} from '../research/history-preflight.mjs';
const sessions={};for(let i=0;i<400;i++){const d=new Date(Date.UTC(2025,0,1+i));sessions[d.toISOString().slice(0,10).replaceAll('-','')]=[0,6].includes(d.getUTCDay())?null:{open:540,ready:990};}
const days=Object.keys(sessions).filter(k=>sessions[k]),expected=days.at(-1),now='2026-12-28T10:00:00Z';
const registry=['000001','000002'].map(symbol=>({symbol,venue:'KRX-ETF',verified:true}));
const preparation={market:'KR',calendar:{verified:true,source:'synthetic',sessions},expected,instruments:registry.map(({symbol})=>({symbol,listingVerified:true,listingDate:days[0],dates:days.slice(-70)})),maxTasks:10,inventoryVerified:true,inventorySource:'synthetic'};
const quota={verified:true,freeOnly:true,source:'synthetic',limit:100,used:90,reserved:8,costPerRequest:1,observedAt:now,resetAt:'2026-12-29T00:00:00Z'};
const input={preparation,registry,maxRequests:5,quota,now},a=run(input);
assert.equal(a.status,'HISTORY_PREFLIGHT_READY');assert.equal(a.totalMissing,364);assert.equal(a.requests.length,2);assert.equal(a.requests[0].symbols.length,2);assert.equal(a.providerCalls,0);assert.equal(a.executionAuthorized,false);
assert.equal(run({...input,quota:{...quota,used:100}}).stage,'quota');assert.equal(run({...input,registry:[]}).stage,'grouping');assert.equal(run({...input,preparation:{...preparation,inventoryVerified:false}}).stage,'inventory');assert.equal(run({...input,maxRequests:0}).status,'WAIT');console.log('Integrated history preflight checks passed');
