// IEUM INVEST | Owner: 박정호; AI assistant: 이음. Pure structural validation.
const int=x=>typeof x==='string'&&/^\d+$/.test(x)?Number(x):typeof x==='number'?x:NaN;
export function normalizeFsc(j,t,dates){
 const h=j?.response?.header,b=j?.response?.body;
 if(!['00','0'].includes(String(h?.resultCode)))return {ok:false,reason:'provider rejected'};
 const item=b?.items?.item,rows=Array.isArray(item)?item:item&&typeof item==='object'?[item]:[];
 if(int(b?.totalCount)!==dates.length||rows.length!==dates.length){
  const safe=x=>Number.isSafeInteger(x)&&x>=0?x:null;
  const total=safe(int(b?.totalCount)),pageSize=safe(int(b?.numOfRows)),page=safe(int(b?.pageNo));
  const expected=new Set(dates),observed=new Set(rows.map(x=>x?.basDt).filter(d=>expected.has(d)));
  return {ok:false,reason:'count mismatch',counts:{expected:dates.length,returned:rows.length,total,pageSize,page,missingExpected:dates.length-observed.size},missingDates:dates.filter(d=>!observed.has(d))};
 }
 const n=rows.map(x=>({date:x?.basDt,code:x?.srtnCd,values:['mkp','hipr','lopr','clpr','trqu'].map(k=>int(x?.[k]))})).sort((a,b)=>String(a.date).localeCompare(String(b.date)));
 const ok=n.every((x,i)=>{const [o,h,l,c,v]=x.values;return x.code===t.code&&x.date===dates[i]&&x.values.every(Number.isSafeInteger)&&o>0&&h>0&&l>0&&c>0&&v>=0&&h>=Math.max(o,c)&&l<=Math.min(o,c)&&h>=l;});
 return ok?{ok:true,rows:n}:{ok:false,reason:'date, identity or OHLCV validation failed'};
}
