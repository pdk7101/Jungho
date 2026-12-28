/* Independent, opt-in sync of explicit private portfolio records.
 * Never synchronize provider keys, brokerage tokens, price caches or derived totals. */
(function(){
'use strict';
const KEYS=['isa-private-positions-v1','isa-private-toss-domestic-holdings-v1','isa-us-holdings-v1','isa-user-portfolio-snapshot-v1','isa-private-toss-domestic-snapshot-v1','isa-us-distributions-krw-v1','isa-kr-distribution-ledger-v1','isa-kr-distribution-baselines-v1','isa-account-dividend-totals-v1','isa-account-totals-v1','isa-account-calculation-mode-v1','isa-rules','isa-us-signal-limits-v1','isa-sol-distributions-v1','isa-sol-dist-edit-v1','isa-unattended-order-plan-v1','isa-unattended-order-status-v1','isa-cony-autobuy-plan-v1'];
const CONFIG='isa-portfolio-sync-config-v1',BASE='isa-portfolio-sync-base-v1',BACKUP='isa-portfolio-sync-backup-v1',FIRST='isa-portfolio-sync-initial-backup-v1';
const $=id=>document.getElementById(id);
const MIGRATION_BACKUP_PREFIX='isa-portfolio-v17-migration-backup-v1:';
const previewOrigin=()=>typeof location!=='undefined'&&location.origin==='https://jungho-v17-preview.pages.dev';
const SESSION_CONFIG='isa-portfolio-sync-session-v1',SESSION_BASE='isa-portfolio-sync-session-base-v1';
let sessionRevoked=false;
const sessionRaw=()=>{try{return sessionStorage.getItem(SESSION_CONFIG)}catch(_){return null}};
function connectionRaw(storage,k){
 if(storage!==localStorage||![CONFIG,BASE,DEVICE_KEY].includes(k))return storage.getItem(k);
 const temp=sessionRaw();
 if(temp!==null){
  if(sessionRevoked)return k===DEVICE_KEY?'1':null;
  // A different tab may have enabled persistent connection. Never blend both scopes.
  if(storage.getItem(CONFIG)!==null)return k===DEVICE_KEY?'1':null;
  if(k===CONFIG)return temp;
  if(k===BASE)return sessionStorage.getItem(SESSION_BASE);
  if(k===DEVICE_KEY)return null;
 }
 return storage.getItem(k);
}
window.ISA_SYNC_CONNECTION={getItem:connectionRaw};
const raw=k=>[CONFIG,BASE,DEVICE_KEY].includes(k)?connectionRaw(localStorage,k):localStorage.getItem(k);
const read=k=>{try{return JSON.parse(raw(k)||'null')}catch(_){return null}};
const writeRaw=(k,v)=>k===BASE&&sessionRaw()!==null?sessionStorage.setItem(SESSION_BASE,v):localStorage.setItem(k,v);
const removeBase=()=>sessionRaw()!==null?sessionStorage.removeItem(SESSION_BASE):localStorage.removeItem(BASE);
const save=(k,v)=>writeRaw(k,JSON.stringify(v));
const snapshot=()=>Object.fromEntries(KEYS.map(k=>[k,localStorage.getItem(k)]));
const equal=(a,b)=>KEYS.every(k=>a?.[k]===b?.[k]);
// Only report safe field labels and change directions against the last common
// revision. Never log or transmit actual holdings, balances or credentials.
function conflictSummary(base,local,remote){
 const labels=['키움 보유수량·평단','토스 국내 보유수량·평단','토스 미국 보유수량·평단','토스 계좌 요약','토스 국내 계좌 요약','미국 분배금 기록','국내 분배금 기록','국내 분배금 기준','계좌별 배당 합계','계좌별 투자금 합계','계좌 계산 방식','국내 투자 기준','미국 투자 기준','SOL 분배금','SOL 분배금 입력','정기매수 계획','정기매수 상태','CONY 계획'];
 const groups={local:[],cloud:[],both:[],unknown:[]};
 for(let i=0;i<KEYS.length;i++){
  const k=KEYS[i];if(local[k]===remote[k])continue;
  const group=!base?'unknown':local[k]===base[k]?'cloud':remote[k]===base[k]?'local':'both';
  groups[group].push(labels[i]);
 }
 return [['기기만 변경',groups.local],['클라우드만 변경',groups.cloud],['양쪽 변경',groups.both],['공통 기준 없음',groups.unknown]].filter(([,v])=>v.length).map(([title,v])=>title+' '+v.length+'건 ('+v.join(', ')+')').join(' · ');
}
const valid=data=>data&&Object.keys(data).length===KEYS.length&&KEYS.every(k=>Object.hasOwn(data,k)&&(data[k]===null||typeof data[k]==='string'&&(()=>{try{const x=JSON.parse(data[k]);return x!==null&&typeof x==='object'}catch(_){return false}})()));
function merge(base,local,remote,choice){
 const data={},conflicts=[];
 for(const k of KEYS){
  if(local[k]===remote[k])data[k]=local[k];
  else if(local[k]===base[k])data[k]=remote[k];
  else if(remote[k]===base[k])data[k]=local[k];
  else{conflicts.push(k);data[k]=choice==='local'?local[k]:remote[k]}
 }
 return {data,conflicts};
}
function endpoint(raw){
 try{const u=new URL(raw.trim());return u.protocol==='https:'&&u.hostname.endsWith('.workers.dev')&&!u.username&&!u.password&&!u.port&&!u.search&&!u.hash&&(u.pathname==='/'||u.pathname==='/sync')?u.origin+'/sync':null}catch(_){return null}
}
// Same-origin device-local recovery; never upload a token or share it across origins.
const SYNC_URL='https://jungho-portfolio-sync.pdk7101.workers.dev/sync';
const DEVICE_KEY='isa-portfolio-sync-disconnected-v1';
const deviceOrigin=()=>typeof location!=='undefined'&&['https://pdk7101.github.io','https://jungho-v17-preview.pages.dev'].includes(location.origin);
const validConnection=c=>typeof c?.url==='string'&&endpoint(c.url)===c.url&&typeof c.token==='string'&&c.token.length>=32;
const validDeviceConfig=c=>deviceOrigin()&&c?.url===SYNC_URL&&validConnection(c);
function deviceStore(mode,value){
 if(!deviceOrigin()||typeof indexedDB==='undefined')return Promise.resolve({ok:false});
 return new Promise(resolve=>{
  let db,tx,finished=false;
  const done=r=>{if(finished)return;finished=true;clearTimeout(timer);try{db?.close()}catch(_){}resolve(r);};
  const timer=setTimeout(()=>{try{tx?.abort()}catch(_){}done({ok:false});},2500);
  try{
   const req=indexedDB.open('isa-sync-device-v1',1);
   req.onupgradeneeded=()=>{if(!req.result.objectStoreNames.contains('connection'))req.result.createObjectStore('connection');};
   req.onerror=req.onblocked=()=>done({ok:false});
   req.onsuccess=()=>{
    db=req.result;if(finished){db.close();return;}
    try{
     tx=db.transaction('connection',mode==='read'?'readonly':'readwrite');const store=tx.objectStore('connection');
     let result;const get=store.get('current');
     get.onsuccess=()=>{
      result=get.result;
      if(mode==='remember'&&sameConnection(value))store.put(value,'current');
      // Migration fills a missing or damaged copy; never overwrite a disconnect or valid credential.
      if(mode==='migrate'&&!result?.disconnected&&!validDeviceConfig(result)&&sameConnection(value))store.put(value,'current');
      if(mode==='disconnect')store.put({disconnected:true},'current');
     };
     tx.oncomplete=()=>done({ok:true,value:result});
     tx.onerror=tx.onabort=()=>done({ok:false});
    }catch(_){done({ok:false});}
   };
  }catch(_){done({ok:false});}
 });
}
async function restoreDeviceConnection(store=deviceStore){
 if(sessionRaw()!==null)return {state:validConnection(read(CONFIG))?'session':'session-conflict'};
 if(!deviceOrigin())return {state:'unsupported'};
 const raw=localStorage.getItem(CONFIG),stopped=localStorage.getItem(DEVICE_KEY),current=read(CONFIG);
 if(stopped==='1')return {state:'disconnected'};
 let saved=await store('read');
 if(!saved.ok&&localStorage.getItem(CONFIG)===raw&&localStorage.getItem(DEVICE_KEY)===stopped)saved=await store('read');
 // Never override settings changed while the async lookup was running.
 if(localStorage.getItem(CONFIG)!==raw||localStorage.getItem(DEVICE_KEY)!==stopped)return {state:'changed'};
 if(!saved.ok)return {state:'unavailable'};
 if(saved.value?.disconnected)return {state:'disconnected'};
 if(validConnection(current)){
  if(validDeviceConfig(current)&&!validDeviceConfig(saved.value)){
   let migrated=await store('migrate',current);
   if(!migrated.ok&&sameConnection(current))migrated=await store('migrate',current);
   return {state:'existing',backupOk:migrated.ok};
  }
  return {state:'existing'};
 }
 if(!validDeviceConfig(saved.value))return {state:'missing'};
 // A missing connection may indicate partial site-data loss. Never merge deletions from an old base.
 localStorage.removeItem(BASE);
 save(CONFIG,{url:saved.value.url,token:saved.value.token});
 return {state:'restored'};
}
async function rememberDeviceConnection(config,store=deviceStore){
 if(!deviceOrigin())return {ok:false};
 const mode=validDeviceConfig(config)?'remember':'disconnect';
 let result=await store(mode,config);
 if(!result.ok&&mode==='remember'&&sameConnection(config))result=await store(mode,config);
 try{if(navigator.storage?.persist)void navigator.storage.persist().catch(()=>{});}catch(_){}
 return result;
}
let busy=false,conflict=false,lastSeen=null,lastEdit=0,checkingAt=0,deviceBackupWarning=false;
let quoteFlags={krx:false,us:false,valuation:false},quoteIdentity=null;
// Only set after a successful authenticated read-only /sync response in this session.
let previewReadConfig=null,previewConflict=false,previewScope=null,valuationReadScope=null;
// Opaque per-connection identity; no credentials or balances are persisted here.
function readOnlyReferenceScope(){return previewReadConfig&&sameConnection(previewReadConfig)?previewScope:null;}
function readOnlyBasisConfirmed(){
 const scope=readOnlyReferenceScope(),b=read(BASE);
 return !!scope&&scope===valuationReadScope&&!previewConflict&&valuationEnabled()&&b?.url===previewReadConfig.url&&Number.isSafeInteger(b.revision)&&b.revision>0&&valid(b.data)&&equal(snapshot(),b.data);
}
function readOnlyConflict(){return previewConflict&&!!previewReadConfig&&sameConnection(previewReadConfig);}
function quoteConnection(kind){
 const c=read(CONFIG),b=read(BASE);
 const verifiedPreview=kind==='valuation'&&!!previewReadConfig&&sameConnection(previewReadConfig);
 const confirmedBase=!!b&&c?.url===b.url&&Number.isSafeInteger(b.revision)&&b.revision>0;
 if(read(DEVICE_KEY)===1||!quoteFlags[kind]||!c||(!confirmedBase&&!verifiedPreview)||
  (previewReadConfig&&!sameConnection(previewReadConfig))||quoteIdentity!==c.url||!endpoint(c.url)||typeof c.token!=='string'||c.token.length<32)return null;
 return {url:new URL(c.url).origin+'/quote/'+kind,token:c.token};
}
const VAL_CACHE='isa-common-valuation-v1';
let valuation=null,valuationBusy=false,lastValuation=0;
function valuationEnabled(){return !!quoteConnection('valuation');}
function valuationData(){
 if(!valuationEnabled())return null;
 if(valuation)return valuation;
 const c=read(CONFIG),old=read(VAL_CACHE);
 return old?.url===c?.url&&validValuation(old.data)?old.data:null;
}
function validValuation(data){
 if(data?.version!==1||!data.kr||!data.us)return false;
 return ['kr','us'].every(m=>Object.values(data[m]).every(q=>q&&Number.isFinite(q.amount)&&q.amount>0&&
  /^\d{4}-\d{2}-\d{2}$/.test(q.date)&&typeof q.source==='string'));
}
function valuationPrice(market,id){
 const q=valuationData()?.[market]?.[id];if(!q)return null;
 const age=Date.now()-Date.parse(q.date);
 if(!Number.isFinite(age)||age< -86400000||age>14*86400000)return null;
 const liveAge=Date.now()-Date.parse(q.liveAt||'');
 if(market==='us'&&Number.isFinite(q.liveAmount)&&q.liveAmount>0&&liveAge>=0&&liveAge<=45*60000)return {...q,amount:q.liveAmount,date:q.liveAt.slice(0,10),source:'Finnhub 최근 체결 × 공통 참고환율'};
 return q;
}
async function refreshValuation(force=false){
 const c=quoteConnection('valuation');
 if(!c||valuationBusy||(!force&&Date.now()-lastValuation<60000))return;
 valuationBusy=true;lastValuation=Date.now();
 const label=$('portfolio-sync-valuation-status');
 try{
  const r=await fetch(c.url,{method:'GET',headers:{Authorization:'Bearer '+c.token,Accept:'application/json'},cache:'no-store',signal:AbortSignal.timeout(55000)});
  if(!r.ok)throw Error('HTTP '+r.status);
  const data=await r.json();if(!validValuation(data))throw Error('응답 검증 실패');
  if(quoteConnection('valuation')?.url!==c.url||quoteConnection('valuation')?.token!==c.token)return;
  valuation=data;valuationReadScope=readOnlyReferenceScope();
  try{save(VAL_CACHE,{url:read(CONFIG).url,data})}catch(_){}
  if(label)label.textContent='공통 평가가격 · 국내 '+Object.keys(data.kr).length+'/10 · 미국 '+Object.keys(data.us).length+'/5 · 동일 환율';
 }catch(_){if(label)label.textContent='공통 평가가격 조회 실패 · 마지막 공통 가격 유지';}
 finally{
  valuationBusy=false;
  window.ISA_US_KRW?.refreshRate?.();
  window.ISA_KR_APP?.renderCards?.();window.ISA_US_APP?.rerender?.();window.ISA_ACCOUNT_SUMMARY?.refresh?.();
 }
}
window.ISA_SHARED_QUOTES={connection:quoteConnection,valuationEnabled,valuationPrice,valuationData,refreshValuation,readOnlyConflict,readOnlyReferenceScope,readOnlyBasisConfirmed};
function setQuoteCapabilities(config,result){
 const next={krx:result?.quoteCapabilities?.krx===true,us:result?.quoteCapabilities?.us===true,valuation:result?.quoteCapabilities?.valuation===true};
 const changed=quoteIdentity!==config.url||next.krx!==quoteFlags.krx||next.us!==quoteFlags.us||next.valuation!==quoteFlags.valuation;
 if(quoteIdentity!==config.url)valuation=null;
 quoteFlags=next;quoteIdentity=config.url;
 const label=$('portfolio-sync-quote-status');
 if(label)label.textContent=next.valuation&&!next.krx&&!next.us?'공통 시세: 저장 평가가격 읽기 전용 · 최신 종가 별도 검증 필요':'공통 시세: 국내 '+(next.krx?'설정됨':'미설정')+' · 미국 '+(next.us?'설정됨':'미설정');
 return changed;
}

function status(message){if($('portfolio-sync-status'))$('portfolio-sync-status').textContent=message+(validConnection(read(CONFIG))&&sessionRaw()!==null?' · 임시 연결':'')+(deviceBackupWarning&&validDeviceConfig(read(CONFIG))&&read(DEVICE_KEY)!==1?' · 기기 연결 백업 실패 (브라우저 저장 설정 확인)':'');}
function recoveryBackup(){
 const data=snapshot(),base=read(BASE),config=read(CONFIG);
 if(!valid(data))throw Error('기기 기록 형식 확인 필요');
 const prior=base&&config&&base.url===config.url&&Number.isSafeInteger(base.revision)&&base.revision>0&&valid(base.data)?{revision:base.revision,data:base.data}:null;
 return {schema:'ieum-preview-recovery-v1',createdAt:new Date().toISOString(),records:data,base:prior};
}
// Migration is only enabled on the existing authenticated owner origin.
// A preview backup never grants write permission and never carries credentials.
function planRecoveryTransfer(file,server){
 if(file?.schema!=='ieum-preview-recovery-v1'||!valid(file.records)||!valid(server?.data)||!Number.isSafeInteger(server.revision)||server.revision<1)throw Error('복구 파일 또는 서버 기록 형식 오류');
 const prior=file.base;
 if(!prior||!valid(prior.data)||!Number.isSafeInteger(prior.revision)||prior.revision<1||prior.revision>server.revision||prior.revision===server.revision&&!equal(prior.data,server.data))throw Error('공통 기록 기준 확인 필요 · 자동 반영 중단');
 const data={...server.data},changed=[],conflicts=[];
 for(const k of KEYS){
  const old=prior.data[k],local=file.records[k],cloud=server.data[k];
  if(local===old||local===cloud)continue;
  if(cloud!==old){conflicts.push(k);continue;}
  data[k]=local;changed.push(k);
 }
 return {data,changed,conflicts,description:conflictSummary(prior.data,file.records,server.data)};
}
// Preserve a separate rollback point per cloud revision. Never overwrite a
// previous migration backup or proceed if browser storage cannot verify it.
function saveMigrationCheckpoint(revision,data){
 const key=MIGRATION_BACKUP_PREFIX+revision,old=localStorage.getItem(key);
 if(old!==null){
  const previous=JSON.parse(old);
  if(previous?.schema!=='ieum-owner-migration-checkpoint-v1'||previous.revision!==revision||!valid(previous.data)||!equal(previous.data,data))throw Error('기존 이전 백업과 불일치 · 기록 유지');
  return;
 }
 const payload=JSON.stringify({schema:'ieum-owner-migration-checkpoint-v1',revision,createdAt:new Date().toISOString(),data});
 localStorage.setItem(key,payload);
 if(localStorage.getItem(key)!==payload)throw Error('이전 백업 저장 확인 실패');
}
async function importRecoveryFile(file,confirmApply){
 const config=read(CONFIG);
 if(typeof location==='undefined'||location.origin!=='https://pdk7101.github.io'||!validDeviceConfig(config)||!sameConnection(config)||busy||editing())return status('V17 운영 입력 화면에서 연결 확인 후 실행하세요');
 busy=true;checkingAt=Date.now();
 let cloudSaved=false,writeAttempted=false;
 try{
  const original=snapshot(),originalBase=raw(BASE);
  const stable=()=>sameConnection(config)&&equal(snapshot(),original)&&raw(BASE)===originalBase&&!editing();
  const server=await api(config,'GET');
  if(server.readOnly===true||!stable())throw Error('운영 연결 또는 기기 기록 변경 · 반영 중단');
  const plan=planRecoveryTransfer(file,server);
  if(plan.conflicts.length)return status('복구 충돌 '+plan.conflicts.length+'건 · '+plan.description+' · 양쪽 기록 유지');
  if(!plan.changed.length)return status('반영할 미리보기 변경 기록 없음');
  if(!equal(original,server.data))return status('운영 기기 기록과 클라우드 먼저 일치 필요 · 기록 유지');
  // The user explicitly approves the exact change set. A fresh revision check
  // and backup precede the authorized PUT; no other field is overwritten.
  if(typeof confirmApply!=='function'||!confirmApply('미리보기의 충돌 없는 변경 '+plan.changed.length+'건을 적용할까요?\n'+plan.description+'\n현재 운영 기록을 백업합니다.'))return status('반영 취소 · 기록 유지');
  if(!stable())throw Error('연결·기록 기준 또는 입력 변경 · 반영 중단');
  const fresh=await api(config,'GET');
  if(fresh.readOnly===true||fresh.revision!==server.revision||!equal(fresh.data,server.data)||!stable())throw Error('서버 또는 기기 기록 변경 · 다시 비교 필요');
  saveMigrationCheckpoint(fresh.revision,original);
  if(!stable())throw Error('기록 기준 변경 · 백업만 유지');
  writeAttempted=true;
  const final=await api(config,'PUT',{revision:fresh.revision,data:plan.data});cloudSaved=true;
  if(final.revision!==fresh.revision+1||!equal(final.data,plan.data)||!stable())throw Error('서버 반영 후 기기 확인 필요 · 기기 기록 유지');
  const oldBase=raw(BASE);
  save(BASE,{url:config.url,revision:final.revision,data:final.data});
  let changed;
  try{changed=apply(final.data,original,false);}
  catch(e){try{if(oldBase===null)removeBase();else writeRaw(BASE,oldBase)}catch(_){}throw e;}
  conflict=false;choices(false);lastSeen=JSON.stringify(snapshot());lastEdit=0;
  status('미리보기 변경 '+plan.changed.length+'건 반영 완료 · 기존 기록 보존');
  if(changed)location.reload();
 }catch(e){status((cloudSaved?'클라우드 반영 후 기기 확인 필요 · ':writeAttempted?'클라우드 반영 여부 확인 필요 · ':'복구 반영 중단 · ')+(e?.message||'기록 유지'));}
 finally{busy=false;}
}
function downloadRecoveryBackup(){
 if((!previewOrigin()&&!readOnlyConflict())||editing()||busy)return status('입력 완료 후 기록 백업을 실행하세요');
 try{
  const file=recoveryBackup();
  const blob=new Blob([JSON.stringify(file,null,2)],{type:'application/json'}),href=URL.createObjectURL(blob);
  const link=document.createElement('a');link.href=href;link.download='IEUM_INVEST_기기투자기록_백업_'+file.createdAt.slice(0,10)+'.json';
  try{link.click();}finally{setTimeout(()=>URL.revokeObjectURL(href),1000);}
  status('기기 투자기록 백업 다운로드 요청 · 양쪽 기록 유지 · 파일은 개인 기기에 보관');
 }catch(_){status('백업 실패 · 양쪽 기록 유지');}
}
function choices(show,initial=false){
 $('portfolio-sync-choices').hidden=!show;
 $('portfolio-sync-backup-local').hidden=!(previewOrigin()||show&&readOnlyConflict());
 $('portfolio-sync-local').hidden=!!previewReadConfig&&sameConnection(previewReadConfig);
 $('portfolio-sync-local').textContent=initial?'이 기기 기록을 최초 저장':'충돌 항목: 이 기기 기록 사용';
 $('portfolio-sync-cloud').textContent=initial?'클라우드 기록 가져오기':'충돌 항목: 클라우드 기록 사용';
}
function editing(){const e=document.activeElement;return !!e&&['INPUT','TEXTAREA','SELECT'].includes(e.tagName)&&!e.closest('#portfolio-sync-panel');}
async function api(config,method,body){
 const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),12000);
 try{
  const r=await fetch(config.url,{method,headers:{Authorization:'Bearer '+config.token,...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined,cache:'no-store',signal:ctrl.signal});
  if(r.status===409)throw Error('다른 기기 변경 감지 · 다시 동기화합니다');
  if(!r.ok)throw Error('연결 오류 '+r.status+' · 기존 기록 유지');
  const x=await r.json();
  if(!Number.isSafeInteger(x.revision)||x.revision<0||(x.revision===0?x.data!==null:!valid(x.data)))throw Error('동기화 응답 검증 실패');
  return x;
 }finally{clearTimeout(timer)}
}
function apply(data,original,initial){
 if(equal(data,original))return false;
 // Backup is saved before any local record is overwritten; failure stops the operation.
 save(initial?FIRST:BACKUP,{at:new Date().toISOString(),data:original});
 try{
  for(const k of KEYS)if(data[k]!==original[k]){
   if(data[k]===null)localStorage.removeItem(k);else localStorage.setItem(k,data[k]);
  }
 }catch(e){
  for(const k of KEYS){try{if(original[k]===null)localStorage.removeItem(k);else localStorage.setItem(k,original[k])}catch(_){}}
  throw e;
 }
 return true;
}
function sameConnection(config){const c=read(CONFIG);return read(DEVICE_KEY)!==1&&c?.url===config.url&&c?.token===config.token;}
async function sync(choice=null){
 const config=read(CONFIG);
 if(read(DEVICE_KEY)===1||!config||busy||document.visibilityState==='hidden'||editing())return;
 if(conflict&&!choice){if(readOnlyConflict())void refreshValuation();return;}
 if(!endpoint(config.url)||typeof config.token!=='string'||config.token.length<32)return status('연결 설정을 확인하세요.');
 busy=true;checkingAt=Date.now();
 try{
  const original=snapshot(),base=read(BASE),server=await api(config,'GET');
  if(!sameConnection(config))return status('연결 설정 변경 감지 · 다시 확인합니다');
  if(!equal(snapshot(),original)||editing())return status('입력 중 · 저장 후 자동 동기화');
  if(!valid(original))throw Error('기기 기록 형식 확인 필요 · 변경하지 않았습니다');
  if(server.readOnly===true|| (typeof location!=='undefined'&&location.origin==='https://jungho-v17-preview.pages.dev')){
   if(server.readOnly!==true||!Number.isSafeInteger(server.revision)||server.revision<1||!valid(server.data))return status('읽기 전용 클라우드 기록 확인 실패 · 기기 기록 유지');
   if(base?.url===config.url&&base.revision>server.revision)return status('최신 기기 기록 유지');
   if(!previewReadConfig||!sameConnection(previewReadConfig)){previewScope={};valuationReadScope=null;}
   previewReadConfig={url:config.url,token:config.token};
   setQuoteCapabilities(config,{quoteCapabilities:{valuation:server.quoteCapabilities?.valuation===true}});
   if(!equal(original,server.data)&&choice!=='cloud'&&(!base||!equal(original,base.data))){
    previewConflict=true;conflict=true;choices(true,true);
    const prior=base?.url===config.url&&valid(base.data)?base.data:null;
    status('읽기 전용 · 양쪽 기록 유지 · '+conflictSummary(prior,original,server.data)+' · 최신 기록 확인 후 가져오기');
    window.ISA_ACCOUNT_SUMMARY?.refresh?.();
    if(server.quoteCapabilities?.valuation===true)void refreshValuation(true);
    return;
   }
   // Persist the matching revision before applying any local record, and
   // roll it back if backup or local application fails.
   const oldBase=raw(BASE);
   save(BASE,{url:config.url,revision:server.revision,data:server.data});
   let changed;
   try{changed=apply(server.data,original,true);}
   catch(e){try{if(oldBase===null)removeBase();else writeRaw(BASE,oldBase)}catch(_){}throw e;}
   previewConflict=false;conflict=false;choices(false);lastSeen=JSON.stringify(snapshot());lastEdit=0;
   status('읽기 전용 조회 완료 · 서버 수정 없음');
   if(changed)location.reload();
   else if(server.quoteCapabilities?.valuation===true)void refreshValuation();
   return;
  }
  previewReadConfig=null;previewConflict=false;previewScope=null;valuationReadScope=null;
  let data,initial=!base||base.url!==config.url||!valid(base.data);
  if(initial){
   if(server.revision===0){
    if(choice!=='local'){conflict=true;choices(true,true);status('첫 연결: 최신 기록이 있는 기기에서 최초 저장을 선택하세요.');return;}
    data=original;
   }else if(equal(original,server.data)){data=original;}
   else if(choice==='cloud'){data=server.data;}
   else{conflict=true;choices(true,true);status('이미 클라우드 기록이 있습니다. 이 기기 기록은 백업 후 가져올 수 있습니다. 최초 저장으로 덮어쓸 수 없습니다.');return;}
  }else{
   if(server.revision===0||server.revision<base.revision)throw Error('클라우드 기록이 초기화됐습니다. 자동 덮어쓰기 중단');
   const merged=merge(base.data,original,server.data,choice);
   if(merged.conflicts.length&&!choice){conflict=true;choices(true);status('동시 수정 충돌 '+merged.conflicts.length+'개 기록 · 선택하기 전 양쪽 데이터 유지');return;}
   data=merged.data;
  }
  if(!sameConnection(config)||!equal(snapshot(),original)||editing())return;
  const final=server.revision===0||!equal(data,server.data)?await api(config,'PUT',{revision:server.revision,data}):server;
  if(!sameConnection(config))return status('연결 설정 변경 감지 · 기존 기기 기록 유지');
  if(!equal(snapshot(),original)||editing())return status('추가 입력 감지 · 다음 조회에서 다시 비교합니다');
  // Another tab may already have accepted a newer revision. Do not regress it.
  const currentBase=read(BASE);
  if(currentBase?.url===config.url&&Number.isSafeInteger(currentBase.revision)&&currentBase.revision>final.revision)return status('다른 탭의 최신 동기화 유지 · 다시 확인합니다');
  const nextBase={url:config.url,revision:final.revision,data:final.data};
  // If browser storage is full, stop before changing editor records.
  const oldBase=raw(BASE);
  save(BASE,nextBase);
  let changed;
  try{changed=apply(final.data,original,initial);}
  catch(e){try{if(oldBase===null)removeBase();else writeRaw(BASE,oldBase)}catch(_){}throw e;}
  const quotesChanged=setQuoteCapabilities(config,final);
  if(quoteFlags.valuation)refreshValuation(quotesChanged);
  conflict=false;choices(false);
  lastSeen=JSON.stringify(snapshot());lastEdit=0;
  status('자동 동기화 완료 · '+new Date().toLocaleTimeString('ko-KR',{hour:'2-digit',minute:'2-digit'}));
  if(changed){try{sessionStorage.setItem('isa-portfolio-sync-scroll-v1',String(window.scrollY||0));}catch(_){}location.reload();} // Reload existing in-memory editors.
  else if(initial||quotesChanged){window.ISA_KR_APP?.renderCards?.();window.ISA_US_APP?.rerender?.();window.ISA_ACCOUNT_SUMMARY?.refresh?.();if(quoteFlags.krx)Promise.resolve(window.ISA_KR_APP?.refresh?.()).catch(()=>{});if(quoteFlags.us)Promise.resolve(window.ISA_PERSONAL_US?.refresh?.()).catch(()=>{});}
 }catch(e){status(String(e.message||e)+' · 기기 기록은 유지됩니다.');}
 finally{busy=false;}
}
// Explicit, one-shot owner diagnostic. Absent from the normal dashboard.
function analyticsCheckMode(){
 return location.origin==='https://pdk7101.github.io'&&
  ['/Jungho/','/Jungho/index.html','/Jungho'].includes(location.pathname)&&
  new URLSearchParams(location.search).get('ieum-analytics-check')==='1';
}
function analyticsEstimate(data){
 if(data?.status!=='ANALYTICS_ESTIMATE'||data.verified!==false||data.executionAuthorized!==false||
  ![data.reads,data.writes,data.queriedThrough].every(n=>Number.isSafeInteger(n)&&n>=0)||
  data.queriedThrough>8640000000000000)return null;
 const through=new Date(data.queriedThrough).toISOString();
 if(data.windowId!==through.slice(0,10))return null;
 return 'UTC '+data.windowId+' · 읽기 '+data.reads.toLocaleString('ko-KR')+'행 · 쓰기 '+data.writes.toLocaleString('ko-KR')+'행 · 조회 기준 '+through+' · 추정치 (실행 승인 아님)';
}
const labels=Object.freeze({CONFIG_OR_WINDOW:'환경설정 또는 조회 기간 확인 필요',API_AUTH:'Analytics API 인증·권한 확인 필요',API_LIMIT:'API 호출 한도 도달',API_HTTP:'Analytics API HTTP 오류',API_JSON:'API 응답 형식 오류',GRAPHQL_ERROR:'GraphQL 조회 오류',ACCOUNT_RESPONSE:'계정 응답 확인 필요',GROUP_RESPONSE:'사용량 그룹 응답 확인 필요',METRIC_RESPONSE:'사용량 수치 확인 필요',API_FETCH_FAILED:'Analytics API 호출 실패',NETWORK_OR_RUNTIME:'내부 실행 오류 또는 이전 버전 네트워크 오류',UNCLASSIFIED:'미분류 오류'});
function diagnosticLabel(status,body){
 const fallback='사용량 미확인 · 실행 승인 아님';
 if(status!==503||body?.status!=='UNKNOWN'||body.executionAuthorized!==false||typeof body.reason!=='string'||!Object.hasOwn(labels,body.reason))return fallback;
 return labels[body.reason]+' · 실행 승인 아님';
}

function mountAnalyticsCheck(panel){
 if(!analyticsCheckMode())return;
 const button=document.createElement('button'),result=document.createElement('p');
 button.type='button';button.className='outline';button.textContent='읽기 전용 사용량 1회 조회';
 result.className='sub';result.setAttribute('role','status');result.textContent='계정 전체 Analytics 추정치만 조회합니다. 투자기록 변경·수집 실행 없음.';
 panel.append(button,result);
 panel.open=true;
 const settings=$('dashboard-settings');if(settings?.tagName==='DETAILS')settings.open=true;
 let attempted=false;
 button.onclick=async()=>{
  if(attempted||!analyticsCheckMode())return;
  let config;
  try{
   config=read(CONFIG);
   if(busy||!validDeviceConfig(config)||!sameConnection(config)){
    result.textContent='기존 운영 연결 확인 후 다시 누르세요. 비밀키를 공유하지 마세요.';return;
   }
  }catch(_){result.textContent='기존 연결 확인 불가 · 조회하지 않음';return;}
  attempted=true;button.disabled=true;result.textContent='조회 중…';
  try{
   const response=await fetch(new URL('/owner/analytics-diagnostic',SYNC_URL).href,{
    method:'GET',headers:{Authorization:'Bearer '+config.token,Accept:'application/json'},
    cache:'no-store',credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',
    signal:AbortSignal.timeout(15000)
   });
   let body=null;
   if(response.ok||response.status===503){try{body=await response.json()}catch(_){}}
   const estimate=response.ok?analyticsEstimate(body):null;
   if(!sameConnection(config)||!analyticsCheckMode()){
    result.textContent='연결 변경 · 결과 폐기';return;
   }
   result.textContent=estimate||(response.status===404?'진단 비활성 또는 미배포 · 조회 불가':
    response.status===401||response.status===403?'인증 확인 필요 · 조회 불가':diagnosticLabel(response.status,body));
  }catch(_){result.textContent='사용량 미확인 · 실행 승인 아님';}
 };
}
function mount(){
 const root=$('dashboard-settings');if(!root)return;
 const panel=document.createElement('details');panel.id='portfolio-sync-panel';panel.className='panel';
 panel.innerHTML='<summary><b>개인 투자기록 자동 동기화 · 노트북 / 휴대폰</b></summary><p class="sub">기존 수량·평단·분배금·개인 설정을 비공개 저장소로 연결합니다. 시세·증권사 연결키는 공유하지 않습니다.</p><label>동기화 Worker 주소<input id="portfolio-sync-url" type="url" placeholder="https://…workers.dev" autocomplete="off"></label><label>동기화 전용 비밀키<input id="portfolio-sync-token" type="password" autocomplete="off" placeholder="32자 이상 · 두 기기 동일"></label><label><input type="checkbox" id="portfolio-sync-remember" style="width:auto"> 이 브라우저에서 연결정보 기억 (개인 기기만)</label><p class="sub">선택하지 않으면 현재 탭 세션에만 인증키를 저장합니다. 브라우저의 세션 복원 기능으로 유지될 수 있으므로 공용 기기에서는 사용 후 연결을 해제하세요. 기억을 선택해도 브라우저 설정에 따라 삭제될 수 있습니다. 투자기록 저장과는 별개입니다.</p><button type="button" id="portfolio-sync-connect">연결</button> <button type="button" id="portfolio-sync-disconnect" class="outline">연결 해제</button><p id="portfolio-sync-status" class="sub" role="status">미연결 · 기기별 기록 유지</p><p class="sub" id="portfolio-sync-quote-status">공통 시세 연결 확인 전</p><p class="sub" id="portfolio-sync-valuation-status">공통 평가가격 확인 전</p><div id="portfolio-sync-choices" hidden><button type="button" id="portfolio-sync-local">이 기기 기록 사용</button> <button type="button" id="portfolio-sync-cloud" class="outline">클라우드 기록 가져오기</button> <button type="button" id="portfolio-sync-backup-local" class="outline" hidden>기기 투자기록 백업</button><p class="sub">최초 연결 또는 동시 수정 시에만 선택합니다. 가져오기 전 기존 기기 기록을 백업합니다.</p></div>';
 root.appendChild(panel);
 mountAnalyticsCheck(panel);
 // Preview can be backed up even when the cloud is offline or no common
 // revision is known; the import still requires the verified shared baseline.
 if(previewOrigin()){
  const backup=$('portfolio-sync-backup-local');panel.appendChild(backup);backup.hidden=false;
 }
 // One migration-only action in the existing connection menu, not a new permanent navigation section.
 if(location.origin==='https://pdk7101.github.io'){
  const input=document.createElement('input');input.type='file';input.accept='.json,application/json';input.hidden=true;
  const button=document.createElement('button');button.type='button';button.className='outline';button.textContent='미리보기 백업 기록 가져오기';
  button.onclick=()=>input.click();
  input.onchange=async()=>{const f=input.files?.[0];input.value='';if(!f)return;if(f.size>2000000)return status('복구 파일 크기 확인 필요');try{await importRecoveryFile(JSON.parse(await f.text()),message=>window.confirm(message));}catch(_){status('복구 파일 형식 확인 필요 · 기록 유지');}};
  panel.append(button,input);
 }
 let c=read(CONFIG);$('portfolio-sync-url').value=(validConnection(c)?c.url:null)||(deviceOrigin()?SYNC_URL:'');if(validConnection(c)){$('portfolio-sync-token').value=c.token;$('portfolio-sync-remember').checked=sessionRaw()===null;status('자동 동기화 연결 확인 중');}
 $('portfolio-sync-connect').onclick=async()=>{
  if(busy)return status('동기화 진행 중 · 완료 후 연결 변경');
  const url=endpoint($('portfolio-sync-url').value),token=$('portfolio-sync-token').value.trim();
  if(!url||token.length<32)return status('정확한 workers.dev 주소 및 32자 이상 전용 비밀키를 입력하세요.');
  try{
   const prev=read(CONFIG),remember=$('portfolio-sync-remember').checked,temporary=sessionRaw()!==null,stored=localStorage.getItem(CONFIG)!==null;
   if(!remember&&stored)return status('저장 연결을 해제한 후 임시 연결을 선택하세요.');
   if(temporary&&stored)return status('다른 탭의 저장 연결 감지 · 연결 해제 후 다시 연결하세요.');
   if(remember){
    // Explicit remember consent permits promotion of the same temporary connection only.
    if(temporary){
     if(!prev||prev.url!==url||prev.token!==token)return status('기존 임시 연결과 동일한 연결정보만 기억할 수 있습니다.');
     const oldBase=localStorage.getItem(BASE),oldStop=localStorage.getItem(DEVICE_KEY),tempBase=sessionStorage.getItem(SESSION_BASE),tempConfig=sessionRaw();
     try{
      if(tempBase===null)localStorage.removeItem(BASE);else localStorage.setItem(BASE,tempBase);
      localStorage.setItem(CONFIG,tempConfig);localStorage.removeItem(DEVICE_KEY);
      if(localStorage.getItem(CONFIG)!==tempConfig)throw Error('persistent_storage_unavailable');
      sessionStorage.removeItem(SESSION_CONFIG);sessionStorage.removeItem(SESSION_BASE);
     }catch(e){
      localStorage.removeItem(CONFIG);
      if(oldBase===null)localStorage.removeItem(BASE);else localStorage.setItem(BASE,oldBase);
      if(oldStop===null)localStorage.removeItem(DEVICE_KEY);else localStorage.setItem(DEVICE_KEY,oldStop);
      sessionStorage.setItem(SESSION_CONFIG,tempConfig);if(tempBase!==null)sessionStorage.setItem(SESSION_BASE,tempBase);
      throw e;
     }
    }else{
     if(!prev||prev.url!==url||prev.token!==token)localStorage.removeItem(BASE);
     save(CONFIG,{url,token});localStorage.removeItem(DEVICE_KEY);
    }
    busy=true;try{const remembered=await rememberDeviceConnection({url,token});deviceBackupWarning=validDeviceConfig({url,token})&&!remembered.ok;}finally{busy=false;}
   }else{
    if(!prev||prev.url!==url||prev.token!==token)sessionStorage.removeItem(SESSION_BASE);
    sessionStorage.setItem(SESSION_CONFIG,JSON.stringify({url,token}));
    sessionRevoked=false;
    if(!sameConnection({url,token}))throw Error('session_storage_unavailable');
    deviceBackupWarning=false;
   }
   previewReadConfig=null;previewConflict=false;previewScope=null;valuationReadScope=null;conflict=false;choices(false);sync();
  }
  catch(_){status('기기 저장 실패 · 기존 기록 유지');}
 };
 $('portfolio-sync-disconnect').onclick=async()=>{if(busy)return status('동기화 진행 중 · 완료 후 해제');if(!window.confirm('이 기기의 저장된 연결정보를 삭제할까요? 투자기록은 유지됩니다.'))return;busy=true;try{if(sessionRaw()!==null&&localStorage.getItem(CONFIG)===null){sessionRevoked=true;sessionStorage.removeItem(SESSION_BASE);sessionStorage.removeItem(SESSION_CONFIG);}else{localStorage.setItem(DEVICE_KEY,'1');const erased=await deviceStore('disconnect');if(deviceOrigin()&&typeof indexedDB!=='undefined'&&!erased.ok){status('별도 연결 저장소 해제 실패 · 다시 시도하세요. 자동 동기화 중단');return;}localStorage.removeItem(CONFIG);localStorage.removeItem(BASE);if(sessionRaw()!==null){sessionRevoked=true;sessionStorage.removeItem(SESSION_BASE);sessionStorage.removeItem(SESSION_CONFIG);}}}catch(_){status('연결 해제 저장 실패 · 다시 확인하세요.');return;}finally{busy=false;}quoteFlags={krx:false,us:false,valuation:false};valuation=null;quoteIdentity=null;previewReadConfig=null;previewConflict=false;previewScope=null;valuationReadScope=null;conflict=false;choices(false);$('portfolio-sync-token').value='';$('portfolio-sync-remember').checked=false;status('연결 해제 · 기기 기록 유지');window.ISA_KR_APP?.renderCards?.();window.ISA_US_APP?.rerender?.();window.ISA_ACCOUNT_SUMMARY?.refresh?.();};
 $('portfolio-sync-local').onclick=()=>sync('local');
 $('portfolio-sync-cloud').onclick=()=>sync('cloud');
 $('portfolio-sync-backup-local').onclick=downloadRecoveryBackup;
 try{const y=sessionStorage.getItem('isa-portfolio-sync-scroll-v1');if(y!==null){sessionStorage.removeItem('isa-portfolio-sync-scroll-v1');window.addEventListener('load',()=>window.scrollTo(0,Number(y)||0),{once:true});}}catch(_){}
 lastSeen=JSON.stringify(snapshot());
 setInterval(()=>{
  if(document.visibilityState==='hidden'||!read(CONFIG))return;
  const now=Date.now(),cur=JSON.stringify(snapshot());
  if(cur!==lastSeen){lastSeen=cur;lastEdit=now}
  if((lastEdit&&now-lastEdit>=3000&&now-checkingAt>=5000)||now-checkingAt>=30000)sync();
 },2000);
 document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')sync()});
 window.addEventListener('online',()=>sync());
 if(c&&!deviceOrigin())sync();
 if(deviceOrigin()){
  busy=true;
  restoreDeviceConnection().then(r=>{deviceBackupWarning=r.backupOk===false||r.state==='unavailable';if(r.state==='disconnected'){localStorage.removeItem(CONFIG);localStorage.removeItem(BASE);$('portfolio-sync-token').value='';status('연결 해제 상태 유지');}else if(r.state==='restored'){const restored=read(CONFIG);$('portfolio-sync-url').value=restored.url;$('portfolio-sync-token').value=restored.token;$('portfolio-sync-remember').checked=true;status('이 기기의 저장된 연결 복구 · 확인 중');}else if(r.state==='missing')status('이 브라우저에 저장된 연결 없음 · 기존 전용 비밀키로 연결 필요');else if(r.state==='session-conflict')status('다른 탭의 저장 연결 감지 · 연결 해제 후 다시 연결하세요');else if(r.state==='unavailable')status('기기 연결 저장소 일시 확인 불가 · 새로고침 후 다시 확인');}).catch(()=>status('기기 연결 저장소 확인 실패')).finally(()=>{busy=false;if(read(CONFIG))sync();});
 }
 
}
mount();
})();

