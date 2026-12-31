// IEUM INVEST — 박정호 / AI 보조 이음.
// In-process synthetic acceptance only. Not a production endpoint or browser module.
import {DatabaseSync} from 'node:sqlite';
import portfolioWorker from '../private-portfolio-sync-worker.js';
import {openTimedNoteStore} from './timed-note-revision.mjs';
import {openSyntheticNoteSession} from './note-trash-save-boundary.mjs';
import {dispatchTrashRequest} from './note-trash-request.mjs';
import {openResearchOwnerNoteVault} from './note-owner-encrypted-vault.mjs';

const ORIGIN='https://pdk7101.github.io';
const PATH='/owner/notes-research';
const LIMIT=262144;
const FLAGS=Object.freeze({sandboxAuthorized:true,syntheticOnly:true});
const OTHER_TOKENS=['V17_PREVIEW_READ_TOKEN','KRX_QUOTE_TOKEN','US_QUOTE_TOKEN','V17_POSITION_READ_TOKEN','V17_POSITION_WRITE_TOKEN','V17_REGISTRY_WRITE_TOKEN','CF_ANALYTICS_TOKEN'];
const liveSecret=env=>{
 const token=env.PORTFOLIO_SYNC_TOKEN;
 return typeof token==='string'&&token.length>=32&&token.length<=4096&&!OTHER_TOKENS.some(k=>env[k]===token)?token:null;
};
const reply=(status,data,origin=false)=>new Response(JSON.stringify(data),{status,headers:{
 'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Vary':'Origin',
 ...(origin?{'Access-Control-Allow-Origin':ORIGIN}:{})
}});
const blocked=(status,origin=true)=>reply(status,{status:'WAIT',reason:'OWNER_NOTE_ACCESS_BLOCKED',researchOnly:true,storageAuthorized:false},origin);
async function bodyOf(request){
 const advertised=request.headers.get('Content-Length');
 if(advertised!==null&&(!/^\d+$/.test(advertised)||Number(advertised)>LIMIT))return {status:413};
 if(!request.body)return {status:400};
 const reader=request.body.getReader(),decoder=new TextDecoder('utf-8',{fatal:true});
 let size=0,text='';
 try{
  while(true){
   const {done,value}=await reader.read();
   if(done)break;
   size+=value.byteLength;
   if(size>LIMIT){await reader.cancel();return {status:413}}
   text+=decoder.decode(value,{stream:true});
  }
  return {status:200,value:JSON.parse(text+decoder.decode())};
 }catch{try{await reader.cancel()}catch{}return {status:400}}
 finally{reader.releaseLock()}
}
// Private research session: no caller-supplied DB, named disk database, owner ID,
// credentials in body, provider service, or backup endpoints. Separate from demo DB.
export function createResearchOwnerNoteBoundary(options={}){
 return buildBoundary(options);
}
function buildBoundary({syntheticOnly=false,env={}}={},durable=null){
 if(syntheticOnly!==true)throw Error('RESEARCH_ONLY');
 let db=null,session=null,closed=false;
 const enabled=()=>!closed&&env.IEUM_NOTE_OWNER_RESEARCH_ENABLED==='true'&&(!durable||durable.enabled());
 const stable=secret=>enabled()&&liveSecret(env)===secret;
 const getSession=()=>{
  if(!session){
   db=new DatabaseSync(':memory:');
   try{openTimedNoteStore(db,FLAGS);session=openSyntheticNoteSession(db,FLAGS)}
   catch(e){db.close();db=null;throw e}
  }
  return session;
 };
 return Object.freeze({
  close(){closed=true;durable?.close();db?.close();db=null;session=null},
  async handle(request){
   try{
    if(!(request instanceof Request)||request.headers.get('Origin')!==ORIGIN)return blocked(403,false);
    const url=new URL(request.url);
    if(url.pathname!==PATH||url.search||url.hash)return blocked(404);
    if(!enabled())return blocked(403);
    if(request.method==='OPTIONS'){
     const headers=(request.headers.get('Access-Control-Request-Headers')||'').toLowerCase().split(',').map(v=>v.trim()).filter(Boolean);
     if(request.headers.get('Access-Control-Request-Method')!=='POST'||!headers.includes('authorization')||!headers.includes('content-type')||headers.some(v=>!['authorization','content-type'].includes(v)))return blocked(403);
     return new Response(null,{status:204,headers:{'Access-Control-Allow-Origin':ORIGIN,'Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Allow-Headers':'Authorization, Content-Type','Cache-Control':'no-store','Vary':'Origin, Access-Control-Request-Method, Access-Control-Request-Headers'}});
    }
    if(request.method!=='POST')return blocked(405);
    const secret=liveSecret(env),auth=request.headers.get('Authorization');
    if(!secret||typeof auth!=='string'||!auth.startsWith('Bearer ')||auth.length>4103)return blocked(401);
    // Reuse the actual portfolio Worker's owner authentication and origin check.
    // In-process Request only: stripped env prevents any DB/provider service access.
    const check=await portfolioWorker.fetch(new Request('https://note-auth.invalid/owner/capabilities',{
     method:'GET',headers:{Origin:ORIGIN,Authorization:auth}
    }),{PORTFOLIO_SYNC_TOKEN:secret});
    if(check.status!==200||!stable(secret))return blocked(401);
    const capability=await check.json();
    if(capability?.schema!=='v17-owner-write-capability'||capability.enabled!==false||!stable(secret))return blocked(403);
    // Registry/position capability is deliberately false; it grants no note authority.
    if(!/^application\/json(?:\s*;\s*charset=utf-8)?$/i.test(request.headers.get('Content-Type')||''))return blocked(415);
    const parsed=await bodyOf(request);
    if(parsed.status!==200)return blocked(parsed.status);
    // Check current enable flag/token again after asynchronous body read.
    if(!stable(secret))return blocked(401);
    // This controller is synchronous; no await between final check and storage.
    const result=durable?durable.dispatch(parsed.value):dispatchTrashRequest(getSession(),parsed.value,FLAGS);
    return durable&&result?.reason==='VAULT_BLOCKED'?blocked(503):reply(200,result,true);
   }catch{return blocked(503)}
  }
 });
}

