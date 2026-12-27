// IEUM INVEST | Owner: 박정호; AI assistant: 이음.
import {horizonPriceDirection} from './horizon-price-direction.mjs';
import {technicalDirection} from './technical-direction.mjs';
export function horizonProductReview({horizon,type,history,incomeEvidence}={}){
 const result=(direction,reason,price=null,product=null)=>({direction,reason,price,product,researchOnly:true,analysisReady:false,orders:[]});
 const income=horizon==='income';
 const price=horizonPriceDirection({horizon:income?'long':horizon,history:history?{...history,sessions:history.verifiedSessions}:undefined});
 const product=technicalDirection({type,history});
 if(price.direction==='UNAVAILABLE'||product.evidenceStatus!=='VERIFIED_INPUT')return result('UNAVAILABLE','EVIDENCE',price,product);
 if(price.direction==='STOP'||product.direction==='STOP')return result('STOP','TECHNICAL_RISK',price,product);
 if(income){
  if(!['dividend','coveredCall','highRiskIncome','mortgageReit','equityReit','bond','equity','index'].includes(type))return result('UNAVAILABLE','INCOME_PROFILE',price,product);
  if(incomeEvidence?.reviewed!==true||typeof incomeEvidence?.sustainable!=='boolean'||typeof incomeEvidence?.financialRiskAcceptable!=='boolean')return result('UNAVAILABLE','INCOME_EVIDENCE',price,product);
  if(!incomeEvidence.sustainable||!incomeEvidence.financialRiskAcceptable)return result('STOP','INCOME_RISK',price,product);
 }
 return result(price.direction==='BUY'&&product.direction==='BUY'?'BUY':'WAIT','COMBINED_HYPOTHESIS',price,product);
}
