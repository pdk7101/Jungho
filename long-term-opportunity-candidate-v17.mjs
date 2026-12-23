// Research-only opportunity hypothesis. Thresholds must be supplied and backtested.
import {assessRisk} from './long-term-risk-candidate-v17.mjs';
import {allocationCandidate} from './long-term-allocation-candidate-v17.mjs';
export function opportunityCandidate({bars,expected,verifiedClose=false,calendarConfirmed=false,riskInput={},thresholds}={}){
 const no=reason=>({opportunity:false,reason,researchOnly:true});
 if(verifiedClose!==true||calendarConfirmed!==true)return no('unverified_market');
 if(assessRisk(riskInput).risk!=='clear')return no('risk_gate');
 if(!Array.isArray(bars)||bars.length<21||bars.at(-1)?.date!==expected)return no('missing_history');
 if(!bars.every((b,i)=>typeof b?.date==='string'&&/^\d{8}$/.test(b.date)&&Number.isFinite(b.close)&&b.close>0&&(!i||b.date>bars[i-1].date)))return no('invalid_history');
 const {minDrawdown,maxDrawdown,minRecovery}=thresholds||{};
 if(![minDrawdown,maxDrawdown,minRecovery].every(Number.isFinite)||minDrawdown<=0||maxDrawdown<minDrawdown||maxDrawdown>=1||minRecovery<0||minRecovery>=1)return no('invalid_hypothesis');
 const recent=bars.slice(-21),close=recent.at(-1).close,prior=recent.at(-2).close;
 const peak=Math.max(...recent.slice(0,-1).map(b=>b.close));
 const drawdown=1-close/peak,recovery=close/prior-1;
 const opportunity=drawdown>=minDrawdown&&drawdown<=maxDrawdown&&recovery>=minRecovery;
 return {opportunity,reason:opportunity?'hypothesis_met':'hypothesis_not_met',drawdown,recovery,researchOnly:true};
}
export function researchDecision(input={}){
 const riskInput={...input.riskInput,symbol:input.symbol,instrument:input.instrument,paused:input.paused};
 const risk=assessRisk(riskInput).risk;
 const signal=opportunityCandidate({...input,riskInput});
 return {...allocationCandidate({...input,risk,opportunity:signal.opportunity}),signal};
}
