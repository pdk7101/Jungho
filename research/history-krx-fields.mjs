// IEUM INVEST — 박정호 / AI assistance 이음.
export function extractKRXFields({row,symbol,date}={}){
 const fail=reason=>({status:'WAIT',reason,adjustmentVerified:false});
 const num=v=>typeof v==='number'?v:typeof v==='string'&&/^[+-]?(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?$/.test(v.trim())?Number(v.replaceAll(',','')):NaN;
 if(!row||!symbol||row.ISU_CD!==symbol||!/^\d{8}$/.test(date??'')||row.BAS_DD!==date)return fail('IDENTITY');
 const close=num(row.TDD_CLSPRC),change=num(row.CMPPREVDD_PRC),rate=num(row.FLUC_RT),shares=num(row.LIST_SHRS);
 if(![close,change,rate,shares].every(Number.isFinite)||close<=0||!Number.isSafeInteger(shares)||shares<=0)return fail('FIELDS');
 return {status:'FIELDS_READY',symbol,date,close,change,rate,shares,verified:false,adjustmentVerified:false,researchOnly:true};
}
