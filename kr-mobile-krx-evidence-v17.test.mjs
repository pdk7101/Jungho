import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {captureKRXEvidence,storeKRXEvidence,serveKRXEvidence,compareKRXEvidence,SQL_CREATE_PROOF,PROOF_PATH,PROOF_SCHEMA} from './kr-mobile-krx-evidence-v17.mjs';
const date='20261222',now=new Date('2026-12-23T08:30:00+09:00'),symbol='0167B0',group={venue:'KRX-ETF',codes:[symbol]};
const url='https://data-dbg.krx.co.kr/svc/apis/etp/etf_bydd_trd?basDd='+date;
const row={BAS_DD:date,ISU_SRT_CD:symbol,TDD_OPNPRC:'8,555',TDD_HGPRC:'8610',TDD_LWPRC:'8350',TDD_CLSPRC:'8380',ACC_TRDVOL:'659692'};
const cap=(rows=[row],extra={})=>captureKRXEvidence({group,date,body:{OutBlock_1:rows},fetchedAt:now,url,...extra});
const token='b'.repeat(64);
function db(){
 const sql=new DatabaseSync(':memory:');sql.exec(SQL_CREATE_PROOF+';CREATE TABLE portfolio_sync(id INTEGER);INSERT INTO portfolio_sync VALUES(1)');
 const calls=[],adapter={prepare(q){calls.push(q);return {args:[],bind(...a){this.args=a;return this;},async first(){return sql.prepare(q).get(...this.args)},async all(){return {success:true,results:sql.prepare(q).all(...this.args)}},async run(){return {success:true,meta:{changes:sql.prepare(q).run(...this.args).changes}}}}}};
 return {sql,adapter,calls};
}
test('direct exact earlier KRX source captures strict OHLCV and hash but never confirms session or basis',async()=>{
 const [p]=await cap();assert.equal(p.provider,'KRX_OPEN_API');assert.equal(p.bar.open,8555);assert.equal(p.bar.volume,659692);assert.match(p.sourceFieldsHash,/^[a-f0-9]{64}$/);
 assert.equal(p.regularSessionConfirmed,false);assert.equal(p.priceBasisConfirmed,false);
 assert.deepEqual(await cap([row],{url:'https://example.invalid'}),[]);
 assert.deepEqual(await cap([row],{fetchedAt:new Date('2026-12-22T23:00:00+09:00')}),[]);
 assert.deepEqual(await cap([row,row]),[]);
 assert.deepEqual(await cap([{...row,ACC_TRDVOL:''}]),[]);
 assert.deepEqual(await cap([{...row,BAS_DD:'20261221'}]),[]);
 assert.deepEqual(await cap([{...row,TDD_LWPRC:'9000'}]),[]);
});
test('proof comparison exact, missing, mismatch and conflict never signal eligible',async()=>{
 const [p]=await cap(),candidate={date,bars:[p.bar]};
 const ref={schema:PROOF_SCHEMA,date,proofs:[p],conflicts:[]};
 const result=compareKRXEvidence(candidate,ref,now);
 assert.equal(result.status,'source_match_session_unconfirmed');assert.equal(result.sourceConfirmed,true);assert.equal(result.signalEligible,false);
 assert.equal(compareKRXEvidence(candidate,{...ref,proofs:[]},now).status,'source_missing');
 assert.equal(compareKRXEvidence({...candidate,bars:[{...p.bar,close:8381}]},ref,now).status,'source_mismatch');
 assert.equal(compareKRXEvidence(candidate,{...ref,proofs:[],conflicts:[symbol]},now).status,'source_conflict');
 assert.throws(()=>compareKRXEvidence(candidate,{...ref,proofs:[{...p,regularSessionConfirmed:true}]},now));
});
test('store exact provenance only; conflicting revised values latch and original remains unchanged',async()=>{
 const x=db(),[p]=await cap(),plan={instruments:[{venue:group.venue,symbol}]};
 assert.deepEqual(await storeKRXEvidence(x.adapter,[p],plan,now),{stored:1,conflicts:0});
 assert.deepEqual(await storeKRXEvidence(x.adapter,[p],plan,now),{stored:1,conflicts:0});
 const [revised]=await cap([{...row,TDD_CLSPRC:'8381'}]);
 assert.deepEqual(await storeKRXEvidence(x.adapter,[revised],plan,now),{stored:0,conflicts:1});
 assert.deepEqual(await storeKRXEvidence(x.adapter,[p],plan,now),{stored:0,conflicts:1});
 const stored=x.sql.prepare('SELECT * FROM kr_mobile_krx_evidence_v17').get();assert.equal(stored.payload,JSON.stringify(p));assert.equal(stored.conflicted,1);
 assert.equal(x.sql.prepare('SELECT id FROM portfolio_sync').get().id,1);
 await assert.rejects(storeKRXEvidence(x.adapter,[p],{instruments:[]},now));x.sql.close();
});
test('proof endpoint requires dedicated auth and exact prior date, read only',async()=>{
 const x=db(),[p]=await cap();await storeKRXEvidence(x.adapter,[p],{instruments:[{venue:group.venue,symbol}]},now);x.calls.length=0;
 const env={DB:x.adapter,KR_COLLECTOR_KRX_EVIDENCE_MODE:'enabled',KR_COLLECTOR_REGISTRY_READ_TOKEN:token,PORTFOLIO_SYNC_TOKEN:'c'.repeat(64)};
 const req=(key=token,headers={},query='?date='+date+'&symbols='+symbol)=>new Request('https://private.invalid'+PROOF_PATH+query,{headers:{Authorization:'Bearer '+key,...headers}});
 assert.equal((await serveKRXEvidence(req('a'.repeat(64)),env,now)).status,401);
 assert.equal((await serveKRXEvidence(req(token,{Origin:'https://example.invalid'}),env,now)).status,403);
 assert.equal((await serveKRXEvidence(req(token,{},'?date=20261223&symbols='+symbol),env,now)).status,400);assert.equal(x.calls.length,0);
 const result=await serveKRXEvidence(req(),env,now);assert.equal(result.status,200);assert.deepEqual(await result.json(),{schema:PROOF_SCHEMA,date,proofs:[p],conflicts:[]});assert(x.calls.every(q=>q.startsWith('SELECT ')));x.sql.close();
});
test('real KRX worker captures from existing dynamic response without an extra upstream request',async()=>{
 const {default:worker}=await import('./private-krx-etf-worker.js'),original=globalThis.fetch;
 const today=new Date(Date.now()+9*3600000).toISOString().slice(0,10).replaceAll('-','');
 let calls=0;
 globalThis.fetch=async input=>{
  calls++;const date=new URL(input).searchParams.get('basDd');
  return Response.json({OutBlock_1:date>=today?[]:[{...row,BAS_DD:date}]});
 };
 const env={KRX_DYNAMIC_ENABLED:'true',KRX_AUTH_KEY:'test-only',KRX_VIEW_TOKEN:'x'.repeat(32)};
 const request=()=>new Request('https://private.invalid/api/krx-dynamic-close',{method:'POST',headers:{Origin:'https://pdk7101.github.io',Authorization:'Bearer '+env.KRX_VIEW_TOKEN,'Content-Type':'application/json'},body:JSON.stringify({instruments:[{venue:group.venue,symbol}]})});
 try{
  const old=await (await worker.fetch(request(),env)).json();const baseline=calls;calls=0;
  const current=await (await worker.fetch(request(),{...env,KRX_MOBILE_EVIDENCE_ENABLED:'true'})).json();
  assert.equal(calls,baseline);assert.equal(old.sourceEvidence,undefined);assert.equal(current.sourceEvidence.length,1);
  assert.deepEqual(current.byId,old.byId);assert.deepEqual(current.historyRows,old.historyRows);
  assert.equal(current.sourceEvidence[0].regularSessionConfirmed,false);
 }finally{globalThis.fetch=original;}
});
