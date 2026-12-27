// IEUM INVEST | Owner: 박정호; AI assistant: 이음.
import {ownerHorizonReview} from './owner-horizon-review.mjs';
export function ownerHorizonBatch({scope,records,now,instruments,packets,expectedByMarket,horizon,incomeById}={}){
 const envelope=(status,reason,rows=[])=>({status,reason,rows,analysisReady:false,orders:[]});
 if(scope!=='owner-private'||!Array.isArray(instruments)||!Array.isArray(packets))return envelope('blocked','input');
 if(instruments.some(i=>!i?.id)||new Set(instruments.map(i=>i.id)).size!==instruments.length)return envelope('blocked','registry-ambiguous');
 const rows=instruments.map(instrument=>{
  const matches=packets.filter(p=>p?.instrumentId===instrument.id);
  if(matches.length!==1)return {id:instrument.id,status:'blocked',reason:matches.length?'duplicate-packet':'missing-packet',result:null};
  const r=ownerHorizonReview({scope,records,now,instrument,packet:matches[0],expected:expectedByMarket?.[instrument.market],horizon,incomeEvidence:incomeById?.[instrument.id]});
  return {id:instrument.id,status:r.status,reason:r.reason,result:r.result};
 });
 return envelope('research-only','existing-packets-only',rows);
}
