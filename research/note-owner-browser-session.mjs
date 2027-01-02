// IEUM INVEST — 박정호 / AI 보조 이음. Loopback synthetic browser candidate only.
const SYNC='https://jungho-portfolio-sync.pdk7101.workers.dev/sync';
const ENDPOINT=new URL('/owner/notes-research',SYNC).href;
const KEYS={config:'isa-portfolio-sync-config-v1',base:'isa-portfolio-sync-base-v1',stop:'isa-portfolio-sync-disconnected-v1'};
const wait=()=>({status:'WAIT',reason:'OWNER_SESSION_LOCKED'});
export function createResearchOwnerBrowserSession({win,syntheticOnly=false,fetchImpl,onLock=()=>{},onUsage=()=>{}}={}){
 // No production execution, default fetch, or caller-selected destination.
 if(syntheticOnly!==true||!win||!/^http:\/\/127\.0\.0\.1:\d+$/.test(win.location.origin)||typeof fetchImpl!=='function')throw Error('LOOPBACK_RESEARCH_ONLY');
 return createSession({win,fetchImpl,onLock,onUsage,endpoint:ENDPOINT,production:false});
}
export function createProductionOwnerBrowserSession({win,onLock=()=>{},onUsage=()=>{},onResume}={}){
 if(win?.location?.origin!=='https://pdk7101.github.io'||win.location.pathname!=='/Jungho/research/note-owner.html'||typeof win.fetch!=='function')throw Error('PRODUCTION_ORIGIN_REQUIRED');
 return createSession({win,fetchImpl:win.fetch.bind(win),onLock,onUsage,endpoint:new URL('/owner/notes',SYNC).href,production:true,onResume});
}
function createSession({win,fetchImpl,onLock,onUsage,endpoint,production,onResume}){
 let state='initial',initial=null,active=null;
 const read=()=>{
  try{
   const bridge=win.ISA_SYNC_CONNECTION;
   if(typeof bridge?.getItem!=='function')return null;
   const item=k=>bridge.getItem(win.localStorage,k);
   const c=JSON.parse(item(KEYS.config)||'null'),b=JSON.parse(item(KEYS.base)||'null');
   if(item(KEYS.stop)==='1'||c?.url!==SYNC||b?.url!==SYNC||!Number.isSafeInteger(b.revision)||b.revision<1||typeof c.token!=='string'||c.token.length<32||c.token.length>4096)return null;
   return c.token;
  }catch{return null}
 };
 let timer;
 const lock=()=>{
  if(state==='locked')return;
  state='locked';initial=null;active?.abort();active=null;
  win.clearInterval(timer);win.removeEventListener('storage',check);win.removeEventListener('focus',check);win.removeEventListener('pagehide',lock);win.document.removeEventListener('visibilitychange',visibility);
  onLock();
 };
 const check=()=>{if(state!=='initial'&&state!=='locked'&&read()!==initial)lock();return state!=='locked'};
 // Normal production pages opt in to a fresh session on foreground return.
 // Background suspension blocks all transport and clears the UI immediately.
 // The existing credential is retained only for an in-memory equality check;
 // any invalid connection, explicit lock or navigation still locks permanently.
 const resumable=production&&typeof onResume==='function';
 const visibility=()=>{
  if(!check())return;
  if(win.document.visibilityState==='hidden'){
   if(state==='suspended')return;
   if(resumable&&['checking','open'].includes(state)){
    state='suspended';const pending=active;active=null;pending?.abort();onLock('background');
   }else lock();
  }else if(state==='suspended'){
   lock();onResume();
  }
 };
 const start=()=>{
  if(state!=='initial')return false;
  initial=read();if(!initial){lock();return false}
  state='checking';
  win.addEventListener('storage',check);win.addEventListener('focus',check);win.addEventListener('pagehide',lock);win.document.addEventListener('visibilitychange',visibility);
  timer=win.setInterval(check,1000);
  if(resumable&&win.document.visibilityState==='hidden'){visibility();return false}
  return true;
 };
 async function provisionOnce(){
  if(!production||state!=='initial'||!start())return wait();
  state='provisioning';
  try{return await send({action:'provision',args:{confirmed:true}})}finally{lock()}
 }
 async function send(request){
  if(resumable&&win.document.visibilityState==='hidden'){visibility();return wait()}
  if(!check()||!['checking','open','provisioning'].includes(state)||active||state==='checking'&&request?.action!=='list')return wait();
  const controller=new AbortController();active=controller;
  const timeout=win.setTimeout(()=>controller.abort(),10000);
  try{
   const r=await fetchImpl(endpoint,{method:'POST',headers:{Authorization:'Bearer '+initial,'Content-Type':'application/json',Accept:'application/json'},body:JSON.stringify(request),credentials:'omit',cache:'no-store',redirect:'error',signal:controller.signal});
   if(active!==controller||!check()||state==='locked')return wait();
   if(r.redirected){lock();return wait()}
   if(r.status!==200){
    if(production&&state==='provisioning'){
     const error=await r.json().catch(()=>null);
     const allowed=['ORIGIN','PATH','DISABLED','AUTH','CONTENT_TYPE','BODY','LIMIT','AUTH_CHANGED','PROVISION_DISABLED','BLOCKED'];
     if(check()&&state==='provisioning'&&error?.status==='WAIT'&&error.researchOnly===false&&error.storageAuthorized===false&&allowed.includes(error.reason))return {status:'WAIT',reason:error.reason};
    }
    lock();return wait();
   }
   const result=await r.json();
   if(active!==controller||!check()||state==='locked')return wait();
   if(!result||typeof result.status!=='string'||production&&result.researchOnly!==false){lock();return wait()}
   if(result.freeUsage&&['normal','warning','readOnly','stopped','unknown'].includes(result.freeUsage.level)){
    onUsage(result.freeUsage.level);
    // A quota hold is not a credential failure. Keep the draft and authenticated session.
    if(result.status==='WAIT'&&result.reason==='FREE_JOURNAL_HOLD')return result;
   }
   if(state==='checking'&&result.status!=='NOTE_LIST_READY'){lock();return wait()}
   if(state==='checking')state='open';
   return result;
  }catch{if(active===controller)lock();return wait()}
  finally{win.clearTimeout(timeout);if(active===controller)active=null}
 }
 return Object.freeze({start,send,lock,...(production?{provisionOnce}:{}),isOpen:()=>check()&&state==='open'});
}

