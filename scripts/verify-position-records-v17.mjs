import assert from 'node:assert/strict';
import fs from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {webcrypto} from 'node:crypto';
import {initialPreview,previewAdd} from '../registry-ui-preview.mjs';
import {positionClient} from '../registry-position-client-v17.mjs';
const source=fs.readFileSync(new URL('../private-us-scheduled-worker-v17.js',import.meta.url),'utf8');
const api=new Function('crypto',source.replace('export default {','const worker={')+'\nreturn {worker};')(webcrypto);
const sqlite=new DatabaseSync(':memory:');
const DB={prepare(sql){let args=[];return {bind(...v){args=v;return this},async run(){return {meta:{changes:Number(sqlite.prepare(sql).run(...args).changes)}}},async first(){return sqlite.prepare(sql).get(...args)||null},async all(){return {results:sqlite.prepare(sql).all(...args)}}}}};
const env={DB,VIEW_TOKEN:'synthetic-market-view-token-12345',REGISTRY_WRITE_TOKEN:'synthetic-registry-write-token-123456',POSITION_RECORD_TOKEN:'synthetic-private-position-token-123456'};
const origin='https://test.account.workers.dev';
const req=(path,token,data)=>new Request(origin+path,{method:data?'POST':'GET',headers:{Origin:'https://pdk7101.github.io',Authorization:'Bearer '+token,...(data?{'Content-Type':'application/json'}:{})},...(data?{body:JSON.stringify(data)}:{})});
const call=(path,token,data,e=env)=>api.worker.fetch(req(path,token,data),e);
assert.equal((await call('/position-records',env.VIEW_TOKEN)).status,401);
assert.equal((await call('/position-records',env.REGISTRY_WRITE_TOKEN)).status,401);
assert.equal((await call('/position-records',env.POSITION_RECORD_TOKEN,null,{...env,POSITION_RECORD_TOKEN:env.VIEW_TOKEN})).status,503);
const inputs=[{account:'toss-us',venue:'US',symbol:'QQQM',name:'QQQM'},{account:'kiwoom-isa',venue:'KOSPI',symbol:'123456',name:'Synthetic'},{account:'toss-kr',venue:'KOSPI',symbol:'123456',name:'Synthetic'}];
let model=initialPreview();const ids=[];
for(const input of inputs){assert.equal((await call('/watchlist',env.REGISTRY_WRITE_TOKEN,input)).status,200);const r=previewAdd(model,input);model=r.model;ids.push(r.id);}
const [us,kr,kr2]=ids;
const token=env.POSITION_RECORD_TOKEN;
const data={qty:1.5,avgKRW:14000,netDistributionsKRW:0};
const save=(id,revision,data)=>call('/position-records',token,{id,revision,data});
assert.equal((await save('toss-us|US:US:SCHD',0,data)).status,400);
assert.equal((await save('toss-us|US:US:UNKNOWN',0,data)).status,400);
assert.equal((await save(kr,0,data)).status,400);
assert.equal((await save(us,0,{...data,price:100})).status,400);
assert.equal((await save(us,0,{...data,avgKRW:0})).status,400);
const concurrent=await Promise.all([save(us,0,data),save(us,0,{...data,qty:2})]);
assert.deepEqual(concurrent.map(r=>r.status).sort(),[200,409]);
const first=(await (await call('/position-records',token)).json()).records[us];
assert.equal(first.revision,1);
assert.equal((await save(us,0,data)).status,409);
assert.equal((await save(us,1,{...data,netDistributionsKRW:500})).status,200);
const krData={qty:2,avgKRW:1000,netDistributionsKRW:null};
assert.equal((await save(kr,0,krData)).status,200);
assert.equal((await save(kr2,0,{...krData,qty:3})).status,200);
const list=(await (await call('/position-records',token)).json()).records;
assert.equal(list[us].revision,2);assert.equal(list[us].data.netDistributionsKRW,500);assert.equal(list[kr].data.qty,2);assert.equal(list[kr2].data.qty,3);assert.equal(list[kr].data.netDistributionsKRW,null);
const registry=(await (await call('/watchlist',env.VIEW_TOKEN)).json());
assert.ok(!Object.hasOwn(registry.holdings[us],'qty'));
const c=positionClient({url:origin,token,fetchImpl:(url,options)=>api.worker.fetch(new Request(url,{...options,headers:{...options.headers,Origin:'https://pdk7101.github.io'}}),env)});
assert.equal((await c.load(model))[us].revision,2);
assert.equal((await c.save(model,us,{...data,qty:0,avgKRW:null},2)).revision,3);
await assert.rejects(c.save(model,us,data,2),/basis_conflict/);
assert.equal((await c.load(model))[us].data.qty,0);
console.log('PASS: private position records, exact validation, independent accounts, revision CAS, client reconciliation and no watchlist leakage');

 // Independent service-to-service read token: legacy owner token still works,
 // but the read token cannot initialize tables or change investment records.
 const readToken='synthetic-dedicated-position-reader-123456';
 const readEnv={...env,POSITION_READ_TOKEN:readToken};
 const beforeReads=sqlite.prepare('SELECT total_changes() AS n').get().n;
 const verified=await call('/position-records',readToken,null,readEnv);
 assert.equal(verified.status,200);assert.equal((await verified.json()).records[us].revision,3);
 assert.equal(sqlite.prepare('SELECT total_changes() AS n').get().n,beforeReads);
 assert.equal((await call('/position-records',readToken,{id:us,revision:3,data},readEnv)).status,401);
 assert.equal(sqlite.prepare('SELECT total_changes() AS n').get().n,beforeReads);
 assert.equal((await call('/position-records',env.VIEW_TOKEN,null,{...env,POSITION_READ_TOKEN:env.VIEW_TOKEN})).status,401);
 assert.equal((await call('/position-records',env.REGISTRY_WRITE_TOKEN,null,{...env,POSITION_READ_TOKEN:env.REGISTRY_WRITE_TOKEN})).status,401);
 assert.equal((await call('/position-records',token,null,readEnv)).status,200);
 console.log('PASS distinct read-only position token, no database writes, legacy owner access preserved');

 // End-to-end use of the actual sync Worker and collector Worker. This
 // reproduces the observed HTTP 503 when the two configured credentials
 // collide, without using any real credentials or touching actual D1.
 const syncSource=fs.readFileSync(new URL('../private-portfolio-sync-worker.js',import.meta.url),'utf8');
 const syncWorker=new Function('crypto',syncSource.replace('export default {','const worker={')+'\nreturn worker;')(webcrypto);
 const previewToken='synthetic-preview-only-token-123456789';
 const proxyEnv={V17_PREVIEW_READ_ENABLED:'true',V17_PREVIEW_READ_TOKEN:previewToken,PORTFOLIO_SYNC_TOKEN:'synthetic-owner-sync-token-123456789',US_QUOTE_URL:'https://jungho-v17.pdk7101.workers.dev',US_QUOTE_TOKEN:env.VIEW_TOKEN,V17_POSITION_READ_TOKEN:readToken,V17_POSITION_WRITE_TOKEN:token,V17_REGISTRY_WRITE_TOKEN:env.REGISTRY_WRITE_TOKEN,US_SERVICE:{fetch:request=>api.worker.fetch(request,readEnv)}};
 const proxyReq=(method='GET')=>new Request('https://jungho-portfolio-sync.pdk7101.workers.dev/quote/positions',{method,headers:{Origin:'https://jungho-v17-preview.pages.dev',Authorization:'Bearer '+previewToken}});
 const changesBefore=sqlite.prepare('SELECT total_changes() AS n').get().n;
 assert.equal((await syncWorker.fetch(proxyReq(),{...proxyEnv,V17_POSITION_READ_TOKEN:token})).status,503);
 const response=await syncWorker.fetch(proxyReq(),proxyEnv);
 assert.equal(response.status,200);assert.equal((await response.json()).records[us].revision,3);
 assert.equal((await syncWorker.fetch(proxyReq('POST'),proxyEnv)).status,405);
 assert.equal(sqlite.prepare('SELECT total_changes() AS n').get().n,changesBefore);
 console.log('PASS two-Worker integration: reproduce token collision 503, distinct reader resolves GET and blocks POST; no database writes');
