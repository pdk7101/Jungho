import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {receiveCandidate} from './kr-mobile-candidate-worker-v17.mjs';
const now=new Date('2026-12-23T02:00:00Z'), token='a'.repeat(64), path='https://example.invalid/collector/kr-candidate';
const symbols=['329200','0167B0','469070','0131V0','455030','278530'];
const batch=()=>({schema:'v17-kiwoom-mobile-candidate-1',date:'20261222',bars:symbols.map(symbol=>({symbol,date:'20261222',open:100,high:110,low:90,close:105,volume:10}))});
function request(body=batch(),headers={},url=path,method='POST'){
 return new Request(url,{method,headers:{'Content-Type':'application/json',Authorization:'Bearer '+token,...headers},...(method==='POST'?{body:typeof body==='string'?body:JSON.stringify(body)}:{})});
}
const env={KR_COLLECTOR_MODE:'preview',KR_COLLECTOR_TOKEN:token};
async function call(req=request(),e=env){const r=await receiveCandidate(req,e,now);return [r.status,await r.json()];}
function db(){
 const sql=new DatabaseSync(':memory:');
 sql.exec("CREATE TABLE portfolio_sync (id INTEGER PRIMARY KEY, payload TEXT); INSERT INTO portfolio_sync VALUES(1,'untouched');");
 const adapter={prepare(s){let args=[];return {bind(...a){args=a;return this;},async run(){const r=sql.prepare(s).run(...args);return {meta:{changes:r.changes}};},async first(){return sql.prepare(s).get(...args);}};}};
 return {sql,adapter};
}
test('preview accepts six, never touches DB',async()=>{const [s,b]=await call(request(),{...env,DB:{prepare(){throw Error('forbidden');}}});assert.equal(s,200);assert.equal(b.received,6);assert.equal(b.stored,false);assert.equal(b.signalEligible,false);});
test('disabled, invalid key and reused token fail closed',async()=>{assert.equal((await call(request(),{}))[0],503);assert.equal((await call(request(batch(),{Authorization:'Bearer '+'b'.repeat(64)})))[0],401);assert.equal((await call(request(),{...env,PORTFOLIO_SYNC_TOKEN:token}))[0],503);});
test('wrong URL, method, Origin, type',async()=>{assert.equal((await call(request(batch(),{},path+'?x=1')))[0],404);assert.equal((await call(request(batch(),{},path,'GET')))[0],405);assert.equal((await call(request(batch(),{Origin:'https://example.invalid'})))[0],403);assert.equal((await call(request(batch(),{'Content-Type':'text/plain'})))[0],415);});
test('partial, duplicate, wrong symbol, invalid OHLC, injected flags rejected',async()=>{for(const alter of [b=>b.bars.pop(),b=>b.bars[0]=b.bars[1],b=>b.bars[0].symbol='000000',b=>b.bars[0].high=1,b=>b.signalEligible=true,b=>b.bars[0].volume=-1]){const b=batch();alter(b);assert.equal((await call(request(b)))[0],400);}});
test('future, weekend, impossible date rejected',async()=>{for(const date of ['20261223','20261220','20260230']){const b=batch();b.date=date;b.bars.forEach(x=>x.date=date);assert.equal((await call(request(b)))[0],400);}});
test('oversized body, invalid JSON',async()=>{assert.equal((await call(request('x'.repeat(9000))))[0],413);assert.equal((await call(request('{')))[0],400);});
test('candidate insert, canonical duplicate, conflict; portfolio untouched',async()=>{const {sql,adapter}=db(),e={...env,KR_COLLECTOR_MODE:'candidate',DB:adapter};let [status,r]=await call(request(),e);assert.equal(status,200);assert.equal(r.stored,true);assert.equal(r.duplicate,false);const b=batch();b.bars.reverse();[status,r]=await call(request(b),e);assert.equal(status,200);assert.equal(r.duplicate,true);b.bars[0].close=106;assert.equal((await call(request(b),e))[0],409);const row=sql.prepare('SELECT payload FROM kr_mobile_candidate_v17').get();assert.equal(JSON.parse(row.payload).verified,false);assert.equal(JSON.parse(row.payload).bars[5].close,105);assert.equal(sql.prepare('SELECT payload FROM portfolio_sync').get().payload,'untouched');sql.close();});
test('candidate cannot store without DB',async()=>assert.equal((await call(request(),{...env,KR_COLLECTOR_MODE:'candidate'}))[0],503));

test('same-day candidate cutoff at 18:00 KST; never signal eligible',async()=>{const b=batch();b.date='20261223';b.bars.forEach(x=>x.date=b.date);for(const [time,status] of [['2026-12-23T08:59:59Z',400],['2026-12-23T09:00:00Z',200]]){const response=await receiveCandidate(request(b),env,new Date(time));assert.equal(response.status,status);if(status===200){const data=await response.json();assert.equal(data.verified,false);assert.equal(data.signalEligible,false);}}});
