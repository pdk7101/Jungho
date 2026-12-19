import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const source=fs.readFileSync(new URL('../portfolio-sync.js',import.meta.url),'utf8');
const CONFIG='isa-portfolio-sync-config-v1',BASE='isa-portfolio-sync-base-v1';
const url='https://jungho-portfolio-sync.pdk7101.workers.dev/sync',token='synthetic-long-token-never-real-secret';
function device(origin){
 const data=new Map(),nodes=new Map(),calls=[];
 const storage={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,String(v)),removeItem:k=>data.delete(k)};
 const el=id=>{if(!nodes.has(id))nodes.set(id,{textContent:'',hidden:true});return nodes.get(id)};
 let responder=null,reloads=0;
 const ctx={localStorage:storage,sessionStorage:storage,document:{visibilityState:'visible',activeElement:null,getElementById:el},window:{},location:{origin,reload:()=>reloads++},Date,JSON,URL,AbortController,AbortSignal,setTimeout,clearTimeout,
 fetch:async(u,opt)=>{calls.push(opt.method);return {ok:true,json:async()=>responder(u,opt)}}};
 vm.runInNewContext(source.replace(/\nmount\(\);\n\}\)\(\);\s*$/,'\nwindow.test={KEYS,sync,snapshot,restoreDeviceConnection,rememberDeviceConnection};\n})();'),ctx);
 const {KEYS,sync,snapshot}=ctx.window.test;
 const blank=Object.fromEntries(KEYS.map(k=>[k,null]));
 const cfg={url,token};storage.setItem(CONFIG,JSON.stringify(cfg));
 const local=(d)=>{for(const k of KEYS)d[k]===null?storage.removeItem(k):storage.setItem(k,d[k]);};
 const base=(revision,d)=>storage.setItem(BASE,JSON.stringify({url,revision,data:d}));
 const readBase=()=>JSON.parse(storage.getItem(BASE)||'null');
 return {storage,blank,sync,snapshot,local,base,readBase,el,calls,restoreDeviceConnection:ctx.window.test.restoreDeviceConnection,rememberDeviceConnection:ctx.window.test.rememberDeviceConnection,quotes:ctx.window.ISA_SHARED_QUOTES,setResponder:f=>responder=f,reloads:()=>reloads};
}
let d=device(),key=Object.keys(d.blank)[0],remote={...d.blank,[key]:'{"reit":{"qty":2}}'};
d.setResponder(async()=>({revision:1,data:remote}));
await d.sync();assert.equal(d.calls.join(','),'GET');assert.equal(d.el('portfolio-sync-choices').hidden,false);assert.equal(d.snapshot()[key],null);
await d.sync('cloud');assert.equal(d.snapshot()[key],remote[key]);assert.equal(d.readBase().revision,1);assert.equal(d.reloads(),1);assert.equal(d.calls.join(','),'GET,GET');
d=device();d.local(remote);d.base(1,remote);
d.setResponder(async()=>{d.storage.setItem(CONFIG,JSON.stringify({url,token:token+'changed'}));return {revision:2,data:{...remote,[key]:'{"reit":{"qty":3}}'}}});
await d.sync();assert.equal(d.snapshot()[key],remote[key]);assert.equal(d.readBase().revision,1);assert.equal(d.calls.join(','),'GET');
d=device();d.local(remote);d.base(1,remote);
d.setResponder(async()=>{d.base(3,remote);return {revision:2,data:remote}});
await d.sync();assert.equal(d.readBase().revision,3);assert.equal(d.reloads(),0);
d=device();d.local(remote);d.base(1,remote);const changed={...remote,[key]:'{"reit":{"qty":4}}'};d.local(changed);
d.setResponder(async(u,opt)=>{if(opt.method==='GET')return {revision:1,data:remote};d.storage.removeItem(CONFIG);return {revision:2,data:changed}});
await d.sync();assert.equal(d.readBase().revision,1);assert.equal(d.snapshot()[key],changed[key]);assert.deepEqual(d.calls,['GET','PUT']);
console.log('PASS: first cloud restore without overwrite, delayed credential change, newer tab base, and disconnect during upload');

 // Production device-disconnect flag may be set before credentials are removed.
 // A delayed read or upload response must not update local records or revision.
 for(const stage of ['GET','PUT']){
  const x=device();x.local(remote);x.base(1,remote);
  if(stage==='PUT')x.local(changed);
  const before=JSON.stringify(x.snapshot());
  x.setResponder(async(u,opt)=>{
   if(opt.method===stage)x.storage.setItem('isa-portfolio-sync-disconnected-v1','1');
   return opt.method==='GET'?{revision:stage==='GET'?2:1,data:remote}:{revision:2,data:changed};
  });
  await x.sync();
  assert.equal(x.readBase().revision,1);
  assert.equal(JSON.stringify(x.snapshot()),before);
  assert.equal(x.reloads(),0);
  assert.deepEqual(x.calls,stage==='GET'?['GET']:['GET','PUT']);
 }
 console.log('PASS production disconnect tombstone blocks delayed GET and PUT response application');



