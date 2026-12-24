// Registry-scoped read-only intake. Existing cache is a preview, never a verified backtest dataset.
import {parseMatchedBacktest} from './long-term-matched-backtest-view-candidate-v17.mjs';
const MAX_FILE=4*1024*1024,MAX_TOTAL=16*1024*1024,MAX_IDS=100;
const bytes=s=>new TextEncoder().encode(s).length;
const idOK=r=>r&&r.id===r.market+':'+r.venue+':'+r.symbol&&r.currency===(r.market==='KR'?'KRW':'USD')&&/^(?:KR:(?:KRX-ETF|KOSPI|KOSDAQ):[A-Z0-9]{6}|US:US:[A-Z][A-Z0-9.-]{0,14})$/.test(r.id);
const excluded=r=>r.excluded===true||r.market==='US'&&['CONY','SPCX'].includes(r.symbol);
const barOK=b=>b&&typeof b.date==='string'&&/^\d{8}$/.test(b.date)&&[b.open,b.high,b.low,b.close].every(n=>typeof n==='number'&&Number.isFinite(n)&&n>0)&&b.high>=Math.max(b.open,b.close)&&b.low<=Math.min(b.open,b.close);
function active(rows){const result=new Map();for(const row of rows??[])if(idOK(row)&&!result.has(row.id))result.set(row.id,row);return result;}
// Validate all files before mutating any caller state. Retain other registered data, not unregistered/paused records.
export function mergeBacktestFiles({rows,existing={},texts}={}){
 const known=active(rows),out=Object.create(null),seen=new Set();
 if(!Array.isArray(texts)||!texts.length||texts.length>MAX_IDS)throw Error('file_count');
 for(const [id,data] of Object.entries(existing)){const r=known.get(id);if(r&&!excluded(r)&&data?.instrumentId===id&&data.currency===r.currency)out[id]=data;}
 for(const text of texts){
  if(typeof text!=='string'||bytes(text)>MAX_FILE)throw Error('file_size');
  const data=parseMatchedBacktest(text),row=known.get(data.instrumentId);
  if(!row||excluded(row)||data.currency!==row.currency||seen.has(row.id))throw Error('registered_identity_required');
  seen.add(row.id);out[row.id]=data;
 }
 if(Object.keys(out).length>MAX_IDS||bytes(JSON.stringify(out))>MAX_TOTAL)throw Error('bundle_size');
 return out;
}
export function cachePreview(row){
 const h=row?.historyPreview;
 if(!idOK(row)||excluded(row)||row.status!=='ready'||!h||h.basis!==(row.market==='KR'?'KR_RAW_CACHE':'US_SPLIT_ADJUSTED_CACHE')||!Array.isArray(h.bars)||h.bars.length!==40||h.bars.at(-1)?.date!==row.date||!h.bars.every((b,i)=>barOK(b)&&(!i||b.date>h.bars[i-1].date)))return null;
 return {basis:h.basis,bars:h.bars.map(({date,open,high,low,close})=>({date,open,high,low,close}))};
}
export function intakeOverview(rows,datasets={}){
 const groups={KR:{total:0,cache:0,imported:0,missing:0,excluded:0},US:{total:0,cache:0,imported:0,missing:0,excluded:0}};
 const entries=[];
 for(const row of active(rows).values()){
  const group=groups[row.market];group.total++;
  const skip=excluded(row),preview=cachePreview(row),data=datasets[row.id]?.instrumentId===row.id&&datasets[row.id].currency===row.currency?datasets[row.id]:null;
  const imported=!!data&&!skip;
  if(skip)group.excluded++;else{if(preview)group.cache++;if(imported)group.imported++;else group.missing++;}
  entries.push({id:row.id,market:row.market,excluded:skip,cacheCount:preview?.bars.length??0,cacheBasis:preview?.basis??null,imported,importedBars:imported?data.bars?.length??0:0,riskSnapshots:imported?data.riskSnapshots?.length??0:0,needsRawPrices:row.market==='US'&&(!imported||data.rawPrices!==true),needsFx:row.market==='US'&&(!imported||!Array.isArray(data.fx)||!data.fx.length),attestationOnly:true,actualOrder:false});
 }
 return {groups,entries,providerCalls:0,actualOrder:false};
}
// Populate a user-editable draft only. In particular, split-adjusted US OHLC is NOT raw execution data.
export function buildBacktestDraft(row){
 if(!idOK(row)||excluded(row))throw Error('registered_identity_required');
 const p=cachePreview(row),bars=p?.bars??[],dates=bars.map(b=>b.date);
 const draft={schema:'v17-matched-backtest',instrumentId:row.id,currency:row.currency,assetType:row.venue==='KRX-ETF'?'ETF':null,cacheReference:{basis:p?.basis??null,notes:row.market==='US'?'분할 보정 캐시 참고용. 공식 원시 일봉으로 교체하고 기업행위 확인 필요.':'기존 국내 원시 캐시 참고용. 독립 출처 및 기업행위 확인 필요.'},calendar:{market:row.market,verified:false,complete:false,source:'',sessions:dates},priceSource:'',rawPrices:false,splitFree:false,bars:bars.map(b=>({...b,instrumentId:row.id,verified:false})),corporateReview:{instrumentId:row.id,verified:false,complete:false,noCapitalActions:false,distributionsComplete:false,source:'',from:dates[0]??null,to:dates.at(-1)??null,reviewedAt:null},distributions:[],riskSnapshots:[],...(row.market==='US'?{fx:[]}: {})};
 return JSON.stringify(draft,null,2);
}
