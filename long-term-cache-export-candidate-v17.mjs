// Export only sanitized existing authenticated browser cache. Neither fetch nor storage writes.
import {validateKRBar} from './kr-history-store-v17.mjs';
import {cachePreview} from './long-term-backtest-data-intake-candidate-v17.mjs';
const LEGACY=new Set(['329200','0167B0','469070','0131V0','455030','278530']);
const idOK=r=>r&&r.id===r.market+':'+r.venue+':'+r.symbol&&r.currency===(r.market==='KR'?'KRW':'USD')&&/^(?:KR:(?:KRX-ETF|KOSPI|KOSDAQ):[A-Z0-9]{6}|US:US:[A-Z][A-Z0-9.-]{0,14})$/.test(r.id);
const excluded=r=>r.excluded===true||r.market==='US'&&['CONY','SPCX'].includes(r.symbol);
const bar=b=>({date:b.date,open:b.open,high:b.high,low:b.low,close:b.close,volume:b.volume});
function validUSBar(b,p){
 return b&&['date','open','high','low','close'].every(k=>b[k]===p[k])&&Number.isSafeInteger(b.volume)&&b.volume>=0;
}
export function exportExistingHistory({rows,history,daily,krPhase,usPriceRows=[],now=Date.now()}={}){
 if(!Array.isArray(rows)||rows.length>100||!Number.isSafeInteger(now)||!Number.isFinite(new Date(now).getTime()))throw Error('scope');
 const entries=[],seen=new Set(),us=new Map(usPriceRows.filter(idOK).map(r=>[r.id,r]));
 const maximum=new Date(now+9*3600000).toISOString().slice(0,10).replaceAll('-','');
 for(const r of rows){
  if(!idOK(r)||seen.has(r.id))continue;seen.add(r.id);
  const entry={instrumentId:r.id,market:r.market,currency:r.currency,basis:null,status:'missing',bars:[],expectedDate:null,missingSessions:null,verified:false,rawPrices:false,calendarVerified:false};
  entries.push(entry);
  if(excluded(r)){entry.status='excluded';continue;}
  if(r.market==='KR'){
   if(krPhase?.confirmed!==true||!/^\d{8}$/.test(krPhase.expected)||krPhase.expected>maximum||!Array.isArray(krPhase.sessions)||krPhase.sessions.length!==40||krPhase.sessions.at(-1)!==krPhase.expected)continue;
   entry.expectedDate=krPhase.expected;entry.missingSessions=krPhase.sessions.slice();
   if(history?.schema!=='kr-history-cache-v17'||history.cachedOnly!==true)continue;
   const arrays=[history.byId?.[r.id],...(r.venue==='KRX-ETF'&&LEGACY.has(r.symbol)?[history.bySymbol?.[r.symbol]]:[])].filter(x=>x!==undefined);
   const map=new Map();let invalid=false;
   for(const a of arrays){
    if(!Array.isArray(a)||a.length>100){invalid=true;break;}
    for(const raw of a){
     const b=validateKRBar(raw,maximum);
     if(!b||b.symbol!==r.symbol){invalid=true;break;}
     if(b.date>krPhase.expected)continue;
     const clean=bar(b),prev=map.get(b.date);
     if(prev&&JSON.stringify(prev)!==JSON.stringify(clean)){invalid=true;break;}
     map.set(b.date,clean);
    }
    if(invalid)break;
   }
   if(invalid){entry.status='conflict';continue;}
   entry.bars=[...map.values()].sort((a,b)=>a.date.localeCompare(b.date));
   entry.missingSessions=krPhase.sessions.filter(d=>!map.has(d));
   if(entry.bars.length){entry.basis='KR_RAW_CACHE';entry.status=entry.missingSessions.length?'partial':'window_present';}
  }else{
   const p=us.get(r.id),preview=cachePreview(p),q=daily?.bySymbol?.[r.symbol];
   if(daily?.schema!=='us-private-daily-v17'||daily.cachedOnly!==true||!preview||preview.basis!=='US_SPLIT_ADJUSTED_CACHE'||q?.symbol!==r.symbol||q.currency!=='USD'||q.status!=='ready'||q.source!=='Alpaca SIP split daily'||q.valuationSource!=='Alpaca SIP raw daily'||q.date!==p.date||daily.expectedDate!==p.date||q.date>maximum||!Array.isArray(q.bars)||q.bars.length!==preview.bars.length||!q.bars.every((b,i)=>validUSBar(b,preview.bars[i])))continue;
   entry.expectedDate=q.date;entry.basis='US_SPLIT_ADJUSTED_CACHE';entry.status='window_present';entry.bars=q.bars.map(bar);entry.missingSessions=[];
  }
 }
 const counts={KR:{registered:0,available:0,excluded:0},US:{registered:0,available:0,excluded:0}};
 for(const e of entries){const c=counts[e.market];if(e.status==='excluded')c.excluded++;else{c.registered++;if(e.bars.length)c.available++;}}
 return {schema:'v17-existing-price-cache-export',exportedAt:now,readOnly:true,source:'existing_app_cache',providerCalls:0,actualOrder:false,verified:false,counts,entries};
}
