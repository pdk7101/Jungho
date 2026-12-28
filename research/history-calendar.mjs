// IEUM INVEST — 박정호 / AI assistance 이음. Research only.
const key=d=>d.toISOString().slice(0,10).replaceAll('-','');
export function historyCalendar({calendar,expected,required=252}={}){
 const fail=reason=>({status:'WAIT',reason,sessions:[],orders:[]});
 if(calendar?.verified!==true||typeof calendar.source!=='string'||!calendar.source.trim()||!calendar.sessions||!/^\d{8}$/.test(expected??'')||!Number.isSafeInteger(required)||required<252||required>3000)return fail('INPUT');
 const d=new Date(expected.slice(0,4)+'-'+expected.slice(4,6)+'-'+expected.slice(6)+'T00:00:00Z');
 if(!Number.isFinite(+d)||key(d)!==expected)return fail('DATE');
 const sessions=[];
 for(let i=0;i<required*4&&sessions.length<required;i++,d.setUTCDate(d.getUTCDate()-1)){
  const date=key(d);
  if(!Object.hasOwn(calendar.sessions,date))return fail('COVERAGE');
  const s=calendar.sessions[date];
  if(s===null){if(i===0)return fail('EXPECTED_CLOSED');continue;}
  if(!Number.isInteger(s?.open)||!Number.isInteger(s?.ready)||s.open<0||s.ready>1439||s.open>=s.ready)return fail('SESSION');
  sessions.unshift(date);
 }
 return sessions.length===required?{status:'CALENDAR_READY',sessions,expected,source:calendar.source,researchOnly:true,orders:[]}:fail('COVERAGE');
}
