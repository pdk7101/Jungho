import test from 'node:test';
import assert from 'node:assert/strict';
import {assessStageLogs} from './note-cpu-log-adapter.mjs';
const opts={scriptVersion:'fixture'};
const logs=()=>['provision','save','list'].flatMap(a=>[0,1,2].map(i=>{const path='/ieum-note-stage/'+a;return {$workers:{scriptName:'ieum-note-stage-20270101',eventType:'fetch',scriptVersion:{id:'fixture'},event:{request:{method:'POST',path},response:{status:200}},cpuTimeMs:9,wallTimeMs:1076,outcome:'ok'},$metadata:{trigger:'POST '+path,requestId:a+i}}}));
test('maps CPU only and never authorizes',()=>{const r=assessStageLogs(logs(),opts);assert.equal(r.status,'CPU_SAMPLES_WITHIN_LIMIT');assert.equal(r.verified,false);assert.equal(r.executionAuthorized,false)});
test('rejects combined fixture, mismatched route and absent CPU',()=>{let l=logs();l[0].$workers.event.request.path='/ieum-note-stage/once';assert.equal(assessStageLogs(l,opts).status,'WAIT');l=logs();l[0].$metadata.trigger='POST /other';assert.equal(assessStageLogs(l,opts).status,'WAIT');l=logs();delete l[0].$workers.cpuTimeMs;assert.equal(assessStageLogs(l,opts).status,'WAIT')});
