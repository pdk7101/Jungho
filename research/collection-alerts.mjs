// Pure presentation policy: no notification delivery, API calls or mutations.
export function collectionAlerts(input={}){
 const alerts=[];
 const add=(code,severity,message,action)=>alerts.push({code,severity,message,action});
 const validCount=x=>Number.isSafeInteger(x)&&x>=0;
 const markets=input?.markets;
 if(!Array.isArray(markets)||markets.length!==2||new Set(markets.map(m=>m?.market)).size!==2||markets.some(m=>!m||!['KR','US'].includes(m.market)||m.verified!==true||!validCount(m.total)||!validCount(m.confirmed)||m.confirmed>m.total)){
 add('CLOSE_UNVERIFIED','CRITICAL','확정 종가 상태를 확인할 수 없습니다.','자료 검증 전 관련 투자 판단 보류');
 }else for(const m of markets){
 if(m.confirmed<m.total)add('CLOSE_MISSING_'+m.market,'CRITICAL', (m.market==='KR'?'국내':'미국')+' 확정 종가 '+(m.total-m.confirmed)+'종목 부족','해당 종목의 최신 가격 기반 판단 보류');
 }
 const p=input?.plan;
 if(!p||!['REVIEW','WAIT','NO_MISSING'].includes(p.status))add('PLAN_UNVERIFIED','WARNING','수집 계획 상태 미확인','수집 조건 확인');
 else if(p.status==='WAIT')add('PLAN_WAIT','WARNING','자료 수집 계획 보류','한도 및 자료 검증 상태 확인');
 if(Array.isArray(p?.providers)&&p.providers.some(g=>g?.reason==='RATE_LIMIT'))add('RATE_LIMIT','WARNING','일부 API 호출 제한','제한 해제 후 재검토');
 const s=p?.storage;
 if(!s||!['NORMAL','WARNING','CRITICAL','BLOCK'].includes(s.status))add('STORAGE_UNVERIFIED','WARNING','저장공간 상태 미확인','무료 저장 한도 확인');
 else if(s.status!=='NORMAL')add('STORAGE_'+s.status,s.status==='WARNING'?'WARNING':'CRITICAL','저장공간 안전 한도 주의','추가 수집 전 용량 확인; 자동 삭제 금지');
 if(input?.historyVerified!==true)add('HISTORY_UNVERIFIED','WARNING','장기 일봉 확보 상태 미확인','장기 지표 검증 보류');
 else if(!validCount(input.historyMissing))add('HISTORY_UNVERIFIED','WARNING','장기 일봉 부족량 미확인','장기 지표 검증 보류');
 else if(input.historyMissing>0)add('HISTORY_MISSING','INFO','장기 일봉 '+input.historyMissing+'건 부족','확정 종가 우선 확보 후 부족분 수집 검토');
 const severity=alerts.some(a=>a.severity==='CRITICAL')?'CRITICAL':alerts.some(a=>a.severity==='WARNING')?'WARNING':alerts.length?'INFO':'NORMAL';
 return {severity,alerts,showWarning:severity==='CRITICAL'||severity==='WARNING',delivery:false,execute:false,orders:[],delete:[]};
}
