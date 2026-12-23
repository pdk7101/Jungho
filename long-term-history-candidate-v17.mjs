// Research only. Inputs must be independently verified, split-consistent and point-in-time.
export function prepareHistory({symbol,bars,sessions,fx,distributions,signals,splitConsistent=false}={}){
 if(!['SCHD','AGNC','JEPQ','SPYM'].includes(symbol)||splitConsistent!==true||!Array.isArray(bars)||!Array.isArray(sessions)||bars.length!==sessions.length||bars.length<2)throw Error('missing verified history');
 const positive=n=>Number.isFinite(n)&&n>0;
 return bars.map((b,i)=>{
  const date=sessions[i],f=fx?.[date],d=distributions?.[date],s=signals?.[date];
  if(!/^\d{8}$/.test(date)||b.date!==date||(i&&date<=sessions[i-1])||b.verified!==true||![b.open,b.high,b.low,b.close].every(positive)||b.high<Math.max(b.open,b.close)||b.low>Math.min(b.open,b.close)||b.low>b.high)throw Error('invalid OHLC '+date);
  if(f?.verified!==true||!positive(f.openRate)||!positive(f.closeRate)||f.openRate<700||f.openRate>3000||f.closeRate<700||f.closeRate>3000)throw Error('missing historical FX '+date);
  if(d?.verified!==true||!Number.isFinite(d.perShare)||d.perShare<0||!Number.isFinite(d.krwRate)||d.krwRate<700||d.krwRate>3000)throw Error('missing distribution evidence '+date);
  const eligible=s?.verified===true&&s.asOf===date&&s.eligible===true;
  return {date,open:b.open*f.openRate,close:b.close*f.closeRate,distribution:d.perShare*d.krwRate,eligible,opportunity:eligible&&s.opportunity===true};
 });
}
