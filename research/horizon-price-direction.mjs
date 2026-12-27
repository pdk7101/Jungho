// IEUM INVEST | Owner: 박정호; AI assistant: 이음.
import {partialPriceMetrics} from './partial-price-metrics.mjs';
export function horizonPriceDirection({horizon,history}={}){
 const result=(direction,reason,checks={})=>({direction,reason,checks,researchOnly:true,analysisReady:false,orders:[]});
 const required={short:25,medium:65,long:205};
 if(!Object.hasOwn(required,horizon))return result('UNAVAILABLE','PROFILE');
 const r=partialPriceMetrics(history);
 if(!r.metrics||history.bars.length<required[horizon])return result('UNAVAILABLE','HISTORY');
 const c=history.bars.map(b=>b.close),m=r.metrics,last=c.at(-1);
 const mean=a=>a.reduce((s,v)=>s+v/a.length,0),ma=n=>mean(c.slice(-n)),slope=n=>(ma(n)-mean(c.slice(-n-5,-5)))/5;
 const eps=last*1e-12;
 let buy,stop;
 if(horizon==='short'){const a=ma(10),s=slope(20);buy=last>=a&&m.sma5>=a&&a>=m.sma20&&s>eps;stop=last<m.sma20&&m.sma5<a&&s< -eps;}
 if(horizon==='medium'){const s=slope(60);buy=last>=m.sma20&&m.sma20>=m.sma60&&s>eps;stop=last<m.sma60&&m.sma20<m.sma60&&s< -eps;}
 if(horizon==='long'){buy=last>=m.sma60&&m.sma20>=m.sma60&&m.sma60>=m.sma200&&m.sma200Slope5>eps;stop=last<m.sma200&&m.sma20<m.sma60&&m.sma200Slope5< -eps;}
 return result(stop?'STOP':buy?'BUY':'WAIT','PRICE_HYPOTHESIS_ONLY',{buy,stop});
}
