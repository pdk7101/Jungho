// Research proxy only: previous dated FRED observations, not execution FX.
// Additional publication lag is conservative but not a verified vintage timestamp.
const day=s=>{if(typeof s!=='string'||!/^\d{8}$/.test(s))throw Error('invalid date');const t=Date.parse(s.slice(0,4)+'-'+s.slice(4,6)+'-'+s.slice(6)+'T00:00:00Z');if(!Number.isFinite(t)||new Date(t).toISOString().slice(0,10).replaceAll('-','')!==s)throw Error('invalid date');return t/86400000;};
export function resolveReferenceFx({sessions,observations,maxAgeDays=7,lagDays=2}={}){
 if(!Array.isArray(sessions)||!Array.isArray(observations)||!Number.isInteger(maxAgeDays)||maxAgeDays<lagDays||maxAgeDays>10||!Number.isInteger(lagDays)||lagDays<2)throw Error('invalid FX settings');
 const rows=observations.map(r=>{if(r.verified!==true||!Number.isFinite(r.rate)||r.rate<700||r.rate>3000)throw Error('invalid observation');return {...r,t:day(r.date)};}).sort((a,b)=>a.t-b.t);
 if(rows.some((r,i)=>i&&r.t===rows[i-1].t))throw Error('duplicate FX observation');
 let cursor=-1,prev=-Infinity;
 return sessions.map(date=>{const t=day(date);if(t<=prev)throw Error('unordered sessions');prev=t;
 while(cursor+1<rows.length&&rows[cursor+1].t<=t-lagDays)cursor++;
 const r=rows[cursor];if(!r||t-r.t>maxAgeDays)return {date,ok:false,reason:'missing_or_stale_reference'};
 return {date,ok:true,rate:r.rate,observedDate:r.date,ageDays:t-r.t,referenceOnly:true,pointInTimeVerified:false};
 });
}