{
 const origin='https://pdk7101.github.io',cfg={url,token};
 for(const mode of ['restore','disconnect','missing','foreign','race','migration']){
  const x=device(mode==='foreign'?'https://other.invalid':origin),before=x.snapshot();
  if(mode!=='migration')x.storage.removeItem(CONFIG);
  x.base(7,remote);
  if(mode==='disconnect')x.storage.setItem('isa-portfolio-sync-disconnected-v1','1');
  const calls=[];
  const r=await x.restoreDeviceConnection(async(op,value)=>{calls.push(op);if(mode==='race')x.storage.setItem(CONFIG,JSON.stringify({url,token:token+'new'}));return {ok:true,value:['missing','migration'].includes(mode)?undefined:cfg};});
  assert.equal(r.state,{restore:'restored',disconnect:'disconnected',missing:'missing',foreign:'unsupported',race:'changed',migration:'existing'}[mode]);
  assert.deepEqual(x.snapshot(),before);
  assert.equal(x.calls.length,0);
  if(mode==='restore'){assert.deepEqual(JSON.parse(x.storage.getItem(CONFIG)),cfg);assert.equal(x.storage.getItem(BASE),null);}
  if(mode==='race')assert.equal(JSON.parse(x.storage.getItem(CONFIG)).token,token+'new');
  if(mode==='migration')assert.deepEqual(calls,['read','migrate']);
 }
 const safe=device(origin);safe.base(7,remote);safe.storage.removeItem(CONFIG);await safe.restoreDeviceConnection(async()=>({ok:true,value:cfg}));safe.setResponder(async()=>({revision:7,data:remote}));await safe.sync();assert.deepEqual(safe.calls,['GET']);assert.equal(safe.snapshot()[key],null);assert.equal(safe.el('portfolio-sync-choices').hidden,false);
 const x=device('https://jungho-v17-preview.pages.dev');x.storage.removeItem(CONFIG);
 assert.equal((await x.restoreDeviceConnection(async()=>({ok:true,value:{disconnected:true}}))).state,'disconnected');
 assert.equal(x.storage.getItem(CONFIG),null);
 console.log('PASS same-origin local connection recovery, disconnect tombstone, race protection and no investment mutation');
}


{
 const origin='https://pdk7101.github.io',cfg={url,token},disconnected='isa-portfolio-sync-disconnected-v1';
 for(const raw of ['null','{}','{broken',JSON.stringify({url,token:''})]){
  const x=device(origin);x.storage.setItem(CONFIG,raw);x.base(7,remote);x.local(remote);
  const before=x.snapshot();
  const result=await x.restoreDeviceConnection(async()=>({ok:true,value:cfg}));
  assert.equal(result.state,'restored');
  assert.deepEqual(JSON.parse(x.storage.getItem(CONFIG)),cfg);
  assert.equal(x.storage.getItem(BASE),null);
  assert.deepEqual(x.snapshot(),before);assert.deepEqual(x.calls,[]);
 }
 const x=device(origin);x.storage.removeItem(CONFIG);let n=0;
 assert.equal((await x.restoreDeviceConnection(async()=>++n===1?{ok:false}:{ok:true,value:cfg})).state,'restored');
 assert.equal(n,2);
 const y=device(origin);let ops=[];
 const migration=await y.restoreDeviceConnection(async(op)=>{ops.push(op);return {ok:ops.length!==2};});
 assert.equal(migration.state,'existing');assert.equal(migration.backupOk,true);assert.deepEqual(ops,['read','migrate','migrate']);
 const damagedOps=[];
 assert.equal((await y.restoreDeviceConnection(async op=>{damagedOps.push(op);return {ok:true,value:{url,token:''}};})).backupOk,true);
 assert.deepEqual(damagedOps,['read','migrate']);
 const unavailable=await y.restoreDeviceConnection(async(op)=>({ok:op==='read'}));
 assert.equal(unavailable.backupOk,false);
 for(const type of ['remember','disconnect','change']){
  const d=device(origin);let attempts=0;
  const result=await d.rememberDeviceConnection(cfg,async(op,value)=>{
   assert.equal(op,'remember');assert.deepEqual(value,cfg);attempts++;
   if(type==='disconnect')d.storage.setItem(disconnected,'1');
   if(type==='change')d.storage.setItem(CONFIG,JSON.stringify({url,token:token+'new'}));
   return {ok:attempts===2};
  });
  assert.equal(attempts,type==='remember'?2:1);
  assert.equal(result.ok,type==='remember');
  assert.deepEqual(d.calls,[]);
 }
 const z=device(origin);z.storage.setItem(CONFIG,'{}');z.storage.setItem(disconnected,'1');
 assert.equal((await z.restoreDeviceConnection(async()=>{throw Error('must not access backup')})).state,'disconnected');
 const custom=device(origin);custom.storage.setItem(CONFIG,JSON.stringify({url:'https://other.workers.dev/sync',token}));
 assert.equal((await custom.restoreDeviceConnection(async()=>({ok:true,value:cfg}))).state,'existing');
 assert.equal(JSON.parse(custom.storage.getItem(CONFIG)).url,'https://other.workers.dev/sync');
 console.log('PASS malformed connection recovery, bounded retry, failed backup warning, unchanged records, disconnect and custom endpoint protection');
}

