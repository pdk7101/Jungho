// Read-only inspection. No deployment, no broker requests, no data writes, no retries.
import {fileURLToPath} from 'node:url';
import path from 'node:path';
export const SQL = "SELECT trade_date, json_array_length(payload, '$.bars') AS symbols, json_extract(payload, '$.verified') AS verified, received_at FROM kr_mobile_candidate_v17 WHERE trade_date = ? LIMIT 2";
function isDay(s){
 if(typeof s!=='string'||!/^\d{8}$/.test(s))return false;
 const iso=s.slice(0,4)+'-'+s.slice(4,6)+'-'+s.slice(6);
 const d=new Date(iso+'T00:00:00Z');
 return Number.isFinite(+d)&&d.toISOString().slice(0,10)===iso;
}
const fail=code=>{throw Error(code)};
async function limitedJSON(response){
 if(!response.body)fail('response_missing');
 const reader=response.body.getReader(),decoder=new TextDecoder('utf-8',{fatal:true});
 let size=0,body='';
 try{
  for(;;){const {done,value}=await reader.read();if(done)break;
   size+=value.byteLength;if(size>65536){await reader.cancel();fail('response_too_large');}
   body+=decoder.decode(value,{stream:true});
  }
  return JSON.parse(body+decoder.decode());
 }finally{reader.releaseLock();}
}
export async function inspectCandidate(env,date,fetcher=fetch){
 if(!isDay(date))fail('invalid_trade_date');
 const account=env.V17_CF_ACCOUNT_ID,db=env.V17_CF_D1_ID,token=env.V17_CF_D1_READ_TOKEN;
 if(!/^[a-f0-9]{32}$/i.test(account||'')||!/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(db||'')||typeof token!=='string'||!/^[A-Za-z0-9_-]{20,256}$/.test(token))fail('read_only_credentials_not_configured');
 const url='https://api.cloudflare.com/client/v4/accounts/'+account+'/d1/database/'+db+'/query';
 let res;
 try{res=await fetcher(url,{method:'POST',redirect:'error',cache:'no-store',signal:AbortSignal.timeout(10000),headers:{Authorization:'Bearer '+token,'Content-Type':'application/json',Accept:'application/json'},body:JSON.stringify({sql:SQL,params:[date]})});}
 catch{fail('api_connection_failed');}
 if(res.redirected)fail('unexpected_redirect');
 if(res.status===401||res.status===403)fail('read_permission_denied');
 if(res.status!==200)fail('api_http_failed');
 let data;try{data=await limitedJSON(res);}catch{fail('invalid_api_response');}
 if(data?.success!==true||!Array.isArray(data.result)||data.result.length!==1||data.result[0]?.success!==true||!Array.isArray(data.result[0].results))fail('invalid_api_result');
 const {results,meta}=data.result[0];
 if(meta?.changed_db===true||(typeof meta?.rows_written==='number'&&meta.rows_written!==0)||(typeof meta?.changes==='number'&&meta.changes!==0))fail('unexpected_write_metadata');
 const base={tradeDate:date,automaticUploadConfirmed:false,independentKRXVerified:false,signalEligible:false};
 if(results.length===0)return {...base,state:'not_stored'};
 if(results.length!==1)fail('unexpected_result_count');
 const row=results[0];
 if(row?.trade_date!==date||row.symbols!==6||row.verified!==0||typeof row.received_at!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/.test(row.received_at)||!Number.isFinite(Date.parse(row.received_at)))fail('unexpected_candidate_metadata');
 return {...base,state:'stored_candidate',symbols:row.symbols,receivedKst:new Date(Date.parse(row.received_at)+9*3600000).toISOString().replace('Z','+09:00')};
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const safeCodes=new Set(['invalid_trade_date','read_only_credentials_not_configured','api_connection_failed','unexpected_redirect','read_permission_denied','api_http_failed','invalid_api_response','invalid_api_result','unexpected_write_metadata','unexpected_result_count','unexpected_candidate_metadata']);
 try{if(process.argv.length!==3)fail('invalid_trade_date');console.log(JSON.stringify(await inspectCandidate(process.env,process.argv[2])));}
 catch(e){console.error(safeCodes.has(e?.message)?e.message:'inspection_failed');process.exitCode=1;}
}
