// Source provenance captured only at the existing direct KRX dynamic fetch.
// No inference of finalized regular session or corporate-action basis.
import {authorized} from './kr-mobile-candidate-worker-v17.mjs';
import {canonicalSymbols,validDay} from './kr-mobile-symbol-registry-v17.mjs';
import {bridgeSecret} from './kr-mobile-registry-bridge-v17.mjs';
import {referenceBar,BAR_FIELDS} from './kr-mobile-cache-reference-v17.mjs';
export const PROOF_PATH='/internal/kr-collector-evidence';
export const PROOF_SCHEMA='v17-krx-direct-evidence-1';
const MARKETS={'KRX-ETF':'etp/etf_bydd_trd',KOSPI:'sto/stk_bydd_trd',KOSDAQ:'sto/ksq_bydd_trd'};
const today=t=>new Date(+t+9*3600000).toISOString().slice(0,10).replaceAll('-','');
const digest=async s=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))),b=>b.toString(16).padStart(2,'0')).join('');
const number=v=>{if(typeof v!=='string'&&typeof v!=='number')throw Error('number');if(!/^\d+(?:\.\d+)?$/.test(String(v).replaceAll(',','')))throw Error('number');return Number(String(v).replaceAll(',',''));};
const code=v=>String(v??'').trim().toUpperCase().replace(/^A(?=[0-9A-Z]{6}$)/,'');
const reply=(status,body)=>new Response(JSON.stringify(body),{status,headers:{'Content-Type':'application/json','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
export async function captureKRXEvidence({group,date,body,fetchedAt,url}){
 if(!Object.hasOwn(MARKETS,group.venue)||url!=='https://data-dbg.krx.co.kr/svc/apis/'+MARKETS[group.venue]+'?basDd='+date||!validDay(date)||date>=today(fetchedAt)||!Array.isArray(body?.OutBlock_1))return [];
 const requested=new Set(group.codes),map=new Map(),ambiguous=new Set();
 for(const r of body.OutBlock_1){
  const matches=[...new Set([r.ISU_SRT_CD,r.ISU_CD,r.ISU_SHORT_CD,r.SRT_CD].map(code).filter(x=>requested.has(x)))];
  if(matches.length!==1){for(const s of matches)ambiguous.add(s);continue;}
  const symbol=matches[0];
  if(String(r.BAS_DD??'').replaceAll('-','')!==date)continue;
  try{
   const b=referenceBar({symbol,date,open:number(r.TDD_OPNPRC),high:number(r.TDD_HGPRC),low:number(r.TDD_LWPRC),close:number(r.TDD_CLSPRC),volume:number(r.ACC_TRDVOL)},date,[symbol]);
   if(map.has(symbol)){ambiguous.add(symbol);continue;}
   const fields={BAS_DD:String(r.BAS_DD),symbol,TDD_OPNPRC:String(r.TDD_OPNPRC),TDD_HGPRC:String(r.TDD_HGPRC),TDD_LWPRC:String(r.TDD_LWPRC),TDD_CLSPRC:String(r.TDD_CLSPRC),ACC_TRDVOL:String(r.ACC_TRDVOL)};
   map.set(symbol,{schema:PROOF_SCHEMA,provider:'KRX_OPEN_API',market:group.venue,endpoint:MARKETS[group.venue],fetchedAt:fetchedAt.toISOString(),sourceFieldsHash:await digest(JSON.stringify(fields)),bar:b,regularSessionConfirmed:false,priceBasisConfirmed:false});
  }catch{ambiguous.add(symbol);}
 }
 return [...map].filter(([s])=>!ambiguous.has(s)).map(([,v])=>v);
}
function validateProof(p,now){
 if(!p||Object.keys(p).length!==9||p.schema!==PROOF_SCHEMA||p.provider!=='KRX_OPEN_API'||!Object.hasOwn(MARKETS,p.market)||p.endpoint!==MARKETS[p.market]||p.regularSessionConfirmed!==false||p.priceBasisConfirmed!==false||typeof p.sourceFieldsHash!=='string'||!/^[0-9a-f]{64}$/.test(p.sourceFieldsHash))throw Error('proof_schema');
 const at=new Date(p.fetchedAt),b=p.bar;
 if(typeof p.fetchedAt!=='string'||!Number.isFinite(+at)||+at>+now||!validDay(b?.date)||b.date>=today(at)||!/^[0-9A-Z]{6}$/.test(b.symbol))throw Error('proof_date');
 return referenceBar(b,b.date,[b.symbol]);
}
export const SQL_CREATE_PROOF='CREATE TABLE IF NOT EXISTS kr_mobile_krx_evidence_v17 (symbol TEXT NOT NULL,trade_date TEXT NOT NULL,payload TEXT NOT NULL,conflicted INTEGER NOT NULL DEFAULT 0,PRIMARY KEY(symbol,trade_date))';
const SELECT='SELECT payload,conflicted FROM kr_mobile_krx_evidence_v17 WHERE symbol=? AND trade_date=?';
export async function storeKRXEvidence(db,proofs,plan,now=new Date()){
 if(!Array.isArray(proofs)||proofs.length>300)throw Error('proof_batch');
 const expected=new Set(plan.instruments.map(i=>i.venue+':'+i.symbol));
 let stored=0,conflicts=0;
 for(const p of proofs){
  const b=validateProof(p,now);
  if(!expected.has(p.market+':'+b.symbol))throw Error('proof_membership');
  await db.prepare('INSERT INTO kr_mobile_krx_evidence_v17(symbol,trade_date,payload) VALUES(?,?,?) ON CONFLICT(symbol,trade_date) DO NOTHING').bind(b.symbol,b.date,JSON.stringify(p)).run();
  const previous=await db.prepare(SELECT).bind(b.symbol,b.date).first();
  if(!previous)throw Error('proof_storage');
  const prior=JSON.parse(previous.payload);
  const old=validateProof(prior,now);
  if(previous.conflicted!==0||prior.market!==p.market||JSON.stringify(old)!==JSON.stringify(b)){
   await db.prepare('UPDATE kr_mobile_krx_evidence_v17 SET conflicted=1 WHERE symbol=? AND trade_date=?').bind(b.symbol,b.date).run();conflicts++;
  }else stored++;
 }
 return {stored,conflicts};
}
export async function serveKRXEvidence(request,env,now=new Date()){
 const u=new URL(request.url);
 if(u.pathname!==PROOF_PATH)return reply(404,{error:'path'});
 if(request.method!=='GET')return reply(405,{error:'method'});
 if(request.headers.has('Origin'))return reply(403,{error:'origin'});
 if(env.KR_COLLECTOR_KRX_EVIDENCE_MODE!=='enabled')return reply(503,{error:'disabled'});
 const secret=bridgeSecret(env);
 if(!secret)return reply(503,{error:'config'});
 if(!await authorized(request,secret))return reply(401,{error:'authorization'});
 let symbols,date=u.searchParams.get('date');
 try{if([...u.searchParams.keys()].length!==2||!validDay(date)||date<'20261222'||date>=today(now))throw Error('date');symbols=canonicalSymbols(u.searchParams.get('symbols')?.split(','));}catch{return reply(400,{error:'request'});}
 try{
  const result=await env.DB.prepare('SELECT symbol,trade_date,payload,conflicted FROM kr_mobile_krx_evidence_v17 WHERE trade_date=? AND symbol IN ('+symbols.map(()=>'?').join(',')+') ORDER BY symbol').bind(date,...symbols).all();
  if(result?.success!==true||!Array.isArray(result.results)||result.results.length>symbols.length)throw Error('db');
  const proofs=[],conflicts=[];
  for(const row of result.results){const p=JSON.parse(row.payload),b=validateProof(p,now);if(b.symbol!==row.symbol||b.date!==date||row.trade_date!==date||!symbols.includes(b.symbol)||![0,1].includes(row.conflicted))throw Error('row');if(row.conflicted)conflicts.push(b.symbol);else proofs.push(p);}
  return reply(200,{schema:PROOF_SCHEMA,date,proofs,conflicts});
 }catch{return reply(503,{error:'evidence_unavailable'});}
}
export function compareKRXEvidence(candidate,ref,now){
 const symbols=candidate.bars.map(b=>b.symbol);
 if(!ref||Object.keys(ref).length!==4||ref.schema!==PROOF_SCHEMA||ref.date!==candidate.date||!Array.isArray(ref.proofs)||!Array.isArray(ref.conflicts)||ref.proofs.length+ref.conflicts.length>symbols.length||new Set(ref.conflicts).size!==ref.conflicts.length||ref.conflicts.some(s=>!symbols.includes(s)))throw Error('evidence_schema');
 const index=new Map();
 for(const p of ref.proofs){const b=validateProof(p,now);if(b.date!==candidate.date||!symbols.includes(b.symbol)||index.has(b.symbol)||ref.conflicts.includes(b.symbol))throw Error('evidence_membership');index.set(b.symbol,b);}
 const missing=[],mismatches=[];let matched=0;
 for(const b of candidate.bars){if(ref.conflicts.includes(b.symbol))continue;const r=index.get(b.symbol);if(!r){missing.push(b.symbol);continue;}const fields=BAR_FIELDS.filter(k=>b[k]!==r[k]);if(fields.length)mismatches.push({symbol:b.symbol,fields});else matched++;}
 return {status:ref.conflicts.length?'source_conflict':mismatches.length?'source_mismatch':missing.length?'source_missing':'source_match_session_unconfirmed',matched,missing,mismatches,conflicts:ref.conflicts,sourceConfirmed:matched===symbols.length,regularSessionConfirmed:false,priceBasisConfirmed:false,signalEligible:false};
}
