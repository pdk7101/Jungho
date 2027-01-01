// IEUM INVEST — 박정호 / AI 보조 이음. Verify only new protected request path; no network.
import assert from 'node:assert/strict';
import {assessJournalFreeUsage} from '../research/note-cloud/free-protection.mjs';
import {createProtectedCloudOwnerBoundary} from '../research/note-cloud/owner-boundary.mjs';
import {openProtectedSyntheticCloudRuntime} from '../research/note-cloud/runtime.mjs';
import {createResearchOwnerBrowserSession} from '../research/note-owner-browser-session.mjs';
import {buildOwnerNotePreview} from '../research/note-owner-preview-build.mjs';
import {readFile} from 'node:fs/promises';
import portfolioWorker from '../private-portfolio-sync-worker.js';
globalThis.fetch=()=>{throw Error('NETWORK_FORBIDDEN')};
const DAY=86400000,now=Date.UTC(2027,0,2,12),day=Math.floor(now/DAY)*DAY;
const snapshot=(pct=0)=>({scope:'account',freeOnly:true,observedAt:now,...Object.fromEntries(Object.entries({workerRequests:100000,rowsRead:5000000,rowsWritten:100000,storageBytes:5000000000}).map(([k,limit])=>[k,{used:limit*pct/100,limit,observedAt:now,windowStart:day,windowEnd:day+DAY}]))});
const list={action:'list'},detail={action:'detail'},save={action:'save',args:{note:{id:'test'},expectedRevision:0}};
for(const [pct,level,allowed] of [[69,'normal',true],[70,'warning',true],[84,'warning',true],[85,'readOnly',false],[94,'readOnly',false],[95,'stopped',false],[100,'stopped',false]]){
 const result=assessJournalFreeUsage(snapshot(pct),save,now);assert.equal(result.level,level);assert.equal(result.allowed,allowed);
}
assert.equal(assessJournalFreeUsage(snapshot(85),detail,now).allowed,true);
assert.equal(assessJournalFreeUsage(snapshot(85),{action:'list',args:{query:'content'}},now).allowed,false);
assert.equal(assessJournalFreeUsage(snapshot(85),list,now).allowed,true);
for(const invalid of [null,{...snapshot(),freeOnly:false},{...snapshot(),scope:'database'},{...snapshot(),observedAt:now-300001},{...snapshot(),rowsRead:{...snapshot().rowsRead,windowStart:day-DAY}},{...snapshot(),rowsWritten:{...snapshot().rowsWritten,limit:100001}},{...snapshot(),storageBytes:{...snapshot().storageBytes,observedAt:now-300001}}]){
 assert.equal(assessJournalFreeUsage(invalid,list,now).level,'unknown');
}
const token='synthetic-owner-token-only-not-production-123456789';
const env={PORTFOLIO_SYNC_TOKEN:token,IEUM_NOTE_OWNER_RESEARCH_ENABLED:'true',IEUM_NOTE_CLOUD_RESEARCH_ENABLED:'true',get DB(){throw Error('CORE_DB_FORBIDDEN')}};
let usage=snapshot(70),reads=0,actions=0;
const controller={list:()=>{actions++;return {status:'NOTE_LIST_READY',records:[]}},save:()=>{actions++;return {status:'LOCAL_NOTE_SAVED',revision:1}}};
const readSnapshot=()=>{reads++;return usage};
const boundary=createProtectedCloudOwnerBoundary({env,portfolioWorker,controller,syntheticOnly:true,readSnapshot,clock:()=>now});
const req=(body,auth=token)=>new Request('https://note-auth.invalid/owner/notes-research',{method:'POST',headers:{Origin:'https://pdk7101.github.io',Authorization:'Bearer '+auth,'Content-Type':'application/json'},body:JSON.stringify(body)});
assert.equal((await boundary.handle(req(list,'wrong'))).status,401);assert.equal(reads,0);assert.equal(actions,0);
const call=async body=>(await boundary.handle(req(body))).json();
assert.equal((await call(list)).freeUsage.level,'warning');assert.equal(actions,1);
assert.equal((await call(save)).status,'LOCAL_NOTE_SAVED');assert.equal(actions,2);
usage=snapshot(85);
assert.equal((await call(save)).reason,'FREE_JOURNAL_HOLD');assert.equal(actions,2);
assert.equal((await call(list)).status,'NOTE_LIST_READY');assert.equal(actions,3);
usage=snapshot(95);assert.equal((await call(list)).reason,'FREE_JOURNAL_HOLD');assert.equal(actions,3);
usage=null;assert.equal((await call(list)).freeUsage.level,'unknown');assert.equal(actions,3);
usage=snapshot(10);assert.equal((await call(save)).status,'LOCAL_NOTE_SAVED');assert.equal(actions,4);
// Protected runtime must not touch its journal DB before authentication and quota gate.
let dbCalls=0;
const db={prepare(){dbCalls++;throw Error('DB_FORBIDDEN')},batch(){dbCalls++;throw Error('DB_FORBIDDEN')}};
const runtimeEnv={PORTFOLIO_SYNC_TOKEN:token,IEUM_NOTE_OWNER_RESEARCH_ENABLED:'true',IEUM_NOTE_CLOUD_RESEARCH_ENABLED:'true',DB:{},IEUM_NOTE_DB:db,IEUM_NOTE_VAULT_OWNER:'synthetic_owner',IEUM_NOTE_VAULT_KEY_HEX:'19'.repeat(32)};
usage=snapshot(95);
const runtime=await openProtectedSyntheticCloudRuntime({env:runtimeEnv,portfolioWorker,syntheticOnly:true,sandboxAuthorized:true,readSnapshot,clock:()=>now});
assert.equal(dbCalls,0);
assert.equal((await runtime.handle(req(list,'wrong'))).status,401);
assert.equal((await (await runtime.handle(req(list))).json()).reason,'FREE_JOURNAL_HOLD');assert.equal(dbCalls,0);
// Two browser sessions: keep authentication and drafts on a quota hold; resume when allowance returns.
function browser(){
 const config={url:'https://jungho-portfolio-sync.pdk7101.workers.dev/sync',token},base={url:config.url,revision:1};let locked=0;
 const win={location:{origin:'http://127.0.0.1:1234'},localStorage:{},ISA_SYNC_CONNECTION:{getItem:(_,k)=>k.includes('config')?JSON.stringify(config):k.includes('base')?JSON.stringify(base):null},document:{visibilityState:'visible',addEventListener(){},removeEventListener(){}},addEventListener(){},removeEventListener(){},setInterval:()=>1,clearInterval(){},setTimeout,clearTimeout};
 const levels=[];
 const session=createResearchOwnerBrowserSession({win,syntheticOnly:true,fetchImpl:(_,o)=>boundary.handle(req(JSON.parse(o.body))),onUsage:l=>levels.push(l),onLock:()=>locked++});
 assert.equal(session.start(),true);
 return {session,levels,locked:()=>locked};
}
const a=browser(),b=browser();
usage=snapshot(95);assert.equal((await a.session.send(list)).reason,'FREE_JOURNAL_HOLD');assert.equal(a.locked(),0);
usage=snapshot(0);assert.equal((await a.session.send(list)).status,'NOTE_LIST_READY');assert.equal((await b.session.send(list)).status,'NOTE_LIST_READY');
usage=snapshot(85);assert.equal((await a.session.send(save)).reason,'FREE_JOURNAL_HOLD');assert.equal(a.session.isOpen(),true);assert.equal(a.locked(),0);assert.equal((await b.session.send(list)).status,'NOTE_LIST_READY');
usage=snapshot(10);assert.equal((await a.session.send(save)).status,'LOCAL_NOTE_SAVED');assert.equal(a.levels.at(-1),'normal');
a.session.lock();b.session.lock();
const preview=buildOwnerNotePreview(await readFile(new URL('../research/note-ui-preview.html',import.meta.url),'utf8'));
assert.match(preview,/id="owner-usage"/);assert.match(preview,/무료 사용량 85% 이상/);
console.log('PASS: free thresholds, missing/stale usage, actual owner auth, zero held D1 calls, two-session hold/resume, Korean warning wiring');
