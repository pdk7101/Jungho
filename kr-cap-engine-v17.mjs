// Extracted from v16 index.html; no DOM or storage access.
export function createKRCapEngine({settings={},byId={},verified=()=>false}={}){
 const valid=n=>n!==null&&n!==undefined&&String(n).trim()!==''&&Number.isFinite(Number(n))&&Number(n)>0;
 const round5=n=>Math.floor(n/5)*5;
function effectiveCap(id){
 // Three independent modes: moving-average only, user cap only, and lower of both.
 if(!['robot','space','sol'].includes(id))return {value:null,reason:'상한 대상 종목 아님'};
 var key=id==='robot'?'robotCap':id==='space'?'spaceCap':'solCap';
 var mode=['ma','manual','both'].includes(settings.capMode)?settings.capMode:'ma';
 var manualCap=valid(settings[key])?Number(settings[key]):null;
 if(mode==='manual')return {value:manualCap,manual:manualCap,auto:null,mode:mode,
  reason:manualCap===null?'직접 지정 상한 입력 필요':'직접 지정 상한'};
 if(mode==='both'&&manualCap===null)return {value:null,manual:null,auto:null,mode:mode,reason:'직접 지정 상한 입력 필요'};
 var x=byId[id];
 if(!verified(id))return {value:null,manual:manualCap,auto:null,mode:mode,reason:'확정 일봉·이동평균선 확인 대기'};
 var t=x.trend;
 if(!valid(t.ma20)||!valid(t.ma5))return {value:null,manual:manualCap,auto:null,mode:mode,reason:'5·20일선 자료 부족'};
 var up=Number(t.ma5)>Number(t.ma20)&&!!t.maRising;
 var down=Number(t.ma5)<Number(t.ma20)&&!t.maRising;
 var scale=up?1.02:down?0.98:1;
 var auto=round5(Number(t.ma20)*scale);
 if(!valid(auto))return {value:null,manual:manualCap,auto:null,mode:mode,reason:'이동평균선 상한 계산 실패'};
 var reason=up?'상승: 20일선 × 102%':down?'약세: 20일선 × 98%':'중립: 20일선 × 100%';
 if(mode==='ma')return {value:auto,manual:manualCap,auto:auto,mode:mode,reason:'이동평균선 자동 · '+reason,sourceDate:x.date};
 return {value:Math.min(auto,manualCap),manual:manualCap,auto:auto,mode:mode,
  reason:'이동평균선 & 직접 지정 · '+reason+' · 더 낮은 상한 선택',sourceDate:x.date};
}

 return effectiveCap;
}
