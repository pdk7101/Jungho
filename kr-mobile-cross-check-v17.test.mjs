import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {normalizeCandidate} from './kr-mobile-candidate-worker-v17.mjs';
import {KR_REVIEWED_SCHEDULE_2026 as calendar} from './kr-calendar-v17.mjs';
import {parseSymbolRegistry} from './kr-mobile-symbol-registry-v17.mjs';
import {normalizeSymbolBatch,SQL_CREATE_V2} from './kr-mobile-symbol-worker-v17.mjs';
import {SQL_CREATE_CHECK,runCrossCheck,compareCacheBars} from './kr-mobile-cross-check-v17.mjs';
import {REFERENCE_PATH,REFERENCE_SCHEMA,serveCacheReference} from './kr-mobile-cache-reference-v17.mjs';
const keys=['329200','0167B0','469070','0131V0','455030','278530'];
const date='20261222',at=new Date('2026-12-23T12:00:00+09:00'),now=new Date('2026-12-23T22:15:00+09:00');
const bridge='b'.repeat(64),collector='a'.repeat(64);
const bars=keys.map(symbol=>({symbol,date,open:100,high:110,low:90,close:105,volume:100}));
const p=normalizeCandidate({schema:'v17-kiwoom-mobile-candidate-1',date,bars},at);
const registry=JSON.stringify({schema:'v17-kr-collector-registry-1',revisions:[{effectiveFrom:date,symbols:keys}]});
const doc=bars=>({schema:REFERENCE_SCHEMA,date,cachedOnly:true,bars});
function adapter(sql,calls){return {prepare(q){calls.push(q);return {args:[],bind(...args){this.args=args;return this;},async first(){return sql.prepare(q).get(...this.args)},async all(){return {success:true,results:sql.prepare(q).all(...this.args)}},async run(){return {success:true,meta:{changes:sql.prepare(q).run(...this.args).changes}}}}}}}
function setup(){
 const candidate=new DatabaseSync(':memory:'),ref=new DatabaseSync(':memory:'),cc=[],rc=[];
 candidate.exec(SQL_CREATE_CHECK+';'+SQL_CREATE_V2+';CREATE TABLE kr_mobile_candidate_v17(trade_date TEXT PRIMARY KEY,payload TEXT,received_at TEXT)');
 candidate.prepare('INSERT INTO kr_mobile_candidate_v17 VALUES(?,?,?)').run(date,JSON.stringify(p),at.toISOString());
 ref.exec('CREATE TABLE kr_daily_history_v17(symbol TEXT,trade_date TEXT,open REAL,high REAL,low REAL,close REAL,volume INTEGER,PRIMARY KEY(symbol,trade_date));CREATE TABLE portfolio_sync(id INTEGER);INSERT INTO portfolio_sync VALUES(1)');
 for(const b of bars)ref.prepare('INSERT INTO kr_daily_history_v17 VALUES(?,?,?,?,?,?,?)').run(b.symbol,date,b.open,b.high,b.low,b.close,b.volume);
 const privateEnv={DB:adapter(ref,rc),KR_COLLECTOR_HISTORY_READ_MODE:'enabled',KR_HISTORY_SCHEDULED_AUTHORIZED:'true',KR_COLLECTOR_REGISTRY_READ_TOKEN:bridge,PORTFOLIO_SYNC_TOKEN:'c'.repeat(64)};
 const env={DB:adapter(candidate,cc),KR_COLLECTOR_MODE:'candidate',KR_COLLECTOR_CROSS_CHECK_MODE:'enabled',KR_COLLECTOR_REGISTRY_READ_TOKEN:bridge,KR_COLLECTOR_TOKEN:collector,KR_COLLECTOR_SYMBOL_REGISTRY:registry,V17_REGISTRY:{fetch(r){return serveCacheReference(r,privateEnv,now);}}};
 return {candidate,ref,cc,rc,env,privateEnv,close(){candidate.close();ref.close();}};
}
const request=(key=bridge,headers={},suffix='?date='+date+'&symbols='+keys.join(','),method='GET')=>new Request('https://private.invalid'+REFERENCE_PATH+suffix,{method,headers:{Authorization:'Bearer '+key,...headers}});
test('reference path only returns exact requested history with dedicated auth; no write or portfolio read',async()=>{
 const x=setup();
 for(const [req,status] of [[request(collector),401],[request(bridge,{Origin:'https://example.invalid'}),403],[request(bridge,{},'?date='+date+'&symbols=329200&x=1'),400],[request(bridge,{},'?date=20261223&symbols=329200'),400],[request(bridge,{},'?date='+date+'&symbols=329200,329200'),400],[request(bridge,{},'?date='+date+'&symbols=329200','POST'),405]])assert.equal((await serveCacheReference(req,x.privateEnv,now)).status,status);
 assert.equal(x.rc.length,0);
 const response=await serveCacheReference(request(bridge,{},'?date='+date+'&symbols=329200'),x.privateEnv,now);
 assert.equal(response.status,200);assert.deepEqual(await response.json(),doc([bars[0]]));
 assert.equal(x.rc.length,1);assert.match(x.rc[0],/^SELECT symbol,trade_date/);x.close();
});
test('exact OHLCV match only; missing, duplicate, wrong date, mismatched volume and close',()=>{
 assert.equal(compareCacheBars(p,doc(bars)).status,'cache_match');
 assert.equal(compareCacheBars(p,doc(bars.slice(1))).status,'cache_missing');
 const revised=structuredClone(bars);revised[0].close=106;revised[0].volume=101;
 assert.deepEqual(compareCacheBars(p,doc(revised)).mismatches,[{symbol:keys[0],fields:['close','volume']}]);
 assert.throws(()=>compareCacheBars(p,doc([bars[0],bars[0]])));
 assert.throws(()=>compareCacheBars(p,{...doc(bars),date:'20261221'}));
 assert.throws(()=>compareCacheBars(p,{...doc(bars),verified:true}));
});
test('V1 and V2 comparison separate, no promotion or existing mutation, later mismatch/absence downgrades match',async()=>{
 const x=setup(),r=await parseSymbolRegistry(registry);
 const v2=normalizeSymbolBatch({schema:'v17-kiwoom-mobile-candidate-2',date,registryId:r[0].registryId,bars},at,calendar,r,true);
 x.candidate.prepare('INSERT INTO kr_mobile_candidate_sets_v17 VALUES(?,?,?,?)').run(date,r[0].registryId,JSON.stringify(v2),at.toISOString());
 const e={...x.env,KR_COLLECTOR_SYMBOL_MODE:'enabled'};
 assert.deepEqual((await runCrossCheck(e,now)).map(x=>x.status),['cache_match','cache_match']);
 for(const row of x.candidate.prepare('SELECT * FROM kr_mobile_cross_check_v17').all()){const evidence=JSON.parse(row.evidence);assert.equal(evidence.matched,6);assert.equal(evidence.verified,false);assert.equal(evidence.signalEligible,false);}
 x.ref.prepare('UPDATE kr_daily_history_v17 SET volume=101 WHERE symbol=?').run(keys[0]);
 assert.deepEqual((await runCrossCheck(e,new Date(+now+3600000))).map(x=>x.status),['cache_mismatch','cache_mismatch']);
 x.ref.prepare('DELETE FROM kr_daily_history_v17 WHERE symbol=?').run(keys[0]);
 assert.deepEqual((await runCrossCheck(e,new Date(+now+7200000))).map(x=>x.status),['cache_missing','cache_missing']);
 assert.equal(x.candidate.prepare('SELECT payload FROM kr_mobile_candidate_v17').get().payload,JSON.stringify(p));
 assert.equal(x.candidate.prepare('SELECT payload FROM kr_mobile_candidate_sets_v17').get().payload,JSON.stringify(v2));
 assert.equal(x.ref.prepare('SELECT id FROM portfolio_sync').get().id,1);assert(x.rc.every(q=>q.startsWith('SELECT ')));x.close();
});
test('unavailable source records unavailable, invalid candidate never calls source, opt-in off performs no work',async()=>{
 const x=setup();
 assert.deepEqual(await runCrossCheck({...x.env,KR_COLLECTOR_CROSS_CHECK_MODE:'off'},now),[]);assert.equal(x.cc.length,0);
 const e={...x.env,V17_REGISTRY:{fetch:async()=>new Response(null,{status:503})}};
 assert.equal((await runCrossCheck(e,now))[0].status,'reference_unavailable');
 x.candidate.prepare('UPDATE kr_mobile_candidate_v17 SET payload=?').run(JSON.stringify({...p,verified:true}));
 assert.equal((await runCrossCheck(x.env,new Date(+now+3600000)))[0].status,'invalid_candidate');
 assert.equal(x.rc.length,0);x.close();
});
test('cross-check source match metadata remains non-promoted; unavailable evidence cannot be substituted',async()=>{
 const {captureKRXEvidence,PROOF_PATH,PROOF_SCHEMA}=await import('./kr-mobile-krx-evidence-v17.mjs');
 const x=setup(),group={venue:'KRX-ETF',codes:keys};
 const proofs=await captureKRXEvidence({group,date,body:{OutBlock_1:bars.map(b=>({BAS_DD:date,ISU_SRT_CD:b.symbol,TDD_OPNPRC:b.open,TDD_HGPRC:b.high,TDD_LWPRC:b.low,TDD_CLSPRC:b.close,ACC_TRDVOL:b.volume}))},fetchedAt:at,url:'https://data-dbg.krx.co.kr/svc/apis/etp/etf_bydd_trd?basDd='+date});
 const e={...x.env,KR_COLLECTOR_PROVENANCE_MODE:'enabled',V17_REGISTRY:{async fetch(r){return new URL(r.url).pathname===PROOF_PATH?Response.json({schema:PROOF_SCHEMA,date,proofs,conflicts:[]}):x.env.V17_REGISTRY.fetch(r);}}};
 assert.equal((await runCrossCheck(e,now))[0].status,'cache_match');
 const v=JSON.parse(x.candidate.prepare('SELECT evidence FROM kr_mobile_cross_check_v17').get().evidence);
 assert.equal(v.provenance.status,'source_match_session_unconfirmed');assert.equal(v.provenance.sourceConfirmed,true);assert.equal(v.verified,false);assert.equal(v.signalEligible,false);
 x.close();
});
