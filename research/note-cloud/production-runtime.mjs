// IEUM INVEST — 박정호 / AI 보조 이음. Production path is locked unless explicitly configured.
import {reviewProductionVaultConfiguration} from './production-storage-config.mjs';
import {createProductionJournalRoute} from './production-route.mjs';
import {createProductionFreeUsageSource} from './free-usage-source.mjs';
import {createNoteCrypto,createNoteProvisionCrypto} from './crypto.mjs';
import {createProductionD1NoteStorage} from './d1-storage.mjs';
import {createProductionCloudNoteController} from './controller.mjs';

export function createProductionJournalRuntime({env,portfolioWorker,fetchImpl=globalThis.fetch,clock=Date.now}={}){
 const owner=env?.IEUM_NOTE_VAULT_OWNER,key=env?.IEUM_NOTE_VAULT_KEY_HEX,db=env?.DB;
 const account=env?.CF_ANALYTICS_ACCOUNT_ID,token=env?.CF_ANALYTICS_TOKEN,auth=env?.PORTFOLIO_SYNC_TOKEN;
 const ready=()=>reviewProductionVaultConfiguration(env).ready&&env.DB===db&&env.IEUM_NOTE_VAULT_OWNER===owner&&env.IEUM_NOTE_VAULT_KEY_HEX===key&&env.CF_ANALYTICS_ACCOUNT_ID===account&&env.CF_ANALYTICS_TOKEN===token&&env.PORTFOLIO_SYNC_TOKEN===auth;
 let source=null;
 // Usage is checked only after auth; no provider or DB work on disabled configuration.
 async function readSnapshot(){
  if(!ready()){console.warn('IEUM_NOTE_USAGE:CONFIGURATION');return null}
  try{
   source??=createProductionFreeUsageSource(env,{fetchImpl,clock});
   const snapshot=await source.readSnapshot();
   if(!snapshot)console.warn('IEUM_NOTE_USAGE:'+(source.getFailureCode()??'UNKNOWN'));
   return snapshot;
  }catch{console.warn('IEUM_NOTE_USAGE:SOURCE_CONFIGURATION');return null}
 }
 async function withKey(operation){
  if(!ready())throw Error('CONFIGURATION');
  const raw=Uint8Array.from(key.match(/../g),v=>parseInt(v,16));
  try{return await operation(raw)}finally{raw.fill(0)}
 }
 const route=createProductionJournalRoute({env,portfolioWorker,clock,readSnapshot,
  openController:()=>withKey(async raw=>{
   const codec=await createNoteCrypto(owner,raw);
   if(!ready())throw Error('CONFIGURATION_CHANGED');
   return createProductionCloudNoteController({codec,storage:createProductionD1NoteStorage(db,{owner})});
  }),
  provision:()=>withKey(async raw=>{
   const codec=await createNoteProvisionCrypto(owner,raw);
   const box=await codec.sealOwner({bytes:0,heads:0,revisions:0});
   if(!ready()||env.IEUM_NOTE_PROVISION_ENABLED!=='true')throw Error('PROVISION_DISABLED');
   // INSERT only: an existing owner cannot be overwritten. No schema or other table changes.
   await createProductionD1NoteStorage(db,{owner}).provision(box);
  })
 });
 return Object.freeze({handle:request=>route.handle(request)});
}
