// Owner: 박정호. AI assistant: 이음.
// Current free-only policy. No billing or client-supplied premium authorization.
const core=new Set(['technical-analysis','decision-explanation','exit-review','portfolio-basic','education-basic','discovery-basic']);
const future=new Set(['intraday','advanced-backtest','advanced-report','premium-ai','discovery-expanded']);
export function reviewFeature(feature) {
 if(core.has(feature)) return {eligible:true,reason:'free-core',requiresQuota:true,paidActive:false};
 if(future.has(feature)) return {eligible:false,reason:'future-feature-disabled',requiresQuota:false,paidActive:false};
 return {eligible:false,reason:'unknown-feature',requiresQuota:false,paidActive:false};
}
