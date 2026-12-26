// Presentation-only review. Never authorizes orders or changes existing policy.
export function technicalPolicyReview({technical,holdingId,policy}={}){
 const valid=technical?.researchOnly===true&&['BUY','WAIT','STOP'].includes(technical.direction);
 const verified=valid&&technical.evidenceStatus==='VERIFIED_INPUT';
 const confirmed=typeof holdingId==='string'&&holdingId.length>0&&policy?.holdingId===holdingId&&policy.confirmed===true&&typeof policy.paused==='boolean'&&typeof policy.capBlocked==='boolean'&&typeof policy.scheduleBlocked==='boolean'&&typeof policy.linkedBlocked==='boolean';
 const reasons=[];
 if(!confirmed)reasons.push('POLICY_UNCONFIRMED');
 else {if(policy.paused)reasons.push('OWNER_PAUSE');if(policy.capBlocked)reasons.push('CAP');if(policy.scheduleBlocked)reasons.push('SCHEDULE');if(policy.linkedBlocked)reasons.push('LINKED_POLICY');}
 return {holdingId,technical:valid?technical:null,policyStatus:!confirmed?'UNCONFIRMED':reasons.length?'BLOCKED':'CLEAR',policyReasons:reasons,reviewStatus:!verified?'EVIDENCE_UNAVAILABLE':technical.direction!=='BUY'?'TECHNICAL_NOT_BUY':reasons.length?'POLICY_HOLD':'USER_REVIEW',sellReview:confirmed&&policy.sellReview===true,researchOnly:true,orderAuthorized:false,orders:[]};
}
