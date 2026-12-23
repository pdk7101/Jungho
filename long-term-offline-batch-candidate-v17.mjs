// Offline batch coordinator. All datasets and metadata are caller-supplied; no external requests.
import {createCollectionNotice} from './long-term-collection-alert-candidate-v17.mjs';
import {resolveResearchInstrument} from './long-term-instrument-registry-candidate-v17.mjs';
import {runRegisteredExperiment} from './long-term-registered-experiment-candidate-v17.mjs';
export function proposeResearchBenchmark({symbol,instrument}={}){
 const p=resolveResearchInstrument({symbol,instrument});
 if(!p)return {status:'unregistered'};
 // ETF strategies and foreign exposures must be configured individually.
 if(p.market==='KR'&&p.assetType==='EQUITY'&&['KOSPI','KOSDAQ'].includes(instrument?.venue))return {status:'candidate_only',benchmarkId:instrument.venue==='KOSPI'?'KR:069500':'KR:229200',rationale:'local broad-market ETF proxy; not a total-return index'};
 return {status:'explicit_policy_required'};
}
export function runOfflineResearchBatch({entries,markets,observations}={}){
 if(!Array.isArray(entries)||!entries.length||entries.length>100||!markets)throw Error('invalid offline research batch');
 const profiles=entries.map(e=>resolveResearchInstrument({symbol:e?.symbol,instrument:e?.instrument}));
 const ids=profiles.map(p=>p?.id);
 const completed=[],blocked=[];
 for(let i=0;i<entries.length;i++){
  const entry=entries[i],p=profiles[i],id=ids[i]??null;
  const hold=reason=>blocked.push({id,symbol:entry?.symbol??null,status:'blocked',reason,benchmarkProposal:proposeResearchBenchmark(entry??{})});
  if(!p){hold('unregistered_instrument');continue;}
  if(ids.filter(x=>x===id).length!==1){hold('duplicate_instrument');continue;}
  if(!entry.policy){hold('explicit_benchmark_policy_required');continue;}
  // Separate independently confirmed actual-session attestation, not merely a published planned holiday calendar.
  if(markets[p.market]?.calendar?.actualSessionsConfirmed!==true){hold('actual_session_calendar_unconfirmed');continue;}
  if(!Array.isArray(entry.dataset?.bars)||entry.dataset.bars.length<62){hold('insufficient_verified_history_for_calibration');continue;}
  try{
   const r=runRegisteredExperiment({entries:[entry],markets,observations}).results[0];
   if(r.variants.length!==6)throw Error('six variants required');
   completed.push({...r,status:'completed'});
  }catch(e){hold(e instanceof Error?e.message:'validation_failed');}
 }
 return {completed,blocked,externalRequests:0,additionalDataCostKRW:0,researchOnly:true,crossMarketAggregate:false};
}

// Plan only missing KRX market/date batches. Cached bars must match the exact requested identity/date.
// Does not save data or execute network requests; caller provides data permitted for local reuse.
export function planKRXMissingGroups({sessions,entries,confirmedFree=false,remainingFreeRequests=0}={}){
 if(!Array.isArray(sessions)||!sessions.length||sessions.length>366||sessions.some((d,i)=>typeof d!=='string'||!/^\d{8}$/.test(d)||(i&&d<=sessions[i-1]))||!Array.isArray(entries)||entries.length>100||!Number.isSafeInteger(remainingFreeRequests)||remainingFreeRequests<0)throw Error('invalid missing-data plan');
 const venues={KOSPI:'KOSPI',KOSDAQ:'KOSDAQ','KRX-ETF':'ETF'},groups=new Map(),seen=new Set();
 for(const e of entries){
  const {instrument,bars,listingEvidence}=e||{};
  const p=resolveResearchInstrument({symbol:instrument?.symbol,instrument});
  if(!p||p.market!=='KR'||!Object.hasOwn(venues,instrument.venue)||seen.has(p.id)||!Array.isArray(bars))throw Error('invalid cached instrument');
  seen.add(p.id);
  if(listingEvidence!==undefined&&(!listingEvidence||listingEvidence.instrumentId!==p.id||listingEvidence.reviewed!==true||typeof listingEvidence.date!=='string'||!/^\d{8}$/.test(listingEvidence.date)||typeof listingEvidence.source!=='string'||!listingEvidence.source.startsWith('https://')))throw Error('invalid listing evidence');
  const cached=new Map();
  for(const b of bars){
   if(b?.symbol!==p.symbol||b.market!=='KR'||b.currency!=='KRW'||b.verified!==true||b.priceBasis!=='raw'||typeof b.date!=='string'||!/^\d{8}$/.test(b.date)||!Number.isFinite(b.open)||b.open<=0||!Number.isFinite(b.close)||b.close<=0)continue;
   if(cached.has(b.date))throw Error('duplicate cached bar');
   cached.set(b.date,b);
  }
  for(const date of sessions){
   if(listingEvidence&&date<listingEvidence.date||cached.has(date))continue;
   const venue=venues[instrument.venue],key=date+':'+venue;
   if(!groups.has(key))groups.set(key,{date,venue,codes:[]});
   groups.get(key).codes.push(p.symbol);
  }
 }
 const needed=[...groups.values()].sort((a,b)=>a.date.localeCompare(b.date)||a.venue.localeCompare(b.venue));
 const limit=confirmedFree===true?Math.min(249,remainingFreeRequests):0;
 const deferred=needed.slice(limit);
 return {needed:needed.length,planned:needed.slice(0,limit),deferred,networkRequests:0,researchOnly:true,collectionAlert:deferred.length?createCollectionNotice({source:'RESEARCH',reason:confirmedFree===true?'request_budget_exhausted':'free_capacity_unconfirmed',needed:needed.length,deferred:deferred.length,expectedDate:sessions.at(-1),affected:deferred.flatMap(x=>x.codes)}):null};
}