const workerSource=fs.readFileSync(new URL('../private-portfolio-sync-worker.js',import.meta.url),'utf8');
const worker=(await import('data:text/javascript;base64,'+Buffer.from(workerSource).toString('base64'))).default;
const preview='https://jungho-v17-preview.pages.dev';
let reads=0;
const previewToken=token+'-preview-only';
const env={PORTFOLIO_SYNC_TOKEN:token,V17_PREVIEW_READ_TOKEN:previewToken,V17_PREVIEW_READ_ENABLED:'true',DB:{prepare(sql){assert.match(sql,/^SELECT revision,payload,updated_at FROM portfolio_sync WHERE id=1$/);return {async first(){reads++;return {revision:7,payload:JSON.stringify(remote),updated_at:'2026-11-30T00:00:00Z'}}}}}};
const request=(method='GET',origin=preview,secret=previewToken,path='/sync')=>new Request('https://example.invalid'+path,{method,headers:{Origin:origin,Authorization:'Bearer '+secret}});
assert.equal((await worker.fetch(request(),{...env,V17_PREVIEW_READ_ENABLED:'false'})).status,403);
assert.equal((await worker.fetch(request('GET',preview,'wrong'),env)).status,401);
assert.equal((await worker.fetch(request('PUT'),env)).status,405);
assert.equal((await worker.fetch(request('GET','https://other.invalid'),env)).status,403);
assert.equal((await worker.fetch(request('GET',preview,previewToken,'/quote/us'),env)).status,404);
assert.equal((await worker.fetch(request('OPTIONS'),env)).status,204);
assert.equal((await worker.fetch(request('GET',preview,token),env)).status,401);
assert.equal((await worker.fetch(request(),{...env,V17_PREVIEW_READ_TOKEN:token})).status,503);
assert.equal((await worker.fetch(request('GET','https://pdk7101.github.io',previewToken),env)).status,401);
assert.equal(reads,0);
const read=await worker.fetch(request(),env);
assert.equal(read.status,200);assert.equal(read.headers.get('Access-Control-Allow-Origin'),preview);
assert.equal((await read.json()).readOnly,true);assert.equal(reads,1);
console.log('PASS: opt-in preview authenticated read only; rejected requests never access DB');

