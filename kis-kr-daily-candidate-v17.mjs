// KIS quote-only candidate. No trading, token issuance, DB or scheduled execution.
// API: https://github.com/koreainvestment/open-trading-api/tree/main/examples_llm/domestic_stock/inquire_daily_itemchartprice
const origin='https://openapi.koreainvestment.com:9443';
const path='/uapi/domestic-stock/v1/quotations/inquire-daily-itemchartprice';
const code=s=>typeof s==='string'&&/^[0-9A-Z]{6}$/.test(s);
const date=s=>typeof s==='string'&&/^\d{8}$/.test(s)&&(()=>{const d=new Date(s.slice(0,4)+'-'+s.slice(4,6)+'-'+s.slice(6)+'T00:00:00Z');return Number.isFinite(+d)&&d.toISOString().slice(0,10).replaceAll('-','')===s;})();
const num=s=>typeof s==='string'&&/^\d+(?:\.\d+)?$/.test(s)&&Number.isSafeInteger(Number(s))?Number(s):null;
const flags={officialConfirmed:false,regularSessionConfirmed:false,signalEligible:false};
export function kisRequest(symbol,start,end){
 if(!code(symbol)||!date(start)||!date(end)||start>end)throw Error('invalid_request');
 const u=new URL(origin+path);
 for(const [k,v] of Object.entries({FID_COND_MRKT_DIV_CODE:'J',FID_INPUT_ISCD:symbol,FID_INPUT_DATE_1:start,FID_INPUT_DATE_2:end,FID_PERIOD_DIV_CODE:'D',FID_ORG_ADJ_PRC:'1'}))u.searchParams.set(k,v);
 return u;
}
export function parseKisDaily(body,symbol,start,end){
 kisRequest(symbol,start,end);
 if(body?.rt_cd!=='0')throw Error('provider_rejected');
 if(body.output1?.stck_shrn_iscd!==symbol||!Array.isArray(body.output2)||body.output2.length>100)throw Error('invalid_response');
 const bars=[],seen=new Set();
 for(const x of body.output2){
  // Empty padding is not a trading day; partial or contradictory rows fail closed.
  if(x&&Object.values(x).every(v=>v===''||v===null))continue;
  const d=x?.stck_bsop_date,o=num(x?.stck_oprc),h=num(x?.stck_hgpr),l=num(x?.stck_lwpr),c=num(x?.stck_clpr),v=num(x?.acml_vol);
  if(!date(d)||d<start||d>end||seen.has(d)||[o,h,l,c].some(n=>n===null||n<=0)||v===null||l>Math.min(o,c)||h<Math.max(o,c)||l>h)throw Error('invalid_bar');
  seen.add(d);bars.push({date:d,open:o,high:h,low:l,close:c,volume:v});
 }
 bars.sort((a,b)=>a.date.localeCompare(b.date));
 return {symbol,bars,latest:bars.at(-1)?.date??null,exactDate:seen.has(end),source:'KIS KRX raw daily candidate',...flags};
}
export async function queryKisDaily({symbol,start,end,appKey,appSecret,accessToken,fetchImpl=fetch}){
 const u=kisRequest(symbol,start,end);
 if(![appKey,appSecret,accessToken].every(x=>typeof x==='string'&&x.trim().length>=16&&!/[\r\n]/.test(x)))throw Error('credentials_missing');
 let res;
 try{res=await fetchImpl(u,{method:'GET',headers:{authorization:'Bearer '+accessToken,appkey:appKey,appsecret:appSecret,tr_id:'FHKST03010100',custtype:'P',accept:'application/json'},redirect:'error',signal:AbortSignal.timeout(10000)});}catch(_){throw Error('network_or_timeout');}
 if(!res.ok)throw Error([401,403,429].includes(res.status)?'http_'+res.status:'http_error');
 let body;try{body=await res.json();}catch(_){throw Error('invalid_json');}
 return parseKisDaily(body,symbol,start,end);
}
