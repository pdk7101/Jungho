// IEUM INVEST | Owner: 박정호; AI assistant: 이음.
import {explainHorizonProduct} from './horizon-product-explanation.mjs';
export function dashboardHorizonPreview({preview=false,synthetic=false,input}={}){
 if(preview!==true||synthetic!==true)return null;
 const r=explainHorizonProduct(input);
 return {schema:'ieum-horizon-preview-v1',label:'연구용 가상 데이터 · 실제 투자 판단 아님',direction:r.direction,summary:r.summary,checks:r.checks,metrics:r.metrics,limitations:r.limitations,analysisReady:false,orders:[]};
}

// Existing readiness host; no new menu, storage, network or order actions.
export function paintHorizonPreview(doc,options={}){
 const host=doc?.getElementById?.('v17-close-readiness');if(!host)return false;
 host.querySelector('[data-horizon-preview]')?.remove();
 const r=dashboardHorizonPreview(options);if(!r)return false;
 const section=doc.createElement('section');section.dataset.horizonPreview='true';
 const line=text=>{const p=doc.createElement('p');p.textContent=text;section.append(p);};
 line(r.label);line(({BUY:'매수',WAIT:'보류',STOP:'중지',UNAVAILABLE:'판단 불가'})[r.direction]+' · '+r.summary);
 for(const c of r.checks)line(c.label+' · '+(c.passed?'충족':'미충족'));
 for(const l of r.limitations)line(l);
 host.append(section);return true;
}
