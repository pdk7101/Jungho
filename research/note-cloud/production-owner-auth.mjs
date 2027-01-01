// IEUM INVEST — 박정호 / AI 보조 이음.
// Undeployed production integration candidate; no storage or provider access.
const ORIGIN='https://pdk7101.github.io';
const OTHER=['V17_PREVIEW_READ_TOKEN','KRX_QUOTE_TOKEN','US_QUOTE_TOKEN','V17_POSITION_READ_TOKEN','V17_POSITION_WRITE_TOKEN','V17_REGISTRY_WRITE_TOKEN','CF_ANALYTICS_TOKEN','IEUM_NOTE_VAULT_KEY_HEX'];
export function createProductionJournalAuth({env,portfolioWorker}={}){
 if(!env||typeof portfolioWorker?.fetch!=='function')throw Error('JOURNAL_AUTH_CONFIGURATION');
 const secret=()=>{const s=env.PORTFOLIO_SYNC_TOKEN;return env.IEUM_NOTE_PRODUCTION_ENABLED==='true'&&typeof s==='string'&&s.length>=32&&s.length<=4096&&!OTHER.some(k=>env[k]===s)?s:null};
 return Object.freeze({async authorize(req){
 try{
 const s=secret(),u=new URL(req.url),auth=req.headers.get('Authorization');
 if(!s||req.method!=='POST'||u.pathname!=='/owner/notes'||u.search||req.headers.get('Origin')!==ORIGIN||!auth?.startsWith('Bearer ')||auth.length>4103)return false;
 const response=await portfolioWorker.fetch(new Request('https://note-auth.invalid/owner/capabilities',{headers:{Origin:ORIGIN,Authorization:auth}}),{PORTFOLIO_SYNC_TOKEN:s});
 if(response.status!==200||secret()!==s)return false;
 const caps=await response.json();
 return caps?.schema==='v17-owner-write-capability'&&caps.enabled===false&&secret()===s;
 }catch{return false}
 }});
}
