// IEUM INVEST — 박정호 / AI assistance 이음. Synthetic fixed-holding benchmark.
import {reviewNetReturn} from './invest-note-net-return.mjs';
const locked={researchOnly:true,providerCalls:0,storageAuthorized:false,returnType:'NET_KRW_SNAPSHOT_FIXED_HOLDING',actualAccountPerformance:false,hypotheticalEntryExit:true};
const wait=reason=>({...locked,status:'WAIT',reason});
const date=d=>typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(d).toISOString().slice(0,10)===d;
const decimal=s=>typeof s==='string'&&/^(0|[1-9][0-9]{0,14})(\.[0-9]{1,12})?$/.test(s);
const integer=s=>{const [w,f='']=s.split('.');return BigInt(w)*1000000000000n+BigInt(f.padEnd(12,'0'))};
// Existing net calculator accepts 8 fractional digits. Reject rather than silently round.
function multiply(a,b){
 if(!decimal(a)||!decimal(b))return null;
 const n=integer(a)*integer(b), divisor=10000000000000000n, scale=100000000n;
 if(n%divisor!==0n)return null;
 const v=n/divisor,w=v/scale;
 if(w>=1000000000000000n)return null;
 return w.toString()+'.'+(v%scale).toString().padStart(8,'0');
}
function marketDate(s,currency){
 if(typeof s!=='string'||!Number.isFinite(Date.parse(s)))return null;
 return new Intl.DateTimeFormat('sv-SE',{timeZone:currency==='KRW'?'Asia/Seoul':'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(s));
}
// Internal caller supplies the already validated stored snapshot, price bars and complete gross distribution subset.
export function reviewLinkedNet({snapshot:s,revision,baseline,target,distributions,evidence:e,basisId,cutoff}={}){
 if(!e)return wait('ACCOUNT_FLOW_LINK_REQUIRED');
 if(!s||s.syntheticOnly!==true||!baseline||!target||e.syntheticOnly!==true||e.fixedHolding!==true||e.noteId!==s.noteId||e.revision!==revision||e.instrumentId!==s.instrumentId||e.currency!==s.currency||e.accountId!==s.position?.accountId||e.quantity!==s.position?.quantity||e.basisId!==basisId)return wait('ACCOUNT_SCOPE');
 if(!date(e.completeThrough)||!date(e.unchangedQuantityThrough)||e.completeThrough<target.date||e.unchangedQuantityThrough<target.date||e.completeThrough>cutoff||e.unchangedQuantityThrough>cutoff||marketDate(s.position.asOf,s.currency)!==baseline.date)return wait('HOLDING_COVERAGE');
 if(!Array.isArray(e.exits)||e.exits.length>3||!Array.isArray(e.cash)||e.cash.length>1000||!Array.isArray(distributions))return wait('FLOW_INPUT');
 const scoped=r=>r?.syntheticOnly===true&&r.instrumentId===s.instrumentId&&r.currency===s.currency&&r.accountId===s.position.accountId&&r.quantity===s.position.quantity&&date(r.date);
 if(!scoped(e.entry)||e.entry.date!==baseline.date)return wait('ENTRY_SCOPE');
 const exitDates=new Set();let exit;
 for(const r of e.exits){
  if(!scoped(r)||r.date<=baseline.date||r.date>e.completeThrough||exitDates.has(r.date))return wait('EXIT_SCOPE');
  exitDates.add(r.date);if(r.date===target.date)exit=r;
 }
 if(!exit)return wait('EXIT_MISSING');
 const entryGross=multiply(baseline.close,s.position.quantity),exitGross=multiply(target.close,s.position.quantity);
 if(entryGross===null||exitGross===null)return wait('AMOUNT_PRECISION');
 // Map each paid dividend, not a user-supplied aggregate; reject missing, duplicate or extra cash IDs.
 const all=new Map();
 for(const c of e.cash){
  if(!scoped(c)||typeof c.id!=='string'||!c.id||all.has(c.id)||c.date<=baseline.date||c.date>e.completeThrough)return wait('CASH_SCOPE');
  all.set(c.id,c);
 }
 const eligible=new Map([...all].filter(([,c])=>c.date<=target.date));
 const flows=[];
 for(const d of distributions){
  const c=eligible.get(d.id);
  if(!c||c.date!==d.paidDate)return wait('CASH_LINK');
  const gross=multiply(d.amount,s.position.quantity);
  if(gross===null)return wait('AMOUNT_PRECISION');
  flows.push({id:d.id,gross,fx:c.fx,fee:c.fee,tax:c.tax});eligible.delete(d.id);
 }
 if(eligible.size)return wait('CASH_LINK');
 const net=reviewNetReturn({currency:s.currency,entry:{gross:entryGross,fx:e.entry.fx,fee:e.entry.fee},exit:{gross:exitGross,fx:exit.fx,fee:exit.fee,tax:exit.tax},cash:flows,complete:true,syntheticOnly:true});
 if(net.status!=='NET_RETURN_READY')return wait(net.reason);
 return {...locked,status:'NET_RETURN_READY',returnBasisPoints:net.returnBasisPoints,reinvestment:false};
}
