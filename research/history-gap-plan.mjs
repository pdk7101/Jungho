// IEUM INVEST — 박정호 / AI assistance 이음. Research only.
const valid=d=>typeof d==='string'&&/^\d{8}$/.test(d)&&Number.isFinite(Date.parse(d.slice(0,4)+'-'+d.slice(4,6)+'-'+d.slice(6,8)))&&new Date(d.slice(0,4)+'-'+d.slice(4,6)+'-'+d.slice(6,8)).toISOString().slice(0,10).replaceAll('-','')===d;
export function planHistoryGaps({market,sessions,expected,calendarVerified,instruments,maxTasks}={}){
 const fail=reason=>({status:'WAIT',reason,tasks:[],providerCalls:0,orders:[]});
 if(!['KR','US'].includes(market)||calendarVerified!==true||!Array.isArray(sessions)||sessions.length<252||sessions.some((d,i)=>!valid(d)||(i>0&&d<=sessions[i-1]))||sessions.at(-1)!==expected||!Array.isArray(instruments)||!instruments.length||!Number.isSafeInteger(maxTasks)||maxTasks<0)return fail('INPUT');
 const seen=new Set(),inventory=[],tasks=[];
 for(const x of instruments){
  if(!x||typeof x.symbol!=='string'||!x.symbol||seen.has(x.symbol)||x.listingVerified!==true||!valid(x.listingDate)||x.listingDate>expected||!Array.isArray(x.dates)||x.dates.some(d=>!valid(d)||d<x.listingDate||d>expected)||new Set(x.dates).size!==x.dates.length)return fail('INSTRUMENT');
  seen.add(x.symbol);
  const required=sessions.slice(-252).filter(d=>d>=x.listingDate),have=new Set(x.dates),missing=required.filter(d=>!have.has(d));
  inventory.push({symbol:x.symbol,required:required.length,available:required.length-missing.length,missing:missing.length,shortListing:required.length<252});
  for(const date of missing)tasks.push({market,symbol:x.symbol,date});
 }
 tasks.sort((a,b)=>b.date.localeCompare(a.date)||a.symbol.localeCompare(b.symbol));
 return {status:'PLAN_READY',inventory,totalMissing:tasks.length,tasks:tasks.slice(0,maxTasks),providerCalls:0,authorizationRequired:true,researchOnly:true,orders:[]};
}
