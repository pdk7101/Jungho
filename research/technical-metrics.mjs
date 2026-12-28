import {historyReadiness} from './history-readiness.mjs';
// Research only. Caller must independently verify identity, source, adjustment and calendar.
function calculateMetrics({market,bars,expected,verifiedSessions,evidenceConfirmed=false}={},includeVolume=true){
 const wait=reason=>({status:'WAIT',reason,metrics:null});
 if(evidenceConfirmed!==true||!Array.isArray(bars))return wait('EVIDENCE');
 const gate=historyReadiness({market,dates:bars.map(b=>b?.date),expected,verifiedSessions});
 if(gate.status!=='INVENTORY_READY')return wait(gate.reason);
 const map=new Map(bars.map(b=>[b.date,b]));
 const rows=verifiedSessions.slice(-252).map(d=>map.get(d));
 if(rows.some(b=>!['open','high','low','close'].every(k=>Number.isFinite(b[k]))||(includeVolume&&!Number.isFinite(b.volume))||b.low<=0||b.high<Math.max(b.open,b.close,b.low)||b.low>Math.min(b.open,b.close)||(includeVolume&&b.volume<0)))return wait('OHLCV');
 const c=rows.map(b=>b.close),last=c.at(-1);
 const mean=a=>a.reduce((s,v)=>s+v,0)/a.length;
 const sma=n=>mean(c.slice(-n));
 const ema=(a,n)=>{let v=mean(a.slice(0,n));const out=[v];for(const x of a.slice(n)){v+=(x-v)*2/(n+1);out.push(v);}return out;};
 const fast=ema(c,12),slow=ema(c,26),macd=slow.map((v,i)=>fast[i+14]-v),signal=ema(macd,9).at(-1);
 const changes=c.slice(1).map((v,i)=>v-c[i]);
 const wilder=(a,n)=>{let v=mean(a.slice(0,n));for(const x of a.slice(n))v=(v*(n-1)+x)/n;return v;};
 const gain=wilder(changes.map(x=>Math.max(x,0)),14),loss=wilder(changes.map(x=>Math.max(-x,0)),14);
 const rsi=loss===0?(gain===0?50:100):100-100/(1+gain/loss);
 const tr=rows.slice(1).map((b,i)=>Math.max(b.high-b.low,Math.abs(b.high-c[i]),Math.abs(b.low-c[i])));
 const atr=wilder(tr,14),mid=sma(20),sd=Math.sqrt(mean(c.slice(-20).map(v=>(v-mid)**2)));
 const volumeMean=includeVolume?mean(rows.slice(-21,-1).map(b=>b.volume)):null;
 const metrics={close:last,ma5:sma(5),ma20:mid,ma60:sma(60),ma120:sma(120),ma200:sma(200),rsi14:rsi,macd:macd.at(-1),macdSignal:signal,macdHistogram:macd.at(-1)-signal,atr14:atr,atrPct:atr/last*100,bollingerUpper:mid+2*sd,bollingerLower:mid-2*sd,volumeRatio:includeVolume&&volumeMean>0?rows.at(-1).volume/volumeMean:null,drawdown252:(last/Math.max(...c)-1)*100};
 if(Object.values(metrics).some(v=>v!==null&&!Number.isFinite(v)))return wait('NUMERIC');
 return {status:'METRICS_READY',date:expected,count:252,metrics};
}


// Existing full OHLCV contract is unchanged; no caller option can skip volume.
export function technicalMetrics(input){return calculateMetrics(input,true);}
// Explicit offline price-only review; it never supplies a direction or verifies eligibility.
export function technicalPriceOnlyResearchMetrics(input){
 const r=calculateMetrics(input,false);
 return {...r, status:r.status==='METRICS_READY'?'PRICE_METRICS_REVIEW_ONLY':r.status,
 researchOnly:true,analysisReady:false,verified:false,volumeVerified:false,totalReturnVerified:false,orders:[]};
}
