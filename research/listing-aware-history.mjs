// Isolated date inventory; verified inputs are caller attestations, not source proof.
// No network, storage, deletion, trading or signal authorization.
import {instrument} from '../instrument-registry.mjs';
import {historyReadiness} from './history-readiness.mjs';
const TARGET=252;
const valid=d=>typeof d==='string'&&/^\d{8}$/.test(d)&&
 Number.isFinite(Date.parse(d.slice(0,4)+'-'+d.slice(4,6)+'-'+d.slice(6)+'T00:00:00Z'))&&
 new Date(d.slice(0,4)+'-'+d.slice(4,6)+'-'+d.slice(6)+'T00:00:00Z').toISOString().slice(0,10).replaceAll('-','')===d;
const attested=e=>e?.verified===true&&typeof e.source==='string'&&e.source.trim().length>0;
export function listingAwareHistory(input={}){
 const base={target:TARGET,eligible:null,count:null,missing:null,analysisReady:false,orders:[],deletions:[]};
 const unavailable=reason=>({...base,status:'UNAVAILABLE',reason});
 if(!input||typeof input!=='object')return unavailable('INPUT');
 const {instrument:identity,expected,calendar,listing,inventory}=input;
 let i;try{i=instrument(identity);}catch{return unavailable('IDENTITY');}
 if(identity.id!==i.id||!valid(expected))return unavailable('IDENTITY_OR_DATE');
 if(!attested(calendar)||calendar.market!==i.market||calendar.venue!==i.venue||
 calendar.kind!=='historical-actual'||!Array.isArray(calendar.sessions))return unavailable('CALENDAR_EVIDENCE');
 const sessions=Array.from(calendar.sessions);
 if(sessions.length<TARGET||sessions.at(-1)!==expected||
 sessions.some((d,n)=>!valid(d)||(n>0&&d<=sessions[n-1])))return unavailable('CALENDAR');
 const set=new Set(sessions),first=sessions[0];
 if(!attested(listing)||listing.instrumentId!==i.id||!valid(listing.date)||listing.date>expected)
  return unavailable('LISTING_EVIDENCE');
 if(listing.date>=first&&!set.has(listing.date))return unavailable('LISTING_OFF_CALENDAR');
 if(!attested(inventory)||inventory.instrumentId!==i.id||!Array.isArray(inventory.dates))
  return unavailable('INVENTORY_EVIDENCE');
 const dates=Array.from(inventory.dates);
 if(dates.some(d=>!valid(d)||d>expected)||new Set(dates).size!==dates.length)
  return unavailable('INVALID_OR_DUPLICATE_DATES');
 if(dates.some(d=>d<listing.date))return unavailable('PRELISTING_DATE');
 if(dates.some(d=>d>=first&&!set.has(d)))return unavailable('OFF_CALENDAR_DATE');
 const eligible=sessions.slice(-TARGET).filter(d=>d>=listing.date);
 const have=new Set(dates);
 const missing=eligible.filter(d=>!have.has(d));
 // Retain older inventory outside the window; never count or delete it here.
 const covered=eligible.length-missing.length;
 const result={...base,instrumentId:i.id,eligible:eligible.length,count:covered,missing,
  prelistingExcluded:TARGET-eligible.length,olderCount:dates.filter(d=>d<eligible[0]).length};
 if(eligible.length<TARGET)return {...result,status:'WAIT',reason:'LISTING_HISTORY_SHORT'};
 const legacy=historyReadiness({market:i.market,dates,expected,verifiedSessions:sessions});
 return {...result,status:legacy.status,reason:legacy.reason};
}
