// Isolated research candidate. No network, orders, storage or production integration.
import {resolveResearchInstrument} from './long-term-instrument-registry-candidate-v17.mjs';
const money = n => Number.isSafeInteger(n) && n >= 0;
export function allocationCandidate({symbol,instrument,budgetKRW,basePercent,verifiedClose=false,calendarConfirmed=false,risk='unknown',opportunity=false,paused=false}={}){
 const result=(direction,reason,baseKRW=0,extraKRW=0)=>({direction,reason,baseKRW,extraKRW,unspentKRW:money(budgetKRW)?budgetKRW-baseKRW-extraKRW:null,researchOnly:true});
 if(paused || symbol==='CONY') return result('중지','신규 적립 제외 또는 사용자 중단');
 if(!resolveResearchInstrument({symbol,instrument})) return result('보류','관리 대상 미확인');
 if(!money(budgetKRW)||!Number.isInteger(basePercent)||basePercent<0||basePercent>100) return result('보류','예산 또는 실험 비율 미확인');
 if(verifiedClose!==true||calendarConfirmed!==true) return result('보류','확정 종가 또는 거래일 미검증');
 if(risk==='high') return result('중지','위험 기준 초과');
 if(risk!=='clear') return result('보류','종목별 위험 검증 대기');
 const base=Number(BigInt(budgetKRW)*BigInt(basePercent)/100n);
 const extra=opportunity===true?budgetKRW-base:0;
 return result(base+extra>0?'매수':'보류','실험용 배분; 실제 주문 아님',base,extra);
}
