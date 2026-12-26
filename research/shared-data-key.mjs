// Owner: 박정호. AI assistant: 이음.
// Pure shared cache identity; no storage, network, entitlement or order side effects.
const valid = v => typeof v==='string' && v.trim()===v && v.length>0 && v.length<=256;
export function sharedBarKey(input) {
 if (!input || input.rightsConfirmed!==true) return null;
 const {provider,instrumentId,venue,session,basis}=input;
 if (![provider,instrumentId,venue,session,basis].every(valid)) return null;
 if (!/^\d{8}$/.test(session)||!['raw','split-adjusted','total-return-adjusted'].includes(basis)) return null;
 const y=Number(session.slice(0,4)),m=Number(session.slice(4,6)),d=Number(session.slice(6,8));
 const date=new Date(Date.UTC(y,m-1,d));
 if(y<1900||date.getUTCFullYear()!==y||date.getUTCMonth()!==m-1||date.getUTCDate()!==d) return null;
 return JSON.stringify(['bar-v1',provider,instrumentId,venue,session,basis]);
}
export function sharedMetricKey(input) {
 const bar=sharedBarKey(input);
 if (!bar||![input.revision,input.metricVersion,input.calendarVersion].every(valid)) return null;
 return JSON.stringify(['metric-v1',bar,input.revision,input.metricVersion,input.calendarVersion]);
}
