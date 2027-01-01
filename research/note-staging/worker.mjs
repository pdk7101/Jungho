// IEUM INVEST — 박정호 / AI assistance 이음.
// Disabled-by-default isolated provider acceptance candidate. No market or production bindings.
import portfolioWorker from '../../private-portfolio-sync-worker.js';
import {provisionSyntheticCloudVault} from '../note-cloud/runtime.mjs';
import {openMeteredNoteRuntime} from '../note-cloud-metered-runtime.mjs';
import {createIsolatedD1Meter} from '../note-cloud-provider-meter.mjs';
const stageId='ieum-note-stage-20270101',owner='ieum-stage-fixture';
const origin='https://pdk7101.github.io';
const note={id:'stage-fixture-only',title:'Synthetic staging fixture',body:'Not actual investment data',createdAt:'2027-01-01T00:00:00.000Z',category:'memo'};
const output=(status,body)=>new Response(JSON.stringify(body),{status,headers:{'Content-Type':'application/json','Cache-Control':'no-store'}});
const wait=(reason='STAGE_UNAVAILABLE')=>output(503,{status:'WAIT',reason,researchOnly:true,executionAuthorized:false});
async function emptyBody(req){
 if(req.body===null)return true;
 // Some clients send an explicitly empty POST stream instead of null.
 const reader=req.body.getReader();
 try{
  for(let i=0;i<2;i++){const {done,value}=await reader.read();if(done)return true;if(value?.byteLength)return false}
  return false;
 }finally{try{await reader.cancel()}catch{}reader.releaseLock()}
}
export default {async fetch(req,env){
 let phase='REQUEST';
 try{
  const path=new URL(req.url),preflight=path.pathname==='/ieum-note-stage/preflight';
  if(req.method!=='POST'||(!preflight&&path.pathname!=='/ieum-note-stage/once')||path.search)return wait('REQUEST');
  if(!preflight&&env.IEUM_STAGE_ENABLED!=='true')return wait('DISABLED');
  if(env.DB||env.IEUM_NOTE_DB||env.PORTFOLIO_SYNC_TOKEN)return wait('ISOLATION');
  phase='CONFIG';
  const db=env.IEUM_STAGE_DB,key=env.IEUM_STAGE_KEY,token=env.IEUM_STAGE_TOKEN;
  if(!db||typeof key!=='string'||!(/^[a-f0-9]{64}$/).test(key)||typeof token!=='string'||!(/^[a-f0-9]{64}$/).test(token)||key===token||!req.headers.get('Authorization'))return wait('CONFIG');
  // Reuse the previously verified in-process owner auth, before any DB call.
  phase='AUTH';
  const authorization=req.headers.get('Authorization');
  const auth=await portfolioWorker.fetch(new Request('https://note-auth.invalid/owner/capabilities',{headers:{Origin:origin,Authorization:authorization}}),{PORTFOLIO_SYNC_TOKEN:token});
  if(auth.status!==200)return output(401,{status:'WAIT'});
  const capability=await auth.json();if(capability?.schema!=='v17-owner-write-capability'||capability.enabled!==false)return wait('AUTH');
  phase='BODY';
  if(!await emptyBody(req))return wait('BODY');
  if(preflight)return output(200,{status:'STAGING_PREFLIGHT_READY',enabled:env.IEUM_STAGE_ENABLED==='true',providerCalls:0,researchOnly:true,executionAuthorized:false});
  phase='CLAIM';
  const meter=createIsolatedD1Meter(db,{syntheticOnly:true,sandboxAuthorized:true});
  // The exact marker exists only in the new staging DB. Claim atomically; never auto-retry a partial trial.
  const claim=await meter.binding.batch([meter.binding.prepare('UPDATE ieum_note_stage_marker SET claimed=1 WHERE id=? AND claimed=0').bind(stageId)]);
  if(claim?.length!==1||claim[0]?.success!==true||claim[0].meta?.changes!==1||meter.snapshot().status!=='D1_METADATA_OBSERVED')return wait('CLAIM');
  const trusted={IEUM_NOTE_DB:meter.binding,IEUM_NOTE_VAULT_OWNER:owner,IEUM_NOTE_VAULT_KEY_HEX:key,PORTFOLIO_SYNC_TOKEN:token,IEUM_NOTE_OWNER_RESEARCH_ENABLED:'true',IEUM_NOTE_CLOUD_RESEARCH_ENABLED:'true'};
  const opts={env:trusted,portfolioWorker,syntheticOnly:true,sandboxAuthorized:true};
  // Explicit authenticated one-shot staging acceptance only; never a general journal route.
  phase='PROVISION';
  await provisionSyntheticCloudVault({...opts,confirmEmpty:true});
  phase='OPEN';
  const runtime=await openMeteredNoteRuntime(opts);
  const send=(runtime,action,args)=>runtime.handle(new Request('https://note-auth.invalid/owner/notes-research',{method:'POST',headers:{Origin:origin,Authorization:authorization,'Content-Type':'application/json'},body:JSON.stringify({action,args})}));
  phase='SAVE';
  const saved=await (await send(runtime,'save',{note,expectedRevision:0})).json();
  if(saved?.status!=='LOCAL_NOTE_SAVED')return wait('SAVE');
  phase='READ';
  const independent=await openMeteredNoteRuntime(opts);
  const list=await (await send(independent,'list',{})).json();
  if(list?.status!=='NOTE_LIST_READY'||list.total!==1||list.items?.[0]?.id!==note.id)return wait('READ');
  phase='METRICS';
  const metrics=meter.snapshot();if(metrics.status!=='D1_METADATA_OBSERVED')return wait('METRICS');
  return output(200,{status:'STAGING_FIXTURE_OBSERVED',metrics,researchOnly:true,executionAuthorized:false});
 }catch{return wait(phase)}
}};
