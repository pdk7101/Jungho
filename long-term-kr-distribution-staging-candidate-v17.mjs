// Staging only: matching a public notice to third-party reports never certifies payment or full event coverage.
const dateOK=d=>typeof d==='string'&&/^\d{8}$/.test(d)&&!isNaN(Date.parse(d.slice(0,4)+'-'+d.slice(4,6)+'-'+d.slice(6)))&&new Date(d.slice(0,4)+'-'+d.slice(4,6)+'-'+d.slice(6)).toISOString().slice(0,10).replaceAll('-','')===d;
const idOK=s=>typeof s==='string'&&/^KR:[0-9A-Z]{6}$/.test(s);
const https=s=>typeof s==='string'&&s.startsWith('https://')&&s.length>8;
const key=r=>r.instrumentId+'|'+r.recordDate;
const amountOK=x=>Number.isFinite(x)&&x>0;
const common=r=>r&&idOK(r.instrumentId)&&dateOK(r.recordDate)&&https(r.source);
function group(rows,validator){
 if(!Array.isArray(rows)||Array.from(rows).some(r=>!common(r)||!validator(r)))throw Error('invalid staged evidence');
 const m=new Map();
 for(const r of rows){const k=key(r);if(!m.has(k))m.set(k,[]);m.get(k).push(r);}
 return m;
}
export function reconcileKRDistributionReports({notices,paymentReports,exDateReports,from,to}={}){
 if(!dateOK(from)||!dateOK(to)||from>to)throw Error('invalid review window');
 const n=group(notices,r=>r.source.startsWith('https://kind.krx.co.kr/')&&dateOK(r.scheduledPayDate)&&r.scheduledPayDate>=r.recordDate&&amountOK(r.perShare)&&r.currency==='KRW'&&r.amountBasis==='raw_gross');
 const p=group(paymentReports,r=>r.sourceType==='secondary_report'&&dateOK(r.payDate)&&r.payDate>=r.recordDate&&amountOK(r.perShare)&&r.currency==='KRW');
 const e=group(exDateReports,r=>r.sourceType==='secondary_report'&&dateOK(r.exDate)&&r.exDate<=r.recordDate);
 const rows=[];
 for(const k of new Set([...n.keys(),...p.keys(),...e.keys()])){
  const ns=n.get(k)||[],ps=p.get(k)||[],es=e.get(k)||[];
  const {instrumentId,recordDate}=ns[0]||ps[0]||es[0];
  if(recordDate<from||recordDate>to)continue;
  const notice=ns[0], payment=ps[0],ex=es[0];
  const conflict=ns.some(x=>x.perShare!==notice.perShare||x.scheduledPayDate!==notice.scheduledPayDate)||ps.some(x=>x.perShare!==payment.perShare||x.payDate!==payment.payDate)||es.some(x=>x.exDate!==ex.exDate)||!!(notice&&payment&&(notice.perShare!==payment.perShare||notice.scheduledPayDate!==payment.payDate));
  const status=conflict?'conflicting_reports':!notice?'missing_official_notice':!payment?'scheduled_only':!ex?'payment_reported_exdate_missing':'secondary_reports_match';
  rows.push({instrumentId,recordDate,status,officialNotice:notice??null,paymentReport:payment??null,exDateReport:ex??null,verified:false,eligibleForBacktest:false});
 }
 return {rows:rows.sort((a,b)=>a.instrumentId.localeCompare(b.instrumentId)||a.recordDate.localeCompare(b.recordDate)),coverageComplete:false,corporateActionCoverageComplete:false,eligibleForBacktest:false,researchOnly:true};
}
