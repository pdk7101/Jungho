import {quotaWindow} from './history-d1-meter.mjs';
export async function accountAnalytics({accountId,token,now,fetcher=fetch}={}){
 const unknown=reason=>({status:'UNKNOWN',reason,executionAuthorized:false});
 const window=quotaWindow(now);
 if(!window||typeof accountId!=='string'||!/^[a-f0-9]{32}$/i.test(accountId)||typeof token!=='string'||!token.trim()||now===window.startAt)return unknown('CONFIG_OR_WINDOW');
 const query='query Usage($account: String!, $start: Time!, $end: Time!) { viewer { accounts(filter: {accountTag: $account}) { d1AnalyticsAdaptiveGroups(limit: 1, filter: {datetime_geq: $start, datetime_lt: $end}) { sum { rowsRead rowsWritten } } } } }';
 try{
 const response=await fetcher('https://api.cloudflare.com/client/v4/graphql',{method:'POST',redirect:'error',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({query,variables:{account:accountId,start:new Date(window.startAt).toISOString(),end:new Date(now).toISOString()}})});
 if(!response.ok)return unknown(response.status===401||response.status===403?'API_AUTH':response.status===429?'API_LIMIT':'API_HTTP');
 let body;try{body=await response.json()}catch{return unknown('API_JSON')}
 const accounts=body?.data?.viewer?.accounts;
 if(body?.errors?.length)return unknown('GRAPHQL_ERROR');
 if(!Array.isArray(accounts)||accounts.length!==1)return unknown('ACCOUNT_RESPONSE');
 const groups=accounts[0].d1AnalyticsAdaptiveGroups;
 if(!Array.isArray(groups)||groups.length!==1)return unknown('GROUP_RESPONSE');
 const {rowsRead,rowsWritten}=groups[0].sum??{};
 if(![rowsRead,rowsWritten].every(n=>Number.isFinite(n)&&n>=0&&n<=Number.MAX_SAFE_INTEGER))return unknown('METRIC_RESPONSE');
 return {status:'ANALYTICS_ESTIMATE',windowId:window.windowId,reads:Math.ceil(rowsRead),writes:Math.ceil(rowsWritten),queriedThrough:now,accountWide:true,verified:false,executionAuthorized:false};
 }catch{return unknown('NETWORK_OR_RUNTIME');}
}
