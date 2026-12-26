// Read-only public reference sample comparison. Never certifies provider entitlement,
// venue calendar, adjustment basis or runtime eligibility. No network or persistence.
import {instrument} from '../instrument-registry.mjs';
const fields=['open','high','low','close','volume'];
const date=d=>typeof d==='string'&&/^\d{8}$/.test(d)&&Number.isFinite(Date.parse(d.slice(0,4)+'-'+d.slice(4,6)+'-'+d.slice(6)+'T00:00:00Z'))&&new Date(d.slice(0,4)+'-'+d.slice(4,6)+'-'+d.slice(6)+'T00:00:00Z').toISOString().slice(0,10).replaceAll('-','')===d;
const source=s=>typeof s==='string'&&/^https:\/\/[^\s/]+\/[^\s]*$/.test(s);
const valid=(b,keys)=>b&&keys.every(k=>k==='volume'?Number.isSafeInteger(b[k])&&b[k]>=0:typeof b[k]==='number'&&Number.isFinite(b[k])&&b[k]>0)&&
 (!keys.includes('low')||!keys.includes('high')||b.low<=b.high)&&
 ['open','close'].every(k=>!keys.includes(k)||(!keys.includes('low')||b.low<=b[k])&&(!keys.includes('high')||b.high>=b[k]));
export function reviewReferenceBars(input={}){
 const base={verified:false,analysisReady:false,execute:false,orders:[],deletions:[],comparisons:[]};
 const wait=reason=>({...base,status:'UNAVAILABLE',reason});
 if(!input||typeof input!=='object')return wait('INPUT');
 const {identity,asOf,listingDate,observedSessions,primary,reference}=input;
 let i;try{i=instrument(identity);}catch{return wait('IDENTITY');}
 if(identity.id!==i.id||identity.currency!==i.currency||!date(asOf)||!date(listingDate)||listingDate>asOf)return wait('IDENTITY_OR_DATE');
 if(!Array.isArray(observedSessions)||!observedSessions.length||observedSessions.some((d,n)=>!date(d)||d>asOf||(n&&d<=observedSessions[n-1])))return wait('OBSERVATION_DATES');
 const allowed=new Set(observedSessions);
 const validMeta=x=>x&&x.instrumentId===i.id&&x.currency===i.currency&&source(x.source)&&typeof x.priceBasis==='string'&&x.priceBasis.trim()&&typeof x.sessionBasis==='string'&&x.sessionBasis.trim()&&Array.isArray(x.rows)&&x.rows.length>0&&x.rows.length<=20;
 if(!validMeta(primary)||!validMeta(reference)||primary.source===reference.source)return wait('SOURCE_METADATA');
 const refKeys=reference.fields;
 if(!Array.isArray(refKeys)||!refKeys.includes('close')||new Set(refKeys).size!==refKeys.length||refKeys.some(k=>!fields.includes(k)))return wait('REFERENCE_FIELDS');
 const rows=(x,keys)=>{const m=new Map();for(const b of x.rows){if(!b||!date(b.date)||b.date<listingDate||b.date>asOf||!allowed.has(b.date)||m.has(b.date)||!valid(b,keys))return null;m.set(b.date,b);}return m;};
 const a=rows(primary,fields),b=rows(reference,refKeys);
 if(!a||!b)return wait('BAR_OR_DATE');
 if(a.size!==b.size||[...a.keys()].some(d=>!b.has(d)))return wait('SAMPLE_COVERAGE');
 const counts=Object.fromEntries(fields.map(k=>[k,{compared:0,matched:0,different:0}]));
 const comparisons=[];
 for(const d of [...a.keys()].sort()){
  const different=[];for(const k of refKeys){counts[k].compared++;if(a.get(d)[k]===b.get(d)[k])counts[k].matched++;else {counts[k].different++;different.push(k);}}
  comparisons.push({date:d,different});
 }
 const hasDiff=comparisons.some(x=>x.different.length);
 return {...base,status:'REFERENCE_ONLY',reason:hasDiff?'DIFFERENCES_REVIEW':'DISPLAY_MATCH_ONLY',instrumentId:i.id,count:a.size,counts,comparisons,
  priceBasisConfirmed:false,sessionBasisConfirmed:false,entitlementConfirmed:false};
}
