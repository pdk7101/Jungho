// Research only. Estimates reserved HTTP calls, never performs any request or writes.
// Verified flags are caller attestations; a plan is not an execution permit.
import {listingAwareHistory} from './listing-aware-history.mjs';
const TARGETS=['KRX','ALPACA'];
const attest=x=>x?.verified===true&&typeof x.source==='string'&&x.source.trim().length>0;
const positive=n=>Number.isSafeInteger(n)&&n>0;
const nonnegative=n=>Number.isSafeInteger(n)&&n>=0;
const days=(a,b)=>(Date.parse(b.slice(0,4)+'-'+b.slice(4,6)+'-'+b.slice(6)+'T00:00:00Z')-
 Date.parse(a.slice(0,4)+'-'+a.slice(4,6)+'-'+a.slice(6)+'T00:00:00Z'))/86400000+1;
const units=a=>a.reduce((s,x)=>s+x.reservedCalls,0);
function allowance(q,provider,now){
 // A complete snapshot includes every applicable provider/account quota window.
 if(!attest(q)||q.freeOnly!==true||q.allWindowsVerified!==true||!nonnegative(q.observedAt)||
 q.observedAt>now||!positive(q.validUntil)||q.validUntil<=now||!positive(q.maxBatch)||
 !Array.isArray(q.windows)||!q.windows.length)return {reason:'QUOTA_UNVERIFIED',available:0};
 if(q.rateLimited!==false)return {reason:'RATE_LIMIT_OR_UNKNOWN',available:0};
 const kinds=new Set();let available=q.maxBatch;
 for(const w of q.windows){
  if(!w||!['minute','day','month'].includes(w.kind)||kinds.has(w.kind)||!nonnegative(w.remaining)||
   !nonnegative(w.reserve)||!positive(w.resetAt)||w.resetAt<=now||q.validUntil>w.resetAt)
   return {reason:'QUOTA_WINDOW',available:0};
  kinds.add(w.kind);available=Math.min(available,Math.max(0,w.remaining-w.reserve));
 }
 if(!kinds.has(provider==='KRX'?'day':'minute'))return {reason:'QUOTA_WINDOW',available:0};
 return {reason:available?'BUDGET_AVAILABLE':'QUOTA_RESERVED',available};
}
function bounds(r,p){
 if(!attest(r)||r.retryPolicy!=='NO_UNRESERVED_RETRIES')return false;
 if(p==='KRX')return r.mode==='VENUE_SESSION'&&r.singlePageVerified===true;
 // Deliberate research cap, not an assertion about the provider's maximum.
 return r.mode==='SINGLE_SYMBOL_PAIRED_RANGE'&&positive(r.maxRangeDays)&&r.maxRangeDays<=100&&
 positive(r.rawPageCap)&&positive(r.splitPageCap)&&r.rawPageCap<=10&&r.splitPageCap<=10&&
 r.stopAtPageCap===true;
}
export function providerRequestCost(input={}){
 const empty=reason=>({status:'WAIT',reason,providers:[],items:[],plan:[],reservedCalls:0,
  execute:false,orders:[],deletions:[]});
 if(!input||!nonnegative(input.now)||!Array.isArray(input.instruments)||input.instruments.length>100)
  return empty('INPUT');
 const seen=new Set(),items=[],targets={KRX:[],ALPACA:[]};
 for(const i of input.instruments){
  const checked=listingAwareHistory(i);
  if(checked.status==='UNAVAILABLE'||!Array.isArray(checked.missing))return empty('INVENTORY_'+checked.reason);
  if(seen.has(checked.instrumentId))return empty('DUPLICATE_INSTRUMENT');
  seen.add(checked.instrumentId);
  const {market,venue,symbol}=i.instrument;
  // Route canonical identity, not caller's provider hint or account.
  const [canonicalMarket,canonicalVenue,canonicalSymbol]=checked.instrumentId.split(':');
  if(market!==canonicalMarket||venue!==canonicalVenue||symbol!==canonicalSymbol)return empty('IDENTITY');
  const provider=market==='KR'?'KRX':'ALPACA';
  items.push({instrumentId:checked.instrumentId,provider,missing:checked.missing.length,inventoryStatus:checked.status});
  if(checked.missing.length)targets[provider].push({id:checked.instrumentId,venue,symbol,missing:checked.missing});
 }
 const plan=[],providers=[];
 for(const provider of TARGETS){
  const t=targets[provider],missingBars=t.reduce((s,x)=>s+x.missing.length,0);
  if(!t.length){providers.push({provider,status:'NO_MISSING',reason:'NO_MISSING',missingBars:0,
   candidateCalls:0,reservedCalls:0,plannedBars:0,deferredBars:0,availableCalls:null});continue;}
  const route=input.routes?.[provider],q=input.quotas?.[provider];
  if(!bounds(route,provider)){
   providers.push({provider,status:'WAIT',reason:'ROUTE_UNVERIFIED',missingBars,candidateCalls:null,
    reservedCalls:0,plannedBars:0,deferredBars:missingBars,availableCalls:null});continue;
  }
  const candidates=[];
  if(provider==='KRX'){
   const grouped=new Map();
   for(const row of t)for(const date of row.missing){
    const key=row.venue+':'+date;
    if(!grouped.has(key))grouped.set(key,{provider,venue:row.venue,date,ids:[],reservedCalls:1});
    grouped.get(key).ids.push(row.id);
   }
   for(const c of grouped.values()){c.ids.sort();c.targetBars=c.ids.length;candidates.push(c);}
  }else{
   for(const row of t){
    const dates=[...row.missing].reverse();
    for(let at=0;at<dates.length;){
     const end=dates[at],wanted=[];
     while(at<dates.length&&days(dates[at],end)<=route.maxRangeDays)wanted.push(dates[at++]);
     const start=wanted.at(-1);
     candidates.push({provider,instrumentId:row.id,symbol:row.symbol,start,end,
      dates:wanted.reverse(),targetBars:wanted.length,rangeDays:days(start,end),
      pageCaps:{raw:route.rawPageCap,split:route.splitPageCap},
      reservedCalls:route.rawPageCap+route.splitPageCap,stopAtPageCap:true});
    }
   }
  }
  candidates.sort((a,b)=>(b.date??b.end).localeCompare(a.date??a.end)||
   (a.venue??a.instrumentId).localeCompare(b.venue??b.instrumentId));
  const budget=allowance(q,provider,input.now);let remaining=budget.available,plannedBars=0;
  const chosen=[];
  for(const c of candidates){
   if(c.reservedCalls>remaining)continue;
   remaining-=c.reservedCalls;plannedBars+=c.targetBars;chosen.push(c);
  }
  plan.push(...chosen);
  providers.push({provider,status:chosen.length?'REVIEW':'WAIT',
   reason:chosen.length?(plannedBars===missingBars?'PLAN_ONLY':'PARTIAL_BUDGET'):budget.reason==='BUDGET_AVAILABLE'?'PAIR_OR_BATCH_TOO_LARGE':budget.reason,
   missingBars,candidateCalls:units(candidates),reservedCalls:units(chosen),plannedBars,
   deferredBars:missingBars-plannedBars,availableCalls:budget.available});
 }
 return {status:plan.length?'REVIEW':providers.every(p=>p.status==='NO_MISSING')?'NO_MISSING':'WAIT',
  reason:'PLAN_ONLY',providers,items,plan,reservedCalls:units(plan),execute:false,orders:[],deletions:[]};
}
