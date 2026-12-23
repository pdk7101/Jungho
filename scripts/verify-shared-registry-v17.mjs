import assert from 'node:assert/strict';
import fs from 'node:fs';
import {webcrypto} from 'node:crypto';
import {sharedRegistryRead,sharedOwnerWrite,watchClient} from '../registry-cloud-client-v17.mjs';
import {positionClient} from '../registry-position-client-v17.mjs';
import {initialPreview,previewAdd} from '../registry-ui-preview.mjs';
const sync='https://jungho-portfolio-sync.pdk7101.workers.dev',target='https://jungho-v17.pdk7101.workers.dev',origin='https://pdk7101.github.io';
const token='synthetic-portfolio-secret-32-characters',view='synthetic-view-secret-32-characters',write='synthetic-write-secret-32-characters';
const config='isa-portfolio-sync-config-v1',base='isa-portfolio-sync-base-v1',store=new Map([[config,JSON.stringify({url:sync+'/sync',token})],[base,JSON.stringify({url:sync+'/sync',revision:1})]]);
const storage={getItem:k=>store.get(k)||null};
let model=initialPreview(),requests=[];
const sharedFetch=async(url,opts)=>{
 requests.push([url,opts.method]);
 assert.ok(url.startsWith(sync+'/quote/'));assert.equal(opts.headers.Authorization,'Bearer '+token);assert.equal(opts.redirect,'error');
 return {ok:true,json:async()=>url.endsWith('/quote/positions')?{schema:'new-position-basis-v17',records:{}}:({schema:'watchlist-v17',...model.state})};
};
const shared=sharedRegistryRead(storage,sharedFetch);assert.ok(shared);
const direct=async(url,opts)=>{
 assert.equal(url,target+'/watchlist');assert.equal(opts.method,'POST');assert.equal(opts.headers.Authorization,'Bearer '+write);
 const data=JSON.parse(opts.body);model=previewAdd(model,data).model;return {ok:true,json:async()=>({status:'registered',symbol:data.symbol})};
};
const reader=watchClient({url:target,sharedRead:shared,fetchImpl:direct});
assert.equal((await reader.load()).added.length,0);
await assert.rejects(reader.register({account:'toss-us',symbol:'QQQM',name:'QQQM'}));
assert.throws(()=>watchClient({url:'https://other.account.workers.dev',sharedRead:shared}));
const editor=watchClient({url:target,sharedRead:shared,writeToken:write,fetchImpl:direct});
assert.equal((await editor.register({account:'toss-us',symbol:'QQQM',name:'QQQM'})).model.added.length,1);
const position=positionClient({url:target,sharedRead:shared,fetchImpl:direct});
assert.deepEqual(await position.load(model),{});
await assert.rejects(position.save(model,model.added[0],{qty:1,avgKRW:10000,netDistributionsKRW:0},0),/position_write_required/);
await assert.rejects(shared('/sync'));
store.set(base,JSON.stringify({url:sync+'/sync',revision:0}));assert.equal(sharedRegistryRead(storage,sharedFetch),null);await assert.rejects(reader.load());
store.set(base,JSON.stringify({url:sync+'/sync',revision:1}));
store.set(config,JSON.stringify({url:'https://other.account.workers.dev/sync',token}));assert.equal(sharedRegistryRead(storage,sharedFetch),null);
const source=fs.readFileSync(new URL('../private-portfolio-sync-worker.js',import.meta.url),'utf8');
const worker=new Function('crypto',source.replace('export default {','return {'))(webcrypto);
let calls=0;
const env={PORTFOLIO_SYNC_TOKEN:token,US_QUOTE_URL:target,US_QUOTE_TOKEN:view,US_SERVICE:{fetch:async req=>{calls++;assert.equal(req.headers.get('Authorization'),'Bearer '+view);assert.equal(req.headers.get('Origin'),origin);assert.equal(req.method,'GET');assert.ok([target+'/watchlist',target+'/daily'].includes(req.url));return Response.json({ok:true});}}};
const req=(path,method='GET',auth=token,orig=origin,e=env)=>worker.fetch(new Request(sync+path,{method,headers:{Origin:orig,Authorization:'Bearer '+auth}}),e);
assert.equal((await req('/quote/watchlist')).status,200);assert.equal((await req('/quote/daily')).status,200);
assert.equal((await req('/quote/watchlist','POST')).status,405);
assert.equal((await req('/quote/watchlist','GET',view)).status,401);
assert.equal((await req('/quote/watchlist','GET',token,'https://other.example')).status,403);
assert.equal((await req('/quote/watchlist?x=1')).status,503);
assert.equal((await req('/quote/watchlist','GET',token,origin,{...env,US_QUOTE_URL:'https://other.pdk7101.workers.dev'})).status,503);
assert.equal((await req('/quote/watchlist','GET',token,origin,{...env,US_SERVICE:null})).status,503);
assert.equal((await req('/quote/position-records')).status,404);assert.equal(calls,2);
assert.equal((await req('/quote/positions')).status,503);
const pos='synthetic-position-read-secret-32-characters';let posCalls=0;
const posEnv={...env,V17_POSITION_READ_TOKEN:pos,US_SERVICE:{fetch:async req=>{posCalls++;assert.equal(req.method,'GET');assert.equal(req.url,target+'/position-records');assert.equal(req.headers.get('Authorization'),'Bearer '+pos);return Response.json({schema:'new-position-basis-v17',records:{}});}}};
assert.equal((await req('/quote/positions','GET',token,origin,posEnv)).status,200);
assert.equal((await req('/quote/positions','PUT',token,origin,posEnv)).status,405);
assert.equal((await req('/quote/positions','POST',token,origin,posEnv)).status,405);
assert.equal((await req('/quote/positions','GET',view,origin,posEnv)).status,401);
assert.equal((await req('/quote/positions','GET',token,origin,{...posEnv,V17_POSITION_READ_TOKEN:token})).status,503);
assert.equal(posCalls,1);
console.log('PASS: confirmed sync read-only forwarding, fixed hosts, credential isolation, separate write authorization and disconnect');

 // Explicit owner write endpoints: default disabled, separate upstream secrets,
 // fixed service binding, never accept a preview/read credential or a quote write.
 const registrySecret='synthetic-registry-write-secret-32-characters',basisSecret='synthetic-position-write-secret-32-characters';
 let writeCalls=[];
 const ownerEnv={...posEnv,V17_OWNER_WRITE_ENABLED:'true',V17_REGISTRY_WRITE_TOKEN:registrySecret,V17_POSITION_WRITE_TOKEN:basisSecret,V17_PREVIEW_READ_TOKEN:'synthetic-preview-read-secret-32-characters',V17_PREVIEW_READ_ENABLED:'true',US_SERVICE:{fetch:async request=>{
  const path=new URL(request.url).pathname,body=await request.json();
  assert.equal(new URL(request.url).origin,target);assert.equal(request.method,'POST');assert.equal(request.headers.get('Origin'),origin);
  assert.equal(request.redirect,'manual','Cloudflare compatibility: do not follow redirects or require new fetch_redirect_error flag');
  assert.equal(request.headers.get('Authorization'),'Bearer '+(path==='/watchlist'?registrySecret:basisSecret));
  assert.ok(['/watchlist','/position-records'].includes(path));writeCalls.push({path,body});
  return Response.json({status:'fixture',id:body.id??null});
 }}};
 const ownerReq=(path,method='GET',auth=token,env=ownerEnv,orig=origin,body={account:'toss-us',symbol:'QQQM',name:'QQQM'})=>worker.fetch(new Request(sync+path,{method,headers:{Origin:orig,Authorization:'Bearer '+auth,'Content-Type':'application/json'},...(method==='POST'?{body:JSON.stringify(body)}:{})}),env);
 assert.deepEqual(await (await ownerReq('/owner/capabilities')).json(),{schema:'v17-owner-write-capability',enabled:true});
 assert.equal((await ownerReq('/owner/registry','POST',token,{...ownerEnv,V17_OWNER_WRITE_ENABLED:'false'})).status,503);
 assert.equal((await ownerReq('/owner/positions','POST',token,{...ownerEnv,V17_POSITION_WRITE_TOKEN:token})).status,503);
 assert.equal((await ownerReq('/owner/registry','POST',view)).status,401);
 assert.equal((await ownerReq('/owner/registry','POST',ownerEnv.V17_PREVIEW_READ_TOKEN)).status,401);
 assert.equal((await ownerReq('/owner/registry','POST',ownerEnv.V17_PREVIEW_READ_TOKEN,ownerEnv,'https://jungho-v17-preview.pages.dev')).status,404);
 assert.equal((await ownerReq('/owner/registry','POST',token,ownerEnv,'https://other.example')).status,403);
 assert.equal((await ownerReq('/owner/registry?x=1','POST')).status,400);
 assert.equal((await ownerReq('/owner/registry','GET')).status,405);
 assert.equal((await ownerReq('/owner/registry','POST',token,{...ownerEnv,US_SERVICE:null})).status,503);
 assert.equal((await ownerReq('/owner/registry','POST',token,ownerEnv,origin,{name:'x'.repeat(5000)})).status,413);
 assert.equal((await ownerReq('/quote/watchlist','POST')).status,405);
 assert.equal(writeCalls.length,0);
 assert.equal((await ownerReq('/owner/registry','OPTIONS')).headers.get('Access-Control-Allow-Methods'),'GET, POST, OPTIONS');
 assert.equal((await ownerReq('/owner/registry','POST')).status,200);
 const record={id:model.added[0],revision:1,data:{qty:1,avgKRW:10000,netDistributionsKRW:0}};
 assert.equal((await ownerReq('/owner/positions','POST',token,ownerEnv,origin,record)).status,200);
 assert.deepEqual(writeCalls.map(x=>x.path),['/watchlist','/position-records']);
 assert.deepEqual(writeCalls[1].body,record);
 const redirectEnv={...ownerEnv,US_SERVICE:{fetch:async request=>{assert.equal(request.redirect,'manual');return new Response(null,{status:307,headers:{Location:'https://untrusted.example/receive'}});}}};
 const deniedRedirect=await ownerReq('/owner/positions','POST',token,redirectEnv,origin,record);
 assert.equal(deniedRedirect.status,502);assert.equal(deniedRedirect.headers.get('Location'),null);
 const rejected=await deniedRedirect.json();assert.equal(rejected.error,'owner_write_failed');
 console.log('PASS owner relay manual redirect compatibility and redirect denial');
 console.log('PASS owner relay default disabled, owner credential only, fixed service, explicit methods, bounded payload and legacy read-only routes');

 // Browser transport: reuse only the established owner token on its original host.
 {
 const s=new Map([[config,JSON.stringify({url:sync+'/sync',token})],[base,JSON.stringify({url:sync+'/sync',revision:1})]]),storage={getItem:k=>s.get(k)||null};
 let calls=[],m=initialPreview();
 const mock=async(url,opts)=>{
  assert.equal(new URL(url).origin,sync);assert.equal(opts.headers.Authorization,'Bearer '+token);assert.equal(opts.redirect,'error');calls.push([url,opts.method]);
  const path=new URL(url).pathname;let value;
  if(path==='/owner/capabilities')value={schema:'v17-owner-write-capability',enabled:true};
  else if(path==='/owner/registry'){const data=JSON.parse(opts.body);m=previewAdd(m,data).model;value={status:'registered',symbol:data.symbol};}
  else if(path==='/owner/positions'){const data=JSON.parse(opts.body);value={...data,revision:data.revision+1,updatedAt:'2026-12-09T05:00:00Z'};}
  else if(path==='/quote/watchlist')value={schema:'watchlist-v17',...m.state};
  else if(path==='/quote/positions')value={schema:'new-position-basis-v17',records:{}};
  else throw Error('unexpected path');
  return {ok:true,json:async()=>value};
 };
 const owner=sharedOwnerWrite(storage,mock),read=sharedRegistryRead(storage,mock);
 assert.equal(await owner.enabled(),true);
 const w=watchClient({url:target,sharedRead:read,ownerWrite:owner,fetchImpl:()=>{throw Error('direct credential exposure')}});
 const result=await w.register({account:'toss-us',symbol:'QQQM',name:'QQQM'});
 const p=positionClient({url:target,sharedRead:read,ownerWrite:owner,fetchImpl:()=>{throw Error('direct credential exposure')}});
 const saved=await p.save(result.model,result.id,{qty:1,avgKRW:10000,netDistributionsKRW:0},0);
 assert.equal(saved.revision,1);assert.equal(saved.data.qty,1);
 await assert.rejects(owner('/sync',{}));
 const before=calls.length;s.set('isa-portfolio-sync-disconnected-v1','1');
 assert.equal(sharedOwnerWrite(storage,mock),null);
 await assert.rejects(w.register({account:'toss-us',symbol:'JEPQ',name:'JEPQ'}),/owner_write_disconnected/);
 await assert.rejects(p.save(result.model,result.id,saved.data,1),/owner_write_disconnected/);
 assert.equal(calls.length,before);
 console.log('PASS owner browser credential scope, automatic registered save, revision guard and disconnect tombstone');
 }
