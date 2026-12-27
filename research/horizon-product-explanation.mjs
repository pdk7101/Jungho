// IEUM INVEST | Owner: 박정호; AI assistant: 이음.
import {horizonProductReview} from './horizon-product-review.mjs';
const labels={trend:'장기 추세',shortTrend:'단기 이동평균선',momentum:'MACD 모멘텀',rsi:'RSI 허용 범위',volatility:'변동성 한도',drawdown:'하락률 한도',price:'이동평균선 대비 가격',volume:'거래량 조건'};
const reasons={EVIDENCE:'필수 시세 또는 종목 유형 증거 부족',TECHNICAL_RISK:'가격 추세 또는 종목별 기술 위험 조건 충족',INCOME_PROFILE:'배당투자 유형 미확인',INCOME_EVIDENCE:'배당 지속성과 재무 위험 증거 부족',INCOME_RISK:'배당 지속성 또는 재무 위험 조건 미충족',COMBINED_HYPOTHESIS:'투자 기간과 종목 유형 조건을 함께 평가'};
export function explainHorizonProduct(input){
 const r=horizonProductReview(input);
 const checks=Object.entries(r.product?.checks??{}).filter(([k,v])=>Object.hasOwn(labels,k)&&typeof v==='boolean').map(([key,passed])=>({key,label:labels[key],passed}));
 const metrics=r.product?.metrics??null;
 return {direction:r.direction,reason:r.reason,summary:reasons[r.reason]??'판단 근거 미확인',priceDirection:r.price?.direction??null,productDirection:r.product?.direction??null,checks,metrics,limitations:['연구용 전략 가설이며 실제 투자 성과 미검증','자동 주문 없음','실제 투자 판단에 사용 불가'],researchOnly:true,analysisReady:false,orders:[]};
}