d=device();d.setResponder(async()=>({revision:7,data:remote,readOnly:true}));
await d.sync();assert.deepEqual(d.calls,['GET']);assert.equal(d.snapshot()[key],null);
await d.sync('cloud');assert.deepEqual(d.calls,['GET','GET']);assert.equal(d.snapshot()[key],remote[key]);
d.local(changed);await d.sync();assert.deepEqual(d.calls,['GET','GET','GET']);assert.equal(d.snapshot()[key],changed[key]);
console.log('PASS: read-only client never uploads and preserves local edits until explicit restore');
 // A validated read-only conflict must keep quote GET independent of any record restore.
 for(const existingBase of [false,true]){
  const c=device();c.local(changed);if(existingBase)c.base(6,remote);
  const prior=c.storage.getItem(BASE),localBefore=JSON.stringify(c.snapshot());
  const sample={version:1,kr:{reit:{amount:4000,date:'2026-11-30',source:'synthetic'}},us:{}};
  const paths=[];
  c.setResponder(async(u,opt)=>{paths.push(new URL(u).pathname);assert.equal(opt.method,'GET');return u.endsWith('/sync')?{revision:7,data:remote,readOnly:true,quoteCapabilities:{valuation:true}}:sample;});
  await c.sync();await new Promise(resolve=>setImmediate(resolve));
  assert.deepEqual(paths,['/sync','/quote/valuation']);
  assert.equal(c.quotes.readOnlyConflict(),true);
  assert.equal(c.quotes.valuationEnabled(),true);
  assert.equal(c.quotes.valuationData().kr.reit.amount,4000);
  assert.equal(c.el('portfolio-sync-local').hidden,true);
  assert.equal(c.storage.getItem(BASE),prior);
  assert.equal(JSON.stringify(c.snapshot()),localBefore);
  assert.equal(c.reloads(),0);
  c.storage.setItem(CONFIG,JSON.stringify({url,token:token+'different'}));
  assert.equal(c.quotes.valuationEnabled(),false);
  assert.equal(c.quotes.valuationData(),null);
 }
 console.log('PASS: read-only conflict retains local records and base, independently reads prices, hides unsafe upload choice, rejects changed credential');


const stamp='2026-11-30T06:00:00Z';
const cache={kr:{sample:{amount:1000,date:'2026-11-30',source:'synthetic'}},us:{sample:{amount:2000,date:'2026-11-27',source:'synthetic'}}};
const cacheReads=[];
const cacheEnv={...env,DB:{prepare(sql){assert.equal(sql,'SELECT payload,updated_at FROM market_valuation WHERE id=?');return {bind(id){return {async first(){cacheReads.push(id);return {payload:JSON.stringify(cache[id]),updated_at:stamp}}}}}}}};
const valuationRequest=(method='GET',secret=previewToken)=>request(method,preview,secret,'/quote/valuation');
assert.equal((await worker.fetch(valuationRequest('PUT'),cacheEnv)).status,405);
assert.equal((await worker.fetch(valuationRequest('GET',token),cacheEnv)).status,401);
assert.deepEqual(cacheReads,[]);
const prices=await worker.fetch(valuationRequest(),cacheEnv);
assert.equal(prices.status,200);
assert.equal(prices.headers.get('Access-Control-Allow-Origin'),preview);
assert.deepEqual(await prices.json(),{version:1,...cache,krCheckedAt:stamp,usCheckedAt:stamp});
assert.deepEqual(cacheReads.sort(),['kr','us']);
console.log('PASS: preview valuation reads cached rows only and preserves source dates');

const dailyCache={schema:'us-private-daily-v17',expectedDate:'20261127',cachedOnly:true,bySymbol:{}};
let serviceCalls=0;
const dailyEnv={...env,US_QUOTE_URL:'https://jungho-v17.pdk7101.workers.dev',US_QUOTE_TOKEN:token+'-upstream',US_SERVICE:{async fetch(req){
 serviceCalls++;assert.equal(req.method,'GET');assert.equal(new URL(req.url).pathname,'/daily');assert.equal(req.headers.get('Authorization'),'Bearer '+token+'-upstream');return Response.json(dailyCache);
}}};
const dailyRequest=(method='GET',secret=previewToken)=>request(method,preview,secret,'/quote/daily');
assert.equal((await worker.fetch(dailyRequest('PUT'),dailyEnv)).status,405);
assert.equal((await worker.fetch(dailyRequest('GET',token),dailyEnv)).status,401);
assert.equal(serviceCalls,0);
const dailyResponse=await worker.fetch(dailyRequest(),dailyEnv);
assert.equal(dailyResponse.status,200);
assert.equal(dailyResponse.headers.get('Access-Control-Allow-Origin'),preview);
assert.deepEqual(await dailyResponse.json(),dailyCache);
assert.equal(serviceCalls,1);
assert.equal((await worker.fetch(dailyRequest(),{...dailyEnv,US_SERVICE:undefined})).status,503);
assert.equal((await worker.fetch(dailyRequest(),{...dailyEnv,US_SERVICE:{fetch:async()=>Response.json({cachedOnly:false})}})).status,502);
console.log('PASS: preview daily service binding, authorization and cached-only response validation');

