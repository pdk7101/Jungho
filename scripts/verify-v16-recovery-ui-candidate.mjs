import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const source=fs.readFileSync(new URL('../portfolio-sync-v16-recovery-ui-candidate.js',import.meta.url),'utf8');
const CONFIG='isa-portfolio-sync-config-v1',BASE='isa-portfolio-sync-base-v1';
const url='https://jungho-portfolio-sync.pdk7101.workers.dev/sync',token='synthetic-long-token-never-real-secret';
function device(origin){
 const data=new Map(),nodes=new Map(),calls=[];
 const storage={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,String(v)),removeItem:k=>data.delete(k)};
 const el=id=>{if(!nodes.has(id))nodes.set(id,{textContent:'',hidden:true});return nodes.get(id)};
 let responder=null,reloads=0;
 const ctx={localStorage:storage,sessionStorage:storage,document:{visibilityState:'visible',activeElement:null,getElementById:el},window:{},location:{origin,reload:()=>reloads++},Date,JSON,URL,AbortController,AbortSignal,setTimeout,clearTimeout,
 fetch:async(u,opt)=>{calls.push(opt.method);return {ok:true,json:async()=>responder(u,opt)}}};
 vm.runInNewContext(source.replace(/\nmount\(\);\n\}\)\(\);\s*$/,'\nwindow.test={KEYS,sync,snapshot,restoreDeviceConnection,requestKRRecovery,krRecoveryAvailable};\n})();'),ctx);
 const {KEYS,sync,snapshot}=ctx.window.test;
 const blank=Object.fromEntries(KEYS.map(k=>[k,null]));
 const cfg={url,token};storage.setItem(CONFIG,JSON.stringify(cfg));
 const local=(d)=>{for(const k of KEYS)d[k]===null?storage.removeItem(k):storage.setItem(k,d[k]);};
 const base=(revision,d)=>storage.setItem(BASE,JSON.stringify({url,revision,data:d}));
 const readBase=()=>JSON.parse(storage.getItem(BASE)||'null');
 return {storage,blank,sync,snapshot,local,base,readBase,el,calls,requestKRRecovery:ctx.window.test.requestKRRecovery,krRecoveryAvailable:ctx.window.test.krRecoveryAvailable,restoreDeviceConnection:ctx.window.test.restoreDeviceConnection,quotes:ctx.window.ISA_SHARED_QUOTES,setResponder:f=>responder=f,reloads:()=>reloads};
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
 const now=Date.parse('2026-12-03T03:46:00Z'),origin='https://pdk7101.github.io',ok={ok:true,date:'20261202',closes:10,history:6,matched:6};
 for(const mode of ['success','already','partial','unauthorized','wrongDate','network','preview','expired','missing','disconnect','race','pending']){
  const x=device(mode==='preview'?'https://jungho-v17-preview.pages.dev':origin);
  x.base(1,remote);x.local(remote);
  if(mode==='missing')x.storage.removeItem(BASE);
  if(mode==='disconnect')x.storage.setItem('isa-portfolio-sync-disconnected-v1','1');
  const original=x.snapshot();let calls=0;
  const request=async(u,o)=>{
   calls++;assert.equal(u,'https://jungho-portfolio-sync.pdk7101.workers.dev/maintenance/kr-close-recovery');assert.equal(o.method,'POST');assert.equal(o.headers.Authorization,'Bearer '+token);assert.equal(o.body,undefined);assert.equal(o.redirect,'error');assert.equal(o.credentials,'omit');
   if(mode==='network')throw Error('private error');
   if(mode==='race')x.storage.removeItem(CONFIG);
   if(mode==='pending')assert.equal((await x.requestKRRecovery(now,request)).state,'busy');
   return {status:mode==='unauthorized'?401:200,ok:mode!=='unauthorized',json:async()=>mode==='partial'?{...ok,history:5}:mode==='wrongDate'?{...ok,date:'20261201'}:mode==='unauthorized'?{error:token}:mode==='already'?{...ok,alreadyComplete:true}:ok};
  };
  const r=await x.requestKRRecovery(mode==='expired'?Date.parse('2026-12-03T07:30:00Z'):now,request);
  assert.equal(r.state,({success:'complete',already:'complete',partial:'failed',unauthorized:'failed',wrongDate:'failed',network:'uncertain',preview:'closed',expired:'closed',missing:'connection',disconnect:'connection',race:'uncertain',pending:'complete'})[mode],mode);
  assert.equal(calls,['preview','expired','missing','disconnect'].includes(mode)?0:1);
  assert.deepEqual(x.snapshot(),original);assert.equal(x.readBase()?.revision,mode==='missing'?undefined:1);assert.ok(!JSON.stringify(r).includes(token));
 }
 console.log('PASS temporary owner-only recovery UI request, fixed date/result, failure and credential confinement');
}
