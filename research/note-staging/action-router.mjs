// IEUM INVEST — 박정호 / AI assistance 이음.
// Undeployed research router. Never reopens the completed one-shot trial.
import legacy from './worker.mjs';
import list from './list-action.mjs';
import save from './save-action.mjs';
import provision from './provision-action.mjs';
const wait=()=>new Response(JSON.stringify({status:'WAIT',researchOnly:true,executionAuthorized:false,storageAuthorized:false}),{status:503,headers:{'Content-Type':'application/json','Cache-Control':'no-store'}});
// Same bounded empty-stream check as the verified legacy worker.
async function normalizeEmptyPost(req){
 if(req.body===null)return req;
 const reader=req.body.getReader();
 try{
  for(let i=0;i<2;i++){
   const {done,value}=await reader.read();
   if(done)return new Request(req.url,{method:'POST',headers:req.headers});
   if(value?.byteLength)return null;
  }
  return null;
 }finally{try{await reader.cancel()}catch{}reader.releaseLock()}
}
export default {async fetch(req,env){
 try{
  const url=new URL(req.url);
  if(req.method!=='POST'||url.search||env.IEUM_STAGE_ENABLED!=='false'||env.DB||env.IEUM_NOTE_DB||env.PORTFOLIO_SYNC_TOKEN)return wait();
  if(url.pathname==='/ieum-note-stage/preflight')return legacy.fetch(req,env);
  const active=['IEUM_STAGE_LIST_ENABLED','IEUM_STAGE_SAVE_ENABLED','IEUM_STAGE_PROVISION_ENABLED'].filter(k=>env[k]==='true');
  if(env.IEUM_STAGE_OPTIMIZED_PROVISION_ENABLED==='true'){
   if(active.length!==0||env.IEUM_STAGE_ACTIONS_ENABLED!=='false'||env.IEUM_STAGE_SHARED_FIXTURE_ENABLED!=='true'||env.IEUM_STAGE_WRITE_DB||env.IEUM_STAGE_SAVE_SAMPLE!==undefined||url.pathname!=='/ieum-note-stage/provision')return wait();
   const normalized=await normalizeEmptyPost(req);
   if(!normalized)return wait();
   return provision.fetch(normalized,{...env,IEUM_STAGE_PROVISION_ENABLED:'true'});
  }
  if(env.IEUM_STAGE_ACTIONS_ENABLED==='true'){
   if(active.length!==0||env.IEUM_STAGE_SHARED_FIXTURE_ENABLED!=='true'||env.IEUM_STAGE_WRITE_DB||env.IEUM_STAGE_SAVE_SAMPLE!==undefined)return wait();
   const routes={'/ieum-note-stage/provision':[provision,'IEUM_STAGE_PROVISION_ENABLED'],'/ieum-note-stage/save':[save,'IEUM_STAGE_SAVE_ENABLED'],'/ieum-note-stage/list':[list,'IEUM_STAGE_LIST_ENABLED']};
   const route=Object.hasOwn(routes,url.pathname)?routes[url.pathname]:null;
   if(!route)return wait();
   const normalized=await normalizeEmptyPost(req);
   if(!normalized)return wait();
   return route[0].fetch(normalized,{...env,[route[1]]:'true'});
  }
  if(active.length!==1)return wait();
  if(url.pathname==='/ieum-note-stage/provision'&&active[0]==='IEUM_STAGE_PROVISION_ENABLED')return provision.fetch(req,env);
  if(url.pathname==='/ieum-note-stage/list'&&env.IEUM_STAGE_SAVE_ENABLED!=='true')return list.fetch(req,env);
  if(url.pathname==='/ieum-note-stage/save'&&env.IEUM_STAGE_LIST_ENABLED!=='true')return save.fetch(req,env);
  return wait();
 }catch{return wait()}
}};