const krReads=[];
const krCacheEnv={...env,KR_HISTORY_SCHEDULED_AUTHORIZED:'true',KR_DYNAMIC_SCHEDULED_AUTHORIZED:'true',DB:{prepare(sql){
 assert.match(sql,/^SELECT /);krReads.push(sql);
 return {bind(symbol){return {async all(){return {results:[{date:'20261130',close:1000}]}}}},async all(){return {results:[{id:'KR:KRX-ETF:329200',trade_date:'20261130',close:1000}]}}};
}}};
for(const route of ['/quote/kr-history','/quote/kr-dynamic']){
 assert.equal((await worker.fetch(request('PUT',preview,previewToken,route),krCacheEnv)).status,405);
 assert.equal((await worker.fetch(request('GET',preview,token,route),krCacheEnv)).status,401);
}
assert.equal(krReads.length,0);
for(const [route,schema] of [['/quote/kr-history','kr-history-cache-v17'],['/quote/kr-dynamic','kr-dynamic-cache-v17']]){
 const res=await worker.fetch(request('GET',preview,previewToken,route),krCacheEnv);
 assert.equal(res.status,200);assert.equal(res.headers.get('Access-Control-Allow-Origin'),preview);
 const p=await res.json();assert.equal(p.schema,schema);assert.equal(p.cachedOnly,true);
 if(route.endsWith('history')){assert.equal(p.calendarConfirmed,false);assert.equal(p.bySymbol['329200'][0].date,'20261130');}
 else assert.equal(p.byId['KR:KRX-ETF:329200'].date,'20261130');
}
assert.equal(krReads.length,7);
console.log('PASS: preview Korean cache reads only, with original trade dates');

const watchCache={schema:'watchlist-v17',catalog:{},holdings:{}};
let watchCalls=0;
const watchEnv={...dailyEnv,US_SERVICE:{async fetch(req){
 watchCalls++;assert.equal(req.method,'GET');assert.equal(new URL(req.url).pathname,'/watchlist');assert.equal(req.headers.get('Authorization'),'Bearer '+token+'-upstream');return Response.json(watchCache);
}}};
const watchRequest=(method='GET',secret=previewToken)=>request(method,preview,secret,'/quote/watchlist');
assert.equal((await worker.fetch(watchRequest('POST'),watchEnv)).status,405);
assert.equal((await worker.fetch(watchRequest('GET',token),watchEnv)).status,401);
assert.equal(watchCalls,0);
const watchResponse=await worker.fetch(watchRequest(),watchEnv);
assert.equal(watchResponse.status,200);
assert.equal(watchResponse.headers.get('Access-Control-Allow-Origin'),preview);
assert.deepEqual(await watchResponse.json(),watchCache);
assert.equal(watchCalls,1);
assert.equal((await worker.fetch(watchRequest(),{...watchEnv,US_SERVICE:{fetch:async()=>Response.json({schema:'wrong'})}})).status,502);
console.log('PASS: preview watchlist GET only and response validation');

const krPaths=[];
const scheduledEnv={KR_SCHEDULED_AUTHORIZED:'true',KRX_QUOTE_URL:'https://krx-test.pdk7101.workers.dev',KRX_QUOTE_TOKEN:token,KRX_SERVICE:{async fetch(req){krPaths.push(new URL(req.url).search);return Response.json({ok:true,page:0,latestExpected:'20261130',rows:[]});}},DB:{prepare(sql){return {bind(){return this},async first(){return null},async run(){return {success:true}}}}}};
for(const enabled of [undefined,'true','false']){
 const jobs=[];
 await worker.scheduled({scheduledTime:Date.parse('2026-11-30T11:00:00Z')},{...scheduledEnv,KR_LATEST_ONLY_AUTHORIZED:enabled},{waitUntil(p){jobs.push(p)}});
 await Promise.all(jobs);
}
assert.deepEqual(krPaths,['?page=0','?page=0&latestOnly=1','?page=0']);
console.log('PASS: scheduled KRX latest-only opt-in, default and explicit disabled compatibility');

