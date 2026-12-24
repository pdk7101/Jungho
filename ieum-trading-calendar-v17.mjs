// Independent calendar verification. No network, DB writes or signal promotion.
const EXCHANGES=new Set(['KRX','NYSE','NASDAQ']);
function dayValid(day){
 if(typeof day!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(day))return false;
 const d=new Date(day+'T00:00:00Z');
 return Number.isFinite(+d)&&d.toISOString().slice(0,10)===day;
}
function instant(s){return typeof s==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString()===s.replace('Z','.000Z')?Date.parse(s):NaN;}
const localDay=(ms,exchange)=>new Intl.DateTimeFormat('en-CA',{timeZone:exchange==='KRX'?'Asia/Seoul':'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(ms));
export function verifySession(calendar,exchange,day,now=new Date()){
 const fail=reason=>({calendarConfirmed:false,regularSessionConfirmed:false,reason});
 if(!EXCHANGES.has(exchange)||!dayValid(day)||!Number.isFinite(+now))return fail('invalid_input');
 if(!calendar||calendar.exchange!==exchange||typeof calendar.source!=='string'||!calendar.source.trim()||!dayValid(calendar.from)||!dayValid(calendar.through)||day<calendar.from||day>calendar.through)return fail('calendar_missing');
 const updated=instant(calendar.updatedAt),expires=instant(calendar.expiresAt);
 if(!Number.isFinite(updated)||!Number.isFinite(expires)||updated>+now||expires<=+now)return fail('calendar_stale');
 if(!calendar.sessions||!Object.hasOwn(calendar.sessions,day))return fail('session_unknown');
 const s=calendar.sessions[day];
 if(s===null)return {calendarConfirmed:true,regularSessionConfirmed:false,reason:'market_closed'};
 const open=instant(s?.openUtc),close=instant(s?.closeUtc);
 if(!Number.isFinite(open)||!Number.isFinite(close)||open>=close||close-open>86400000||localDay(open,exchange)!==day||localDay(close,exchange)!==day)return fail('invalid_session');
 return {calendarConfirmed:true,regularSessionConfirmed:+now>=close,reason:+now>=close?'session_ended':'session_not_ended'};
}
// Calendar inputs must be independently authenticated by the caller.
// Session end alone never establishes an official closing price.
