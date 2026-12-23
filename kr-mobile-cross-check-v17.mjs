import {PROOF_PATH,compareKRXEvidence} from './kr-mobile-krx-evidence-v17.mjs';
// Compare against the independent existing daily-history cache; NOT an exchange certification.
import {normalizeCandidate} from './kr-mobile-candidate-worker-v17.mjs';
import {normalizeSymbolBatch} from './kr-mobile-symbol-worker-v17.mjs';
import {registryForRequest,bridgeSecret} from './kr-mobile-registry-bridge-v17.mjs';
import {calendarForRequest} from './kr-mobile-calendar-source-v17.mjs';
import {REFERENCE_PATH,REFERENCE_SCHEMA,BAR_FIELDS,referenceBar} from './kr-mobile-cache-reference-v17.mjs';
export const SQL_CREATE_CHECK='CREATE TABLE IF NOT EXISTS kr_mobile_cross_check_v17 (kind TEXT NOT NULL,trade_date TEXT NOT NULL,checked_at TEXT NOT NULL,status TEXT NOT NULL,evidence TEXT NOT NULL,PRIMARY KEY(kind,trade_date))';
const UPSERT='INSERT INTO kr_mobile_cross_check_v17(kind,trade_date,checked_at,status,evidence) VALUES(?,?,?,?,?) ON CONFLICT(kind,trade_date) DO UPDATE SET checked_at=excluded.checked_at,status=excluded.status,evidence=excluded.evidence WHERE kr_mobile_cross_check_v17.checked_at<excluded.checked_at';
const TABLES={v1:'kr_mobile_candidate_v17',v2:'kr_mobile_candidate_sets_v17'};
const hash=async value=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value))),b=>b.toString(16).padStart(2,'0')).join('');
const clean=()=>({matched:0,missing:[],mismatches:[],referenceHash:null});
export function compareCacheBars(candidate,ref){
 const symbols=candidate.bars.map(b=>b.symbol);
 if(!ref||Object.keys(ref).length!==4||ref.schema!==REFERENCE_SCHEMA||ref.date!==candidate.date||ref.cachedOnly!==true||!Array.isArray(ref.bars)||ref.bars.length>symbols.length)throw Error('reference_schema');
 const index=new Map();
 for(const raw of ref.bars){const b=referenceBar(raw,candidate.date,symbols);if(index.has(b.symbol))throw Error('duplicate');index.set(b.symbol,b);}
 let matched=0;const missing=[],mismatches=[];
 for(const b of candidate.bars){
  const r=index.get(b.symbol);if(!r){missing.push(b.symbol);continue;}
  const fields=BAR_FIELDS.filter(k=>b[k]!==r[k]);
  if(fields.length)mismatches.push({symbol:b.symbol,fields});else matched++;
 }
 return {status:mismatches.length?'cache_mismatch':missing.length?'cache_missing':'cache_match',matched,missing,mismatches,referenceBars:[...index.values()].sort((a,b)=>a.symbol.localeCompare(b.symbol))};
}
async function compareRow(env,kind,row,now,calendar){
 let status='invalid_candidate',details=clean(),candidateHash=null,provenance=null;
 try{
  candidateHash=await hash(row.payload);
  const p=JSON.parse(row.payload),at=new Date(row.received_at);
  if(typeof row.received_at!=='string'||!Number.isFinite(+at)||+at>+now||p.date!==row.trade_date)throw Error('candidate_date');
  if(!Object.hasOwn(calendar.sessions,p.date)){status='calendar_unavailable';throw Error('calendar');}
  let normalized;
  if(kind==='v2'){
   let revisions;try{revisions=await registryForRequest(env,now);}catch{status='registry_unavailable';throw Error('registry');}
   if(p.registryId!==row.registry_id)throw Error('registry_id');
   normalized=normalizeSymbolBatch({schema:p.schema,date:p.date,registryId:p.registryId,bars:p.bars},at,calendar,revisions,true);
  }else normalized=normalizeCandidate({schema:p.schema,date:p.date,bars:p.bars},at,{sameDayEnabled:true,calendar});
  if(JSON.stringify(normalized)!==row.payload)throw Error('candidate_integrity');
  status='reference_unavailable';
  const secret=bridgeSecret(env);
  if(!secret||!env.V17_REGISTRY?.fetch)throw Error('reference_config');
  const query=new URLSearchParams({date:p.date,symbols:p.bars.map(b=>b.symbol).join(',')});
  const r=await env.V17_REGISTRY.fetch(new Request('https://v17-registry.internal'+REFERENCE_PATH+'?'+query,{method:'GET',redirect:'manual',headers:{Authorization:'Bearer '+secret,Accept:'application/json'}}));
  if(!r.ok)throw Error('reference_http');
  const result=compareCacheBars(p,await r.json());
  details={matched:result.matched,missing:result.missing,mismatches:result.mismatches,referenceHash:await hash(JSON.stringify(result.referenceBars))};
  status=result.status;
  if(env.KR_COLLECTOR_PROVENANCE_MODE==='enabled'){
   provenance={status:'source_unavailable',sourceConfirmed:false,regularSessionConfirmed:false,priceBasisConfirmed:false,signalEligible:false};
   try{
    const proof=await env.V17_REGISTRY.fetch(new Request('https://v17-registry.internal'+PROOF_PATH+'?'+query,{method:'GET',redirect:'manual',headers:{Authorization:'Bearer '+secret,Accept:'application/json'}}));
    if(proof.ok)provenance=compareKRXEvidence(p,await proof.json(),now);
   }catch{}
  }
 }catch{}
 const evidence={schema:'v17-kr-cache-cross-check-1',candidateHash,...details,...(provenance?{provenance}:{}),verified:false,signalEligible:false};
 const r=await env.DB.prepare(UPSERT).bind(kind,row.trade_date,now.toISOString(),status,JSON.stringify(evidence)).run();
 if(r?.success===false)throw Error('audit_write');
 return status;
}
export async function runCrossCheck(env,now=new Date(),fetcher=fetch){
 if(env.KR_COLLECTOR_MODE!=='candidate'||env.KR_COLLECTOR_CROSS_CHECK_MODE!=='enabled')return [];
 if(!env.DB||!bridgeSecret(env)||!env.V17_REGISTRY?.fetch)throw Error('audit_config');
 const calendar=await calendarForRequest(env,now,fetcher),today=new Date(+now+9*3600000).toISOString().slice(0,10).replaceAll('-','');
 const kinds=env.KR_COLLECTOR_SYMBOL_MODE==='enabled'?['v1','v2']:['v1'];
 const outcomes=[];
 for(const kind of kinds){
  // At most one eligible batch per schema each run; new rows first, then least recently checked.
  const q='SELECT c.trade_date,c.payload,c.received_at'+(kind==='v2'?',c.registry_id':'')+' FROM '+TABLES[kind]+' c LEFT JOIN kr_mobile_cross_check_v17 a ON a.kind=? AND a.trade_date=c.trade_date WHERE c.trade_date>=? AND c.trade_date<? ORDER BY COALESCE(a.checked_at,\'\'),c.trade_date LIMIT 1';
  const row=await env.DB.prepare(q).bind(kind,'20261222',today).first();
  if(row)outcomes.push({kind,date:row.trade_date,status:await compareRow(env,kind,row,now,calendar)});
 }
 return outcomes;
}
