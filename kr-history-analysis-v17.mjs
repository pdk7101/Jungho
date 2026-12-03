import {validateKRBar} from './kr-history-store-v17.mjs';
// Session dates must come from an independently verified exchange calendar.
export function analyzeKRHistory({symbol,rows,expected,sessions,calendarConfirmed=false}={}){
 const wait=reason=>({ok:false,reason});
 if(!calendarConfirmed||!Array.isArray(sessions)||sessions.length<40||sessions.at(-1)!==expected)return wait('거래일 검증 대기');
 const dates=sessions.slice(-40);
 if(dates.some((d,i)=>typeof d!=='string'||!/^\d{8}$/.test(d)||(i>0&&d<=dates[i-1])))return wait('거래일 오류');
 if(!Array.isArray(rows))return wait('일봉 부족');
 const map=new Map();
 for(const r of rows){const b=validateKRBar(r,expected);if(!b||b.symbol!==symbol||!dates.includes(b.date))continue;if(map.has(b.date)&&JSON.stringify(map.get(b.date))!==JSON.stringify(b))return wait('일봉 충돌');map.set(b.date,b);}
 const bars=dates.map(d=>map.get(d));if(bars.some(b=>!b))return wait('일봉 누락');
 const mean=(a,k)=>a.reduce((s,b)=>s+b[k],0)/a.length;
 const ma5=mean(bars.slice(-5),'close'),previousMa5=mean(bars.slice(-6,-1),'close'),ma20=mean(bars.slice(-20),'close'),previousMa20=mean(bars.slice(-21,-1),'close');
 const last=bars.at(-1),previousVolumeAverage=mean(bars.slice(-21,-1),'volume');
 let cross=null;
 for(let i=bars.length-3;i<bars.length;i++){
  const a=mean(bars.slice(i-4,i+1),'close'),b=mean(bars.slice(i-19,i+1),'close'),pa=mean(bars.slice(i-5,i),'close'),pb=mean(bars.slice(i-20,i),'close');
  if(pa<=pb&&a>b)cross='golden';else if(pa>=pb&&a<b)cross='dead';
 }
 const ratio=previousVolumeAverage>0?last.volume/previousVolumeAverage:null;
 const bearish=ma5<ma20&&ma20<=previousMa20&&last.close<ma20;
 const graph={level:ratio===null?'unknown':ratio>=1.5&&(cross==='dead'||bearish)?'risk':ratio>=1.2&&cross==='golden'&&ma20>previousMa20&&last.close>=ma20?'support':'neutral',ratio,cross};
 return {ok:true,graph,symbol,date:expected,bars:40,close:last.close,volume:last.volume,previousVolumeAverage,volumeRatio:previousVolumeAverage>0?last.volume/previousVolumeAverage:null,low20:Math.min(...bars.slice(-20).map(b=>b.low)),high20:Math.max(...bars.slice(-20).map(b=>b.high)),trend:{ma5,previousMa5,ma20,previousMa20,maRising:ma20>previousMa20,deadCross:previousMa5>=previousMa20&&ma5<ma20}};
}
