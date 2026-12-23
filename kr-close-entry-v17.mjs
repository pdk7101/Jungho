// Next-session advisory only. Inputs must be independently verified.
export function evaluateKRClose({bar,cap,basis,graph,confirmed=false}={}){
 const result=(type,reason,qty=0)=>({type,reason,qty});
 const pos=n=>typeof n==='number'&&Number.isFinite(n)&&n>0;
 const t=bar?.trend,p=bar?.close;
 if(!confirmed||!pos(p)||!pos(t?.ma5)||!pos(t?.ma20)||typeof t.maRising!=='boolean'||!pos(bar.low20)||!pos(bar.high20)||bar.high20<=bar.low20)return result('wait','확정 일봉 검증 대기');
 if(!pos(cap))return result('wait','매수상한 확인 대기');
 if(p>cap)return result('stop','확정 종가 매수상한 초과');
 if(!graph||!['risk','support','neutral'].includes(graph.level))return result('wait','차트 위험 검증 대기');
 if(graph.level==='risk')return result('stop','거래량·약세 위험');
 if(!basis||!Number.isFinite(basis.qty)||basis.qty<0||(basis.qty>0&&!pos(basis.avgKRW)))return result('wait','보유 기록 확인 대기');
 const low=p<=Math.floor((bar.low20+(bar.high20-bar.low20)*.3)/5)*5&&(basis.qty===0||p<basis.avgKRW);
 const rising=t.ma5>t.ma20&&t.maRising&&p>=t.ma20*.99&&p<=t.ma20*1.04;
 return low||rising?result('buy','다음 거래일 1주 검토 · 시초가 상한 재확인',1):result('stop','저가·상승 추세 조건 미충족');
}
