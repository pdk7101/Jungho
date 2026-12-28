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
 let responder=null,reloads=0,downloaded=null,clicked=0;
 class DownloadURL extends URL{static createObjectURL(blob){downloaded=blob;return 'blob:synthetic';}static revokeObjectURL(){}}
 const ctx={localStorage:storage,sessionStorage:storage,document:{visibilityState:'visible',activeElement:null,getElementById:el,createElement:()=>({click(){clicked++}})},window:{},location:{origin,reload:()=>reloads++},Date,JSON,URL:DownloadURL,Blob,AbortController,AbortSignal,setTimeout,clearTimeout,
 fetch:async(u,opt)=>{calls.push(opt.method);return {ok:true,json:async()=>responder(u,opt)}}};
 vm.runInNewContext(source.replace(/\nmount\(\);\n\}\)\(\);\s*$/,'\nwindow.test={KEYS,sync,snapshot,restoreDeviceConnection,recoveryBackup,planRecoveryTransfer,importRecoveryFile,downloadRecoveryBackup,choices};\n})();'),ctx);
 const {KEYS,sync,snapshot}=ctx.window.test;
 const blank=Object.fromEntries(KEYS.map(k=>[k,null]));
 const cfg={url,token};storage.setItem(CONFIG,JSON.stringify(cfg));
 const local=(d)=>{for(const k of KEYS)d[k]===null?storage.removeItem(k):storage.setItem(k,d[k]);};
 const base=(revision,d)=>storage.setItem(BASE,JSON.stringify({url,revision,data:d}));
 const readBase=()=>JSON.parse(storage.getItem(BASE)||'null');
 return {storage,blank,sync,snapshot,local,base,readBase,el,calls,download:()=>{ctx.window.test.downloadRecoveryBackup();return downloaded},clicked:()=>clicked,choices:ctx.window.test.choices,recoveryBackup:ctx.window.test.recoveryBackup,planRecoveryTransfer:ctx.window.test.planRecoveryTransfer,importRecoveryFile:ctx.window.test.importRecoveryFile,restoreDeviceConnection:ctx.window.test.restoreDeviceConnection,quotes:ctx.window.ISA_SHARED_QUOTES,setResponder:f=>responder=f,reloads:()=>reloads};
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

 // The export contains only explicitly allowlisted investment records and the
 // last common revision. Credentials and arbitrary browser storage are excluded.
 {
  const c=device();c.local(changed);c.base(7,remote);
  c.storage.setItem('unrelated-api-secret','test-secret-not-for-export');
  c.setResponder(async()=>({revision:8,data:remote,readOnly:true}));
  await c.sync();
  assert.equal(c.el('portfolio-sync-backup-local').hidden,false);
  const original=JSON.stringify(c.snapshot()),baseBefore=c.storage.getItem(BASE);
  const file=JSON.parse(JSON.stringify(c.recoveryBackup()));
  assert.equal(file.schema,'ieum-preview-recovery-v1');
  assert.deepEqual(file.records,changed);
  assert.deepEqual(file.base,{revision:7,data:remote});
  assert.doesNotMatch(JSON.stringify(file),/synthetic-long-token|test-secret-not-for-export|portfolio-sync-config/);
  assert.equal(JSON.stringify(c.snapshot()),original);
  assert.equal(c.storage.getItem(BASE),baseBefore);
  assert.deepEqual(c.calls,['GET']);
 }
 console.log('PASS private local recovery backup, no credentials, no cloud writes, no local overwrite');

 // Single V17 owner migration: merge only preview changes since its common
 // baseline. Independent cloud changes survive; conflicting fields are blocked.
 {
  const c=device('https://pdk7101.github.io'),a='isa-private-positions-v1',b='isa-us-holdings-v1';
  const common={...c.blank,[a]:'{"qty":1}',[b]:'{"qty":1}'};
  const local={...common,[a]:'{"qty":2}'},cloud={...common,[b]:'{"qty":3}'};
  const file={schema:'ieum-preview-recovery-v1',records:local,base:{revision:5,data:common}};
  let server={revision:6,data:cloud};
  c.local(cloud);c.base(6,cloud);
  c.setResponder(async(u,opt)=>{if(opt.method==='GET')return server;const body=JSON.parse(opt.body);assert.equal(body.revision,server.revision);server={revision:server.revision+1,data:body.data};return server;});
  const plan=c.planRecoveryTransfer(file,server);
  assert.deepEqual(JSON.parse(JSON.stringify(plan.changed)),[a]);assert.equal(plan.data[b],cloud[b]);
  const clash=c.planRecoveryTransfer(file,{revision:6,data:{...cloud,[a]:'{"qty":9}'}});
  assert.deepEqual(JSON.parse(JSON.stringify(clash.conflicts)),[a]);
  assert.throws(()=>c.planRecoveryTransfer({...file,base:null},server));
  await c.importRecoveryFile(file,()=>false);assert.deepEqual(c.calls,['GET']);assert.equal(c.snapshot()[a],cloud[a]);
  await c.importRecoveryFile(file,()=>true);assert.deepEqual(c.calls,['GET','GET','GET','PUT']);
  assert.equal(server.data[a],local[a]);assert.equal(server.data[b],cloud[b]);assert.equal(c.snapshot()[a],local[a]);assert.equal(c.readBase().revision,7);
  const preview=device('https://jungho-v17-preview.pages.dev');preview.setResponder(async()=>{throw Error('no preview request');});
  await preview.importRecoveryFile(file,()=>true);assert.equal(preview.calls.length,0);
  const race=device('https://pdk7101.github.io');race.local(cloud);race.base(6,cloud);let gets=0;
  race.setResponder(async()=>({revision:++gets===1?6:7,data:cloud}));
  await race.importRecoveryFile(file,()=>true);assert.deepEqual(race.calls,['GET','GET']);assert.equal(race.snapshot()[a],cloud[a]);
 }
 console.log('PASS V17 selective migration, independent cloud data preservation, explicit confirmation, race/preview/conflict gates');

