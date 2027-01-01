// IEUM INVEST — 박정호 / AI assistance 이음. Research only.
const day=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;
const pos=n=>Number.isFinite(n)&&n>0;
const stamp=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z$/.test(s)&&Number.isFinite(Date.parse(s));
export function validateHistory({market,symbol,sessions,rows,calendarVerified,mode,minimumSessions=252}={}){
 const fail=reason=>({status:'INSUFFICIENT_EVIDENCE',reason,researchOnly:true,orders:[]});
 if(!['KR','US'].includes(market)||typeof symbol!=='string'||!/^[A-Z0-9][A-Z0-9.-]*$/.test(symbol)||!['synthetic','historical'].includes(mode)||calendarVerified!==true||!Number.isSafeInteger(minimumSessions)||minimumSessions<1||!Array.isArray(sessions)||!Array.isArray(rows)||sessions.length<minimumSessions||rows.length!==sessions.length)return fail('COVERAGE');
 for(let i=0;i<sessions.length;i++){
  const d=sessions[i],r=rows[i];
  if(!day(d)||(i&&d<=sessions[i-1])||!r||r.date!==d||r.market!==market||r.symbol!==symbol||r.verified!==true||r.mode!==mode||typeof r.source!=='string'||!r.source.trim()||!stamp(r.availableAt)||!stamp(r.closeAt)||Date.parse(r.availableAt)<Date.parse(r.closeAt)||!pos(r.rawClose)||!pos(r.adjustedClose)||!['split-only','total-return'].includes(r.adjustmentBasis))return fail('PRICE_OR_PROVENANCE');
  if(i&&r.adjustmentBasis!==rows[0].adjustmentBasis)return fail('ADJUSTMENT_BASIS');
  if(market==='US'&&(!pos(r.fx)||r.fxVerified!==true||!stamp(r.fxAvailableAt)||typeof r.fxSource!=='string'||!r.fxSource.trim()))return fail('FX');
 }
 return {status:'HISTORY_INPUT_READY',market,symbol,mode,coverage:rows.length,first:sessions[0],last:sessions.at(-1),researchOnly:true,orders:[]};
}
