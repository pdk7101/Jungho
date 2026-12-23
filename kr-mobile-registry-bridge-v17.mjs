// Read-only private projection + isolated collector registry snapshots.
import {authorized} from './kr-mobile-candidate-worker-v17.mjs';
import {canonicalSymbols,projectKRWatchlist,parseSymbolRegistry,validDay} from './kr-mobile-symbol-registry-v17.mjs';
export const INTERNAL_PATH='/internal/kr-collector-symbols';
const SCHEMA='v17-kr-symbol-projection-1';
const DAY=86400000, MAX=4000;
const day=t=>new Date(t+9*3600000).toISOString().slice(0,10).replaceAll('-','');
const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const reply=(status,body)=>new Response(JSON.stringify(body),{status,headers:{'Content-Type':'application/json','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
export function bridgeSecret(env){
 const s=env.KR_COLLECTOR_REGISTRY_READ_TOKEN;
 return typeof s==='string'&&/^[a-f0-9]{64}$/.test(s)&&!['KR_COLLECTOR_TOKEN','PORTFOLIO_SYNC_TOKEN','KRX_QUOTE_TOKEN','US_QUOTE_TOKEN','V17_PREVIEW_READ_TOKEN','V17_REGISTRY_WRITE_TOKEN','V17_POSITION_WRITE_TOKEN','V17_POSITION_READ_TOKEN','KIWOOM_APP_KEY','KIWOOM_APP_SECRET'].some(k=>env[k]===s)?s:null;
}
export async function serveRegistryProjection(request,env,readWatchlist){
 const url=new URL(request.url);
 if(url.pathname!==INTERNAL_PATH||url.search)return reply(404,{error:'path'});
 if(request.method!=='GET')return reply(405,{error:'method'});
 if(request.headers.has('Origin'))return reply(403,{error:'origin'});
 if(env.KR_COLLECTOR_REGISTRY_READ_MODE!=='enabled')return reply(503,{error:'disabled'});
 const s=bridgeSecret(env);
 if(!s)return reply(503,{error:'config'});
 if(!await authorized(request,s))return reply(401,{error:'authorization'});
 try{
  const symbols=projectKRWatchlist(await readWatchlist());
  return reply(200,{schema:SCHEMA,symbols});
 }catch{return reply(503,{error:'registry_unavailable'});}
}
export const SQL_CREATE_REGISTRY='CREATE TABLE IF NOT EXISTS kr_mobile_registry_snapshots_v17 (effective_from TEXT PRIMARY KEY,symbols_json TEXT NOT NULL,checked_at TEXT NOT NULL)';
const SELECT='SELECT effective_from,symbols_json,checked_at FROM kr_mobile_registry_snapshots_v17 ORDER BY effective_from LIMIT 4001';
const INSERT='INSERT INTO kr_mobile_registry_snapshots_v17(effective_from,symbols_json,checked_at) VALUES(?,?,?) ON CONFLICT(effective_from) DO NOTHING';
const LOOKUP='SELECT effective_from,symbols_json,checked_at FROM kr_mobile_registry_snapshots_v17 WHERE effective_from=?';
function checkRow(r){
 if(!validDay(r?.effective_from)||typeof r.checked_at!=='string'||typeof r.symbols_json!=='string')throw Error('registry_row');
 const checked=Date.parse(r.checked_at);
 if(!Number.isFinite(checked)||day(checked+DAY)!==r.effective_from)throw Error('registry_row_date');
 const symbols=canonicalSymbols(JSON.parse(r.symbols_json));
 if(JSON.stringify(symbols)!==r.symbols_json)throw Error('registry_row_symbols');
 return {effectiveFrom:r.effective_from,symbols,checked};
}
export async function syncRegistrySnapshot(env,now=new Date()){
 if(env.KR_COLLECTOR_REGISTRY_MODE!=='service'||env.KR_COLLECTOR_SYMBOL_MODE!=='enabled'||env.KR_COLLECTOR_MODE!=='candidate')return 'disabled';
 const secret=bridgeSecret(env);
 if(!secret||!env.V17_REGISTRY?.fetch||!env.DB||!Number.isFinite(+now))throw Error('registry_config');
 const effective=day(+now+DAY);
 // No historical insertion or replacement; a successful day's snapshot is frozen.
 const existing=await env.DB.prepare(LOOKUP).bind(effective).first();
 if(existing){checkRow(existing);return 'already_checked';}
 const response=await env.V17_REGISTRY.fetch(new Request('https://v17-registry.internal'+INTERNAL_PATH,{method:'GET',redirect:'manual',headers:{Authorization:'Bearer '+secret,Accept:'application/json'}}));
 if(!response.ok)throw Error('registry_source');
 const body=await response.json();
 if(!body||Object.keys(body).length!==2||body.schema!==SCHEMA||!Object.hasOwn(body,'symbols'))throw Error('registry_schema');
 const symbols=canonicalSymbols(body.symbols);
 const result=await env.DB.prepare(INSERT).bind(effective,JSON.stringify(symbols),now.toISOString()).run();
 if(result?.success===false)throw Error('registry_write');
 const saved=checkRow(await env.DB.prepare(LOOKUP).bind(effective).first());
 if(!equal(saved.symbols,symbols))throw Error('registry_conflict');
 return result.meta?.changes===0?'already_checked':'saved';
}
export async function registryForRequest(env,now){
 if(env.KR_COLLECTOR_REGISTRY_MODE===undefined||env.KR_COLLECTOR_REGISTRY_MODE==='static')return parseSymbolRegistry(env.KR_COLLECTOR_SYMBOL_REGISTRY);
 if(env.KR_COLLECTOR_REGISTRY_MODE!=='service')throw Error('registry_mode');
 const r=await env.DB.prepare(SELECT).all();
 if(r?.success!==true||!Array.isArray(r.results)||!r.results.length||r.results.length>MAX)throw Error('registry_unavailable');
 const revisions=[];let prior=null,checked=0,previous='';
 for(const raw of r.results){
  const x=checkRow(raw);
  if(x.effectiveFrom<=previous||x.checked>+now||x.effectiveFrom>day(+now+DAY))throw Error('registry_history');
  if(prior===null||!equal(prior,x.symbols))revisions.push({effectiveFrom:x.effectiveFrom,symbols:x.symbols});
  previous=x.effectiveFrom;prior=x.symbols;checked=x.checked;
 }
 if(+now-checked>36*3600000)throw Error('registry_stale');
 // Service activation must not silently hide rows from the earlier static V2 mode.
 const old=await env.DB.prepare('SELECT trade_date FROM kr_mobile_candidate_sets_v17 WHERE trade_date<? LIMIT 1').bind(revisions[0].effectiveFrom).first();
 if(old)throw Error('registry_migration_required');
 return parseSymbolRegistry(JSON.stringify({schema:'v17-kr-collector-registry-1',revisions}));
}
