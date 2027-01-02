import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Script} from 'node:vm';
import {createProductionOwnerBrowserSession} from '../research/note-owner-browser-session.mjs';
import {buildProductionNotePage} from '../research/note-owner-preview-build.mjs';
const page=readFileSync(new URL('../research/note-owner.html',import.meta.url),'utf8');
assert.equal(page,buildProductionNotePage(readFileSync(new URL('../research/note-ui-preview.html',import.meta.url),'utf8')));
assert(!page.includes('/__owner-request'));assert(!page.includes('US:US:DEMO'));assert(!page.includes('모의'));
const moduleBody=page.split('<script type="module">')[1].split('</script>')[0];
// Parse the inline JS without executing browser or network operations.
new Script(moduleBody.replace(/^import .*;$/gm,''));
const win=new EventTarget();
const storage=new Map(),token='fixture-owner-auth-token-'.repeat(2),url='https://jungho-portfolio-sync.pdk7101.workers.dev/sync';
storage.set('isa-portfolio-sync-config-v1',JSON.stringify({url,token}));
storage.set('isa-portfolio-sync-base-v1',JSON.stringify({url,revision:3}));
let calls=0,locks=0,mode='normal',researchOnly=false;
Object.assign(win,{location:{origin:'https://pdk7101.github.io',pathname:'/Jungho/research/note-owner.html'},localStorage:{},ISA_SYNC_CONNECTION:{getItem:(_s,k)=>storage.get(k)},document:Object.assign(new EventTarget(),{visibilityState:'visible'}),setInterval,clearInterval,setTimeout,clearTimeout,fetch:async(target,opts)=>{
 calls++;assert.equal(target,'https://jungho-portfolio-sync.pdk7101.workers.dev/owner/notes');
 assert.equal(opts.headers.Authorization,'Bearer '+token);assert.equal(opts.credentials,'omit');assert.equal(opts.redirect,'error');
 return Response.json({status:mode==='stopped'?'WAIT':'NOTE_LIST_READY',reason:mode==='stopped'?'FREE_JOURNAL_HOLD':undefined,researchOnly,freeUsage:{level:mode},items:[]});
}});
let notices=[];
let s=createProductionOwnerBrowserSession({win,onLock:()=>locks++,onUsage:v=>notices.push(v)});
assert(s.start());assert.equal((await s.send({action:'save'})).reason,'OWNER_SESSION_LOCKED');assert.equal(calls,0);
mode='stopped';assert.equal((await s.send({action:'list'})).reason,'FREE_JOURNAL_HOLD');assert(!s.isOpen());assert.equal(locks,0);
mode='normal';assert.equal((await s.send({action:'list'})).status,'NOTE_LIST_READY');assert(s.isOpen());assert.deepEqual(notices,['stopped','normal']);
storage.set('isa-portfolio-sync-disconnected-v1','1');win.dispatchEvent(new Event('storage'));assert(!s.isOpen());assert.equal(locks,1);
storage.delete('isa-portfolio-sync-disconnected-v1');
researchOnly=true;s=createProductionOwnerBrowserSession({win});assert(s.start());assert.equal((await s.send({action:'list'})).reason,'OWNER_SESSION_LOCKED');assert(!s.isOpen());
researchOnly=false;
let provisionCalls=0;
win.fetch=async(target,opts)=>{
 assert.equal(target,'https://jungho-portfolio-sync.pdk7101.workers.dev/owner/notes');
 assert.equal(opts.headers.Authorization,'Bearer '+token);
 assert.deepEqual(JSON.parse(opts.body),{action:'provision',args:{confirmed:true}});
 provisionCalls++;
 return Response.json({status:'NOTE_VAULT_PROVISIONED',researchOnly:false,storageAuthorized:true});
};
s=createProductionOwnerBrowserSession({win});
assert.equal((await s.provisionOnce()).status,'NOTE_VAULT_PROVISIONED');
assert.equal((await s.provisionOnce()).reason,'OWNER_SESSION_LOCKED');
assert.equal(provisionCalls,1);assert(!s.isOpen());
for(const [reason,expected] of [['AUTH','AUTH'],['BLOCKED','BLOCKED'],['secret-untrusted','OWNER_SESSION_LOCKED']]){
 let attempts=0;
 win.fetch=async()=>{attempts++;return Response.json({status:'WAIT',reason,researchOnly:false,storageAuthorized:false},{status:503})};
 s=createProductionOwnerBrowserSession({win});
 assert.equal((await s.provisionOnce()).reason,expected);
 assert.equal((await s.provisionOnce()).reason,'OWNER_SESSION_LOCKED');
 assert.equal(attempts,1);
}
// New regression: background/foreground uses one fresh navigation only after
// the same stored connection is confirmed, never replaying a pending write.
const setVisibility=state=>{win.document.visibilityState=state;win.document.dispatchEvent(new Event('visibilitychange'))};
let resumes=0,events=[],transportCalls=0,finish,pendingSignal;
const ready=()=>Response.json({status:'NOTE_LIST_READY',researchOnly:false,items:[]});
const fresh=()=>createProductionOwnerBrowserSession({win,onLock:reason=>events.push(reason??'permanent'),onResume:()=>resumes++});
win.fetch=async(_target,opts)=>{transportCalls++;if(JSON.parse(opts.body).action==='save'){pendingSignal=opts.signal;return new Promise(resolve=>{finish=resolve})}return ready()};
s=fresh();assert(s.start());assert.equal((await s.send({action:'list'})).status,'NOTE_LIST_READY');
const pending=s.send({action:'save'});assert(pendingSignal);
setVisibility('hidden');assert(pendingSignal.aborted);assert(!s.isOpen());assert.equal(events.at(-1),'background');
assert.equal((await s.send({action:'list'})).reason,'OWNER_SESSION_LOCKED');assert.equal(transportCalls,2);
finish(ready());assert.equal((await pending).reason,'OWNER_SESSION_LOCKED');
setVisibility('visible');assert.equal(resumes,1);assert(!s.isOpen());
setVisibility('hidden');setVisibility('visible');assert.equal(resumes,1);assert.equal(transportCalls,2);
s=fresh();assert(s.start());assert.equal((await s.send({action:'list'})).status,'NOTE_LIST_READY');assert(s.isOpen());s.lock();
// Credential mutation, disconnect, navigation and explicit lock remain terminal.
for(const end of [
 ()=>{storage.set('isa-portfolio-sync-config-v1',JSON.stringify({url,token:token+'changed'}));win.dispatchEvent(new Event('storage'))},
 ()=>{storage.set('isa-portfolio-sync-disconnected-v1','1');win.dispatchEvent(new Event('storage'))},
 ()=>win.dispatchEvent(new Event('pagehide')),
 ()=>s.lock()
]){
 s=fresh();assert(s.start());await s.send({action:'list'});setVisibility('hidden');end();
 storage.set('isa-portfolio-sync-config-v1',JSON.stringify({url,token}));storage.delete('isa-portfolio-sync-disconnected-v1');
 setVisibility('visible');assert.equal(resumes,1);assert(!s.isOpen());assert.equal(events.at(-1),'permanent');
}
// Setup/default callers remain permanently locked on backgrounding.
s=createProductionOwnerBrowserSession({win});assert(s.start());await s.send({action:'list'});setVisibility('hidden');setVisibility('visible');assert(!s.isOpen());assert.equal(resumes,1);
// Starting while already hidden must not make a request.
setVisibility('hidden');s=fresh();const prior=transportCalls;assert(!s.start());assert.equal((await s.send({action:'list'})).reason,'OWNER_SESSION_LOCKED');assert.equal(transportCalls,prior);setVisibility('visible');assert.equal(resumes,2);
assert(page.includes("onResume:new URLSearchParams(location.search).get('setup')==='1'?undefined:()=>location.reload()"));
console.log('Foreground return regression PASS: hidden transport denied, pending response discarded, one fresh navigation, credential/disconnect/pagehide/manual lock preserved, setup unchanged');
win.location.pathname='/another/page';assert.throws(()=>createProductionOwnerBrowserSession({win}),/PRODUCTION_ORIGIN_REQUIRED/);
console.log('Production browser wiring: fixed HTTPS endpoint, reused connection, quota hold, credential lock, production response boundary, generated page PASS (mock fetch)');
