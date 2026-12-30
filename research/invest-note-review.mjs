// IEUM INVEST — 박정호 / AI assistance 이음. Synthetic price-only review.
export function reviewNoteReturns({instrumentId,baselineDate,calendar,bars,cutoff,syntheticOnly=false}={}){
 const locked={researchOnly:true,providerCalls:0,storageAuthorized:false,returnType:'PRICE_ONLY'};
 const wait=reason=>({...locked,status:'WAIT',reason});
 const date=d=>typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(d).toISOString().slice(0,10)===d&&![0,6].includes(new Date(d).getUTCDay());
 if(syntheticOnly!==true||typeof instrumentId!=='string'||! /^(KR:(KOSPI|KOSDAQ|KRX-ETF):[A-Z0-9]{6}|US:US:[A-Z][A-Z0-9.-]{0,14})$/.test(instrumentId)||!Array.isArray(calendar)||calendar.length>3000||calendar.some((d,i)=>!date(d)||(i&&d<=calendar[i-1]))||!date(cutoff)||!Array.isArray(bars)||bars.length>3000)return wait('INPUT');
 const start=calendar.indexOf(baselineDate);if(start<0||baselineDate>cutoff)return wait('BASELINE');
 const map=new Map();
 for(const b of bars){
 if(b?.instrumentId!==instrumentId||!calendar.includes(b.date)||b.date>cutoff||map.has(b.date)||b.basis!=='SPLIT_ADJUSTED'||b.final!==true||typeof b.close!=='string'||! /^(0|[1-9][0-9]{0,14})(\.[0-9]{1,12})?$/.test(b.close))return wait('BAR');
 const [w,f='']=b.close.split('.');const p=BigInt(w)*1000000000000n+BigInt(f.padEnd(12,'0'));if(p<=0n)return wait('PRICE');map.set(b.date,p);
 }
 const base=map.get(baselineDate);if(!base)return wait('BASELINE_PRICE');
 const results=[30,90,252].map(sessions=>{
 const target=calendar[start+sessions];
 if(!target||target>cutoff)return {sessions,status:'PENDING',target:target??null};
 const p=map.get(target);if(!p)return {sessions,target,status:'MISSING_PRICE'};
 const delta=(p-base)*10000n;const abs=delta<0n?-delta:delta;const rounded=(abs+base/2n)/base;
 return {sessions,target,status:'READY',returnBasisPoints:((delta<0n?-1n:1n)*rounded).toString()};
 });
 return {...locked,status:'REVIEW_READY',results};
}
