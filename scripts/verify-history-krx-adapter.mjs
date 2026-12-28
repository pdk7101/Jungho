import assert from 'node:assert/strict';
import {adaptKRX as run} from '../research/history-krx-adapter.mjs';
const row={BAS_DD:'2026-12-24',TDD_CLSPRC:'100',CMPPREVDD_PRC:'0',FLUC_RT:'0',LIST_SHRS:'1000'};
const input={symbol:'0167B0',date:'20261224'};
for(const key of ['ISU_SRT_CD','ISU_CD','ISU_SHORT_CD','SRT_CD'])assert.equal(run({...input,row:{...row,[key]:'A0167B0'}}).status,'FIELDS_READY');
assert.equal(run({...input,row:{...row,ISU_SRT_CD:'0167B0',ISU_CD:'KR70167B0000'}}).status,'FIELDS_READY');
assert.equal(run({...input,row:{...row,ISU_SRT_CD:'0167B0',SRT_CD:'005930'}}).status,'WAIT');
assert.equal(run({...input,row:{...row,ISU_CD:'0167B0',BAS_DD:'20261223'}}).reason,'DATE');
