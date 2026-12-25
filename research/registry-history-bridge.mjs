import {instrument,holdingId} from '../instrument-registry.mjs';
import {planHistory} from './history-planner.mjs';
// Read-only adapter. Evidence is supplied by a separate verified cache reader.
export function registryHistoryPlan(input={}){
 const blocked=reason=>({status:'WAIT',reason,items:[],plan:[],requests:0,orders:[],delete:[]});
 if(!input||input.registryConfirmed!==true||input.positionConfirmed!==true)return blocked('REGISTRY_UNCONFIRMED');
 const state=input.model?.state;
 if(!state?.catalog||!state?.holdings||!input.evidence)return blocked('INPUT');
 const targets=new Map();
 try{
 for(const [id,h] of Object.entries(state.holdings)){
  if(h.archived===true){if(h.qty!==0)return blocked('ARCHIVE_CONFLICT');continue;}
  const raw=state.catalog[h.instrumentId],i=instrument(raw);
  if(i.id!==h.instrumentId||holdingId(h.account,i)!==id||h.id!==id)return blocked('IDENTITY');
  const key=i.market+':'+i.symbol;
  if(targets.has(key)&&targets.get(key).venue!==i.venue)return blocked('VENUE_CONFLICT');
  targets.set(key,i);
 }
 }catch{return blocked('IDENTITY');}
 const instruments=[...targets.entries()].sort(([a],[b])=>a.localeCompare(b)).map(([key,i])=>{
  const e=Object.hasOwn(input.evidence,key)?input.evidence[key]:null;
  return {market:i.market,symbol:i.symbol,dates:e?.dates,expected:e?.expected,verifiedSessions:e?.verifiedSessions,calendarVerified:e?.calendarVerified===true&&e?.sourceVerified===true};
 });
 return planHistory({instruments,quota:input.quota,now:input.now});
}
