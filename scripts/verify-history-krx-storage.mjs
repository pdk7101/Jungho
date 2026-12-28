import assert from 'node:assert/strict';
import {prepareSupplement as run} from '../research/history-krx-storage.mjs';
const row={ISU_SRT_CD:'0167B0',BAS_DD:'20261224',TDD_CLSPRC:'100',CMPPREVDD_PRC:'0',FLUC_RT:'0',LIST_SHRS:'1000'};
const input={row,symbol:'0167B0',date:'20261224',source:'KRX-ETF',observedAt:'2026-12-24T08:00:00Z',sourceVerified:true};
const result=run(input);assert.equal(result.status,'INSERT_READY');assert.equal(result.params.length,8);assert.equal(result.executionAuthorized,false);assert.match(result.sql,/DO NOTHING/);
for(const patch of [{sourceVerified:false},{source:'unknown'},{observedAt:'bad'},{observedAt:'2026-12-23T08:00:00Z'},{row:{...row,FLUC_RT:null}}])assert.equal(run({...input,...patch}).status,'WAIT');
