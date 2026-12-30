// IEUM INVEST — 박정호 / AI assistance 이음. Synthetic fixed holding, no reinvestment.
export function reviewNetReturn({currency,entry,exit,cash,complete,syntheticOnly}={}){
 const locked={researchOnly:true,providerCalls:0,storageAuthorized:false,returnType:'NET_KRW_FIXED_HOLDING'};
 const wait=reason=>({...locked,status:'WAIT',reason});
 const scale=100000000n;
 const num=s=>{if(typeof s!=='string'||!/^(0|[1-9][0-9]{0,14})(\.[0-9]{1,8})?$/.test(s))return null;const [w,f='']=s.split('.');return BigInt(w)*scale+BigInt(f.padEnd(8,'0'))};
 if(syntheticOnly!==true||complete!==true||!['KRW','USD'].includes(currency)||!entry||!exit||!Array.isArray(cash)||cash.length>1000)return wait('INPUT');
 const convert=(amount,fx)=>{const a=num(amount),f=num(fx);return a===null||f===null||f<=0n||(currency==='KRW'&&f!==scale)?null:a*f};
 const buy=convert(entry.gross,entry.fx),sell=convert(exit.gross,exit.fx),buyFee=convert(entry.fee,entry.fx),sellFee=convert(exit.fee,exit.fx),tax=convert(exit.tax,exit.fx);
 if([buy,sell,buyFee,sellFee,tax].some(v=>v===null)||buy<=0n||sell<=0n||sellFee+tax>sell)return wait('TRADE');
 let income=0n;const ids=new Set();
 for(const c of cash){if(!c||typeof c.id!=='string'||!c.id||ids.has(c.id))return wait('CASH_ID');const gross=convert(c.gross,c.fx),withheld=convert(c.tax,c.fx),fee=convert(c.fee,c.fx);if([gross,withheld,fee].some(v=>v===null)||withheld+fee>gross)return wait('CASH');ids.add(c.id);income+=gross-withheld-fee}
 const cost=buy+buyFee,net=sell-sellFee-tax+income-cost;
 const n=net*10000n;const bp=(n<0n?-1n:1n)*(((n<0n?-n:n)+cost/2n)/cost);
 return {...locked,status:'NET_RETURN_READY',returnBasisPoints:bp.toString(),reinvestment:false};
}
