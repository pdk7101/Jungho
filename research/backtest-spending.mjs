// IEUM INVEST — 박정호 / AI assistance 이음. Research only.
const int=n=>Number.isSafeInteger(n)&&n>=0;
const monthOK=s=>typeof s==='string'&&/^\d{4}-(0[1-9]|1[0-2])$/.test(s);
export function reconcileSpending({month,budget,ratioBps,fills}={}){
 const fail=reason=>({status:'WAIT',reason,researchOnly:true,orders:[]});
 if(!monthOK(month)||!int(budget)||!int(ratioBps)||ratioBps>10000||!Array.isArray(fills))return fail('INPUT');
 let baseSpent=0,opportunitySpent=0;const ids=new Set(),keys=new Set();
 for(const f of fills){
  if(!f||!monthOK(f.month)||typeof f.id!=='string'||!f.id||ids.has(f.id)||f.verified!==true||!int(f.baseSpent)||!int(f.opportunitySpent)||!int(f.total)||f.baseSpent+f.opportunitySpent!==f.total)return fail('FILL');
  ids.add(f.id);
  if(f.opportunitySpent>0){if(typeof f.eventKey!=='string'||!f.eventKey||keys.has(f.eventKey))return fail('DUPLICATE_OPPORTUNITY');keys.add(f.eventKey);}
  if(f.month===month){baseSpent+=f.baseSpent;opportunitySpent+=f.opportunitySpent;}
 }
 if(!int(baseSpent)||!int(opportunitySpent))return fail('OVERFLOW');
 const baseCap=Number(BigInt(budget)*BigInt(ratioBps)/10000n),opportunityCap=budget-baseCap;
 return {status:baseSpent>baseCap||opportunitySpent>opportunityCap?'WAIT':'SPENDING_READY',reason:baseSpent>baseCap||opportunitySpent>opportunityCap?'POOL_OVERSPENT':null,month,baseSpent,opportunitySpent,baseRemaining:Math.max(0,baseCap-baseSpent),opportunityRemaining:Math.max(0,opportunityCap-opportunitySpent),usedEventKeys:[...keys],researchOnly:true,orders:[]};
}
