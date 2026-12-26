let key=(process.env.DATA_GO_KR_SERVICE_KEY||'').trim();
if(/%[0-9a-f]{2}/i.test(key)){try{key=decodeURIComponent(key);console.log('Encoded key normalized once')}catch{console.log('Invalid key encoding');process.exit(1)}}
if(!key){console.log('Missing secret');process.exit(1)}
const targetDate='20260626'; // historical date previously observed in KRX sample; avoid next-business-day publication lag
let ok=0;
console.log('Secret present; no value logged');
for(const [service,op,code] of [['GetStockSecuritiesInfoService_V3','getStockPriceInfo_V3','003280'],['GetSecuritiesProductInfoService_V3','getETFPriceInfo_V3','329200']]){
try{
const u=new URL('https://apis.data.go.kr/1160100/'+service+'/'+op);
u.search=new URLSearchParams({serviceKey:key,resultType:'json',pageNo:'1',numOfRows:'10',basDt:targetDate,srtnCd:code});
const r=await fetch(u,{redirect:'error',signal:AbortSignal.timeout(20000)});
console.log(op,'HTTP',r.status);
if(!r.ok){const body=await r.text();const known=['SERVICE_KEY_IS_NOT_REGISTERED_ERROR','SERVICE_ACCESS_DENIED_ERROR','INVALID_REQUEST_PARAMETER_ERROR','MANDATORY_REQUEST_PARAMETER_ERROR','LIMITED_NUMBER_OF_SERVICE_REQUESTS_EXCEEDS_ERROR','SERVICE_KEY_IS_NOT_REGISTERED','INVALID_SERVICE_KEY','INVALID_REQUEST_PARAMETER','HTTP_ERROR','NO_OPENAPI_SERVICE_ERROR'];console.log(op,'gateway category',known.find(k=>body.includes(k))||'unclassified','content type',r.headers.get('content-type')?.includes('xml')?'XML':r.headers.get('content-type')?.includes('json')?'JSON':'other');continue;}
const j=await r.json(),h=j.response?.header,b=j.response?.body;
if(!['00','0'].includes(String(h?.resultCode))){console.log(op,'provider rejected');continue}
const item=b?.items?.item;
const rows=Array.isArray(item)?item:item&&typeof item==='object'?[item]:[];
const total=/^\d+$/.test(String(b?.totalCount??''))?Number(b.totalCount):null;
console.log(op,'date',targetDate,'total',total===null?'unknown':total,'returned',rows.length,'shape',Array.isArray(item)?'array':item&&typeof item==='object'?'object':'empty-or-other');
if(rows.length!==1||total!==1){console.log(op,total===0?'no eligible data':'unexpected count or shape');continue}
const x=rows[0],v=['mkp','hipr','lopr','clpr','trqu'].map(k=>typeof x[k]==='string'&&/^\d+$/.test(x[k])?Number(x[k]):typeof x[k]==='number'?x[k]:NaN);
if(x.basDt!==targetDate||x.srtnCd!==code||!v.every(Number.isSafeInteger)||v.slice(0,4).some(n=>n<=0)||v[4]<0||v[1]<Math.max(v[0],v[3])||v[2]>Math.min(v[0],v[3])){console.log(op,'invalid sample');continue}
console.log(op,'valid exact-date OHLCV sample',code);ok++;
}catch(e){const allowed=['ENOTFOUND','EAI_AGAIN','ECONNRESET','ECONNREFUSED','ETIMEDOUT','UND_ERR_CONNECT_TIMEOUT','UND_ERR_SOCKET','CERT_HAS_EXPIRED','UNABLE_TO_VERIFY_LEAF_SIGNATURE'];const code=e?.cause?.code;console.log(op,'failure',e?.name==='TimeoutError'?'timeout':e?.name==='SyntaxError'?'invalid JSON':allowed.includes(code)?code:'other transport or processing error')}
}
console.log('Valid samples',ok,'of 2; no raw data stored');if(ok!==2)process.exitCode=1;
