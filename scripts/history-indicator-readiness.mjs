// IEUM INVEST | Owner: 박정호; AI assistant: 이음.
// Counts must represent validated, consecutive, eligible daily sessions.
export function indicatorReadiness({sessions,continuityVerified=false}={}){
 const valid=continuityVerified===true&&Number.isSafeInteger(sessions)&&sessions>=0;
 const requirements={sma5:5,sma20:20,sma60:60,sma200:200,rsi14:15,sma200Slope5:205,drawdown252:252};
 return {indicators:Object.fromEntries(Object.entries(requirements).map(([key,required])=>[key,{required,ready:valid&&sessions>=required,missing:valid?Math.max(0,required-sessions):null}])),analysisReady:false};
}
