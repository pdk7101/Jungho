// Owner: 박정호. AI assistant: 이음.
// Deployment default. Mixed mode is a future policy simulation only.
export const SERVICE_MODE = 0;
export function resolveTier(mode=SERVICE_MODE, verifiedEntitlement=false) {
 if(mode!==0 && mode!==1) return {tier:'free',reason:'invalid-mode',paidActive:false};
 if(mode===0) return {tier:'free',reason:'free-only',paidActive:false};
 return {tier:verifiedEntitlement===true?'paid-candidate':'free',reason:'mixed-mode-preview',paidActive:false};
}
// Never accept verifiedEntitlement from a client in future integration.
// No billing, paid calls or feature activation from this module.
