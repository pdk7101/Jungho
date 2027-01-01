import test from 'node:test';
import assert from 'node:assert/strict';
import {assessActionCpu,summarizeActionCpuHistory} from './note-cpu-action-evidence.mjs';
const opts={scriptVersion:'fixture-v1'};
const rows=()=>['provision','save','list'].flatMap(action=>[0,1,2].map(i=>({action,scriptVersion:opts.scriptVersion,source:'provider-observability',requestId:action+i,cpuTimeMs:10,outcome:'ok',httpStatus:200})));
test('samples never grant operational authorization',()=>{const r=assessActionCpu(rows(),opts);assert.equal(r.status,'CPU_SAMPLES_WITHIN_LIMIT');assert.equal(r.verified,false);assert.equal(r.executionAuthorized,false);assert.equal(r.storageAuthorized,false)});
test('over limit, missing, duplicate, wrong version or source fail closed',()=>{let r=rows();r[0].cpuTimeMs=30;assert.equal(assessActionCpu(r,opts).status,'CPU_LIMIT_EXCEEDED');assert.equal(assessActionCpu(rows().filter(r=>r.action!=='provision'),opts).status,'WAIT');for(const patch of [{requestId:'provision1'},{scriptVersion:'other'},{source:'wall-time'},{cpuTimeMs:NaN},{outcome:'error'},{httpStatus:503}]){r=rows();Object.assign(r[0],patch);assert.equal(assessActionCpu(r,opts).status,'WAIT')}});

test('one provisioning observation and three recurring observations suffice without authorization',()=>{const sample=rows().filter(r=>r.action!=='provision'||r.requestId==='provision0');assert.equal(sample.length,7);const result=assessActionCpu(sample,opts);assert.equal(result.status,'CPU_SAMPLES_WITHIN_LIMIT');assert.equal(result.verified,false);assert.equal(result.executionAuthorized,false);assert.equal(result.storageAuthorized,false);for(const action of ['save','list'])assert.equal(assessActionCpu(sample.filter(r=>r.requestId!==action+'0'),opts).status,'WAIT');assert.equal(assessActionCpu(sample,{...opts,minimumSamples:2}).status,'WAIT');assert.equal(assessActionCpu(sample,{...opts,provisionSamples:0}).status,'WAIT');sample[0].cpuTimeMs=10.01;assert.equal(assessActionCpu(sample,opts).status,'CPU_LIMIT_EXCEEDED')});

test('historical optimized provision cannot silently replace old-version evidence',()=>{
 const old=rows().filter(r=>r.action!=='provision'||r.requestId==='provision0');old[0].cpuTimeMs=14;
 const fresh={...old[0],scriptVersion:'fixture-v2',requestId:'optimized',cpuTimeMs:5};
 const history=summarizeActionCpuHistory([...old,fresh]);
 assert.equal(history.status,'HISTORICAL_ONLY');assert.equal(history.versions[0].status,'CPU_LIMIT_EXCEEDED');assert.equal(history.versions[1].status,'WAIT');
 assert.equal(history.executionAuthorized,false);assert.equal(history.storageAuthorized,false);assert.equal(history.verified,false);
 assert.equal(assessActionCpu([...old.slice(1),fresh],{scriptVersion:'fixture-v2'}).status,'WAIT');
 assert.equal(summarizeActionCpuHistory([...old,{...fresh,requestId:old[0].requestId}]).status,'WAIT');
 assert.equal(summarizeActionCpuHistory([...old,{...fresh,source:'wall-time'}]).status,'WAIT');
});
