// IEUM INVEST — 박정호 / AI 보조 이음. Synthetic fixture only.
import {fullBacktest} from '../backtest-full.mjs';
import {args} from './backtest-fixture.mjs';
const button=document.getElementById('run-backtest');
const status=document.getElementById('backtest-status');
const results=document.getElementById('backtest-results');
const money=n=>n.toLocaleString('ko-KR')+'원';
button.addEventListener('click',()=>{
 results.replaceChildren();
 try{
  const value=fullBacktest(args);
  if(value.status!=='COMPARISON_READY'||value.researchOnly!==true||value.policyApproved!==false||value.orders.length!==0)throw Error('blocked');
  for(const row of value.results){
   const card=document.createElement('div');card.className='metric';
   const title=document.createElement('strong');title.textContent='기본 '+row.baseBps/100+'% / 기회 '+row.opportunityBps/100+'%';
   const balance=document.createElement('p');balance.textContent='최종 가상 평가액 '+money(row.endingValue);
   const cash=document.createElement('p');cash.textContent='남은 가상 현금 '+money(row.endingCash);
   card.append(title,balance,cash);results.append(card);
  }
  status.textContent='가상 5개 비율 비교 완료 · 기회매수 기준 미승인 · 주문 없음';
 }catch{results.replaceChildren();status.textContent='비교 보류: 연구 결과를 표시하지 않습니다.';}
});
