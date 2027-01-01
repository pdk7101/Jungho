import test from 'node:test';
import assert from 'node:assert/strict';
import {assessActionCpu} from './note-cpu-action-evidence.mjs';
const opts={scriptVersion:'fixture-v1'};
const rows=()=>['provision','save','list'].flatMap(action=>[0,1,2].map(i=>({action,scriptVersion:opts.scriptVersion,source:'provider-observability',requestId:action+i,cpuTimeMs:10,outcome:'ok',httpStatus:200})));
test('samples never grant operational authorization',()=>{const r=assessActionCpu(rows(),opts);assert.equal(r.status,'CPU_SAMPLES_WITHIN_LIMIT');assert.equal(r.verified,false);assert.equal(r.executionAuthorized,false);assert.equal(r.storageAuthorized,false)});
test('over limit, missing, duplicate, wrong version or source fail closed',()=>{let r=rows();r[0].cpuTimeMs=30;assert.equal(assessActionCpu(r,opts).status,'CPU_LIMIT_EXCEEDED');assert.equal(assessActionCpu(rows().slice(1),opts).status,'WAIT');for(const patch of [{requestId:'provision1'},{scriptVersion:'other'},{source:'wall-time'},{cpuTimeMs:NaN},{outcome:'error'},{httpStatus:503}]){r=rows();Object.assign(r[0],patch);assert.equal(assessActionCpu(r,opts).status,'WAIT')}});
