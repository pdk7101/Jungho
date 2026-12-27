// IEUM INVEST | Owner: 박정호; AI assistant: 이음.
// Pure diagnostic only. Never grants analysis or collection permission.
export function reviewFreshness({gapLocation,nowMs,publicationDueMs,deadlineVerified=false}={}){
 const result=status=>({status,analysisReady:false});
 if(gapLocation==='historical or mixed gaps')return result('historical-gap');
 if(gapLocation!=='latest sessions missing')return result('unknown');
 if(deadlineVerified!==true||!Number.isSafeInteger(nowMs)||!Number.isSafeInteger(publicationDueMs)||nowMs<0||publicationDueMs<0)return result('deadline-unverified');
 return result(nowMs<publicationDueMs?'awaiting-publication':'publication-overdue');
}
