/* Independent, opt-in sync of explicit private portfolio records.
 * Never synchronize provider keys, brokerage tokens, price caches or derived totals. */
(function(){
'use strict';
const KEYS=['isa-private-positions-v1','isa-private-toss-domestic-holdings-v1','isa-us-holdings-v1','isa-user-portfolio-snapshot-v1','isa-private-toss-domestic-snapshot-v1','isa-us-distributions-krw-v1','isa-kr-distribution-ledger-v1','isa-kr-distribution-baselines-v1','isa-account-dividend-totals-v1','isa-account-totals-v1','isa-account-calculation-mode-v1','isa-rules','isa-us-signal-limits-v1','isa-sol-distributions-v1','isa-sol-dist-edit-v1','isa-unattended-order-plan-v1','isa-unattended-order-status-v1','isa-cony-autobuy-plan-v1'];
const CONFIG='isa-portfolio-sync-config-v1',BASE='isa-portfolio-sync-base-v1',BACKUP='isa-portfolio-sync-backup-v1',FIRST='isa-portfolio-sync-initial-backup-v1';
const $=id=>document.getElementById(id);
const read=k=>{try{return JSON.parse(localStorage.getItem(k)||'null')}catch(_){return null}};
const save=(k,v)=>localStorage.setItem(k,JSON.stringify(v));
const snapshot=()=>Object.fromEntries(KEYS.map(k=>[k,localStorage.getItem(k)]));
const equal=(a,b)=>KEYS.every(k=>a?.[k]===b?.[k]);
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
const validDeviceConfig=c=>deviceOrigin()&&c?.url===SYNC_URL&&typeof c.token==='string'&&c.token.length>=32;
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
      if(mode==='remember')store.put(value,'current');
      // Migration must never overwrite a prior explicit disconnect or newer credential.
      if(mode==='migrate'&&result===undefined)store.put(value,'current');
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
 if(!deviceOrigin())return {state:'unsupported'};
 const raw=localStorage.getItem(CONFIG),stopped=localStorage.getItem(DEVICE_KEY),current=read(CONFIG);
 if(stopped==='1')return {state:'disconnected'};
 const saved=await store('read');
 // Never override settings changed while the async lookup was running.
 if(localStorage.getItem(CONFIG)!==raw||localStorage.getItem(DEVICE_KEY)!==stopped)return {state:'changed'};
 if(!saved.ok)return {state:'unavailable'};
 if(saved.value?.disconnected)return {state:'disconnected'};
 if(raw!==null){
  if(validDeviceConfig(current)&&saved.value===undefined)await store('migrate',current);
  return {state:'existing'};
 }
 if(!validDeviceConfig(saved.value))return {state:'missing'};
 // A missing connection may indicate partial site-data loss. Never merge deletions from an old base.
 localStorage.removeItem(BASE);
 save(CONFIG,{url:saved.value.url,token:saved.value.token});
 return {state:'restored'};
}
async function rememberDeviceConnection(config){
 if(!deviceOrigin())return {ok:false};
 const result=await deviceStore(validDeviceConfig(config)?'remember':'disconnect',config);
 try{if(navigator.storage?.persist)void navigator.storage.persist().catch(()=>{});}catch(_){}
 return result;
}
let busy=false,conflict=false,lastSeen=null,lastEdit=0,checkingAt=0;
let quoteFlags={krx:false,us:false,valuation:false},quoteIdentity=null;
function quoteConnection(kind){
 const c=read(CONFIG),b=read(BASE);
 if(read(DEVICE_KEY)===1||!quoteFlags[kind]||!c||!b||c.url!==b.url||b.revision<1||
  quoteIdentity!==c.url||!endpoint(c.url)||typeof c.token!=='string'||c.token.length<32)return null;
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
  valuation=data;
  try{save(VAL_CACHE,{url:read(CONFIG).url,data})}catch(_){}
  if(label)label.textContent='공통 평가가격 · 국내 '+Object.keys(data.kr).length+'/10 · 미국 '+Object.keys(data.us).length+'/5 · 동일 환율';
 }catch(_){if(label)label.textContent='공통 평가가격 조회 실패 · 마지막 공통 가격 유지';}
 finally{
  valuationBusy=false;
  window.ISA_KR_APP?.renderCards?.();window.ISA_US_APP?.rerender?.();window.ISA_ACCOUNT_SUMMARY?.refresh?.();
 }
}
window.ISA_SHARED_QUOTES={connection:quoteConnection,valuationEnabled,valuationPrice,valuationData,refreshValuation};
function setQuoteCapabilities(config,result){
 const next={krx:result?.quoteCapabilities?.krx===true,us:result?.quoteCapabilities?.us===true,valuation:result?.quoteCapabilities?.valuation===true};
 const changed=quoteIdentity!==config.url||next.krx!==quoteFlags.krx||next.us!==quoteFlags.us||next.valuation!==quoteFlags.valuation;
 if(quoteIdentity!==config.url)valuation=null;
 quoteFlags=next;quoteIdentity=config.url;
 const label=$('portfolio-sync-quote-status');
 if(label)label.textContent='공통 시세: 국내 '+(next.krx?'설정됨':'미설정')+' · 미국 '+(next.us?'설정됨':'미설정');
 return changed;
}

