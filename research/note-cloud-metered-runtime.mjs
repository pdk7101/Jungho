// IEUM INVEST — 박정호 / AI assistance 이음.
// Trusted isolated runtime with the previously validated D1 result meter.
// No deployment, provision, live request, or quota authorization here.
import {openSyntheticCloudRuntime} from './note-cloud/runtime.mjs';
import {createIsolatedD1Meter} from './note-cloud-provider-meter.mjs';
const blocked=()=>new Response(JSON.stringify({status:'WAIT',reason:'ISOLATED_BINDING_CHANGED',researchOnly:true,storageAuthorized:false}),{status:503,headers:{'Content-Type':'application/json','Cache-Control':'no-store'}});
export async function openMeteredNoteRuntime({env,portfolioWorker,syntheticOnly=false,sandboxAuthorized=false}={}){
 if(syntheticOnly!==true||sandboxAuthorized!==true||!env||typeof env!=='object')throw Error('RESEARCH_ONLY');
 const raw=env.IEUM_NOTE_DB;
 const stable=()=>raw&&env.IEUM_NOTE_DB===raw&&env.DB!==raw;
 if(!stable())throw Error('ISOLATED_BINDING');
 const checked={prepare(sql){if(!stable())throw Error('ISOLATED_BINDING');return raw.prepare(sql)},async batch(stmts){if(!stable())throw Error('ISOLATED_BINDING');return raw.batch(stmts)}};
 const meter=createIsolatedD1Meter(checked,{syntheticOnly:true,sandboxAuthorized:true});
 // Forward live trusted environment changes to existing runtime guards; never mask a DB alias.
 const mapped=new Proxy(Object.create(null),{get(_,key){return key==='IEUM_NOTE_DB'?(stable()?meter.binding:undefined):env[key]}});
 const runtime=await openSyntheticCloudRuntime({env:mapped,portfolioWorker,syntheticOnly:true,sandboxAuthorized:true});
 return Object.freeze({
  async handle(req){if(!stable())return blocked();return runtime.handle(req)},
  // Trusted test caller only. Never add these metrics to the existing HTTP response.
  snapshot(){return meter.snapshot()}
 });
}
