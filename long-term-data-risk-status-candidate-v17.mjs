// Keep evidence-based risk evaluation independent from a missing current price. Research only.
import {assessRisk} from './long-term-risk-candidate-v17.mjs';
import {researchDecision} from './long-term-opportunity-candidate-v17.mjs';
export function evaluateWithDataStatus(input={}){
 const risk=assessRisk({...input.riskInput,symbol:input.symbol,instrument:input.instrument,paused:input.paused});
 const latest=input.bars?.at?.(-1)?.date??null;
 const current=input.verifiedClose===true&&input.calendarConfirmed===true&&typeof input.expected==='string'&&latest===input.expected;
 // Only block the unavailable current-price calculation. Other verified risk evidence remains visible.
 const dataStatus=current?'current_verified':latest?'historical_only':'unavailable';
 const allocation=current?researchDecision(input):{direction:input.paused||input.symbol==='CONY'?'중지':'보류',reason:input.paused||input.symbol==='CONY'?'사용자 중단 또는 신규 적립 제외':'최신 자료 미확인 · 가격 기반 적립 계산 보류',baseKRW:0,extraKRW:0,unspentKRW:Number.isSafeInteger(input.budgetKRW)&&input.budgetKRW>=0?input.budgetKRW:null,researchOnly:true};
 return {dataStatus,lastPriceDate:latest,expected:input.expected??null,risk,allocation,collectionAlert:input.collectionAlert??null,automaticOrder:false,researchOnly:true};
}
