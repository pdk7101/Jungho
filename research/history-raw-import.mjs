// IEUM INVEST — 박정호 / AI assistance 이음. Research only.
export function importRawHistory({rows,source,sha256}={}){
 const fail=reason=>({status:'WAIT',reason,rows:[],providerCalls:0,orders:[]});
 if(!Array.isArray(rows)||!rows.length||typeof source!=='string'||!source.trim()||!/^[a-f0-9]{64}$/.test(sha256??''))return fail('INPUT');
 const seen=new Set(),out=[];
 for(const r of rows){
  if(!r||!/^[0-9A-Z]{6}$/.test(r.symbol??'')||!/^\d{8}$/.test(r.trade_date??''))return fail('IDENTITY');
  const d=r.trade_date,iso=d.slice(0,4)+'-'+d.slice(4,6)+'-'+d.slice(6),t=Date.parse(iso);
  if(!Number.isFinite(t)||new Date(t).toISOString().slice(0,10)!==iso)return fail('DATE');
  if(![r.open,r.high,r.low,r.close].every(x=>Number.isFinite(x)&&x>0)||r.high<Math.max(r.open,r.close,r.low)||r.low>Math.min(r.open,r.close)||!Number.isSafeInteger(r.volume)||r.volume<0)return fail('OHLCV');
  const key=r.symbol+':'+d;if(seen.has(key))return fail('DUPLICATE');seen.add(key);
  out.push({symbol:r.symbol,trade_date:d,open:r.open,high:r.high,low:r.low,close:r.close,volume:r.volume});
 }
 return {status:'RAW_INVENTORY_READY',rows:out,source,declaredSha256:sha256,hashVerified:false,adjustmentVerified:false,backtestReady:false,providerCalls:0,researchOnly:true,orders:[]};
}
