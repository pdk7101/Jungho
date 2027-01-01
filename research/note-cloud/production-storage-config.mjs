// IEUM INVEST — 박정호 / AI 보조 이음.
// Configuration-only gate. Does not authorize deployment, provision or open D1.
const TOKEN_NAMES=['PORTFOLIO_SYNC_TOKEN','CF_ANALYTICS_TOKEN','V17_PREVIEW_READ_TOKEN','KRX_QUOTE_TOKEN','US_QUOTE_TOKEN','V17_POSITION_READ_TOKEN','V17_POSITION_WRITE_TOKEN','V17_REGISTRY_WRITE_TOKEN','KIWOOM_APP_KEY','KIWOOM_APP_SECRET'];
export function reviewProductionVaultConfiguration(env){
 const denied=()=>Object.freeze({ready:false,storageAuthorized:false});
 if(!env||env.IEUM_NOTE_PRODUCTION_ENABLED!=='true'||env.IEUM_NOTE_STORAGE_ENABLED!=='true'||env.IEUM_NOTE_FREE_PLAN_CONFIRMED!=='true')return denied();
 const owner=env.IEUM_NOTE_VAULT_OWNER,key=env.IEUM_NOTE_VAULT_KEY_HEX;
 if(typeof owner!=='string'||!/^[A-Za-z0-9_-]{1,80}$/.test(owner)||typeof key!=='string'||!/^[a-f0-9]{64}$/.test(key)||!env.DB||typeof env.DB.prepare!=='function'||typeof env.DB.batch!=='function')return denied();
 const raw=Uint8Array.from(key.match(/../g),v=>parseInt(v,16));
 try{
 const b64=btoa(String.fromCharCode(...raw)),url=b64.replace(/\+/g,'-').replace(/\//g,'_');
 const variants=new Set([key,key.toUpperCase(),b64,b64.replace(/=+$/,''),url,url.replace(/=+$/,''),String.fromCharCode(...raw),new TextDecoder().decode(raw)]);
 if(variants.has(owner)||TOKEN_NAMES.some(n=>typeof env[n]==='string'&&(env[n]===owner||variants.has(env[n])||env[n].toLowerCase()===key)))return denied();
 return Object.freeze({ready:true,storageAuthorized:false});
 }finally{raw.fill(0)}
}