// Preview backup is possible even offline without a verified cloud revision.
// The resulting file remains read-only recovery material, not write permission.
{
 const c=device('https://jungho-v17-preview.pages.dev');
 c.local(remote);c.storage.removeItem(CONFIG);c.storage.setItem('private-unrelated-key','never-export-this');
 c.choices(false);
 assert.equal(c.el('portfolio-sync-backup-local').hidden,false);
 const blob=c.download();assert.ok(blob);assert.equal(c.clicked(),1);
 const file=JSON.parse(await blob.text());
 assert.deepEqual(file.records,remote);assert.equal(file.base,null);
 assert.doesNotMatch(JSON.stringify(file),/never-export-this|synthetic-long-token|portfolio-sync-config/);
 assert.deepEqual(c.calls,[]);assert.deepEqual(JSON.parse(JSON.stringify(c.snapshot())),remote);
 const prod=device('https://pdk7101.github.io');assert.equal(prod.download(),null);assert.equal(prod.clicked(),0);
}
console.log('PASS offline preview backup, no credentials, no cloud request, no owner export shortcut');

// Changes to the common revision while records are unchanged must stop
// transfer. A durable, separate rollback point is required BEFORE a cloud PUT.
{
 const a='isa-private-positions-v1',prefix='isa-portfolio-v17-migration-backup-v1:',key=prefix+'6';
 for(const mode of ['success','base-before-put','base-after-put','backup-denied','backup-silent','backup-conflict','backup-existing']){
  const c=device('https://pdk7101.github.io'),common={...c.blank,[a]:'{"qty":1}'},desired={...common,[a]:'{"qty":2}'};
  const file={schema:'ieum-preview-recovery-v1',records:desired,base:{revision:6,data:common}};
  c.local(common);c.base(6,common);const generic='isa-portfolio-sync-backup-v1';c.storage.setItem(generic,'prior-backup');
  const validCheckpoint=JSON.stringify({schema:'ieum-owner-migration-checkpoint-v1',revision:6,data:common});
  if(mode==='backup-conflict')c.storage.setItem(key,JSON.stringify({schema:'ieum-owner-migration-checkpoint-v1',revision:6,data:desired}));
  if(mode==='backup-existing')c.storage.setItem(key,validCheckpoint);
  const put=c.storage.setItem;
  c.storage.setItem=(k,v)=>{if(k===key&&mode==='backup-denied')throw Error('quota');if(k===key&&mode==='backup-silent')return;put(k,v);};
  let reads=0,writes=0,server={revision:6,data:common};
  c.setResponder(async(u,opt)=>{
   if(opt.method==='GET'){reads++;if(mode==='base-before-put'&&reads===2)c.base(7,common);return server;}
   writes++;assert.deepEqual(JSON.parse(c.storage.getItem(key)).data,common,'backup precedes PUT');
   assert.equal(c.storage.getItem(generic),'prior-backup','pre-PUT generic backup preserved');
   server={revision:7,data:JSON.parse(opt.body).data};
   if(mode==='base-after-put')c.base(8,common);
   return server;
  });
  await c.importRecoveryFile(file,()=>true);
  assert.equal(writes,['success','base-after-put','backup-existing'].includes(mode)?1:0,mode);
  assert.equal(c.snapshot()[a],['success','backup-existing'].includes(mode)?desired[a]:common[a],mode);
  if(mode==='success'||mode==='backup-existing'||mode==='base-after-put')assert.deepEqual(JSON.parse(c.storage.getItem(key)).data,common,mode);
  if(mode==='base-before-put')assert.equal(c.readBase().revision,7);
  if(mode==='base-after-put')assert.equal(c.readBase().revision,8);
  if(mode==='backup-existing')assert.equal(c.storage.getItem(key),validCheckpoint);
  if(mode==='backup-conflict')assert.deepEqual(JSON.parse(c.storage.getItem(key)).data,desired);
 }
}
console.log('PASS per-revision durable checkpoint, storage-denial abort, previous backup preserved and base races blocked');
