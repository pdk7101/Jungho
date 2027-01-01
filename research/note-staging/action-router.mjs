// IEUM INVEST — 박정호 / AI assistance 이음.
// Undeployed research router. Never reopens the completed one-shot trial.
import legacy from './worker.mjs';
import list from './list-action.mjs';
import save from './save-action.mjs';
const wait=()=>new Response(JSON.stringify({status:'WAIT',researchOnly:true,executionAuthorized:false,storageAuthorized:false}),{status:503,headers:{'Content-Type':'application/json','Cache-Control':'no-store'}});
export default {async fetch(req,env){
 try{
  const url=new URL(req.url);
  if(req.method!=='POST'||url.search||env.IEUM_STAGE_ENABLED!=='false'||env.DB||env.IEUM_NOTE_DB||env.PORTFOLIO_SYNC_TOKEN)return wait();
  if(url.pathname==='/ieum-note-stage/preflight')return legacy.fetch(req,env);
  if(url.pathname==='/ieum-note-stage/list'&&env.IEUM_STAGE_SAVE_ENABLED!=='true')return list.fetch(req,env);
  if(url.pathname==='/ieum-note-stage/save'&&env.IEUM_STAGE_LIST_ENABLED!=='true')return save.fetch(req,env);
  return wait();
 }catch{return wait()}
}};
