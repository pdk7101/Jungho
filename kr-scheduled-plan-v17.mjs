export function krScheduledPlan(payload){
 if(payload?.schema!=='watchlist-v17'||!payload.catalog||!payload.holdings||Object.keys(payload.catalog).length>100||Object.keys(payload.holdings).length>300)throw Error('registry_unconfirmed');
 const seen=new Map();
 for(const [id,h] of Object.entries(payload.holdings)){
  if(h.archived===true)continue;
  const i=payload.catalog[h.instrumentId];
  if(!i||h.archived!==false)throw Error('holding_unconfirmed');
  if(i.market!=='KR')continue;
  if(!['KRX-ETF','KOSPI','KOSDAQ'].includes(i.venue)||!/^[0-9A-Z]{6}$/.test(i.symbol)||h.instrumentId!=='KR:'+i.venue+':'+i.symbol||!['kiwoom-isa','toss-kr'].some(a=>id===a+'|'+h.instrumentId))throw Error('kr_identity_unconfirmed');
  seen.set(h.instrumentId,{venue:i.venue,symbol:i.symbol});
 }
 return {instruments:[...seen.values()]};
}
