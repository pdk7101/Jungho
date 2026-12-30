// IEUM INVEST — 박정호 / AI assistance 이음. Synthetic local resource measurements, not Cloudflare billing.
import {DatabaseSync} from 'node:sqlite';
import {performance} from 'node:perf_hooks';
import assert from 'node:assert/strict';
import {openSyntheticNoteSession} from './note-trash-save-boundary.mjs';
import {queryTrashNotes} from './note-trash-query.mjs';
import {createNoteListCache} from './note-trash-list-cache.mjs';
for(const count of [100,1000]){
 const db=new DatabaseSync(':memory:');try{
 const s=openSyntheticNoteSession(db,{sandboxAuthorized:true,syntheticOnly:true});
 const bytes=()=>db.prepare('PRAGMA page_count').get().page_count*db.prepare('PRAGMA page_size').get().page_size;
 const base=bytes(),cpu=process.cpuUsage(),start=performance.now();
 for(let i=0;i<count;i++)assert.equal(s.save({note:{id:'sample'+i,category:'memo',title:'가상 기록 '+i,body:'가상 투자 기록 '.repeat(100),createdAt:'2026-12-30T00:00:00.000Z'},expectedRevision:0}).status,'LOCAL_NOTE_SAVED');
 const populated=bytes(),saveMs=performance.now()-start,saveCpu=process.cpuUsage(cpu);
 const qStart=performance.now(),qCpu=process.cpuUsage();
 for(let i=0;i<10;i++)assert.equal(s.list({query:'가상',page:1}).total,count);
 const queryMs=performance.now()-qStart,queryCpu=process.cpuUsage(qCpu);
 const cache=createNoteListCache(db,{sandboxAuthorized:true,syntheticOnly:true});
 const opts={query:'가상',page:1};const expected=s.list(opts);assert.deepEqual(cache.list(opts),expected);
 const measure=fn=>{const cpu=process.cpuUsage(),start=performance.now();for(let i=0;i<100;i++)assert.deepEqual(fn(),expected);const elapsedMs=performance.now()-start,c=process.cpuUsage(cpu);return {elapsedMs,cpuUs:c.user+c.system}};
 const direct=measure(()=>queryTrashNotes(db,{...opts,sandboxAuthorized:true,syntheticOnly:true})),cached=measure(()=>cache.list(opts));
 console.log(JSON.stringify({benchmark:'warm-list-cache',count,repetitions:100,direct,cached,cpuReductionPct:100*(1-cached.cpuUs/direct.cpuUs),summaryBytes:Buffer.byteLength(JSON.stringify(expected)),providerCalls:0}));
 const varied=Array.from({length:100},(_,i)=>({query:i%3===0?'가상':i%3===1?'투자':'없는 검색어',page:1+i%5}));
 const baseline=varied.map(o=>queryTrashNotes(db,{...o,sandboxAuthorized:true,syntheticOnly:true}));
 const measureVaried=fn=>{const cpu=process.cpuUsage(),start=performance.now();for(let i=0;i<varied.length;i++)assert.deepEqual(fn(varied[i]),baseline[i]);const elapsedMs=performance.now()-start,c=process.cpuUsage(cpu);return {elapsedMs,cpuUs:c.user+c.system}};
 cache.clear();
 const variedDirect=measureVaried(o=>queryTrashNotes(db,{...o,sandboxAuthorized:true,syntheticOnly:true})),variedCached=measureVaried(o=>cache.list(o));
 console.log(JSON.stringify({benchmark:'changing-list-conditions',count,repetitions:100,direct:variedDirect,cached:variedCached,cpuReductionPct:100*(1-variedCached.cpuUs/variedDirect.cpuUs),providerCalls:0}));
 const trashStart=performance.now();
 for(let i=0;i<10;i++)assert.equal(s.change({id:'sample'+i,action:'trash',expectedRevision:1,expectedNoteRevision:1,at:'2026-12-30T01:00:00.000Z'}).status,'TRASH_TRANSITION_READY');
 assert.equal(s.list({trash:true}).total,10);assert.equal(s.list({}).total,count-10);
 console.log(JSON.stringify({synthetic:true,count,baseBytes:base,populatedBytes:populated,afterTrashBytes:bytes(),saveMs,saveCpuUs:saveCpu,tenQueryMs:queryMs,tenQueryCpuUs:queryCpu,trashAndCheckMs:performance.now()-trashStart,providerCalls:0}));
 }finally{db.close()}
}
