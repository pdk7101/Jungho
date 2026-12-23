import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {projectKRWatchlist,parseSymbolRegistry,registryForDay} from './kr-mobile-symbol-registry-v17.mjs';
import {receiveMobileRequest} from './kr-mobile-plan-worker-v17.mjs';
import {SQL_CREATE_V2,PLAN_PATH,UPLOAD_PATH} from './kr-mobile-symbol-worker-v17.mjs';
const six=['329200','0167B0','469070','0131V0','455030','278530'];
const ten=[...six,'0229F0','228810','003280','321370'];
const cfg=revisions=>JSON.stringify({schema:'v17-kr-collector-registry-1',revisions});
const raw=cfg([{effectiveFrom:'20261222',symbols:six},{effectiveFrom:'20261223',symbols:ten},{effectiveFrom:'20261224',symbols:ten.filter(s=>s!=='228810')}]);
const token='a'.repeat(64),env={KR_COLLECTOR_MODE:'candidate',KR_COLLECTOR_SYMBOL_MODE:'enabled',KR_COLLECTOR_CLOSE_MODE:'scheduled_candidate',KR_COLLECTOR_SYMBOL_REGISTRY:raw,KR_COLLECTOR_TOKEN:token};
const now=s=>new Date(s+'+09:00');
const at=now('2026-12-23T16:30:00');
function db(){
 const sql=new DatabaseSync(':memory:');sql.exec(SQL_CREATE_V2+";CREATE TABLE kr_mobile_candidate_v17(trade_date TEXT PRIMARY KEY,payload TEXT); INSERT INTO kr_mobile_candidate_v17 VALUES('20261222','untouched');CREATE TABLE portfolio(id INTEGER);INSERT INTO portfolio VALUES(1)");
 const calls=[];
 const adapter={prepare(q){calls.push(q);return {args:[],bind(...args){this.args=args;return this;},async all(){return {success:true,results:sql.prepare(q).all(...this.args)}},async run(){return {meta:{changes:sql.prepare(q).run(...this.args).changes}}},async first(){return sql.prepare(q).get(...this.args)}};}};
 return {sql,adapter,calls};
}
async function payload(date,registry=raw){
 const s=registryForDay(await parseSymbolRegistry(registry),date);
 return {schema:'v17-kiwoom-mobile-candidate-2',date,registryId:s.registryId,bars:s.symbols.map(symbol=>({symbol,date,open:100,high:110,low:90,close:105,volume:10}))};
}
const get=(headers={},path=PLAN_PATH)=>new Request('https://example.invalid'+path,{headers:{Authorization:'Bearer '+token,...headers}});
const post=(body,headers={})=>new Request('https://example.invalid'+UPLOAD_PATH,{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json',...headers},body:JSON.stringify(body)});
async function call(req,e=env,t=at){const r=await receiveMobileRequest(req,e,t);return [r.status,await r.json()];}
test('watchlist projection dedupes across accounts and excludes archived and US, reveals codes only',()=>{
 const i='KR:KRX-ETF:0167B0',j='KR:KOSPI:003280',k='US:US:ABC';
 const p={schema:'watchlist-v17',catalog:{[i]:{market:'KR',venue:'KRX-ETF',symbol:'0167B0'},[j]:{market:'KR',venue:'KOSPI',symbol:'003280'},[k]:{market:'US',symbol:'ABC'}},holdings:{['kiwoom-isa|'+i]:{archived:false,instrumentId:i,quantity:100},['toss-kr|'+i]:{archived:false,instrumentId:i,quantity:1},['toss-kr|'+j]:{archived:true,instrumentId:j},['toss-us|'+k]:{archived:false,instrumentId:k}}};
 assert.deepEqual(projectKRWatchlist(p),['0167B0']);
 p.holdings['bad|'+i]={archived:false,instrumentId:i};assert.throws(()=>projectKRWatchlist(p));
});
test('dated registry immutable identity, add/remove and malformed membership guards',async()=>{
 const r=await parseSymbolRegistry(raw);assert.equal(registryForDay(r,'20261221'),null);assert.equal(registryForDay(r,'20261222').symbols.length,6);assert.equal(registryForDay(r,'20261223').symbols.length,10);assert.equal(registryForDay(r,'20261224').symbols.length,9);
 assert.notEqual(r[0].registryId,r[1].registryId);assert.equal((await parseSymbolRegistry(cfg([{effectiveFrom:'20261222',symbols:[...six].reverse()}])))[0].registryId,r[0].registryId);
 for(const arr of [[{effectiveFrom:'20261222',symbols:[...six,six[0]]}],[{effectiveFrom:'20261222',symbols:['ABCDE!']}],[{effectiveFrom:'20261222',symbols:[]}],[{effectiveFrom:'20261222',symbols:Array.from({length:21},(_,i)=>String(i).padStart(6,'0'))}],[{effectiveFrom:'20261223',symbols:six},{effectiveFrom:'20261222',symbols:ten}],[{effectiveFrom:'20260230',symbols:six}]])await assert.rejects(parseSymbolRegistry(cfg(arr)));
});
test('V2 opt-in authorization, date and registry guards precede write',async()=>{
 const {sql,adapter,calls}=db(),e={...env,DB:adapter};
 assert.equal((await call(get(),{...e,KR_COLLECTOR_SYMBOL_MODE:'off'}))[0],503);
 assert.equal((await call(get({Authorization:'Bearer '+'b'.repeat(64)}),e))[0],401);
 assert.equal((await call(get({Origin:'https://example.invalid'}),e))[0],403);
 assert.equal(calls.length,0);
 const p=await payload('20261223');
 assert.equal((await call(post(p),e,now('2026-12-23T16:29:59')))[0],400);
 for(const change of [p=>p.bars.pop(),p=>p.registryId='a'.repeat(64),p=>p.bars[0].symbol='000000',p=>p.bars[1]=p.bars[0],p=>p.signalEligible=true]){const b=structuredClone(p);change(b);assert.equal((await call(post(b),e))[0],400);}
 assert.equal(calls.length,0);assert.equal(sql.prepare('SELECT count(*) n FROM kr_mobile_candidate_sets_v17').get().n,0);sql.close();
});
test('6 to 10 to 9 membership changes, immutable duplicate/conflict, old table untouched',async()=>{
 const {sql,adapter}=db(),e={...env,DB:adapter};
 let [s,p]=await call(get(),e);assert.equal(s,200);assert.equal(p.target,'20261223');assert.deepEqual(p.symbols,[...ten].sort());assert.equal(p.verified,false);assert.equal(p.signalEligible,false);
 let b=await payload('20261223');[s,p]=await call(post(b),e);assert.equal(s,200);assert.equal(p.received,10);assert.equal(p.duplicate,false);
 b.bars.reverse();[s,p]=await call(post(b),e);assert.equal(s,200);assert.equal(p.duplicate,true);
 b.bars[0].close=106;assert.equal((await call(post(b),e))[0],409);
 [s,p]=await call(get(),e);assert.equal(p.target,'20261222');assert.deepEqual(p.symbols,[...six].sort());
 assert.equal((await call(post(await payload('20261222')),e))[0],200);
 [s,p]=await call(get(),e);assert.equal(p.status,'wait');assert.deepEqual(p.symbols,[]);
 [s,p]=await call(get(),e,now('2026-12-24T16:30:00'));assert.equal(p.target,'20261224');assert.equal(p.symbols.length,9);
 assert.equal(sql.prepare('SELECT payload FROM kr_mobile_candidate_v17').get().payload,'untouched');assert.equal(sql.prepare('SELECT count(*) n FROM portfolio').get().n,1);sql.close();
});
test('retroactive registry rewrite and corrupt payload block; stale upload rejected',async()=>{
 const {sql,adapter}=db(),e={...env,DB:adapter};const p=await payload('20261223');
 assert.equal((await call(post(p),e))[0],200);
 const changed=cfg([{effectiveFrom:'20261222',symbols:six},{effectiveFrom:'20261223',symbols:ten.slice(0,9)}]);
 const e2={...e,KR_COLLECTOR_SYMBOL_REGISTRY:changed};
 assert.equal((await call(get(),e2))[1].status,'blocked');assert.equal((await call(post(p),e2))[0],400);
 // Even a newly recomputed valid batch must never overwrite the original row.
 assert.equal((await call(post(await payload('20261223',changed)),e2))[0],409);
 sql.prepare('UPDATE kr_mobile_candidate_sets_v17 SET payload=?').run('{}');
 assert.equal((await call(get(),e))[1].status,'blocked');sql.close();
});
test('future effective revision waits; holidays and unavailable schedules fail closed',async()=>{
 const {sql,adapter}=db(),e={...env,DB:adapter};
 assert.equal((await call(get(),{...e,KR_COLLECTOR_SYMBOL_REGISTRY:cfg([{effectiveFrom:'20261224',symbols:ten}])}))[1].status,'wait');
 const p=await payload('20261225');assert.equal((await call(post(p),e,now('2026-12-25T18:00:00')))[0],400);
 assert.equal((await call(get(),e,now('2027-02-01T18:00:00')))[1].status,'blocked');sql.close();
});
