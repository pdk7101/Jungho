// IEUM INVEST — 박정호 / AI assistance 이음. Synthetic only.
export function reviewCashReturn({instrumentId,currency,baseline,target,distributions,complete=false,syntheticOnly=false}={}){
 const locked={researchOnly:true,providerCalls:0,storageAuthorized:false,returnType:'GROSS_CASH_NO_REINVESTMENT'};
 const wait=reason=>({...locked,status:'WAIT',reason});
 const date=d=>typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(d).toISOString().slice(0,10)===d;
 const amount=s=>{if(typeof s!=='string'||!/^(0|[1-9][0-9]{0,14})(\.[0-9]{1,12})?$/.test(s))return null;const [w,f='']=s.split('.');return BigInt(w)*1000000000000n+BigInt(f.padEnd(12,'0'))};
 if(syntheticOnly!==true||complete!==true||typeof instrumentId!=='string'||!/^(KR:(KOSPI|KOSDAQ|KRX-ETF):[A-Z0-9]{6}|US:US:[A-Z][A-Z0-9.-]{0,14})$/.test(instrumentId)||currency!==(instrumentId.startsWith('KR:')?'KRW':'USD')||!Array.isArray(distributions)||distributions.length>1000)return wait('INPUT');
 if([baseline,target].some(b=>!b||b.instrumentId!==instrumentId||b.currency!==currency||b.basis!=='SPLIT_ADJUSTED'||b.final!==true||!date(b.date))||baseline.date>=target.date)return wait('PRICE_SCOPE');
 const base=amount(baseline.close),end=amount(target.close);if(base===null||end===null||base<=0n||end<=0n)return wait('PRICE');
 let cash=0n;const ids=new Set();
 for(const d of distributions){
 if(!d||typeof d.id!=='string'||!d.id||ids.has(d.id)||d.instrumentId!==instrumentId||d.currency!==currency||d.basis!=='SPLIT_ADJUSTED_PER_SHARE'||d.gross!==true||!date(d.exDate)||!date(d.paidDate)||d.exDate<=baseline.date||d.paidDate<d.exDate||d.paidDate>target.date)return wait('DISTRIBUTION');
 const v=amount(d.amount);if(v===null)return wait('AMOUNT');ids.add(d.id);cash+=v;
 }
 const bp=v=>{const n=v*10000n;return ((n<0n?-1n:1n)*(((n<0n?-n:n)+base/2n)/base)).toString()};
 return {...locked,status:'CASH_RETURN_READY',priceBasisPoints:bp(end-base),cashBasisPoints:bp(cash),totalBasisPoints:bp(end-base+cash)};
}