const unifiedCalls=[],unifiedWrites=[];
const newId='KR:KRX-ETF:123456';
const unifiedEnv={...scheduledEnv,KR_DYNAMIC_SCHEDULED_AUTHORIZED:'true',KR_UNIFIED_SCHEDULED_AUTHORIZED:'true',KR_HISTORY_SCHEDULED_AUTHORIZED:'true',US_QUOTE_URL:'https://jungho-v17.pdk7101.workers.dev',US_QUOTE_TOKEN:token,US_SERVICE:{async fetch(){return Response.json({schema:'watchlist-v17',catalog:{[newId]:{market:'KR',venue:'KRX-ETF',symbol:'123456'}},holdings:{['kiwoom-isa|'+newId]:{instrumentId:newId,archived:false}}})}},KRX_SERVICE:{async fetch(req){
 unifiedCalls.push(new URL(req.url).pathname);
 const plan=await req.json();assert.equal(plan.instruments.length,11);
 const byId=Object.fromEntries(plan.instruments.map(i=>{const id='KR:'+i.venue+':'+i.symbol;return [id,{id,...i,date:'20261130',close:105,currency:'KRW',source:'KRX 공식 일별매매정보'}]}));
 return Response.json({schema:'krx-dynamic-close-v17',realTime:false,asOfCandidate:'20261130',byId,errors:[],historyRows:[{id:'reit',code:'329200',date:'20261130',open:100,high:110,low:90,close:105,volume:10}]});
}},DB:{prepare(sql){return {bind(...args){return {...this,args}},async first(){return null},async run(){unifiedWrites.push(sql);return {success:true}}}},async batch(items){unifiedWrites.push('history batch');return items.map(()=>({success:true}))}}};
const unifiedJobs=[];
await worker.scheduled({scheduledTime:Date.parse('2026-11-30T11:00:00Z')},unifiedEnv,{waitUntil(p){unifiedJobs.push(p)}});
await Promise.all(unifiedJobs);
assert.deepEqual(unifiedCalls,['/api/krx-dynamic-close']);
assert.ok(unifiedWrites.some(s=>s.includes('INSERT INTO kr_dynamic_close_v17')));
assert.ok(unifiedWrites.includes('history batch'));
assert.ok(unifiedWrites.some(s=>s.includes('INSERT INTO market_valuation')));
console.log('PASS: unified scheduled route, registry expansion and all three cache writes');

 // Mobile UI regression contract: source-level checks, not a browser layout test.
