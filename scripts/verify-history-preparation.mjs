import assert from 'node:assert/strict';
import {prepareHistory} from '../research/history-preparation.mjs';
const sessions={};for(let i=0;i<400;i++){const d=new Date(Date.UTC(2025,0,1+i));sessions[d.toISOString().slice(0,10).replaceAll('-','')]=[0,6].includes(d.getUTCDay())?null:{open:540,ready:990};}
const days=Object.keys(sessions).filter(k=>sessions[k]),expected=days.at(-1);
const input={market:'KR',calendar:{verified:true,source:'synthetic',sessions},expected,instruments:[{symbol:'TEST',listingVerified:true,listingDate:days[0],dates:days.slice(-70)}],maxTasks:5,inventoryVerified:true,inventorySource:'synthetic'};
const a=prepareHistory(input);assert.equal(a.status,'PLAN_READY');assert.equal(a.totalMissing,182);assert.equal(a.tasks.length,5);assert.equal(a.providerCalls,0);assert.equal(a.executionAuthorized,false);assert.deepEqual(a.orders,[]);
assert.equal(prepareHistory({...input,inventoryVerified:false}).reason,'INVENTORY_SOURCE');
assert.equal(prepareHistory({...input,calendar:{...input.calendar,sessions:{}}}).reason,'COVERAGE');
assert.equal(prepareHistory({...input,instruments:[{...input.instruments[0],listingVerified:false}]}).status,'WAIT');
console.log('History preparation integration checks passed');
