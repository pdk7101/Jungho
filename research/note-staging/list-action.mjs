// IEUM INVEST — 박정호 / AI assistance 이음.
// Undeployed research candidate. Existing synthetic fixture only; no provisioning or marker mutation.
import portfolioWorker from '../../private-portfolio-sync-worker.js';
import {openMeteredNoteRuntime} from '../note-cloud-metered-runtime.mjs';
const origin='https://pdk7101.github.io';
const reply=(status,body)=>new Response(JSON.stringify({...body,researchOnly:true,executionAuthorized:false,storageAuthorized:false}),{status,headers:{'Content-Type':'application/json','Cache-Control':'no-store'}});
export default {async fetch(req,env){
 try{
  const url=new URL(req.url);
  if(req.method!=='POST'||url.pathname!=='/ieum-note-stage/list'||url.search||env.IEUM_STAGE_LIST_ENABLED!=='true'||env.IEUM_STAGE_ENABLED!=='false'||env.DB||env.IEUM_NOTE_DB||env.PORTFOLIO_SYNC_TOKEN)return reply(503,{status:'WAIT'});
  const db=env.IEUM_STAGE_DB,key=env.IEUM_STAGE_KEY,token=env.IEUM_STAGE_TOKEN,authorization=req.headers.get('Authorization');
  if(!db||typeof key!=='string'||typeof token!=='string'||!(/^[a-f0-9]{64}$/).test(key)||!(/^[a-f0-9]{64}$/).test(token)||key===token||!authorization||req.body!==null)return reply(503,{status:'WAIT'});
  const auth=await portfolioWorker.fetch(new Request('https://note-auth.invalid/owner/capabilities',{headers:{Origin:origin,Authorization:authorization}}),{PORTFOLIO_SYNC_TOKEN:token});
  if(auth.status!==200)return reply(401,{status:'WAIT'});
  const cap=await auth.json();
  if(cap?.schema!=='v17-owner-write-capability'||cap.enabled!==false)return reply(503,{status:'WAIT'});
  const trusted={IEUM_NOTE_DB:db,IEUM_NOTE_VAULT_OWNER:'ieum-stage-fixture',IEUM_NOTE_VAULT_KEY_HEX:key,PORTFOLIO_SYNC_TOKEN:token,IEUM_NOTE_OWNER_RESEARCH_ENABLED:'true',IEUM_NOTE_CLOUD_RESEARCH_ENABLED:'true'};
  const runtime=await openMeteredNoteRuntime({env:trusted,portfolioWorker,syntheticOnly:true,sandboxAuthorized:true});
  const res=await runtime.handle(new Request('https://note-auth.invalid/owner/notes-research',{method:'POST',headers:{Origin:origin,Authorization:authorization,'Content-Type':'application/json'},body:JSON.stringify({action:'list',args:{}})}));
  const list=await res.json(),metrics=runtime.snapshot();
  if(res.status!==200||list?.status!=='NOTE_LIST_READY'||list.total!==1||list.items?.[0]?.id!=='stage-fixture-only'||metrics.status!=='D1_METADATA_OBSERVED'||metrics.rowsWritten!==0)return reply(503,{status:'WAIT'});
  return reply(200,{status:'STAGING_LIST_OBSERVED',metrics});
 }catch{return reply(503,{status:'WAIT'})}
}};