const mobileHtml=fs.readFileSync(new URL('../index.html',import.meta.url),'utf8');
const mobileSummary=fs.readFileSync(new URL('../account-summary.js',import.meta.url),'utf8');
assert.match(mobileHtml,/<h1>투자 현황<\/h1>/);
assert.ok(!mobileHtml.includes('기존 KRX 조회 실패 · 통합 조회 별도'));
assert.ok(mobileHtml.includes('저장 시세 기준'));
assert.ok(mobileHtml.includes('최신 KRX 공식 조회 실패'));
assert.ok(mobileSummary.includes('전체 평가 합계'));
assert.ok(!mobileSummary.includes('과거 참고 합계 (토스 실계좌 미연결)'));
assert.ok(mobileSummary.includes('토스 실계좌 미연결'));
console.log('PASS: mobile headline and account label regression contract');

 // Minimal US-only deployment candidate: compare all unchanged baseline bytes,
 // and execute the exact same authenticated read contract against the full development candidate.
 // The GitHub baseline is not proof of the deployed Cloudflare version.
 const minimalSource=fs.readFileSync(new URL('../private-portfolio-sync-us-only-candidate-v17.js',import.meta.url),'utf8');
 const helperStart='// Standalone Worker deployment: mirror the existing US calendar and bar validators.';
 const helperEnd='// Explicit opt-in: scheduled refresh uses only market valuation storage.';
 const extractHelper=s=>s.slice(s.indexOf(helperStart),s.indexOf(helperEnd));
 assert.equal(extractHelper(minimalSource),extractHelper(workerSource));
 assert.ok(!minimalSource.includes('KR_UNIFIED_SCHEDULED_AUTHORIZED'));
 assert.ok(!minimalSource.includes('KR_LATEST_ONLY_AUTHORIZED'));
 const routeStart='},async fetch(request,env){';
 // Historical read-only recovery candidate remains immutable. Remove only the
 // exact new owner dispatch block from the development route before the byte comparison.
 // The new block is independently exercised by verify-shared-registry-v17.mjs.
 const ownerDispatch=" if(path==='/owner/capabilities'||Object.hasOwn(OWNER_WRITE_PATHS,path)){\n  if(request.method==='OPTIONS')return new Response(null,{status:204,headers:{'Access-Control-Allow-Origin':ORIGIN,'Access-Control-Allow-Methods':'GET, POST, OPTIONS','Access-Control-Allow-Headers':'Authorization, Content-Type','Access-Control-Max-Age':'600','Vary':'Origin'}});\n  if(!await authorized(request,env))return ownerResponse(401,{error:'authorization'});\n  return ownerWrite(request,env,path);\n }\n";
 assert.equal(workerSource.split(ownerDispatch).length,2,'exact owner dispatch occurs once');
 const legacyRoute=workerSource.slice(workerSource.indexOf(routeStart)).replace(ownerDispatch,'');
 assert.equal(minimalSource.slice(minimalSource.indexOf(routeStart)),legacyRoute);
 for(const path of ['/owner/capabilities','/owner/registry','/owner/positions']){
  const denied=await worker.fetch(request('POST',preview,previewToken,path),env);
  assert.equal(denied.status,404);
 }
 const restored=minimalSource.replace(extractHelper(minimalSource),'')
  .replace(" if(!env.DB)return;\n const p="," if(env.KR_SCHEDULED_AUTHORIZED!=='true'||!env.DB||!quoteConfig(env,'krx'))return;\n const p=")
  .replace(" if(env.US_VALUATION_SCHEDULED_AUTHORIZED==='true'&&['07','08'].includes(p.hour))ctx.waitUntil(scheduledUSValuation(env).catch(()=>console.log('US_VALUATION_SCHEDULED_ERROR')));\n if(env.KR_SCHEDULED_AUTHORIZED!=='true'||!quoteConfig(env,'krx'))return;\n if(env.KR_DYNAMIC_SCHEDULED_AUTHORIZED==='true')ctx.waitUntil("," if(env.KR_DYNAMIC_SCHEDULED_AUTHORIZED==='true')ctx.waitUntil(");
 const {createHash}=await import('node:crypto');
 const blobHash=s=>createHash('sha1').update('blob '+Buffer.byteLength(s)+'\\0'.replace('\\0','\0')).update(s).digest('hex');
 assert.equal(blobHash(restored),'9ec941ad931f06e0d81158a77e5e812acf10f557','US-only candidate inverse patch equals pinned GitHub baseline');
 const minimal=(await import('data:text/javascript;base64,'+Buffer.from(minimalSource).toString('base64'))).default;
 for(const [path,e] of [['/sync',env],['/quote/valuation',cacheEnv],['/quote/watchlist',watchEnv],['/quote/daily',dailyEnv],['/quote/kr-history',krCacheEnv],['/quote/kr-dynamic',krCacheEnv]]){
  for(const [method,secret] of [['GET',previewToken],['GET',token],['POST',previewToken]]){
   const a=await worker.fetch(request(method,preview,secret,path),e),b=await minimal.fetch(request(method,preview,secret,path),e);
   assert.equal(b.status,a.status,path);
   assert.equal(b.headers.get('Access-Control-Allow-Origin'),a.headers.get('Access-Control-Allow-Origin'),path);
   assert.equal(await b.text(),await a.text(),path);
  }
 }
 console.log('PASS minimal US-only candidate inverse patch, exact read parity, authentication and service bindings');

