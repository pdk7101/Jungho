// IEUM INVEST — 박정호 / AI assistance 이음. Research only.
const integer=n=>Number.isSafeInteger(n)&&n>=0;
const bps=n=>integer(n)&&n<=10000;
const profiles=new Set(['index','dividend','coveredCall','mortgageReit','equityReit','specialTheme','bond','growth','equity','highRiskIncome']);
export function opportunity(input={}){
 const {policy,evidence,remaining,weightBps,reconciliation}=input??{};
 const result=(reason,amount=0,eventKey=null)=>({reason,amount,eventKey,researchOnly:true,orders:[]});
 if(!policy||policy.approved!==true||typeof policy.version!=='string'||!policy.version.trim()||!profiles.has(policy.profile)||!bps(policy.eventBps)||!bps(policy.minPullbackBps)||!bps(policy.maxPullbackBps)||policy.minPullbackBps>policy.maxPullbackBps)return result('POLICY_UNCONFIRMED');
 if(!integer(remaining)||!bps(weightBps))return result('BUDGET_UNCONFIRMED');
 if(!evidence||evidence.signal!=='BUY'||evidence.confirmed!==true||evidence.eligible!==true||evidence.profile!==policy.profile||evidence.riskVerified!==true||evidence.adjustedHistoryVerified!==true||evidence.recoveryConfirmed!==true)return result('EVIDENCE_BLOCK');
 if(!['KR','US'].includes(evidence.market)||typeof evidence.symbol!=='string'||!/^[A-Z0-9][A-Z0-9.-]*$/.test(evidence.symbol)||!/^\d{8}$/.test(evidence.date??'')||evidence.date!==evidence.expectedDate)return result('DATE_OR_SYMBOL_BLOCK');
 if(evidence.market==='US'&&(!Number.isFinite(evidence.fx)||evidence.fx<=0||evidence.fxVerified!==true))return result('FX_BLOCK');
 if(policy.profile==='highRiskIncome'&&policy.highRiskEligible!==true)return result('HIGH_RISK_BLOCK');
 if(!bps(evidence.pullbackBps)||evidence.pullbackBps<policy.minPullbackBps||evidence.pullbackBps>policy.maxPullbackBps)return result('PULLBACK_BLOCK');
 const key=JSON.stringify([evidence.market,evidence.symbol,evidence.date,policy.version]);
 if(reconciliation?.confirmed!==true||!Array.isArray(reconciliation.usedEventKeys)||reconciliation.pending!==0)return result('RECONCILIATION_BLOCK');
 if(reconciliation.usedEventKeys.includes(key))return result('DUPLICATE_EVENT');
 const amount=Number(BigInt(remaining)*BigInt(weightBps)*BigInt(policy.eventBps)/100000000n);
 return result('RESEARCH_REFERENCE',amount,key);
}
