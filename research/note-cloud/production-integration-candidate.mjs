// IEUM INVEST — 박정호 / AI 보조 이음.
// Integrated release candidate; explicit isolated fixture only, no production binding.
import {reviewProductionVaultConfiguration} from './production-storage-config.mjs';
import {createProductionRouteCandidate} from './production-route.mjs';
import {createSyntheticFreeUsageSource} from './free-usage-source.mjs';
import {createNoteCrypto} from './crypto.mjs';
import {createD1NoteStorage} from './d1-storage.mjs';
import {createCloudNoteController} from './controller.mjs';
export function createIntegratedJournalCandidate({env,fixtureDB,portfolioWorker,fetchImpl,clock=Date.now,syntheticOnly=false,sandboxAuthorized=false}={}){
 if(syntheticOnly!==true||sandboxAuthorized!==true||!fixtureDB||fixtureDB===env?.DB||!env)throw Error('ISOLATED_ONLY');
 const fixtureEnv={...env,DB:fixtureDB};
 if(!reviewProductionVaultConfiguration(fixtureEnv).ready)throw Error('CONFIGURATION');
 const owner=env.IEUM_NOTE_VAULT_OWNER,key=env.IEUM_NOTE_VAULT_KEY_HEX,account=env.CF_ANALYTICS_ACCOUNT_ID,analytics=env.CF_ANALYTICS_TOKEN;
 const usage=createSyntheticFreeUsageSource({accountId:account,analyticsToken:analytics,freePlanConfirmed:true,syntheticOnly:true,sandboxAuthorized:true,fetchImpl,clock});
 const stable=()=>env.IEUM_NOTE_VAULT_OWNER===owner&&env.IEUM_NOTE_VAULT_KEY_HEX===key&&env.CF_ANALYTICS_ACCOUNT_ID===account&&env.CF_ANALYTICS_TOKEN===analytics&&fixtureDB!==env.DB&&reviewProductionVaultConfiguration({...env,DB:fixtureDB}).ready;
 const route=createProductionRouteCandidate({env,portfolioWorker,clock,syntheticOnly:true,readSnapshot:async()=>stable()?usage.readSnapshot():null,openSyntheticController:async()=>{
 if(!stable())throw Error('CONFIG_CHANGED');
 const raw=Uint8Array.from(key.match(/../g),x=>parseInt(x,16));
 try{
 const codec=await createNoteCrypto(owner,raw);
 if(!stable())throw Error('CONFIG_CHANGED');
 return createCloudNoteController({codec,storage:createD1NoteStorage(fixtureDB,{owner,syntheticOnly:true}),syntheticOnly:true});
 }finally{raw.fill(0)}
 }});
 return Object.freeze({handle:request=>route.handle(request)});
}
