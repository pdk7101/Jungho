// IEUM INVEST — 박정호 / AI assistance 이음. Read-only research.
export function assessCoverage({sessions,observed,listingDate,listingVerified,calendarVerified,minimumSessions=252}={}){
 const base={status:'WAIT',exactMissing:null,backtestReady:false,researchOnly:true};
 const day=d=>typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(d).toISOString().slice(0,10)===d;
 if(!Number.isSafeInteger(minimumSessions)||minimumSessions<1||!Array.isArray(observed)||!observed.every(day)||new Set(observed).size!==observed.length)return {...base,reason:'INVALID_OBSERVATIONS'};
 const nominalDeficit=Math.max(0,minimumSessions-observed.length);
 const result={...base,observed:observed.length,nominalDeficit};
 if(listingVerified!==true||!day(listingDate)||calendarVerified!==true||!Array.isArray(sessions)||sessions.length<minimumSessions||!sessions.every((d,i)=>day(d)&&(!i||d>sessions[i-1])))return {...result,reason:'CALENDAR_OR_LISTING_UNVERIFIED'};
 const target=sessions.slice(-minimumSessions),eligible=target.filter(d=>d>=listingDate);
 const set=new Set(observed),missing=eligible.filter(d=>!set.has(d));
 if(observed.some(d=>d<listingDate||(d>=target[0]&&d<=target.at(-1)&&!target.includes(d))))return {...result,reason:'OBSERVATION_CONFLICT'};
 return {...result,status:missing.length?'WAIT':eligible.length<minimumSessions?'SHORT_LISTING_HISTORY':'COVERAGE_READY',reason:missing.length?'MISSING_SESSIONS':eligible.length<minimumSessions?'INSUFFICIENT_LISTING_AGE':'PROVENANCE_STILL_REQUIRED',eligibleSessions:eligible.length,exactMissing:missing.length,missingDates:missing};
}