// Historical summary never alters current totals or record storage, and is scoped to a verified tab connection.
{
 const c=device();c.local(remote);c.base(7,remote);
 const sample={version:1,kr:{reit:{amount:4000,date:'2026-11-30',source:'synthetic'}},us:{}};
 c.setResponder(async(u,opt)=>{assert.equal(opt.method,'GET');return u.endsWith('/sync')?{revision:7,data:remote,readOnly:true,quoteCapabilities:{valuation:true}}:sample;});
 await c.sync();await new Promise(resolve=>setImmediate(resolve));
 assert.equal(c.quotes.readOnlyBasisConfirmed(),true);
 const scope=c.quotes.readOnlyReferenceScope();assert.ok(scope);
 let tossValue=900,krValue=1800;
 const w={ISA_SHARED_QUOTES:c.quotes,ISA_PORTFOLIO_TOTALS:{sharedBasis:()=>true,totals:()=>({invested:1000,value:tossValue,date:'2026-11-27',source:'synthetic',completeBasis:true,completeValue:true,rows:[]})},ISA_KR_APP:{accountTotals:()=>({principal:2000,value:krValue,dates:['2026-11-30'],missingHoldings:[],missingPrice:[]})}};
 const storageBefore=JSON.stringify(c.snapshot());
 const accountSource=fs.readFileSync(new URL('../account-summary.js',import.meta.url),'utf8');
 vm.runInNewContext(accountSource,{window:w,document:{documentElement:{dataset:{v17Readonly:'true'}},getElementById:c.el},localStorage:c.storage,Date,Intl,Number,JSON,Object,Array,Math,String});
 w.ISA_ACCOUNT_SUMMARY.refresh();assert.equal(c.el('account-last-confirmed').hidden,true);
 assert.equal(JSON.stringify(c.snapshot()),storageBefore);
 c.local(changed);await c.sync();await new Promise(resolve=>setImmediate(resolve));
 assert.equal(c.quotes.readOnlyBasisConfirmed(),false);assert.equal(c.quotes.readOnlyReferenceScope(),scope);
 tossValue=600;krValue=null;w.ISA_ACCOUNT_SUMMARY.refresh();
 assert.equal(c.el('account-last-confirmed').hidden,false);
 assert.match(c.el('account-last-confirmed').textContent,/2,700원/);
 assert.match(c.el('account-last-confirmed').textContent,/현재 잔고 아님/);
 assert.match(c.el('account-summary-total').textContent,/전체 평가금액 확인 대기/);
 assert.equal(c.el('toss-total-value').textContent,'600원');
 assert.equal(c.el('kiwoom-total-value').textContent,'평가액 미확인');
 assert.equal(c.snapshot()[key],changed[key]);
 c.storage.setItem(CONFIG,JSON.stringify({url,token:token+'other'}));w.ISA_ACCOUNT_SUMMARY.refresh();
 assert.equal(c.el('account-last-confirmed').hidden,true);assert.equal(c.el('account-last-confirmed').textContent,'');
 assert.equal(c.quotes.readOnlyReferenceScope(),null);
 assert.ok(c.calls.every(m=>m==='GET'));
}
console.log('PASS: last confirmed reference isolated to authenticated tab; no stale replacement or writes');

 // Existing production origin and 18-key snapshot survive a V16 -> V17
 // UI upgrade. Simulate two devices against one revision-checked server.
{
 const phone=device('https://pdk7101.github.io'),pc=device('https://jungho-v17-preview.pages.dev');
 const pos='isa-private-positions-v1',kr='isa-kr-distribution-ledger-v1',us='isa-us-distributions-krw-v1';
 const initial={...phone.blank,[pos]:'{"reit":{"qty":2,"avg":4000}}',[kr]:'[]',[us]:'[]'};
 assert.equal(Object.keys(initial).length,18);
 let state=initial,rev=10,writes=0;
 const connect=(d,readOnly)=>d.setResponder(async(u,opt)=>{
  assert.equal(u,url);
  if(opt.method==='PUT'){
   assert.equal(readOnly,false);
   const p=JSON.parse(opt.body);assert.equal(p.revision,rev);
   assert.deepEqual(Object.keys(p.data).sort(),Object.keys(initial).sort());
   state=p.data;rev++;writes++;
  }
  return {revision:rev,data:state,...(readOnly?{readOnly:true}:{})};
 });
 phone.local(initial);phone.base(rev,initial);pc.local(initial);pc.base(rev,initial);
 connect(phone,false);connect(pc,true);
 await phone.sync();assert.equal(writes,0);
 const edited={...initial,[pos]:'{"reit":{"qty":3,"avg":4100}}',[kr]:'[{"symbol":"kiwoom:reit","date":"2026-12-01","net":123}]',[us]:'[{"id":"cony","date":"2026-12-01","net":456}]'};
 phone.local(edited);await phone.sync();assert.equal(writes,1);assert.equal(rev,11);
 assert.deepEqual(JSON.parse(JSON.stringify(state)),edited);
 await pc.sync();assert.equal(writes,1);assert.equal(pc.readBase().revision,11);
 assert.deepEqual(JSON.parse(JSON.stringify(pc.snapshot())),edited);
 // A preview-local edit never writes, even after the same-origin UI is upgraded.
 pc.local({...edited,[pos]:'{"reit":{"qty":99}}'});await pc.sync();
 assert.equal(writes,1);assert.equal(pc.el('portfolio-sync-choices').hidden,false);
 assert.ok(pc.calls.every(method=>method==='GET'));
 // Two production devices changed the same record: preserve both pending selection.
 const other=device('https://pdk7101.github.io');other.local(initial);other.base(10,initial);connect(other,false);
 other.local({...initial,[pos]:'{"reit":{"qty":8}}'});await other.sync();
 assert.equal(writes,1);assert.match(other.el('portfolio-sync-status').textContent,/동시 수정 충돌/);
 assert.equal(other.snapshot()[pos],'{"reit":{"qty":8}}');
 assert.equal(state[pos],edited[pos]);
}
console.log('PASS: production origin V16/V17 record continuity, payouts, preview GET-only and conflict preservation');
