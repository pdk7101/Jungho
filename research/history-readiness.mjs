// Research-only inventory gate. No network, persistence or order authorization.
export function historyReadiness({market,dates,expected,verifiedSessions}={}){
 const wait=(reason,count=0)=>({status:'WAIT',reason,count,required:252,missing:null,orders:[]});
 if(!['KR','US'].includes(market)||!Array.isArray(dates)||!Array.isArray(verifiedSessions)||!/^\d{8}$/.test(expected??''))return wait('INPUT');
 const valid=d=>typeof d==='string'&&/^\d{8}$/.test(d)&&Number.isFinite(Date.parse(d.slice(0,4)+'-'+d.slice(4,6)+'-'+d.slice(6)+'T00:00:00Z'))&&new Date(d.slice(0,4)+'-'+d.slice(4,6)+'-'+d.slice(6)+'T00:00:00Z').toISOString().slice(0,10).replaceAll('-','')===d;
 if(verifiedSessions.some((d,i)=>!valid(d)||(i>0&&d<=verifiedSessions[i-1]))||verifiedSessions.at(-1)!==expected||verifiedSessions.length<252)return wait('CALENDAR');
 if(dates.some(d=>!valid(d)||d>expected)||new Set(dates).size!==dates.length)return wait('DATES');
 const required=verifiedSessions.slice(-252),have=new Set(dates),missing=required.filter(d=>!have.has(d));
 return {status:missing.length?'WAIT':'INVENTORY_READY',reason:missing.length?'MISSING_SESSIONS':'DATES_ONLY',count:252-missing.length,required:252,missing,orders:[]};
}
