// IEUM INVEST — 박정호 / AI assistance 이음. Research only.
const integer=n=>Number.isSafeInteger(n)&&n>=0;
const bps=n=>integer(n)&&n<=10000;
const portion=(n,w)=>Number(BigInt(n)*BigInt(w)/10000n);
export function allocate(input={}){
 const {budget,ratioBps,baseSpent,opportunitySpent,month,revision,expectedRevision,spendingMonth,rows}=input??{};
 const wait=reason=>({status:'WAIT',reason,rows:[],researchOnly:true,orders:[]});
 if(![budget,baseSpent,opportunitySpent,revision,expectedRevision].every(integer)||!bps(ratioBps)||revision!==expectedRevision||!/^\d{4}-(0[1-9]|1[0-2])$/.test(month??'')||spendingMonth!==month||!Array.isArray(rows))return wait('INVALID_OR_UNCONFIRMED_BUDGET');
 const baseCap=portion(budget,ratioBps),opportunityCap=budget-baseCap;
 const baseRemaining=Math.max(0,baseCap-baseSpent),opportunityRemaining=Math.max(0,opportunityCap-opportunitySpent);
 const pools={baseCap,opportunityCap,baseRemaining,opportunityRemaining};
 if(baseSpent>baseCap||opportunitySpent>opportunityCap)return {...wait('POOL_OVERSPENT'),pools};
 const seen=new Set();let weights=0;
 for(const row of rows){
  if(!row||!['KR','US'].includes(row.market)||typeof row.symbol!=='string'||!/^[A-Z0-9][A-Z0-9.-]*$/.test(row.symbol)||!bps(row.weightBps))return wait('INVALID_SYMBOL_OR_WEIGHT');
  const key=row.market+':'+row.symbol;
  if(seen.has(key))return wait('DUPLICATE_SYMBOL');
  seen.add(key);weights+=row.weightBps;if(weights>10000)return wait('WEIGHT_OVERFLOW');
 }
 const output=rows.map(row=>{
  const result={market:row.market,symbol:row.symbol,date:row.date??null,base:0,opportunity:0};
  if(row.signal!=='BUY'||row.eligible!==true)return {...result,reason:'SIGNAL_OR_ELIGIBILITY_BLOCK'};
  if(row.confirmed!==true||!/^\d{8}$/.test(row.date??'')||row.date!==row.expectedDate||!Number.isFinite(row.close)||row.close<=0||(row.market==='US'&&(!Number.isFinite(row.fx)||row.fx<=0||row.fxVerified!==true)))return {...result,reason:'UNCONFIRMED_EVIDENCE'};
  if(!integer(row.sessions)||row.sessions===0)return {...result,reason:'NO_CONFIRMED_SESSIONS'};
  return {...result,base:Math.floor(portion(baseRemaining,row.weightBps)/row.sessions),reason:'BASE_REFERENCE_ONLY'};
 });
 return {status:'READY',pools,rows:output,researchOnly:true,orders:[]};
}
