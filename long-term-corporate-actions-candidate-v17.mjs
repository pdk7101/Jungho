// Research only; input amounts must be verified RAW (not already split-adjusted).
export function normalizeDividends({symbol,records,amountBasis}={}){
 if(!['SCHD','AGNC','JEPQ','SPYM'].includes(symbol)||amountBasis!=='raw'||!Array.isArray(records))throw Error('unverified dividend basis');
 const out=new Map();
 for(const r of records){
  if(r.verified!==true||!/^\d{8}$/.test(r.exDate)||!/^\d{8}$/.test(r.payDate)||r.payDate<r.exDate||!Number.isFinite(r.perShare)||r.perShare<=0)throw Error('invalid dividend');
  if(r.symbol!==symbol&&!(symbol==='SPYM'&&r.symbol==='SPLG'))throw Error('unexpected ticker');
  const amount=r.perShare/(symbol==='SCHD'&&r.exDate<'20241011'?3:1);
  const key=r.exDate+':'+r.payDate;
  if(out.has(key)&&Math.abs(out.get(key).perShare-amount)>1e-10)throw Error('conflicting dividend');
  out.set(key,{exDate:r.exDate,payDate:r.payDate,perShare:amount,symbol});
 }
 return [...out.values()].sort((a,b)=>a.exDate.localeCompare(b.exDate));
}