// Explicit trusted server-side entry point. Never select storage/owner/key from a request.
// Existing memory-only factory stays separate; durable mode cannot fall back to it.
export function createResearchDurableOwnerNoteBoundary({syntheticOnly=false,sandboxAuthorized=false,env={},db,owner,key,maxBytes}={}){
 if(syntheticOnly!==true||sandboxAuthorized!==true||!(db instanceof DatabaseSync)||db.isTransaction||!db.location()||
    typeof owner!=='string'||!/^[A-Za-z0-9_-]{1,80}$/.test(owner)||!Buffer.isBuffer(key)||key.length!==32||
    (maxBytes!==undefined&&(!Number.isSafeInteger(maxBytes)||maxBytes<1024||maxBytes>1024*1024)))throw Error('DURABLE_NOTE_CONFIGURATION');
 const secret=Buffer.from(key);let vault=null,closed=false;
 // Reject direct credential reuse in common representations, including token rotation.
 // This is a collision guard, not proof of independent key generation.
 const keyMatches=value=>typeof value==='string'&&(
  (value.length===64&&/^[0-9a-f]+$/i.test(value)&&Buffer.from(value,'hex').equals(secret))||
  [secret.toString('base64'),secret.toString('base64').replace(/=+$/,''),secret.toString('base64url'),secret.toString('base64url')+'=',secret.toString('latin1')].includes(value)||
  Buffer.from(value,'utf8').equals(secret));
 const distinct=()=>!keyMatches(owner)&&!['PORTFOLIO_SYNC_TOKEN',...OTHER_TOKENS].some(name=>typeof env[name]==='string'&&(env[name]===owner||keyMatches(env[name])));
 try{if(!distinct())throw Error('DURABLE_NOTE_CONFIGURATION')}
 catch{secret.fill(0);throw Error('DURABLE_NOTE_CONFIGURATION')}
 const storage={
  enabled:()=>!closed&&env.IEUM_NOTE_OWNER_DURABLE_RESEARCH_ENABLED==='true'&&distinct(),
  dispatch(request){
   // Called only after the shared owner gate has checked current authorization.
   // Opening existing storage is lazy, never provisions a missing row or DB schema.
   if(!vault)vault=openResearchOwnerNoteVault(db,{...FLAGS,owner,key:secret,initialize:false,maxBytes});
   return vault.dispatch(request);
  },
  close(){closed=true;vault?.close();vault=null;secret.fill(0)}
 };
 return buildBoundary({syntheticOnly,env},storage);
}
