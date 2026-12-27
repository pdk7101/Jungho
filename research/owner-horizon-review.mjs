// IEUM INVEST | Owner: 박정호; AI assistant: 이음.
import {reviewOwnerAnalysisRights} from './owner-analysis-rights.mjs';
import {explainHorizonProduct} from './horizon-product-explanation.mjs';
export function ownerHorizonReview({scope,records,now,instrument,packet,expected,horizon,incomeEvidence}={}){
 const blocked=reason=>({status:'blocked',reason,result:null,analysisReady:false,orders:[]});
 const rights=reviewOwnerAnalysisRights({scope,providers:packet?.provider?[packet.provider]:[],records,now});
 if(!rights.allowed)return blocked(rights.reason);
 if(!instrument?.id||!['KR','US'].includes(instrument.market)||packet.instrumentId!==instrument.id||packet.market!==instrument.market||packet.expected!==expected||!/^\d{8}$/.test(expected??''))return blocked('identity-or-date');
 if(packet.identityReviewed!==true||packet.calendarReviewed!==true||packet.sourceReviewed!==true||packet.adjustmentReviewed!==true||packet.volumeReviewed!==true)return blocked('evidence-unconfirmed');
 const result=explainHorizonProduct({horizon,type:instrument.type,history:{market:packet.market,bars:packet.bars,verifiedSessions:packet.verifiedSessions,expected,evidenceConfirmed:true},incomeEvidence});
 return {status:result.direction==='UNAVAILABLE'?'blocked':'research-only',reason:result.reason,result,analysisReady:false,orders:[]};
}
