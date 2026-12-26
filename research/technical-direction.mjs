// Research hypotheses only; not calibrated or authorized for orders.
import {technicalMetrics} from './technical-metrics.mjs';
export const SIGNAL_COLORS=Object.freeze({BUY:'#2563EB',WAIT:'#16A34A',STOP:'#E53935'});
// [minimum RSI, maximum RSI, maximum ATR %, maximum drawdown magnitude %, maximum premium to MA20 %]
const profiles=Object.freeze({
 index:[35,70,4,25,5],growth:[45,75,6,30,8],dividend:[35,65,4,25,4],
 coveredCall:[35,65,5,25,4],highRiskIncome:[40,65,8,35,3],
 mortgageReit:[35,65,5,30,4],equityReit:[35,65,5,30,4],
 specialTheme:[45,70,8,35,5],equity:[40,70,6,30,5],bond:[30,70,2,10,2]
});
export function technicalDirection({type,history}={}){
 const result=(direction,reason,metrics=null,checks={},date=null)=>({direction,reason,type,metrics,checks,date,evidenceStatus:metrics?'VERIFIED_INPUT':'UNAVAILABLE',color:SIGNAL_COLORS[direction],researchOnly:true,orders:[]});
 if(!Object.hasOwn(profiles,type))return result('WAIT','TYPE_UNCONFIRMED');
 const evidence=technicalMetrics(history);
 if(evidence.status!=='METRICS_READY')return result('WAIT','DATA_'+evidence.reason);
 const m=evidence.metrics,[min,max,atr,dd,premium]=profiles[type];
 const checks={trend:m.close>=m.ma200&&m.ma60>=m.ma200,shortTrend:m.ma5>=m.ma20,momentum:m.macdHistogram>=-1e-8,rsi:m.rsi14>=min&&m.rsi14<=max,volatility:m.atrPct<=atr,drawdown:m.drawdown252>=-dd,price:m.close<=m.ma20*(1+premium/100),volume:m.volumeRatio!==null&&m.volumeRatio>=0.5};
 if(!checks.volatility||!checks.drawdown||(m.close<m.ma200&&m.ma60<m.ma200))return result('STOP','TECHNICAL_RISK',m,checks,evidence.date);
 if(Object.values(checks).every(Boolean))return result('BUY','TECHNICAL_CONDITIONS',m,checks,evidence.date);
 return result('WAIT','TECHNICAL_CONDITIONS_PENDING',m,checks,evidence.date);
}
