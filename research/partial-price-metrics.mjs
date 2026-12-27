// IEUM INVEST | Owner: 박정호; AI assistant: 이음.
import {indicatorReadiness} from '../scripts/history-indicator-readiness.mjs';
export function partialPriceMetrics({bars,sessions,expected,evidenceConfirmed=false}={}){
 const fail=reason=>({reason,metrics:null,analysisReady:false});
 if(evidenceConfirmed!==true||!Array.isArray(bars)||!Array.isArray(sessions)||!sessions.length||bars.length!==sessions.length||sessions.at(-1)!==expected)return fail('EVIDENCE');
 const day=d=>{if(typeof d!=='string'||!/^\d{8}$/.test(d))return false;const t=new Date(d.slice(0,4)+'-'+d.slice(4,6)+'-'+d.slice(6,8)+'T00:00:00Z');return Number.isFinite(+t)&&t.toISOString().slice(0,10).replaceAll('-','')===d};
 if(sessions.some((d,i)=>!day(d)||(i>0&&d<=sessions[i-1])||bars[i]?.date!==d||!Number.isFinite(bars[i]?.close)||bars[i].close<=0))return fail('HISTORY');
 const c=bars.map(b=>b.close),g=indicatorReadiness({sessions:c.length,continuityVerified:true}).indicators;
 const mean=a=>a.reduce((s,v)=>s+v/a.length,0),sma=n=>mean(c.slice(-n));
 const metrics={sma5:null,sma20:null,sma60:null,sma200:null,rsi14:null,sma200Slope5:null,drawdown252:null};
 for(const n of [5,20,60,200])if(g['sma'+n].ready)metrics['sma'+n]=sma(n);
 if(g.sma200Slope5.ready)metrics.sma200Slope5=(sma(200)-mean(c.slice(-205,-5)))/5;
 if(g.rsi14.ready){const d=c.slice(1).map((v,i)=>v-c[i]);let a=mean(d.slice(0,14).map(v=>Math.max(v,0))),b=mean(d.slice(0,14).map(v=>Math.max(-v,0)));for(const v of d.slice(14)){a=a*13/14+Math.max(v,0)/14;b=b*13/14+Math.max(-v,0)/14}metrics.rsi14=b===0?(a===0?50:100):100-100/(1+a/b);}
 if(g.drawdown252.ready)metrics.drawdown252=(c.at(-1)/Math.max(...c.slice(-252))-1)*100;
 if(Object.values(metrics).some(v=>v!==null&&!Number.isFinite(v)))return fail('NUMERIC');
 return {reason:'RESEARCH_ONLY',metrics,readiness:g,analysisReady:false};
}
