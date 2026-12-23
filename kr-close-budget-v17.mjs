// Preserve v16 daily budget behavior; never submit orders.
export function krCloseBudget(rows,closes,dailyBudget){
 const out=Object.fromEntries(Object.entries(rows).map(([id,row])=>[id,{...row}]));
 const buys=Object.keys(out).filter(id=>out[id].type==='buy');
 const pos=n=>typeof n==='number'&&Number.isFinite(n)&&n>0;
 const valid=buys.every(id=>pos(closes?.[id])&&Number.isSafeInteger(out[id].qty)&&out[id].qty>0);
 const estimated=valid?buys.reduce((sum,id)=>sum+out[id].qty*closes[id],0):null;
 const unset=dailyBudget===null||dailyBudget===undefined||dailyBudget==='';
 const budget=unset?null:Number(dailyBudget);
 const invalidBudget=!unset&&!pos(budget);
 const overBudget=valid&&!invalidBudget&&budget!==null&&estimated>budget;
 if(!valid||!Number.isFinite(estimated)||invalidBudget||overBudget)for(const id of buys)out[id]={...out[id],type:'wait',qty:0,reason:overBudget?'하루 예산 초과 · 수량 조정 전 보류':'예산 또는 예상 매수금액 검증 대기'};
 return {rows:out,estimated,budget:invalidBudget?null:budget,overBudget,verified:valid&&Number.isFinite(estimated)&&!invalidBudget,budgetConfigured:!unset&&!invalidBudget};
}
