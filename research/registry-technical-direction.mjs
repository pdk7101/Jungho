import {instrument,holdingId} from '../instrument-registry.mjs';
import {technicalDirection,SIGNAL_COLORS} from './technical-direction.mjs';
// No ticker-based classification. Trusted upstream must verify identity, product and adjusted history.
export function registryTechnicalDirection({state,registryConfirmed=false,classification={},history={}}={}){
 const unavailable=(id,reason)=>({instrumentId:id,direction:'WAIT',reason,evidenceStatus:'UNAVAILABLE',date:null,metrics:null,color:SIGNAL_COLORS.WAIT,researchOnly:true,orders:[]});
 if(registryConfirmed!==true||!state?.catalog||!state?.holdings)return {status:'WAIT',reason:'REGISTRY_UNCONFIRMED',items:[],orders:[]};
 const targets=new Map();
 try{
 for(const [key,h] of Object.entries(state.holdings)){
  if(h.archived===true){if(h.qty!==0)throw Error('archive');continue;}
  const i=instrument(state.catalog[h.instrumentId]);
  if(i.id!==h.instrumentId||h.id!==key||holdingId(h.account,i)!==key)throw Error('identity');
  targets.set(i.id,i);
 }
 }catch{return {status:'WAIT',reason:'REGISTRY_IDENTITY',items:[],orders:[]};}
 const items=[...targets.values()].map(i=>{
  const c=Object.hasOwn(classification,i.id)?classification[i.id]:null;
  if(c?.verified!==true||c.instrumentId!==i.id||typeof c.source!=='string'||!c.source.trim())return unavailable(i.id,'TYPE_UNCONFIRMED');
  const h=Object.hasOwn(history,i.id)?history[i.id]:null;
  if(h?.instrumentId!==i.id||h.market!==i.market||h.adjustment!=='split-adjusted'||h.evidenceConfirmed!==true)return unavailable(i.id,'HISTORY_UNCONFIRMED');
  return {instrumentId:i.id,classificationSource:c.source,...technicalDirection({type:c.type,history:h})};
 });
 return {status:'RESEARCH_ONLY',items,orders:[]};
}
