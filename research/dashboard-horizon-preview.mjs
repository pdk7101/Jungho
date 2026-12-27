// IEUM INVEST | Owner: 박정호; AI assistant: 이음.
import {explainHorizonProduct} from './horizon-product-explanation.mjs';
export function dashboardHorizonPreview({preview=false,synthetic=false,input}={}){
 if(preview!==true||synthetic!==true)return null;
 const r=explainHorizonProduct(input);
 return {schema:'ieum-horizon-preview-v1',label:'연구용 가상 데이터 · 실제 투자 판단 아님',direction:r.direction,summary:r.summary,checks:r.checks,metrics:r.metrics,limitations:r.limitations,analysisReady:false,orders:[]};
}
