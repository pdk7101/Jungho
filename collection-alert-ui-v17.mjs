import {createCollectionAlertState} from './long-term-collection-alert-candidate-v17.mjs';
// No network, new storage or order capability. Popups acknowledge only; persistent banner stays until recovery.
export function mountCollectionAlerts(host,doc=document){
 if(!host)return {observe(){},reportResearch(){},reportStorageForecast(){},reportManagement(){}};
 const state=createCollectionAlertState();
 const make=(tag,text)=>{const el=doc.createElement(tag);if(text!==undefined)el.textContent=text;return el;};
 const list=make('div');list.setAttribute('role','status');list.setAttribute('aria-live','polite');
 const details=make('button','자료 제한 상세 확인');details.type='button';
 const dialog=make('dialog');dialog.setAttribute('aria-labelledby','data-collection-alert-title');
 dialog.style.cssText='max-width:min(92vw,560px);width:100%;background:#19253a;color:#eaf0fb;border:1px solid #d9b36b;border-radius:12px;padding:20px;';
 const h=make('h2','자료 수집 제한 안내');h.id='data-collection-alert-title';const body=make('div');
 const close=make('button','확인 (제한 해제 아님)');close.type='button';
 dialog.append(h,body,close);host.append(list,details,dialog);
 const text=n=>n.label+' · '+n.message+(n.historicalOnly?' · 최신 필요일 '+(n.expectedDate??'미확인')+' / 마지막 확인 기준 '+(n.lastVerifiedDate??'미확인'):'')+(n.affected.length?' · 확인 필요: '+n.affected.join(', '):'')+(n.storage?' · 필요 공간 '+n.storage.requiredBytes.toLocaleString('ko-KR')+' B / 정리 가능 '+n.storage.reclaimableBytes.toLocaleString('ko-KR')+' B':'')+(n.forecast?' · 사용량 '+n.forecast.usedPercent+'% / 잔여 '+n.forecast.freeBytes.toLocaleString('ko-KR')+' B / 예상 한도 도달 '+(n.forecast.daysToFull===null?'미확인':'약 '+n.forecast.daysToFull+'일'):'');
 function paint(s,force=false){
  host.hidden=!s.notices.length;
  list.replaceChildren(...s.notices.map(n=>make('p',text(n))));
  if(s.notices.some(n=>n.historicalOnly))list.append(make('p','이전 자료는 참고용입니다. 최신 확인이 필요한 분석만 보류되며, 확인 버튼은 유료 수집을 허용하지 않습니다.'));
  if(s.notices.some(n=>!n.historicalOnly))list.append(make('p','저장 공간 사전 예측이며 분석 중단이나 데이터 삭제를 의미하지 않습니다.'));
  body.replaceChildren(...s.notices.map(n=>make('p',text(n))),make('p',s.notices.some(n=>n.historicalOnly)?'무료 한도와 공급처 상태를 확인한 후 판단하세요. 수집 제한이 풀려 최신 자료가 확인되면 안내가 해제됩니다.':'저장 용량 예측은 참고용입니다. 새 측정값에 따라 경고가 갱신되며, 확인 버튼은 자료 삭제나 유료 수집을 허용하지 않습니다.'));
  if((force||s.popup.length)&&s.notices.length&&!dialog.open){
   if(typeof dialog.showModal==='function')dialog.showModal();else dialog.setAttribute('open','');
  }
  if(!s.notices.length&&dialog.open)dialog.close?.();
 }
 function acknowledge(){paint(state.acknowledge());if(typeof dialog.close==='function')dialog.close();else dialog.removeAttribute('open');}
 close.addEventListener('click',acknowledge);
 dialog.addEventListener('cancel',e=>{e.preventDefault();acknowledge();});
 details.addEventListener('click',()=>paint(state.snapshot(),true));
 return {observe(source,result){paint(state.update(source,result));},reportResearch(notice){paint(state.reportResearch(notice));},reportStorageForecast(notice){paint(state.reportStorageForecast(notice));},reportManagement(notices){paint(state.reportManagement(notices));}};
}
