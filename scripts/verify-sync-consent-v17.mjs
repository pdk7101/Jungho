import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const source=fs.readFileSync(new URL('../portfolio-sync.js',import.meta.url),'utf8');
const CONFIG='isa-portfolio-sync-config-v1',BASE='isa-portfolio-sync-base-v1',STOP='isa-portfolio-sync-disconnected-v1';
const SESSION='isa-portfolio-sync-session-v1',SESSION_BASE='isa-portfolio-sync-session-base-v1';
const url='https://jungho-portfolio-sync.pdk7101.workers.dev/sync',token='synthetic-only-no-real-credential-12345';
const cfg={url,token};
const makeStorage=()=>{const data=new Map();return {getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,String(v)),removeItem:k=>data.delete(k)}};
const tick=()=>new Promise(r=>setImmediate(r));
async function open(local=makeStorage(),session=makeStorage()){
 const nodes=new Map(),calls=[];let reloads=0,persist=0;
 const el=id=>{if(!nodes.has(id))nodes.set(id,{value:'',checked:false,hidden:true,textContent:'',appendChild(){}});return nodes.get(id)};
 let remote=null;
 const ctx={localStorage:local,sessionStorage:session,document:{visibilityState:'visible',activeElement:null,getElementById:el,createElement:()=>({}),addEventListener(){}},
 window:{confirm:()=>true,addEventListener(){}},location:{origin:'https://synthetic.invalid',reload:()=>reloads++},navigator:{storage:{persist:async()=>{persist++;return true}}},
 Date,JSON,URL,AbortController,AbortSignal,setTimeout,clearTimeout,setInterval:()=>0,fetch:async(u,o)=>{calls.push(o.method);return {ok:true,json:async()=>remote??{revision:1,data:ctx.window.test.snapshot()}}}};
 vm.runInNewContext(source.replace(/\nmount\(\);\n\}\)\(\);\s*$/,'\nwindow.test={snapshot,sync,restoreDeviceConnection};mount();\n})();'),ctx);
 await tick();const api=ctx.window.ISA_SYNC_CONNECTION;
 return {local,session,el,calls,api,ctx,remote:v=>remote=v,persist:()=>persist,reloads:()=>reloads,async connect(remember=false){el('portfolio-sync-url').value=url;el('portfolio-sync-token').value=token;el('portfolio-sync-remember').checked=remember;await el('portfolio-sync-connect').onclick();await tick()},async disconnect(){await el('portfolio-sync-disconnect').onclick();await tick()}};
}
let d=await open();
assert.equal(d.el('portfolio-sync-remember').checked,false);
await d.connect();
assert.equal(d.local.getItem(CONFIG),null);assert.equal(d.local.getItem(BASE),null);assert.equal(d.persist(),0);
assert.deepEqual(JSON.parse(d.session.getItem(SESSION)),cfg);assert.equal(JSON.parse(d.session.getItem(SESSION_BASE)).revision,1);
assert.deepEqual(JSON.parse(d.api.getItem(d.local,CONFIG)),cfg);
assert.equal(JSON.parse(d.api.getItem(d.local,BASE)).revision,1);
assert.deepEqual(d.calls,['GET']);
// Reload retains only the tab scope; another tab has no credential.
let reloaded=await open(d.local,d.session);assert.equal(reloaded.el('portfolio-sync-remember').checked,false);assert.deepEqual(reloaded.calls,['GET']);
let fresh=await open(d.local);assert.equal(fresh.api.getItem(fresh.local,CONFIG),null);assert.equal(fresh.calls.length,0);
const before=d.ctx.window.test.snapshot();await reloaded.disconnect();
assert.equal(d.session.getItem(SESSION),null);assert.equal(d.session.getItem(SESSION_BASE),null);assert.equal(d.local.getItem(STOP),null);
assert.equal(JSON.stringify(d.ctx.window.test.snapshot()),JSON.stringify(before));
// Existing persistent connection remains unchanged unless explicitly disconnected.
let legacy=await open();await legacy.connect(true);assert.deepEqual(JSON.parse(legacy.local.getItem(CONFIG)),cfg);assert.equal(legacy.session.getItem(SESSION),null);
let legacyReload=await open(legacy.local,legacy.session);assert.equal(legacyReload.el('portfolio-sync-remember').checked,true);
await legacyReload.connect(false);assert.deepEqual(JSON.parse(legacy.local.getItem(CONFIG)),cfg);
await legacyReload.disconnect();assert.equal(legacy.local.getItem(CONFIG),null);assert.equal(legacy.local.getItem(STOP),'1');
await legacyReload.connect(false);assert.equal(legacy.local.getItem(CONFIG),null);assert.equal(legacy.local.getItem(STOP),'1');assert.equal(legacyReload.api.getItem(legacy.local,STOP),null);
// If another tab saves a credential, scoped readers fail closed.
legacy.local.setItem(CONFIG,JSON.stringify(cfg));assert.equal(legacyReload.api.getItem(legacy.local,CONFIG),null);assert.equal(legacyReload.api.getItem(legacy.local,BASE),null);
const bad=await open();bad.session.setItem=()=>{throw Error('denied')};await bad.connect();assert.equal(bad.local.getItem(CONFIG),null);assert.equal(bad.calls.length,0);
console.log('PASS: first-use session, reload, independent tab, disconnect, existing opt-in, collision, denied storage');
// Latest preview branch promotion: opt-in same credential without re-entry.
const promoted=await open();await promoted.connect(false);
const baseBefore=promoted.session.getItem(SESSION_BASE);
const recordBefore=JSON.stringify(promoted.ctx.window.test.snapshot());
promoted.el('portfolio-sync-remember').checked=true;
await promoted.el('portfolio-sync-connect').onclick();await tick();
assert.deepEqual(JSON.parse(promoted.local.getItem(CONFIG)),cfg);
assert.equal(promoted.local.getItem(BASE),baseBefore);
assert.equal(promoted.session.getItem(SESSION),null);
assert.equal(promoted.session.getItem(SESSION_BASE),null);
assert.equal(JSON.stringify(promoted.ctx.window.test.snapshot()),recordBefore);
const nextTab=await open(promoted.local);
assert.deepEqual(JSON.parse(nextTab.api.getItem(nextTab.local,CONFIG)),cfg);
// A different credential must not promote or clear the existing temporary session.
const mismatch=await open();await mismatch.connect(false);
mismatch.el('portfolio-sync-token').value='different-synthetic-credential-123456789';
mismatch.el('portfolio-sync-remember').checked=true;
await mismatch.el('portfolio-sync-connect').onclick();await tick();
assert.equal(mismatch.local.getItem(CONFIG),null);
assert.deepEqual(JSON.parse(mismatch.session.getItem(SESSION)),cfg);
// Storage failure during opt-in preserves the temporary session.
const rollback=await open();await rollback.connect(false);
const set=rollback.local.setItem;rollback.local.setItem=(k,v)=>{if(k===CONFIG)throw Error('denied');set(k,v)};
rollback.el('portfolio-sync-remember').checked=true;
await rollback.el('portfolio-sync-connect').onclick();await tick();
assert.equal(rollback.local.getItem(CONFIG),null);
assert.deepEqual(JSON.parse(rollback.session.getItem(SESSION)),cfg);
assert.equal(JSON.parse(rollback.session.getItem(SESSION_BASE)).revision,1);
console.log('PASS: same-credential consent promotion, independent tab, mismatch rejection, storage rollback');
