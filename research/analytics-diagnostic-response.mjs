const reasons=new Set(['CONFIG_OR_WINDOW','API_AUTH','API_LIMIT','API_HTTP','API_JSON','GRAPHQL_ERROR','ACCOUNT_RESPONSE','GROUP_RESPONSE','METRIC_RESPONSE','NETWORK_OR_RUNTIME']);
export function diagnosticResponse(result){
 if(result?.status==='ANALYTICS_ESTIMATE'&&result.verified===false&&result.executionAuthorized===false&&[result.reads,result.writes,result.queriedThrough].every(n=>Number.isSafeInteger(n)&&n>=0)&&result.queriedThrough<=8640000000000000&&result.windowId===new Date(result.queriedThrough).toISOString().slice(0,10)){
 return {httpStatus:200,body:{status:'ANALYTICS_ESTIMATE',windowId:result.windowId,reads:result.reads,writes:result.writes,queriedThrough:result.queriedThrough,verified:false,executionAuthorized:false}};
 }
 return {httpStatus:503,body:{status:'UNKNOWN',reason:result?.status==='UNKNOWN'&&reasons.has(result.reason)?result.reason:'UNCLASSIFIED',executionAuthorized:false}};
}
