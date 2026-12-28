const labels=Object.freeze({CONFIG_OR_WINDOW:'환경설정 또는 조회 기간 확인 필요',API_AUTH:'Analytics API 인증·권한 확인 필요',API_LIMIT:'API 호출 한도 도달',API_HTTP:'Analytics API HTTP 오류',API_JSON:'API 응답 형식 오류',GRAPHQL_ERROR:'GraphQL 조회 오류',ACCOUNT_RESPONSE:'계정 응답 확인 필요',GROUP_RESPONSE:'사용량 그룹 응답 확인 필요',METRIC_RESPONSE:'사용량 수치 확인 필요',NETWORK_OR_RUNTIME:'네트워크 또는 실행 오류',UNCLASSIFIED:'미분류 오류'});
export function diagnosticLabel(status,body){
 const fallback='사용량 미확인 · 실행 승인 아님';
 if(status!==503||body?.status!=='UNKNOWN'||body.executionAuthorized!==false||typeof body.reason!=='string'||!Object.hasOwn(labels,body.reason))return fallback;
 return labels[body.reason]+' · 실행 승인 아님';
}
