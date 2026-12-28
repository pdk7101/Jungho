import {createTechnicalSignal} from './technical-signal-view.mjs';
import {technicalPolicyReview} from './technical-policy-review.mjs';
// Explicit preview only. Caller supplies an isolated host and canonical holding identity.
export function paintTechnicalPreview(doc,host,{preview=false,holding,technical,policy}={}){
 if(!doc?.createElement||!host?.querySelector||!host?.append)return {rendered:false};
 host.querySelector('[data-ieum-technical-preview]')?.remove();
 if(preview!==true||!holding?.id||!holding.instrumentId||technical?.instrumentId!==holding.instrumentId||technical.researchOnly!==true)return {rendered:false};
 const review=technicalPolicyReview({technical,holdingId:holding.id,policy});
 const section=doc.createElement('section');section.dataset.ieumTechnicalPreview='true';
 section.style.cssText='max-width:100%;min-width:0;overflow-wrap:anywhere;box-sizing:border-box';
 const heading=doc.createElement('p');heading.textContent='연구용 기술적 판단 · 운영 판단 아님';section.append(heading,createTechnicalSignal(doc,technical));
 const note=doc.createElement('p');
 const reasons={OWNER_PAUSE:'자동매수 중지 유지',CAP:'매수 한도 제한',SCHEDULE:'일정 조건 대기',LINKED_POLICY:'연계 매수 조건 대기',POLICY_UNCONFIRMED:'사용자 설정 미확인'};
 note.textContent='사용자 설정: '+(review.policyReasons.map(r=>reasons[r]).join(' · ')||'제한 없음')+(review.sellReview?' · 매도 검토 별도':'');
 section.append(note);host.append(section);
 return {rendered:true,orderAuthorized:false};
}
