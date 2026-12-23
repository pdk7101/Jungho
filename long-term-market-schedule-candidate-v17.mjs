export function marketAllocationSchedule(bars){
 if(!Array.isArray(bars)||Array.from(bars).some(b=>b?.verified!==true||!Number.isFinite(b.close)||b.close<=0))throw Error('invalid benchmark bars');
 return bars.map((_,i)=>{
  if(i<60)return 100; // no 60 prior closes yet; baseline
  const past=bars.slice(i-60,i);
  const mean=xs=>xs.reduce((s,b)=>s+b.close,0)/xs.length;
  const slow=mean(past),fast=mean(past.slice(-20)),close=past.at(-1).close;
  if(close>=slow&&fast>=slow)return 100;
  if(close<slow&&fast<slow)return 60;
  return 80;
 });
}