function status(message){if($('portfolio-sync-status'))$('portfolio-sync-status').textContent=message;}
function choices(show,initial=false){
 $('portfolio-sync-choices').hidden=!show;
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
async function sync(choice=null){
 const config=read(CONFIG);
 if(read(DEVICE_KEY)===1||!config||busy||document.visibilityState==='hidden'||editing())return;
 if(conflict&&!choice)return;
 if(!endpoint(config.url)||typeof config.token!=='string'||config.token.length<32)return status('연결 설정을 확인하세요.');
 busy=true;checkingAt=Date.now();
 try{
  const original=snapshot(),base=read(BASE),server=await api(config,'GET');
  if(!sameConnection(config))return status('연결 설정 변경 감지 · 다시 확인합니다');
  if(!equal(snapshot(),original)||editing())return status('입력 중 · 저장 후 자동 동기화');
  if(!valid(original))throw Error('기기 기록 형식 확인 필요 · 변경하지 않았습니다');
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
  const currentBase=read(BASE);
  if(currentBase?.url===config.url&&Number.isSafeInteger(currentBase.revision)&&currentBase.revision>final.revision)return status('다른 탭의 최신 동기화 유지 · 다시 확인합니다');
  const nextBase={url:config.url,revision:final.revision,data:final.data};
  // If browser storage is full, stop before changing editor records.
  const oldBase=localStorage.getItem(BASE);
  save(BASE,nextBase);
  let changed;
  try{changed=apply(final.data,original,initial);}
  catch(e){try{if(oldBase===null)localStorage.removeItem(BASE);else localStorage.setItem(BASE,oldBase)}catch(_){}throw e;}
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
function sameConnection(config){const c=read(CONFIG);return read(DEVICE_KEY)!==1&&c?.url===config.url&&c?.token===config.token;}
// Temporary owner-only recovery UI, expires with the existing server route.
const KR_RECOVERY_START=Date.parse('2026-12-02T15:00:00Z');
const KR_RECOVERY_END=Date.parse('2026-12-03T07:30:00Z');
const krRecoveryAvailable=now=>location.origin==='https://pdk7101.github.io'&&now>=KR_RECOVERY_START&&now<KR_RECOVERY_END;
let krRecoveryBusy=false;
async function requestKRRecovery(now=Date.now(),fetchImpl=fetch){
 if(!krRecoveryAvailable(now))return {state:'closed'};
 if(krRecoveryBusy||busy||conflict)return {state:'busy'};
 const config=read(CONFIG),b=read(BASE);
 if(!validDeviceConfig(config)||!sameConnection(config)||b?.url!==SYNC_URL||!Number.isSafeInteger(b.revision)||b.revision<1||!valid(b.data))return {state:'connection'};
 krRecoveryBusy=true;
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),100000);
 try{
  const response=await fetchImpl('https://jungho-portfolio-sync.pdk7101.workers.dev/maintenance/kr-close-recovery',{method:'POST',headers:{Authorization:'Bearer '+config.token},cache:'no-store',credentials:'omit',redirect:'error',signal:controller.signal});
  const result=await response.json();
  if(!sameConnection(config))return {state:'uncertain'};
  if(response.status===200&&response.ok&&result?.ok===true&&result.date==='20261202'&&result.closes===10&&result.history===6&&result.matched===6)return {state:'complete',alreadyComplete:result.alreadyComplete===true};
  const safeErrors=['recovery_window_closed','existing_collection_authorization_required','newer_cache_preserved','exact_close_or_ohlcv_incomplete','existing_close_conflict','existing_history_conflict','cache_verification_incomplete','recovery_unavailable'];
  return {state:'failed',status:Number.isInteger(response.status)?response.status:0,error:safeErrors.includes(result?.error)?result.error:'unconfirmed'};
 }catch(_){return {state:'uncertain'};}
 finally{clearTimeout(timer);krRecoveryBusy=false;}
}
function mountKRRecovery(panel){
 if(!krRecoveryAvailable(Date.now()))return;
 const section=document.createElement('div');section.className='panel';
 const button=document.createElement('button');button.type='button';button.textContent='12월 2일 국내 일봉 복구 (1회)';
 const label=document.createElement('p');label.className='sub';label.setAttribute('role','status');label.textContent='V17 저장용 종가 10종목·일봉 6종목 복구 전용. 투자기록·주문 변경 없음. 오늘 16:30까지.';
 section.appendChild(button);section.appendChild(label);panel.appendChild(section);
 button.onclick=async()=>{
  if(!window.confirm('12월 2일 공식 종가·일봉을 검증하여 V17 저장 자료를 복구할까요? 투자기록이나 주문은 변경하지 않습니다.'))return;
  button.disabled=true;label.textContent='복구 요청 실행 중 · 같은 요청을 반복하지 마세요.';
  const r=await requestKRRecovery();
  if(r.state==='complete')label.textContent=(r.alreadyComplete?'기존 저장 완료 확인':'복구 완료')+' · 20261202 · 종가 10/10 · 일봉 6/6 · 일치 6/6';
  else if(r.state==='closed')label.textContent='복구 가능 시간이 종료되었습니다.';
  else if(r.state==='connection'||r.state==='busy'){label.textContent='기존 운영 연결 및 동기화 완료 확인 후 실행하세요.';button.disabled=false;}
  else if(r.state==='failed')label.textContent='복구 미확인 · HTTP '+r.status+' · '+r.error+' · 결과 확인 전 반복 실행 금지';
  else label.textContent='응답 확인 불가 · 저장 여부 확인 전 반복 실행 금지';
 };
}

function mount(){
 const root=$('dashboard-settings');if(!root)return;
 const panel=document.createElement('details');panel.id='portfolio-sync-panel';panel.className='panel';
 panel.innerHTML='<summary><b>개인 투자기록 자동 동기화 · 노트북 / 휴대폰</b></summary><p class="sub">기존 수량·평단·분배금·개인 설정을 비공개 저장소로 연결합니다. 시세·증권사 연결키는 공유하지 않습니다.</p><label>동기화 Worker 주소<input id="portfolio-sync-url" type="url" placeholder="https://…workers.dev" autocomplete="off"></label><label>동기화 전용 비밀키<input id="portfolio-sync-token" type="password" autocomplete="off" placeholder="32자 이상 · 두 기기 동일"></label><button type="button" id="portfolio-sync-connect">연결</button> <button type="button" id="portfolio-sync-disconnect" class="outline">연결 해제</button><p id="portfolio-sync-status" class="sub" role="status">미연결 · 기기별 기록 유지</p><p class="sub" id="portfolio-sync-quote-status">공통 시세 연결 확인 전</p><p class="sub" id="portfolio-sync-valuation-status">공통 평가가격 확인 전</p><div id="portfolio-sync-choices" hidden><button type="button" id="portfolio-sync-local">이 기기 기록 사용</button> <button type="button" id="portfolio-sync-cloud" class="outline">클라우드 기록 가져오기</button><p class="sub">최초 연결 또는 동시 수정 시에만 선택합니다. 가져오기 전 기존 기기 기록을 백업합니다.</p></div>';
 root.appendChild(panel);mountKRRecovery(panel);
 let c=read(CONFIG);$('portfolio-sync-url').value=c?.url||(deviceOrigin()?SYNC_URL:'');if(c){$('portfolio-sync-token').value=c.token;status('자동 동기화 연결 확인 중');}
 $('portfolio-sync-connect').onclick=async()=>{
  if(busy)return status('동기화 진행 중 · 완료 후 연결 변경');
  const url=endpoint($('portfolio-sync-url').value),token=$('portfolio-sync-token').value.trim();
  if(!url||token.length<32)return status('정확한 workers.dev 주소 및 32자 이상 전용 비밀키를 입력하세요.');
  try{const prev=read(CONFIG);if(!prev||prev.url!==url||prev.token!==token)localStorage.removeItem(BASE);save(CONFIG,{url,token});localStorage.removeItem(DEVICE_KEY);conflict=false;choices(false);busy=true;try{await rememberDeviceConnection({url,token});}finally{busy=false;}sync();}
  catch(_){status('기기 저장 실패 · 기존 기록 유지');}
 };
 $('portfolio-sync-disconnect').onclick=async()=>{if(busy)return status('동기화 진행 중 · 완료 후 해제');if(!window.confirm('이 기기의 저장된 연결정보를 삭제할까요? 투자기록은 유지됩니다.'))return;busy=true;try{localStorage.setItem(DEVICE_KEY,'1');const erased=await deviceStore('disconnect');if(deviceOrigin()&&typeof indexedDB!=='undefined'&&!erased.ok){status('별도 연결 저장소 해제 실패 · 다시 시도하세요. 자동 동기화 중단');return;}}catch(_){status('연결 해제 저장 실패 · 다시 확인하세요.');return;}finally{busy=false;}localStorage.removeItem(CONFIG);localStorage.removeItem(BASE);quoteFlags={krx:false,us:false,valuation:false};valuation=null;quoteIdentity=null;conflict=false;choices(false);$('portfolio-sync-token').value='';status('연결 해제 · 기기 기록 유지');window.ISA_KR_APP?.renderCards?.();window.ISA_US_APP?.rerender?.();window.ISA_ACCOUNT_SUMMARY?.refresh?.();};
 $('portfolio-sync-local').onclick=()=>sync('local');
 $('portfolio-sync-cloud').onclick=()=>sync('cloud');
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
  restoreDeviceConnection().then(r=>{if(r.state==='disconnected'){localStorage.removeItem(CONFIG);localStorage.removeItem(BASE);$('portfolio-sync-token').value='';status('연결 해제 상태 유지');}else if(r.state==='restored'){const restored=read(CONFIG);$('portfolio-sync-url').value=restored.url;$('portfolio-sync-token').value=restored.token;status('이 기기의 저장된 연결 복구 · 확인 중');}else if(r.state==='missing'||r.state==='unavailable')status('이 브라우저에 저장된 연결 없음 · 기존 전용 비밀키로 연결 필요');}).catch(()=>status('기기 연결 저장소 확인 실패')).finally(()=>{busy=false;if(read(CONFIG))sync();});
 }
 
}
mount();
})();
