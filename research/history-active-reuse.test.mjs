import test from 'node:test';
import assert from 'node:assert/strict';
import {auditActiveHistory} from './history-active-reuse.mjs';
const id='KR:KOSPI:003280', other='KR:KOSPI:005930';
const catalog={[id]:{market:'KR',venue:'KOSPI',symbol:'003280'},[other]:{market:'KR',venue:'KOSPI',symbol:'005930'}};
const registry={schema:'watchlist-v17',catalog,holdings:{['a|'+id]:{instrumentId:id,archived:false},['a|'+other]:{instrumentId:other,archived:true}}};
const ctx={market:'KR',instruments:[{symbol:'003280'}]};
const blocked=()=>{throw Error('unexpected audit invocation')};
test('active scope forwarded unchanged',()=>{let calls=0;const result=auditActiveHistory(registry,ctx,c=>{calls++;assert.equal(c,ctx);return {status:'STUB'};});assert.equal(calls,1);assert.equal(result.status,'STUB');});
test('archived instrument excluded',()=>assert.equal(auditActiveHistory(registry,{...ctx,instruments:[...ctx.instruments,{symbol:'005930'}]},blocked).reason,'ACTIVE_SCOPE_MISMATCH'));
test('missing active instrument rejected',()=>assert.equal(auditActiveHistory(registry,{...ctx,instruments:[]},blocked).reason,'ACTIVE_SCOPE_MISMATCH'));
test('duplicate scope rejected',()=>assert.equal(auditActiveHistory(registry,{...ctx,instruments:[...ctx.instruments,...ctx.instruments]},blocked).reason,'ACTIVE_SCOPE_MISMATCH'));
test('empty market blocked',()=>assert.equal(auditActiveHistory(registry,{market:'US',instruments:[]},blocked).reason,'NO_ACTIVE_TARGETS'));
test('invalid registry blocked',()=>assert.equal(auditActiveHistory({},ctx,blocked).reason,'REGISTRY_OR_CONTEXT_INVALID'));
test('blocked output cannot dispatch',()=>{const r=auditActiveHistory(registry,{...ctx,instruments:[]},blocked);assert.equal(r.executionAuthorized,false);assert.equal(r.storageAuthorized,false);assert.equal(r.providerCalls,0);assert.deepEqual(r.tasks,[]);});

test('injected authorization flags are forcibly locked',()=>{const r=auditActiveHistory(registry,ctx,()=>({status:'STUB',researchOnly:false,executionAuthorized:true,storageAuthorized:true,backtestReady:true,analysisReady:true,providerCalls:99,orders:['order']}));assert.equal(r.researchOnly,true);for(const k of ['executionAuthorized','storageAuthorized','backtestReady','analysisReady'])assert.equal(r[k],false);assert.equal(r.providerCalls,0);assert.deepEqual(r.orders,[]);});
test('invalid audit return is blocked',()=>{for(const v of [null,undefined,[],42]){const r=auditActiveHistory(registry,ctx,()=>v);assert.equal(r.reason,'AUDIT_RESULT_INVALID');assert.equal(r.executionAuthorized,false);}});
test('non-callable audit dependency is blocked',()=>{for(const v of [null,{},42,'audit']){const r=auditActiveHistory(registry,ctx,v);assert.equal(r.reason,'AUDIT_RESULT_INVALID');assert.equal(r.executionAuthorized,false);assert.equal(r.providerCalls,0);assert.deepEqual(r.tasks,[]);}});
