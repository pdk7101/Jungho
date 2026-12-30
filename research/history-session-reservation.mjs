// IEUM INVEST — 박정호; AI assistance 이음. Offline planning only.
export function reviewSessionReservations(existing,candidate){
 const locked={dispatchAuthorized:false,providerCalls:0,storageAuthorized:false};
 const wait=reason=>({...locked,status:'WAIT',reason,available:[]});
 function key(r){
 if(!r||typeof r.instrumentId!=='string'||! /^(KR:(KOSPI|KOSDAQ|KRX-ETF):[A-Z0-9]{6}|US:US:[A-Z][A-Z0-9.-]{0,14})$/.test(r.instrumentId)||typeof r.date!=='string'||! /^\d{4}-\d{2}-\d{2}$/.test(r.date))throw Error();
 const d=new Date(r.date+'T00:00:00Z');
 if(!Number.isFinite(+d)||d.toISOString().slice(0,10)!==r.date||[0,6].includes(d.getUTCDay()))throw Error();
 return r.instrumentId+'|'+r.date;
 }
 try{
 if(!Array.isArray(existing)||!Array.isArray(candidate)||existing.length>25200||candidate.length>25200||!candidate.length)return wait('INVALID_SCOPE');
 const occupied=new Set(),seen=new Set(),available=[],overlap=[];
 for(const r of existing){const k=key(r);if(occupied.has(k))return wait('EXISTING_DUPLICATE');occupied.add(k)}
 for(const r of candidate){const k=key(r);if(seen.has(k))return wait('CANDIDATE_DUPLICATE');seen.add(k);(occupied.has(k)?overlap:available).push({instrumentId:r.instrumentId,date:r.date})}
 return {...locked,status:'REVIEW_READY',available,overlap};
 }catch{return wait('INVALID_SESSION')}
}
