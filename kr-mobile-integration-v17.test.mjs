import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {DatabaseSync} from 'node:sqlite';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {receiveMobileRequest} from './kr-mobile-plan-worker-v17.mjs';
import {SQL_CREATE_V2} from './kr-mobile-symbol-worker-v17.mjs';
import {SQL_CREATE_CHECK} from './kr-mobile-cross-check-v17.mjs';
import {SQL_CREATE_REGISTRY} from './kr-mobile-registry-bridge-v17.mjs';
execFileSync(process.execPath,['scripts/build-v17-mobile-workers.mjs','--check'],{stdio:'pipe'});
const out=new URL('./v17-mobile-worker-bundle/',import.meta.url);
const manifest=JSON.parse(fs.readFileSync(new URL('manifest.json',out),'utf8'));
const token='a'.repeat(64);
const symbols=['329200','0167B0','469070','0131V0','455030','278530'];
const env={KR_COLLECTOR_MODE:'candidate',KR_COLLECTOR_TOKEN:token,KR_COLLECTOR_PLAN_MODE:'enabled',KR_COLLECTOR_SYMBOL_MODE:'enabled',KR_COLLECTOR_CLOSE_MODE:'scheduled_candidate',KR_COLLECTOR_SYMBOL_REGISTRY:JSON.stringify({schema:'v17-kr-collector-registry-1',revisions:[{effectiveFrom:'20261222',symbols}]})};
const now=new Date('2026-12-23T17:00:00+09:00');
const req=(path,body,key=token)=>new Request('https://collector.invalid'+path,{method:body?'POST':'GET',headers:{Authorization:'Bearer '+key,...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})});
function database(){
 const sql=new DatabaseSync(':memory:');sql.exec(SQL_CREATE_V2+';'+SQL_CREATE_CHECK+';'+SQL_CREATE_REGISTRY+';CREATE TABLE unrelated_holdings(id INTEGER);INSERT INTO unrelated_holdings VALUES(7)');
 const db={prepare(q){return {args:[],bind(...a){this.args=a;return this},async first(){return sql.prepare(q).get(...this.args)},async all(){return {success:true,results:sql.prepare(q).all(...this.args)}},async run(){return {success:true,meta:{changes:sql.prepare(q).run(...this.args).changes}}}}}};
 return {sql,db};
}
test('standalone staged Worker artifacts deterministic, load without unresolved imports or secret values',async()=>{
 for(const entry of manifest.workers){
  const body=fs.readFileSync(new URL(entry.file,out));
  assert.equal(createHash('sha256').update(body).digest('hex'),entry.sha256);
  assert.doesNotMatch(body.toString(),/^\s*import\s/m);
  const {default:worker}=await import(new URL(entry.file,out));
  assert.equal(typeof worker.fetch,'function');
 }
});
test('standalone collector preserves V1 and V2 authentication, stores V1/V2 separately and never promotes',async()=>{
 const {default:bundle}=await import(new URL('kr-mobile-collector-v17.js',out));
 // Fixed clock for both standalone and source entry points (restore after).
 const RealDate=globalThis.Date;
 globalThis.Date=class extends RealDate{constructor(...a){super(...(a.length?a:[+now]));}static now(){return +now;}};
 const a=database(),b=database();
 try{
  const ea={...env,DB:a.db},eb={...env,DB:b.db};
  const body={schema:'v17-kiwoom-mobile-candidate-1',date:'20261222',bars:symbols.map(symbol=>({symbol,date:'20261222',open:100,high:110,low:90,close:105,volume:100}))};
  const x=await bundle.fetch(req('/collector/kr-candidate',body),ea);
  const y=await receiveMobileRequest(req('/collector/kr-candidate',body),eb,new Date(+now));
  assert.equal(x.status,200);assert.deepEqual(await x.json(),await y.json());
  const planRes=await bundle.fetch(req('/collector/kr-symbol-plan'),ea),plan=await planRes.json();
  assert.equal(planRes.status,200);assert.equal(plan.target,'20261223');
  const v2={schema:'v17-kiwoom-mobile-candidate-2',date:plan.target,registryId:plan.registryId,bars:plan.symbols.map(symbol=>({symbol,date:plan.target,open:100,high:110,low:90,close:105,volume:100}))};
  assert.equal((await bundle.fetch(req('/collector/kr-symbol-candidate',v2,'b'.repeat(64)),ea)).status,401);
  const result=await bundle.fetch(req('/collector/kr-symbol-candidate',v2),ea);
  assert.equal(result.status,200);const p=await result.json();assert.equal(p.stored,true);assert.equal(p.verified,false);assert.equal(p.signalEligible,false);
  assert.equal(a.sql.prepare('SELECT count(*) n FROM kr_mobile_candidate_v17').get().n,1);
  assert.equal(a.sql.prepare('SELECT count(*) n FROM kr_mobile_candidate_sets_v17').get().n,1);
  assert.equal(a.sql.prepare('SELECT id FROM unrelated_holdings').get().id,7);
 }finally{globalThis.Date=RealDate;a.sql.close();b.sql.close();}
});
