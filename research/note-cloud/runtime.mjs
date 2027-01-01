// IEUM INVEST — 박정호 / AI assistance 이음.
// Synthetic trusted-server factory; no production provisioning, secret mutation or HTTP initialization.
import {createNoteCrypto,createNoteProvisionCrypto} from './crypto.mjs';
import {createD1NoteStorage} from './d1-storage.mjs';
import {createCloudNoteController} from './controller.mjs';
import {createCloudOwnerBoundary,createProtectedCloudOwnerBoundary} from './owner-boundary.mjs';
const TOKENS=['PORTFOLIO_SYNC_TOKEN','V17_PREVIEW_READ_TOKEN','KRX_QUOTE_TOKEN','US_QUOTE_TOKEN','V17_POSITION_READ_TOKEN','V17_POSITION_WRITE_TOKEN','V17_REGISTRY_WRITE_TOKEN','CF_ANALYTICS_TOKEN'];
function configuration(env,flags){
 if(flags?.syntheticOnly!==true||flags?.sandboxAuthorized!==true||env?.IEUM_NOTE_CLOUD_RESEARCH_ENABLED!=='true'||env.IEUM_NOTE_OWNER_RESEARCH_ENABLED!=='true')throw Error('RESEARCH_ONLY');
 const owner=env.IEUM_NOTE_VAULT_OWNER,hex=env.IEUM_NOTE_VAULT_KEY_HEX,db=env.IEUM_NOTE_DB;
 if(typeof owner!=='string'||!/^[A-Za-z0-9_-]{1,80}$/.test(owner)||typeof hex!=='string'||!/^[a-f0-9]{64}$/.test(hex)||!db||db===env.DB)throw Error('VAULT_CONFIGURATION');
 const raw=Uint8Array.from(hex.match(/../g),v=>parseInt(v,16)),b64=btoa(String.fromCharCode(...raw)),variants=new Set([hex,hex.toUpperCase(),b64,b64.replace(/=+$/,''),b64.replace(/\+/g,'-').replace(/\//g,'_'),b64.replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,''),String.fromCharCode(...raw),new TextDecoder().decode(raw)]);
 if(variants.has(owner)||TOKENS.some(k=>typeof env[k]==='string'&&(env[k]===owner||variants.has(env[k])||/^[0-9a-f]{64}$/i.test(env[k])&&env[k].toLowerCase()===hex))){raw.fill(0);throw Error('VAULT_CONFIGURATION')}
 return {owner,raw,db};
}
async function assemble(env,flags){
 const {owner,raw,db}=configuration(env,flags);
 try{
  const codec=await createNoteCrypto(owner,raw),storage=createD1NoteStorage(db,{owner,syntheticOnly:true});
  return {owner,codec,storage};
 }finally{raw.fill(0)}
}
// Separate offline provisioning path. Ordinary requests never call this function.
export async function provisionSyntheticCloudVault({env,syntheticOnly=false,sandboxAuthorized=false,confirmEmpty=false}={}){
 if(confirmEmpty!==true)throw Error('PROVISION_CONFIRMATION');
 const {owner,raw,db}=configuration(env,{syntheticOnly,sandboxAuthorized});
 try{
  const codec=await createNoteProvisionCrypto(owner,raw),storage=createD1NoteStorage(db,{owner,syntheticOnly:true});
  await storage.provision(await codec.sealOwner({heads:0,revisions:0,bytes:0}));
 }finally{raw.fill(0)}
}
async function openRuntime({env,portfolioWorker,syntheticOnly=false,sandboxAuthorized=false,protection}={}){
 const {storage,codec}=await assemble(env,{syntheticOnly,sandboxAuthorized});
 if(!protection){
 const snapshot=await storage.read();
 const ledger=await codec.open('owner','',snapshot.ledger.generation,snapshot.ledger);
 if(!ledger||!Number.isSafeInteger(ledger.bytes)||ledger.bytes<0||ledger.bytes>1048576||!Number.isSafeInteger(ledger.heads)||ledger.heads<0||ledger.heads>1000||!Number.isSafeInteger(ledger.revisions)||ledger.revisions<0||ledger.revisions>1000)throw Error('VAULT_LEDGER');
 }
 const controller=createCloudNoteController({storage,codec,syntheticOnly:true});
 const options={env,portfolioWorker,controller,syntheticOnly:true};
 const boundary=protection?createProtectedCloudOwnerBoundary({...options,...protection}):createCloudOwnerBoundary(options);
 const boundOwner=env.IEUM_NOTE_VAULT_OWNER,boundKey=env.IEUM_NOTE_VAULT_KEY_HEX,boundDB=env.IEUM_NOTE_DB;
 return Object.freeze({async handle(req){
  try{const c=configuration(env,{syntheticOnly,sandboxAuthorized});c.raw.fill(0);if(c.owner!==boundOwner||env.IEUM_NOTE_VAULT_KEY_HEX!==boundKey||c.db!==boundDB)throw Error('RUNTIME_CHANGED');}
  catch{return new Response(JSON.stringify({status:'WAIT',reason:'VAULT_CONFIGURATION',researchOnly:true,storageAuthorized:false}),{status:503,headers:{'Content-Type':'application/json','Cache-Control':'no-store'}})}
  return boundary.handle(req);
 }});
}


export async function openSyntheticCloudRuntime(options){return openRuntime({...options,protection:undefined})}
// Protected mode delays every D1 read until after owner authentication and usage check.
// Still research-only; no deployment or provider snapshot fetching is enabled here.
export async function openProtectedSyntheticCloudRuntime({readSnapshot,clock,...options}={}){
 if(typeof readSnapshot!=='function')throw Error('FREE_USAGE_SOURCE_REQUIRED');
 return openRuntime({...options,protection:{readSnapshot,clock}});
}
