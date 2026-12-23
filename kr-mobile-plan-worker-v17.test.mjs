import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {receiveMobileRequest} from './kr-mobile-plan-worker-v17.mjs';
const token='a'.repeat(64),base='https://example.invalid',path='/collector/kr-plan';
const config={KR_COLLECTOR_MODE:'candidate',KR_COLLECTOR_PLAN_MODE:'enabled',KR_COLLECTOR_CLOSE_MODE:'scheduled_candidate',KR_COLLECTOR_TOKEN:token};
const at=s=>new Date(s+'+09:00');
const symbols=['329200','0167B0','469070','0131V0','455030','278530'];
function db(){
 const sql=new DatabaseSync(':memory:');sql.exec("CREATE TABLE kr_mobile_candidate_v17(trade_date TEXT PRIMARY KEY,payload TEXT,received_at TEXT); CREATE TABLE portfolio(id INTEGER); INSERT INTO portfolio VALUES(1)");
 const adapter={prepare(q){return {bind(...args){this.args=args;return this;},args:[],async all(){return {success:true,results:sql.prepare(q).all(...this.args)}},async run(){return {meta:{changes:sql.prepare(q).run(...this.args).changes}}},async first(){return sql.prepare(q).get(...this.args)}};}};
 return {sql,adapter};
}
function req({url=path,method='GET',headers={},body}={}){return new Request(base+url,{method,headers:{Authorization:'Bearer '+token,...headers},body});}
async function call(env,now=at('2026-12-23T16:30:00'),r=req()){const s=await receiveMobileRequest(r,env,now);return [s.status,await s.json()];}
function upload(date){return req({url:'/collector/kr-candidate',method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({schema:'v17-kiwoom-mobile-candidate-1',date,bars:symbols.map(symbol=>({symbol,date,open:100,high:110,low:90,close:105,volume:10}))})});}
test('plan auth and enable guards before database access',async()=>{
 const env={...config,DB:{prepare(){throw Error('forbidden');}}};
 for(const [r,e,code] of [[req({headers:{Authorization:'Bearer '+'b'.repeat(64)}}),env,401],[req({headers:{Origin:base}}),env,403],[req({url:path+'?date=20261222'}),env,404],[req({method:'POST'}),env,405],[req(),{...env,KR_COLLECTOR_PLAN_MODE:'off'},503],[req(),{...env,PORTFOLIO_SYNC_TOKEN:token},503]])assert.equal((await call(e,undefined,r))[0],code);
});
test('plan prioritizes ready today, then oldest gap, and never issues a stored date',async()=>{
 const {sql,adapter}=db(),env={...config,DB:adapter};
 let [s,p]=await call(env);assert.equal(s,200);assert.equal(p.target,'20261223');assert.equal(p.kind,'same_day');assert.equal(p.signalEligible,false);assert.equal(p.verified,false);
 assert.equal(sql.prepare('SELECT count(*) n FROM kr_mobile_candidate_v17').get().n,0);
 assert.equal((await call(env,undefined,upload('20261223')))[0],200);
 [s,p]=await call(env);assert.equal(p.target,'20261222');assert.equal(p.kind,'historical');
 assert.equal((await call(env,undefined,upload('20261222')))[0],200);
 [s,p]=await call(env);assert.equal(p.status,'wait');assert.equal(p.target,null);assert.equal(p.kind,null);
 assert.deepEqual(Object.keys(p).sort(),['ok','schema','serverDate','status','target','kind','signalEligible','verified'].sort());
 assert.equal(sql.prepare('SELECT count(*) n FROM portfolio').get().n,1);sql.close();
});
test('before close, legacy mode, holiday and missing calendar never select today',async()=>{
 const {sql,adapter}=db(),env={...config,DB:adapter};let p;
 [,p]=await call(env,at('2026-12-23T16:29:59'));assert.equal(p.target,'20261222');
 [,p]=await call({...env,KR_COLLECTOR_CLOSE_MODE:'off'});assert.equal(p.target,'20261222');
 [,p]=await call(env,at('2026-12-25T18:00:00'));assert.equal(p.target,'20261222');
 [,p]=await call(env,at('2027-02-01T18:00:00'));assert.equal(p.status,'blocked');assert.equal(p.target,null);sql.close();
});
test('bad stored data blocks plan; db failure reports unavailable',async()=>{
 const {sql,adapter}=db(),env={...config,DB:adapter};
 sql.prepare('INSERT INTO kr_mobile_candidate_v17 VALUES(?,?,?)').run('20261222','{}','2026-12-23T02:00:00Z');
 const [s,p]=await call(env);assert.equal(s,200);assert.equal(p.status,'blocked');assert.equal(p.target,null);
 assert.equal((await call({...env,DB:{prepare(){throw Error('unavailable');}}}))[0],503);sql.close();
});
