// Read-only monthly contribution guard. Holdings and distributions are not deposits.
export function monthlyFunding({limit,contributed,planned,confirmed=false}={}){
 const won=v=>Number.isSafeInteger(v)&&v>=0;
 if(!confirmed||!won(limit)||limit===0||!won(contributed)||!won(planned))return {status:'wait',remaining:null,projected:null,reason:'월 입금액 또는 예정 신규 투자금 미확인'};
 const projected=contributed+planned;
 if(!won(projected))return {status:'wait',remaining:null,projected:null,reason:'예산 계산 범위 초과'};
 return {status:projected>limit?'stop':'within',remaining:Math.max(0,limit-contributed),projected,reason:projected>limit?'월 신규 투자금 한도 초과':'월 신규 투자금 한도 이내'};
}
