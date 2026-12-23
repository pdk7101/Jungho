// Read-only Korean corporate-action evidence gate. Metadata is a reviewer attestation,
// not an automated verification of the linked document. Never import personal account receipts.
const dateOK=d=>typeof d==='string'&&/^\d{8}$/.test(d)&&Number.isFinite(Date.parse(d.slice(0,4)+'-'+d.slice(4,6)+'-'+d.slice(6)+'T00:00:00Z'))&&new Date(d.slice(0,4)+'-'+d.slice(4,6)+'-'+d.slice(6)+'T00:00:00Z').toISOString().slice(0,10).replaceAll('-','')===d;
const sourceOK=s=>typeof s==='string'&&s.startsWith('https://')&&s.length>8;
function covers(c,id,from,to){
 return c?.instrumentId===id&&c.verified===true&&c.complete===true&&dateOK(c.from)&&dateOK(c.to)&&c.from<=from&&c.to>=to&&dateOK(c.reviewedOn)&&c.reviewedOn>=c.to&&sourceOK(c.source);
}
export function reviewKoreanCorporateEvidence({id,from,to,sessions,evidence}={}){
 const no=reason=>({ready:false,reason,researchOnly:true});
 if(typeof id!=='string'||!/^KR:[0-9A-Z]{6}$/.test(id)||!dateOK(from)||!dateOK(to)||from>to||!Array.isArray(sessions)||!sessions.length||Array.from(sessions).some((d,i)=>!dateOK(d)||d<from||d>to||(i>0&&d<=sessions[i-1])))return no('invalid_scope');
 const {distributions,actions}=evidence||{};
 if(!covers(distributions,id,from,to)||!Array.isArray(distributions.records))return no('distribution_coverage_unverified');
 if(!covers(actions,id,from,to)||!Array.isArray(actions.events))return no('corporate_action_coverage_unverified');
 // Raw whole-share history is not yet suitable for splits, rights, mergers or other capital events.
 if(actions.events.length!==0)return no('capital_action_requires_normalization');
 const records=[],seen=new Set();
 for(const r of distributions.records){
  if(r?.instrumentId!==id||r.status!=='paid_confirmed'||r.verified!==true||!sourceOK(r.exDateSource)||!sourceOK(r.paymentSource)||!dateOK(r.exDate)||!dateOK(r.recordDate)||!dateOK(r.payDate)||r.exDate>r.recordDate||r.recordDate>r.payDate||!Number.isFinite(r.perShare)||r.perShare<=0||r.currency!=='KRW'||r.amountBasis!=='raw_gross')return no('unconfirmed_distribution_record');
  if(r.exDate<from||r.exDate>to||!sessions.includes(r.exDate))return no('distribution_outside_session_scope');
  // Separate events on the same ex-date/pay-date need independent aggregation rules.
  const key=r.exDate+':'+r.payDate;if(seen.has(key))return no('duplicate_or_conflicting_distribution');
  seen.add(key);records.push({exDate:r.exDate,payDate:r.payDate,perShare:r.perShare});
 }
 records.sort((a,b)=>a.exDate.localeCompare(b.exDate)||a.payDate.localeCompare(b.payDate));
 return {ready:true,records,splitFree:true,splitConsistent:true,researchOnly:true,attestationOnly:true};
}
export function requireKoreanCorporateEvidence({dataset,sessions}={}){
 const r=reviewKoreanCorporateEvidence({id:dataset?.id,from:dataset?.from,to:dataset?.to,sessions,evidence:dataset?.corporateEvidence});
 if(!r.ready)throw Error('KR corporate evidence: '+r.reason);
 if(dataset.splitFree!==true||dataset.splitConsistent!==true||!Array.isArray(dataset.records))throw Error('KR corporate evidence: incompatible raw price basis');
 const actual=dataset.records.map(x=>({exDate:x.exDate,payDate:x.payDate,perShare:x.perShare})).sort((a,b)=>a.exDate.localeCompare(b.exDate)||a.payDate.localeCompare(b.payDate));
 if(JSON.stringify(actual)!==JSON.stringify(r.records))throw Error('KR corporate evidence: record mismatch');
 return r;
}
