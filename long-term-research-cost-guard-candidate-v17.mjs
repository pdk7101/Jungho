// No-cost research transport guard. A confirmation is a reviewer attestation, not a billing API.
const profiles=Object.freeze({KRX:{limit:249,providers:['KRX']},US_HISTORY:{limit:10,providers:['ALPACA','FRED']}});
export function createResearchRequestGate({profile,confirmedFree=false,requestBudget=0}={}){
 const rule=Object.hasOwn(profiles,profile)?profiles[profile]:null;
 if(!rule||confirmedFree!==true||!Number.isSafeInteger(requestBudget)||requestBudget!==rule.limit)throw Error('research data collection disabled: confirm zero incremental cost and exact bounded request budget');
 const used=new Set();let attempts=0;
 return Object.freeze({
  take(provider,key){
   if(!rule.providers.includes(provider)||typeof key!=='string'||!key.trim())throw Error('unapproved data source');
   const id=provider+':'+key;
   if(used.has(id)||attempts>=requestBudget)throw Error('duplicate request or research budget exhausted');
   used.add(id);attempts++;return attempts;
  },
  status(){return {profile,attempts,remaining:requestBudget-attempts,confirmedFreeAttestation:true};}
 });
}
