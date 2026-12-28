// IEUM INVEST — 박정호 / AI assistance 이음. Research only.
export function adjustmentGate({inventory,evidence}={}){
 const fail=reason=>({status:'WAIT',reason,backtestReady:false,orders:[]});
 if(inventory?.status!=='RAW_INVENTORY_READY'||inventory.hashVerified!==true||!Array.isArray(inventory.rows)||!inventory.rows.length)return fail('INVENTORY');
 if(!Array.isArray(evidence))return fail('EVIDENCE');
 const map=new Map();
 for(const e of evidence){
  if(!e||e.verified!==true||!['split-only','total-return'].includes(e.basis)||typeof e.source!=='string'||!e.source.trim()||!Number.isFinite(e.adjustedClose)||e.adjustedClose<=0||e.corporateActionsVerified!==true)return fail('PROVENANCE');
  const k=e.symbol+':'+e.trade_date;if(map.has(k))return fail('DUPLICATE');map.set(k,e);
 }
 const basis=new Map();
 for(const r of inventory.rows){const e=map.get(r.symbol+':'+r.trade_date);if(!e||e.rawClose!==r.close)return fail('COVERAGE');if(basis.has(r.symbol)&&basis.get(r.symbol)!==e.basis)return fail('MIXED_BASIS');basis.set(r.symbol,e.basis);}
 if(map.size!==inventory.rows.length)return fail('COVERAGE');
 return {status:'ADJUSTMENT_EVIDENCE_READY',count:map.size,backtestReady:false,pointInTimeRequired:true,researchOnly:true,orders:[]};
}
