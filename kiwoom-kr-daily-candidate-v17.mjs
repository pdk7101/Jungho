// Kiwoom KRX regular-session raw daily candidate (ka11081).
// No DB, order, scheduler, token issuance, or production signal activation.
// https://openapi.kiwoom.com/m/guide/apiguide/07/ka11081
const url="https://api.kiwoom.com/api/dostk/chart";
const validCode=s=>typeof s==="string"&&/^[0-9A-Z]{6}$/.test(s);
function validDate(s){
 if(typeof s!=="string"||!/^\d{8}$/.test(s))return false;
 const d=new Date(s.slice(0,4)+"-"+s.slice(4,6)+"-"+s.slice(6)+"T00:00:00Z");
 return Number.isFinite(+d)&&d.toISOString().slice(0,10).replaceAll("-","")===s&&![0,6].includes(d.getUTCDay());
}
function rawPrice(s){
 if(typeof s!=="string"||!/^[-+]?\d+$/.test(s))return null;
 const n=Math.abs(Number(s));return Number.isSafeInteger(n)&&n>0?n:null;
}
function volume(s){
 if(typeof s!=="string"||!/^\d+$/.test(s))return null;
 const n=Number(s);return Number.isSafeInteger(n)&&n>=0?n:null;
}
export function kiwoomDailyRequest(symbol,expected){
 if(!validCode(symbol)||!validDate(expected))throw Error("invalid_request");
 return {stk_cd:symbol,base_dt:expected,upd_stkpc_tp:"0"};
}
export function parseKiwoomDaily(body,symbol,expected){
 kiwoomDailyRequest(symbol,expected);
 if(body?.return_code!==0)throw Error("provider_rejected");
 if(body.stk_cd!==symbol||!Array.isArray(body.result_list)||body.result_list.length>1000)throw Error("invalid_response");
 const matches=body.result_list.filter(x=>x?.dt===expected);
 if(matches.length!==1)throw Error(matches.length?"duplicate_date":"missing_date");
 const x=matches[0],o=rawPrice(x.open_pric),h=rawPrice(x.high_pric),l=rawPrice(x.low_pric),c=rawPrice(x.cur_prc),v=volume(x.trde_qty);
 if([o,h,l,c,v].some(n=>n===null)||h<Math.max(o,c)||l>Math.min(o,c)||l>h)throw Error("invalid_bar");
 return {symbol,currency:"KRW",date:expected,open:o,high:h,low:l,close:c,volume:v,source:"Kiwoom KRX ka11081 raw candidate",officialConfirmed:false,regularSessionConfirmed:false,signalEligible:false};
}
export async function queryKiwoomDaily({symbol,expected,accessToken,fetchImpl=fetch}){
 const body=kiwoomDailyRequest(symbol,expected);
 if(typeof accessToken!=="string"||!accessToken||/[\s]/.test(accessToken))throw Error("credentials_missing");
 let r;
 try{
  r=await fetchImpl(url,{method:"POST",headers:{"Content-Type":"application/json;charset=UTF-8",Authorization:"Bearer "+accessToken,"api-id":"ka11081"},body:JSON.stringify(body),redirect:"manual",signal:AbortSignal.timeout(10000)});
 }catch(_){throw Error("network_or_timeout");}
 if(!r.ok)throw Error([401,403,429].includes(r.status)?"http_"+r.status:r.status>=300&&r.status<400?"upstream_redirect":"http_error");
 let data;try{data=await r.json();}catch(_){throw Error("invalid_json");}
 return parseKiwoomDaily(data,symbol,expected);
}
