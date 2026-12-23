// Server-owned, private symbol revisions. No quantities, balances, or account names sent to collector.
export const MAX_SYMBOLS=20;
const MIN_DATE='20261222',MAX_REVISIONS=128;
const exact=(o,keys)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===keys.length&&keys.every(k=>Object.hasOwn(o,k));
const record=x=>x&&typeof x==='object'&&!Array.isArray(x);
export function validDay(s){
 if(typeof s!=='string'||!/^\d{8}$/.test(s))return false;
 const d=new Date(s.slice(0,4)+'-'+s.slice(4,6)+'-'+s.slice(6)+'T00:00:00Z');
 return Number.isFinite(+d)&&d.toISOString().slice(0,10).replaceAll('-','')===s;
}
export function canonicalSymbols(symbols){
 if(!Array.isArray(symbols)||symbols.length<1||symbols.length>MAX_SYMBOLS||symbols.some(s=>typeof s!=='string'||!/^[0-9A-Z]{6}$/.test(s))||new Set(symbols).size!==symbols.length)throw Error('invalid_symbols');
 return [...symbols].sort();
}
// Reuses the existing V17 watchlist identities. Dedupe exposure across accounts; exclude archived and US.
export function projectKRWatchlist(payload){
 if(payload?.schema!=='watchlist-v17'||!record(payload.catalog)||!record(payload.holdings)||Object.keys(payload.catalog).length>100||Object.keys(payload.holdings).length>300)throw Error('registry_unconfirmed');
 const seen=new Map();
 for(const [id,h] of Object.entries(payload.holdings)){
  if(h?.archived===true)continue;
  if(h?.archived!==false||typeof h.instrumentId!=='string'||!Object.hasOwn(payload.catalog,h.instrumentId))throw Error('holding_unconfirmed');
  const i=payload.catalog[h.instrumentId];
  if(i?.market!=='KR'){if(i?.market==='US')continue;throw Error('market_unconfirmed');}
  if(!['KRX-ETF','KOSPI','KOSDAQ'].includes(i.venue)||typeof i.symbol!=='string'||!/^[0-9A-Z]{6}$/.test(i.symbol)||h.instrumentId!=='KR:'+i.venue+':'+i.symbol||!['kiwoom-isa','toss-kr'].some(a=>id===a+'|'+h.instrumentId))throw Error('kr_identity_unconfirmed');
  if(seen.has(i.symbol)&&seen.get(i.symbol)!==i.venue)throw Error('ambiguous_symbol');
  seen.set(i.symbol,i.venue);
 }
 return canonicalSymbols([...seen.keys()]);
}
async function idFor(effectiveFrom,symbols){
 const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify({effectiveFrom,symbols})));
 return Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('');
}
export async function parseSymbolRegistry(raw){
 if(typeof raw!=='string'||raw.length>65536)throw Error('registry_config');
 const doc=JSON.parse(raw);
 if(!exact(doc,['schema','revisions'])||doc.schema!=='v17-kr-collector-registry-1'||!Array.isArray(doc.revisions)||!doc.revisions.length||doc.revisions.length>MAX_REVISIONS)throw Error('registry_config');
 const revisions=[];let previous='';
 for(const r of doc.revisions){
  if(!exact(r,['effectiveFrom','symbols'])||!validDay(r.effectiveFrom)||r.effectiveFrom<MIN_DATE||r.effectiveFrom<=previous)throw Error('registry_revision');
  const symbols=canonicalSymbols(r.symbols);revisions.push(Object.freeze({effectiveFrom:r.effectiveFrom,symbols:Object.freeze(symbols),registryId:await idFor(r.effectiveFrom,symbols)}));previous=r.effectiveFrom;
 }
 return Object.freeze(revisions);
}
export function registryForDay(revisions,date){
 if(!validDay(date))throw Error('registry_date');
 for(let i=revisions.length-1;i>=0;i--)if(revisions[i].effectiveFrom<=date)return revisions[i];
 return null;
}
