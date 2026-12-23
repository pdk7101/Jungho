import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import privateWorker from './private-portfolio-sync-worker.js';
import {SQL_CREATE_V2,PLAN_PATH} from './kr-mobile-symbol-worker-v17.mjs';
import {receiveMobileRequest} from './kr-mobile-plan-worker-v17.mjs';
import {INTERNAL_PATH,SQL_CREATE_REGISTRY,syncRegistrySnapshot,registryForRequest} from './kr-mobile-registry-bridge-v17.mjs';
const token='a'.repeat(64),bridge='b'.repeat(64),quote='c'.repeat(64);
const time=s=>new Date(s+'+09:00');
const first=time('2026-12-23T20:30:00'),second=time('2026-12-24T20:30:00');
const req=(key=bridge,extra={},path=INTERNAL_PATH,method='GET')=>new Request('https://example.invalid'+path,{method,headers:{Authorization:'Bearer '+key,...extra}});
const base={KR_COLLECTOR_REGISTRY_READ_MODE:'enabled',KR_COLLECTOR_REGISTRY_READ_TOKEN:bridge,PORTFOLIO_SYNC_TOKEN:token,US_QUOTE_TOKEN:quote,US_QUOTE_URL:'https://jungho-v17.pdk7101.workers.dev'};
function watch(symbols){
 const catalog={},holdings={};
 for(const s of symbols){const id='KR:KRX-ETF:'+s;catalog[id]={market:'KR',venue:'KRX-ETF',symbol:s,name:'private name'};holdings['kiwoom-isa|'+id]={archived:false,instrumentId:id,quantity:500};}
 return {schema:'watchlist-v17',catalog,holdings};
}
function setup(){
 const sql=new DatabaseSync(':memory:');sql.exec(SQL_CREATE_REGISTRY+';'+SQL_CREATE_V2+';CREATE TABLE portfolio(id INTEGER);INSERT INTO portfolio VALUES(9)');
 const calls=[],db={prepare(q){calls.push(q);return {args:[],bind(...args){this.args=args;return this;},async all(){return {success:true,results:sql.prepare(q).all(...this.args)}},async first(){return sql.prepare(q).get(...this.args)},async run(){return {success:true,meta:{changes:sql.prepare(q).run(...this.args).changes}}}}}};
 let symbols=['329200','0167B0'],offline=false,requests=0;
 const privateEnv={...base,US_SERVICE:{async fetch(r){assert.equal(new URL(r.url).pathname,'/watchlist');assert.equal(r.headers.get('Authorization'),'Bearer '+quote);assert.equal(r.method,'GET');requests++;return offline?new Response(null,{status:503}):Response.json(watch(symbols));}}};
 const env={DB:db,KR_COLLECTOR_MODE:'candidate',KR_COLLECTOR_SYMBOL_MODE:'enabled',KR_COLLECTOR_REGISTRY_MODE:'service',KR_COLLECTOR_TOKEN:token,KR_COLLECTOR_REGISTRY_READ_TOKEN:bridge,KR_COLLECTOR_CLOSE_MODE:'scheduled_candidate',V17_REGISTRY:{fetch(r){assert.equal(new URL(r.url).hostname,'v17-registry.internal');assert.equal(r.headers.get('Authorization'),'Bearer '+bridge);assert.equal(r.headers.has('Origin'),false);return privateWorker.fetch(r,privateEnv);}}};
 return {sql,calls,env,privateEnv,change(v){symbols=v;},outage(){offline=true;},requests:()=>requests};
}
test('actual private worker projection guarded, no holding data returned, no access on rejected requests',async()=>{
 const x=setup();
 for(const [r,e,status] of [[req(token),x.privateEnv,401],[req(bridge,{Origin:'https://pdk7101.github.io'}),x.privateEnv,403],[req(bridge,{},INTERNAL_PATH,'POST'),x.privateEnv,405],[req(bridge,{},INTERNAL_PATH+'?x=1'),x.privateEnv,404],[req(),{...x.privateEnv,KR_COLLECTOR_REGISTRY_READ_MODE:'off'},503],[req(),{...x.privateEnv,KR_COLLECTOR_REGISTRY_READ_TOKEN:token},503]])assert.equal((await privateWorker.fetch(r,e)).status,status);
 assert.equal(x.requests(),0);
 const r=await privateWorker.fetch(req(),x.privateEnv);assert.equal(r.status,200);
 assert.deepEqual(await r.json(),{schema:'v17-kr-symbol-projection-1',symbols:['0167B0','329200']});assert.equal(x.requests(),1);assert.equal(x.calls.length,0);x.sql.close();
});
test('daily automatic snapshots freeze prior date, collapse unchanged revisions, keep DB isolated',async()=>{
 const x=setup();
 assert.equal(await syncRegistrySnapshot(x.env,first),'saved');assert.equal(await syncRegistrySnapshot(x.env,first),'already_checked');
 x.change(['329200','469070']);assert.equal(await syncRegistrySnapshot(x.env,time('2026-12-23T23:00:00')),'already_checked');
 assert.equal(await syncRegistrySnapshot(x.env,second),'saved');assert.equal(await syncRegistrySnapshot(x.env,time('2026-12-25T20:30:00')),'saved');
 const r=await registryForRequest(x.env,time('2026-12-26T16:30:00'));
 assert.deepEqual(r.map(x=>[x.effectiveFrom,x.symbols]),[['20261224',['0167B0','329200']],['20261225',['329200','469070']]]);
 assert.equal(x.requests(),3);assert.equal(x.sql.prepare('SELECT id FROM portfolio').get().id,9);
 assert.equal(x.sql.prepare('SELECT count(*) n FROM kr_mobile_candidate_sets_v17').get().n,0);x.sql.close();
});
test('service failure/malformed response never writes; stale registry blocks authorized plan',async()=>{
 const x=setup();await syncRegistrySnapshot(x.env,first);x.outage();
 await assert.rejects(syncRegistrySnapshot(x.env,second));
 assert.equal(x.sql.prepare('SELECT count(*) n FROM kr_mobile_registry_snapshots_v17').get().n,1);
 const e={...x.env,KR_COLLECTOR_SYMBOL_REGISTRY:JSON.stringify({schema:'v17-kr-collector-registry-1',revisions:[{effectiveFrom:'20261222',symbols:['329200']}]})};
 const r=await receiveMobileRequest(req(token,{},PLAN_PATH),e,time('2026-12-25T16:30:00'));assert.equal(r.status,503);
 const malformed={...x.env,V17_REGISTRY:{fetch:async()=>Response.json({schema:'v17-kr-symbol-projection-1',symbols:['329200'],quantity:10})}};
 await assert.rejects(syncRegistrySnapshot(malformed,second));
 assert.equal(x.sql.prepare('SELECT count(*) n FROM kr_mobile_registry_snapshots_v17').get().n,1);x.sql.close();
});
test('first future registry waits, actual plan uses source symbols next day; pre-existing older V2 requires migration',async()=>{
 const x=setup();await syncRegistrySnapshot(x.env,first);
 let response=await receiveMobileRequest(req(token,{},PLAN_PATH),x.env,first);assert.equal(response.status,200);assert.equal((await response.json()).status,'wait');
 response=await receiveMobileRequest(req(token,{},PLAN_PATH),x.env,time('2026-12-24T16:30:00'));assert.equal(response.status,200);
 const p=await response.json();assert.equal(p.target,'20261224');assert.deepEqual(p.symbols,['0167B0','329200']);assert.equal(p.signalEligible,false);
 x.sql.exec("INSERT INTO kr_mobile_candidate_sets_v17 VALUES('20261222','old','{}','2026-12-22T12:00:00Z')");
 await assert.rejects(registryForRequest(x.env,time('2026-12-24T16:30:00')),/registry_migration_required/);x.sql.close();
});
