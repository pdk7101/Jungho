// Isolated preview of the Windows PowerShell Kiwoom local export.
// No network, writes, trading signals or assumption that CSV proves authenticity.
const header=['symbol','date','open','high','low','close','volume','eventCodes','source','verified','signalEligible'];
const codeOK=s=>typeof s==='string'&&/^[0-9][0-9A-Z]{5}$/.test(s);
function dateOK(s){
 if(typeof s!=='string'||!/^\d{8}$/.test(s))return false;
 const d=new Date(s.slice(0,4)+'-'+s.slice(4,6)+'-'+s.slice(6)+'T00:00:00Z');
 return Number.isFinite(+d)&&d.toISOString().slice(0,10).replaceAll('-','')===s&&![0,6].includes(d.getUTCDay());
}
function cells(line){
 if(!line.startsWith('"')||!line.endsWith('"'))throw Error('CSV format');
 const out=line.slice(1,-1).split('","');
 if(out.some(v=>v.includes('"')))throw Error('CSV quote format');
 return out;
}
function n(s,min=1){
 if(!/^\d+$/.test(s))throw Error('Invalid numeric field');
 const v=Number(s);
 if(!Number.isSafeInteger(v)||v<min)throw Error('Invalid numeric field');
 return v;
}
export function previewKiwoomHistory({csv,symbols,expectedDate,expectedDates=null,now=new Date()}){
 const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit'}).format(now).replaceAll('-','');
 if(!dateOK(expectedDate)||expectedDate>=today||!Array.isArray(symbols)||symbols.length<1||symbols.length>100||symbols.some(s=>!codeOK(s))||new Set(symbols).size!==symbols.length)throw Error('Invalid target');
 if(expectedDates!==null&&(!Array.isArray(expectedDates)||expectedDates.length!==120||new Set(expectedDates).size!==120||expectedDates.some(d=>!dateOK(d)||d>expectedDate)||!expectedDates.includes(expectedDate)))throw Error('Expected 120 verified trading dates');
 if(typeof csv!=='string'||csv.length>5_000_000)throw Error('CSV size');
 const lines=csv.replace(/^\uFEFF/,'').trimEnd().split(/\r?\n/);
 if(lines.length>12001||cells(lines.shift()).join('|')!==header.join('|'))throw Error('CSV schema');
 const groups=new Map(symbols.map(s=>[s,new Map()]));
 for(const line of lines){
  const a=cells(line);
  if(a.length!==header.length)throw Error('CSV columns');
  const [symbol,date,op,hi,lo,cl,vo,eventCodes,source,verified,signalEligible]=a;
  if(!groups.has(symbol)||!dateOK(date)||date>expectedDate||source!=='Kiwoom_ka11081_raw_candidate'||verified.toLowerCase()!=='false'||signalEligible.toLowerCase()!=='false'||!(eventCodes==='unknown'||/^\d+(,\d+)*$/.test(eventCodes)))throw Error('Untrusted row');
  const open=n(op),high=n(hi),low=n(lo),close=n(cl),volume=n(vo,0);
  if(high<Math.max(open,close)||low>Math.min(open,close)||high<low)throw Error('OHLC inconsistent');
  const g=groups.get(symbol);
  if(g.size>=120||g.has(date))throw Error('Duplicate or excess bars');
  g.set(date,{symbol,date,open,high,low,close,volume,eventCodes});
 }
 const items=symbols.map(symbol=>{
  const g=groups.get(symbol),bars=[...g.values()].sort((a,b)=>a.date.localeCompare(b.date));
  const missingDates=expectedDates===null?null:expectedDates.filter(d=>!g.has(d));
  const unexpectedDates=expectedDates===null?null:bars.filter(b=>!expectedDates.includes(b.date)).map(b=>b.date);
  return {symbol,bars,rows:bars.length,targetClose:g.get(expectedDate)?.close??null,
   missingDates,unexpectedDates,calendarMatched:expectedDates!==null&&missingDates.length===0&&unexpectedDates.length===0,
   unknownCorporateActions:bars.filter(b=>b.eventCodes==='unknown').length,sourceConfirmed:false,signalEligible:false};
 });
 return {expectedDate,items,matched:items.filter(i=>i.targetClose!==null).length,full120:items.filter(i=>i.rows===120&&i.targetClose!==null).length,calendarChecked:expectedDates!==null,sourceConfirmed:false,regularSessionConfirmed:false,signalEligible:false};
}
