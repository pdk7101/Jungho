// Split-consistent shares and native-currency dividends. No live orders.
export function createDividendLedger({records,withholdingRate=0,currency='USD'}={}){
 if(!['USD','KRW'].includes(currency)||!Array.isArray(records)||!Number.isFinite(withholdingRate)||withholdingRate<0||withholdingRate>1)throw Error('invalid ledger inputs');
 const seen=new Set(),pending=[];
 for(const r of records){
  const key=r.exDate+':'+r.payDate;
  if(!/^\d{8}$/.test(r.exDate)||!/^\d{8}$/.test(r.payDate)||r.payDate<r.exDate||!Number.isFinite(r.perShare)||r.perShare<=0||seen.has(key))throw Error('invalid or duplicate distribution');
  seen.add(key);
 }
 let last='';
 return {advance(date,priorShares,fx){
  if(!/^\d{8}$/.test(date)||date<=last||!Number.isFinite(priorShares)||priorShares<0||!Number.isFinite(fx)||(currency==='KRW'?fx!==1:fx<700||fx>3000))throw Error('invalid session');
  if(records.some(r=>r.exDate>last&&r.exDate<date&&last))throw Error('missing ex-date session');
  for(const r of records.filter(r=>r.exDate===date))pending.push({payDate:r.payDate,native:priorShares*r.perShare*(1-withholdingRate)});
  let paidNative=0;
  for(let i=pending.length-1;i>=0;i--)if(pending[i].payDate<=date){paidNative+=pending[i].native;pending.splice(i,1);}
  last=date;
  return {paidKRW:paidNative*fx,receivableKRW:pending.reduce((s,r)=>s+r.native,0)*fx};
 }};
}
