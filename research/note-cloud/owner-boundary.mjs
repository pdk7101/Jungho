// IEUM INVEST — 박정호 / AI assistance 이음. Synthetic-only cloud request boundary.
// Reuses the actual portfolio worker owner-capabilities authentication in-process.
import {createJournalFreeProtection} from './free-protection.mjs';
import {dispatchTrashRequest} from '../note-trash-request.mjs';
const ORIGIN='https://pdk7101.github.io',PATH='/owner/notes-research',LIMIT=262144;
const OTHER=['V17_PREVIEW_READ_TOKEN','KRX_QUOTE_TOKEN','US_QUOTE_TOKEN','V17_POSITION_READ_TOKEN','V17_POSITION_WRITE_TOKEN','V17_REGISTRY_WRITE_TOKEN','CF_ANALYTICS_TOKEN'];
const secretOf=env=>{const s=env.PORTFOLIO_SYNC_TOKEN;return typeof s==='string'&&s.length>=32&&s.length<=4096&&!OTHER.some(k=>env[k]===s)?s:null};
const reply=(status,body,origin=true)=>new Response(JSON.stringify(body),{status,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Vary':'Origin',...(origin?{'Access-Control-Allow-Origin':ORIGIN}:{})}});
const blocked=(status,origin=true)=>reply(status,{status:'WAIT',reason:'OWNER_NOTE_ACCESS_BLOCKED',researchOnly:true,storageAuthorized:false},origin);
async function parse(request){
 const declared=request.headers.get('Content-Length');if(declared!==null&&(!/^\d+$/.test(declared)||Number(declared)>LIMIT))throw Error('LIMIT');
 if(!request.body)throw Error('BODY');const reader=request.body.getReader(),decoder=new TextDecoder('utf-8',{fatal:true});let n=0,text='';
 try{while(true){const {done,value}=await reader.read();if(done)break;n+=value.length;if(n>LIMIT)throw Error('LIMIT');text+=decoder.decode(value,{stream:true});}return JSON.parse(text+decoder.decode());}
 catch(e){try{await reader.cancel()}catch{}throw e}finally{reader.releaseLock()}
}
export function createCloudOwnerBoundary({syntheticOnly=false,env,portfolioWorker,controller,freeProtection}={}){
 if(syntheticOnly!==true||!env||typeof portfolioWorker?.fetch!=='function'||!controller)throw Error('RESEARCH_ONLY');
 const enabled=()=>env.IEUM_NOTE_OWNER_RESEARCH_ENABLED==='true'&&env.IEUM_NOTE_CLOUD_RESEARCH_ENABLED==='true';
 return Object.freeze({async handle(req){try{
  if(!(req instanceof Request)||req.headers.get('Origin')!==ORIGIN)return blocked(403,false);
  const u=new URL(req.url);if(u.pathname!==PATH||u.search||u.hash)return blocked(404);
  if(!enabled())return blocked(403);
  if(req.method==='OPTIONS'){
   const headers=(req.headers.get('Access-Control-Request-Headers')||'').toLowerCase().split(',').map(s=>s.trim()).filter(Boolean);
   if(req.headers.get('Access-Control-Request-Method')!=='POST'||headers.length!==2||!headers.includes('authorization')||!headers.includes('content-type'))return blocked(403);
   return new Response(null,{status:204,headers:{'Access-Control-Allow-Origin':ORIGIN,'Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Allow-Headers':'Authorization, Content-Type','Vary':'Origin, Access-Control-Request-Method, Access-Control-Request-Headers','Cache-Control':'no-store'}});
  }
  if(req.method!=='POST')return blocked(405);
  const secret=secretOf(env),auth=req.headers.get('Authorization');
  const stable=()=>enabled()&&secretOf(env)===secret;
  if(!secret||!auth?.startsWith('Bearer ')||auth.length>4103)return blocked(401);
  // Stripped environment: no existing real database or quote access.
  const result=await portfolioWorker.fetch(new Request('https://note-auth.invalid/owner/capabilities',{headers:{Origin:ORIGIN,Authorization:auth}}),{PORTFOLIO_SYNC_TOKEN:secret});
  if(result.status!==200||!stable())return blocked(401);
  const caps=await result.json();if(caps?.schema!=='v17-owner-write-capability'||caps.enabled!==false||!stable())return blocked(403);
  if(!/^application\/json(?:\s*;\s*charset=utf-8)?$/i.test(req.headers.get('Content-Type')||''))return blocked(415);
  let body;try{body=await parse(req)}catch(e){return blocked(e.message==='LIMIT'?413:400)}
  if(!stable())return blocked(401);
  const usage=freeProtection?await freeProtection(body):null;
  if(!stable())return blocked(401);
  const freeUsage=usage?{level:usage.level,percent:usage.percent,message:usage.message}:undefined;
  if(usage&&!usage.allowed)return reply(200,{status:'WAIT',reason:'FREE_JOURNAL_HOLD',freeUsage,researchOnly:true,storageAuthorized:false});
  const output=await dispatchTrashRequest(controller,body,{syntheticOnly:true});
  if(!stable())return blocked(401);
  return reply(200,usage?{...output,freeUsage}:output);
 }catch{return blocked(503)}}});
}


// Explicit protected candidate; does not enable a production route or change legacy research callers.
export function createProtectedCloudOwnerBoundary({readSnapshot,clock,...options}={}){
 return createCloudOwnerBoundary({...options,freeProtection:createJournalFreeProtection({readSnapshot,clock})});
}
