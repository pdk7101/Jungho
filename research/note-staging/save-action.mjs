// IEUM INVEST — 박정호 / AI assistance 이음.
// Undeployed research candidate. Fixed synthetic write owner; shared staging DB requires explicit opt-in.
import portfolioWorker from '../../private-portfolio-sync-worker.js';
import {openMeteredNoteRuntime} from '../note-cloud-metered-runtime.mjs';
const origin='https://pdk7101.github.io';
const reply=(status,body)=>new Response(JSON.stringify({...body,researchOnly:true,executionAuthorized:false,storageAuthorized:false}),{status,headers:{'Content-Type':'application/json','Cache-Control':'no-store'}});
export default {async fetch(req,env){
 try{
  const url=new URL(req.url);
  if(req.method!=='POST'||url.pathname!=='/ieum-note-stage/save'||url.search||env.IEUM_STAGE_SAVE_ENABLED!=='true'||env.IEUM_STAGE_ENABLED!=='false'||env.DB||env.IEUM_NOTE_DB||env.PORTFOLIO_SYNC_TOKEN)return reply(503,{status:'WAIT'});
  const requested=req.headers.get('X-IEUM-Stage-Sample');
  if(requested!==null&&env.IEUM_STAGE_SAVE_SAMPLE!==undefined&&requested!==env.IEUM_STAGE_SAVE_SAMPLE)return reply(503,{status:'WAIT'});
  const sample=requested??env.IEUM_STAGE_SAVE_SAMPLE;
  if(!['1','2','3'].includes(sample))return reply(503,{status:'WAIT'});
  const shared=env.IEUM_STAGE_SHARED_FIXTURE_ENABLED==='true';
  if(shared&&env.IEUM_STAGE_WRITE_DB)return reply(503,{status:'WAIT'});
  const db=shared?env.IEUM_STAGE_DB:env.IEUM_STAGE_WRITE_DB,key=env.IEUM_STAGE_KEY,token=env.IEUM_STAGE_TOKEN,authorization=req.headers.get('Authorization');
  if(!db||!env.IEUM_STAGE_DB||(!shared&&db===env.IEUM_STAGE_DB)||typeof key!=='string'||typeof token!=='string'||!(/^[a-f0-9]{64}$/).test(key)||!(/^[a-f0-9]{64}$/).test(token)||key===token||!authorization||req.body!==null)return reply(503,{status:'WAIT'});
  const auth=await portfolioWorker.fetch(new Request('https://note-auth.invalid/owner/capabilities',{headers:{Origin:origin,Authorization:authorization}}),{PORTFOLIO_SYNC_TOKEN:token});
  if(auth.status!==200)return reply(401,{status:'WAIT'});
  const cap=await auth.json();
  if(cap?.schema!=='v17-owner-write-capability'||cap.enabled!==false)return reply(503,{status:'WAIT'});
  const trusted={IEUM_NOTE_DB:db,IEUM_NOTE_VAULT_OWNER:'ieum-stage-write-fixture',IEUM_NOTE_VAULT_KEY_HEX:key,PORTFOLIO_SYNC_TOKEN:token,IEUM_NOTE_OWNER_RESEARCH_ENABLED:'true',IEUM_NOTE_CLOUD_RESEARCH_ENABLED:'true'};
  const runtime=await openMeteredNoteRuntime({env:trusted,portfolioWorker,syntheticOnly:true,sandboxAuthorized:true});
  const res=await runtime.handle(new Request('https://note-auth.invalid/owner/notes-research',{method:'POST',headers:{Origin:origin,Authorization:authorization,'Content-Type':'application/json'},body:JSON.stringify({action:'save',args:{note:{id:'stage-write-fixture-'+sample,title:'Synthetic write fixture',body:'Not actual investment data',createdAt:'2027-01-01T00:00:00.000Z',category:'memo'},expectedRevision:0}})}));
  const saved=await res.json(),metrics=runtime.snapshot();
  if(res.status!==200||saved?.status!=='LOCAL_NOTE_SAVED'||metrics.status!=='D1_METADATA_OBSERVED'||metrics.rowsWritten<=0)return reply(503,{status:'WAIT'});
  return reply(200,{status:'STAGING_SAVE_OBSERVED',sample,metrics});
 }catch{return reply(503,{status:'WAIT'})}
}};
