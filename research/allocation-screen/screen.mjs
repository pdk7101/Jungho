// IEUM INVEST — 박정호 / AI 보조 이음. Synthetic research only.
import {integratedAllocation} from '../allocation-integrated.mjs';
const $=id=>document.getElementById(id);
const money=n=>n.toLocaleString('ko-KR')+'원';
const reasons={
  INVALID_OR_UNCONFIRMED_BUDGET:'예산 또는 비율을 확인하세요.',
  POOL_OVERSPENT:'기사용액이 배정된 예산을 초과했습니다.',
  INVALID_SYMBOL_OR_WEIGHT:'종목 비중이 잘못되었습니다.',
  WEIGHT_OVERFLOW:'종목 비중 합계가 100%를 초과했습니다.',
  DUPLICATE_SYMBOL:'중복 종목이 있습니다.',
  INTEGRATED_CAP_BLOCK:'예산 한도를 초과하여 계산이 차단되었습니다.',
  BASE_REFERENCE_ONLY:'기본 적립 참고액',
  SIGNAL_OR_ELIGIBILITY_BLOCK:'보류 또는 중지: 배분 없음',
  UNCONFIRMED_EVIDENCE:'시세 또는 환율 근거 미확인',
  NO_CONFIRMED_SESSIONS:'거래일 미확인',
  POLICY_UNCONFIRMED:'기회매수 기준 미승인'
};
const num=id=>$(id).valueAsNumber;
const bps=id=>Math.round(num(id)*100);
const signalLabels={BUY:'매수',HOLD:'보류',STOP:'중지'};
function input(){
 const common={confirmed:true,eligible:true,date:'20261230',expectedDate:'20261230',sessions:num('sessions')};
 return {budget:num('budget'),ratioBps:bps('ratio'),baseSpent:num('spent'),opportunitySpent:num('opportunity-spent'),month:'2027-01',spendingMonth:'2027-01',revision:1,expectedRevision:1,rows:[
  {...common,market:'KR',symbol:'DEMO-KR',weightBps:bps('kr-weight'),signal:$('kr-signal').value,close:4000},
  {...common,market:'US',symbol:'DEMO-US',weightBps:bps('us-weight'),signal:$('us-signal').value,close:20,fx:1300,fxVerified:true}
 ]};
}
function clear(message){
 $('details').hidden=true;$('rows').replaceChildren();
 for(const id of ['base-remaining','opportunity-remaining','base-total','opportunity-total'])$(id).textContent='';
 $('status').textContent=message;
}
function render(result,source){
 clear('계산 보류: '+(reasons[result.reason]??'입력값을 확인하세요.'));
 if(result.status!=='READY'||result.researchOnly!==true||result.orders?.length!==0)return;
 $('status').textContent='가상 계산 완료 · 기회매수 기준 미승인 · 주문 없음';
 $('base-remaining').textContent=money(result.pools.baseRemaining);
 $('opportunity-remaining').textContent=money(result.pools.opportunityRemaining);
 $('base-total').textContent=money(result.totals.base);
 $('opportunity-total').textContent=money(result.totals.opportunity);
 for(const [i,r] of result.rows.entries()){
  const row=document.createElement('div');row.className='row';
  const title=document.createElement('strong');title.textContent=r.symbol+' · ';
  const signal=document.createElement('span');signal.className='signal-'+source.rows[i].signal.toLowerCase();signal.textContent=signalLabels[source.rows[i].signal];title.append(signal);
  const amount=document.createElement('p');amount.textContent='기본 '+money(r.base)+' / 기회 '+money(r.opportunity)+' · '+(reasons[r.reason]??'계산 보류')+(r.opportunityReason?' · '+(reasons[r.opportunityReason]??'기회매수 차단'):'');
  row.append(title,amount);$('rows').append(row);
 }
 $('details').hidden=false;
}
$('simulation').addEventListener('input',()=>clear('입력값이 변경되었습니다. 다시 계산하세요.'));
$('simulation').addEventListener('submit',event=>{
 event.preventDefault();if(!$('simulation').checkValidity()){clear('입력 범위를 확인하세요.');return;}
 const source=input();
 try{render(integratedAllocation(source),source);}catch{clear('계산 오류: 연구 결과를 표시하지 않습니다.');}
});
