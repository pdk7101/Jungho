const key=process.env.DATA_GO_KR_SERVICE_KEY;
if(!key){console.log('Missing secret');process.exit(1)}
let ok=0;
console.log('Secret present; no value logged');
for(const [service,op,code] of [['GetStockSecuritiesInfoService_V3','getStockPriceInfo','003280'],['GetSecuritiesProductInfoService_V3','getETFPriceInfo','329200']]){
try{
const u=new URL('https://apis.data.go.kr/1160100/'+service+'/'+op);
u.search=new URLSearchParams({serviceKey:key,resultType:'json',pageNo:'1',numOfRows:'10',basDt:'20261224',srtnCd:code});
const r=await fetch(u,{redirect:'error',signal:AbortSignal.timeout(20000)});
console.log(op,'HTTP',r.status);
if(!r.ok)continue;
const j=await r.json(),h=j.response?.header,b=j.response?.body;
if(!['00','0'].includes(String(h?.resultCode))){console.log(op,'provider rejected');continue}
const rows=b?.items?.item;
if(!Array.isArray(rows)||rows.length!==1||Number(b.totalCount)!==1){console.log(op,'unexpected count');continue}
const x=rows[0],v=['mkp','hipr','lopr','clpr','trqu'].map(k=>typeof x[k]==='string'&&/^\d+$/.test(x[k])?Number(x[k]):typeof x[k]==='number'?x[k]:NaN);
if(x.basDt!=='20261224'||x.srtnCd!==code||!v.every(Number.isSafeInteger)||v.slice(0,4).some(n=>n<=0)||v[4]<0||v[1]<Math.max(v[0],v[3])||v[2]>Math.min(v[0],v[3])){console.log(op,'invalid sample');continue}
console.log(op,'valid exact-date OHLCV sample',code);ok++;
}catch(e){const allowed=['ENOTFOUND','EAI_AGAIN','ECONNRESET','ECONNREFUSED','ETIMEDOUT','UND_ERR_CONNECT_TIMEOUT','UND_ERR_SOCKET','CERT_HAS_EXPIRED','UNABLE_TO_VERIFY_LEAF_SIGNATURE'];const code=e?.cause?.code;console.log(op,'failure',e?.name==='TimeoutError'?'timeout':e?.name==='SyntaxError'?'invalid JSON':allowed.includes(code)?code:'other transport or processing error')}
}
console.log('Valid samples',ok,'of 2; no raw data stored');if(ok!==2)process.exitCode=1;
